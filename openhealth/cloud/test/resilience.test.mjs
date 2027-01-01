import assert from "node:assert/strict";
import test from "node:test";
import { timingSafeEqual } from "node:crypto";
import { createCloud, tokenSigner } from "./harness.mjs";
import { authenticateAccess, HttpError } from "../src/auth.js";
import {
  EMAIL_SEND_TIMEOUT_MS,
  handleSession,
  withTimeout,
} from "../src/sessions.js";

// Cloudflare Workers exposes timingSafeEqual on SubtleCrypto; Node's direct
// WebCrypto does not, so add a test-only equivalent for direct session calls.
if (typeof crypto.subtle.timingSafeEqual !== "function") {
  Object.defineProperty(crypto.subtle, "timingSafeEqual", {
    configurable: true,
    value(left, right) {
      const a = Buffer.from(left);
      const b = Buffer.from(right);
      return a.length === b.length && timingSafeEqual(a, b);
    },
  });
}

function unsignedToken(kid = "test-key") {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return (
    encode({ alg: "RS256", typ: "JWT", kid }) +
    "." +
    encode({ email: "owner@example.test" }) +
    "." +
    Buffer.from("signature").toString("base64url")
  );
}

test("Access JWKS fetches are time-bounded and fail closed with retryable 503", async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  const auth = tokenSigner();
  let fetchCalls = 0;

  try {
    const team = "resilience-signal.example.test";
    const env = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: auth.aud };
    let seenSignal = null;
    globalThis.fetch = async (url, init = {}) => {
      fetchCalls += 1;
      assert.equal(url, `https://${team}/cdn-cgi/access/certs`);
      seenSignal = init.signal;
      return Response.json(JSON.parse(auth.jwks));
    };
    const identity = await authenticateAccess(
      new Request("https://worker.example.test/mcp", {
        headers: {
          Authorization: "Bearer " + auth.sign("owner@example.test", { iss: "https://" + team }),
        },
      }),
      env,
    );
    assert.deepEqual(identity, { email: "owner@example.test" });
    assert.equal(fetchCalls, 1);
    assert.ok(seenSignal instanceof AbortSignal);
    assert.equal(seenSignal.aborted, false);

    const timeoutTeam = "resilience-timeout.example.test";
    const timeoutEnv = { ACCESS_TEAM_DOMAIN: timeoutTeam, ACCESS_AUD: auth.aud };
    let requestedMs = null;
    let aborted = false;
    AbortSignal.timeout = (ms) => {
      requestedMs = ms;
      return originalTimeout(20);
    };
    globalThis.fetch = (url, init = {}) =>
      new Promise((resolve, reject) => {
        const keepAlive = setTimeout(
          () => reject(new Error("signal did not abort in time")),
          1_000,
        );
        init.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(keepAlive);
            aborted = true;
            reject(init.signal.reason ?? new Error("aborted"));
          },
          { once: true },
        );
      });
    await assert.rejects(
      authenticateAccess(
        new Request("https://worker.example.test/mcp", {
          headers: {
            Authorization:
              "Bearer " +
              auth.sign("owner@example.test", { iss: "https://" + timeoutTeam }),
          },
        }),
        timeoutEnv,
      ),
      (error) =>
        error instanceof HttpError &&
        error.status === 503 &&
        error.code === "AuthUnavailable",
    );
    assert.equal(requestedMs, 5_000);
    assert.equal(aborted, true);

    AbortSignal.timeout = originalTimeout;
    const upstreamTeam = "resilience-upstream.example.test";
    const upstreamEnv = { ACCESS_TEAM_DOMAIN: upstreamTeam, ACCESS_AUD: auth.aud };
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(
      authenticateAccess(
        new Request("https://worker.example.test/mcp", {
          headers: {
            Authorization:
              "Bearer " +
              auth.sign("owner@example.test", { iss: "https://" + upstreamTeam }),
          },
        }),
        upstreamEnv,
      ),
      (error) =>
        error instanceof HttpError &&
        error.status === 503 &&
        error.code === "AuthUnavailable",
    );

    await assert.rejects(
      authenticateAccess(
        new Request("https://worker.example.test/mcp", {
          headers: { Authorization: "Bearer " + unsignedToken() },
        }),
        { ...upstreamEnv, ACCESS_JWKS: auth.jwks },
      ),
      (error) =>
        error instanceof HttpError &&
        error.status === 401 &&
        error.code === "Unauthorized",
    );
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});

test("verification resend reconciliation preserves cooldown, quotas and privacy", async (t) => {
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  const { d1 } = c;
  const origin = "https://health.example.test";
  const pendingJobs = [];
  const ctx = {
    waitUntil(job) {
      pendingJobs.push(job);
    },
  };
  let mailMode = "fail";
  const sent = [];
  const env = {
    REGISTRY: d1,
    AUTH_ORIGIN: origin,
    AUTH_SECRET: "resilience-secret-0123456789abcdef",
    AUTH_FROM: "login@example.test",
    EMAIL: {
      async send(message) {
        if (mailMode === "fail") throw new Error("mail provider unavailable");
        if (mailMode === "hang") return await new Promise(() => {});
        sent.push(message);
      },
    },
  };
  const originalConsoleError = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = originalConsoleError;
  });

  async function post(path, body, cookie) {
    pendingJobs.length = 0;
    const headers = { "Content-Type": "application/json" };
    if (typeof body.email === "string") headers["CF-Connecting-IP"] = body.email;
    if (cookie) headers.Cookie = cookie;
    const response = await handleSession(
      new Request(`${origin}/auth/${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
      env,
      ctx,
    );
    await Promise.allSettled(pendingJobs.splice(0));
    return response;
  }

  async function count(sql, ...args) {
    const row = await d1.prepare(sql).bind(...args).first();
    return row?.n ?? 0;
  }

  function challengeCookie(response) {
    const header = response.headers.get("set-cookie");
    if (!header) return null;
    assert.match(header, /HttpOnly/i);
    return header.split(";")[0];
  }

  const invite = (email) =>
    d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();

  await t.test("failed delivery keeps its quota attempt while preserving cooldown", async () => {
    const email = "reconcile@example.test";
    await invite(email);
    mailMode = "fail";
    const failed = await post("email", { email });
    assert.equal(failed.status, 202);
    assert.deepEqual(await failed.json(), { ok: true });
    assert.ok(challengeCookie(failed));
    assert.equal(await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email), 1);
    const failedRows = (
      await d1.prepare("SELECT send_id FROM auth_send_events WHERE email = ?").bind(email).all()
    ).results;
    assert.ok(failedRows.every((row) => row.send_id.startsWith("f:")));
    assert.equal(await count("SELECT count(*) AS n FROM auth_challenges WHERE email = ?", email), 1);
    assert.equal(sent.length, 0);

    const blocked = await post("email", { email });
    assert.equal(blocked.status, 202);
    assert.deepEqual(await blocked.json(), { ok: true });
    assert.equal(blocked.headers.get("set-cookie"), null);
    assert.equal(await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email), 1);
    assert.equal(await count("SELECT count(*) AS n FROM auth_challenges WHERE email = ?", email), 1);
    assert.equal(sent.length, 0);

    mailMode = "success";
    let lastChallenge = null;
    // The failed attempt already consumed one of the five email sends.
    for (let i = 1; i <= 4; i += 1) {
      await d1.prepare("UPDATE auth_challenges SET created_at = 0 WHERE email = ?").bind(email).run();
      const response = await post("email", { email });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), { ok: true });
      lastChallenge = challengeCookie(response);
      assert.ok(lastChallenge, "allowed resend issues a new challenge");
      assert.equal(sent.length, i);
      assert.equal(sent.at(-1).to, email);
      assert.equal(
        await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email),
        i + 1,
      );
    }
    const rows = (
      await d1.prepare("SELECT send_id FROM auth_send_events WHERE email = ?").bind(email).all()
    ).results;
    assert.equal(rows.filter((row) => row.send_id.startsWith("f:")).length, 1);
    assert.equal(rows.filter((row) => row.send_id.startsWith("d:")).length, 4);

    await d1.prepare("UPDATE auth_challenges SET created_at = 0 WHERE email = ?").bind(email).run();
    const quotaBlocked = await post("email", { email });
    assert.equal(quotaBlocked.status, 202);
    assert.deepEqual(await quotaBlocked.json(), { ok: true });
    assert.equal(quotaBlocked.headers.get("set-cookie"), null);
    assert.equal(sent.length, 4);
    assert.equal(await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email), 5);

    const code = sent.at(-1).text.match(/\b\d{6}\b/)[0];
    const verified = await post("verify", { email, code }, lastChallenge);
    assert.equal(verified.status, 200);
    assert.match(verified.headers.get("set-cookie"), /__Host-oh-session=/);
  });

  await t.test("stale pending sends keep counting until original window pruning", async () => {
    mailMode = "success";
    const crashedEmail = "crashed@example.test";
    await invite(crashedEmail);
    await d1
      .prepare(
        "INSERT INTO auth_send_events (send_id, email, ip, created_at) VALUES (?, ?, ?, ?)",
      )
      .bind("p:crashed", crashedEmail, "manual", Date.now() - 120_000)
      .run();
    let before = sent.length;
    const recovered = await post("email", { email: crashedEmail });
    assert.equal(recovered.status, 202);
    assert.ok(challengeCookie(recovered));
    assert.equal(sent.length, before + 1);
    assert.ok(
      await d1.prepare("SELECT send_id FROM auth_send_events WHERE send_id = ?").bind("p:crashed").first(),
      "stale pending row is retained for quota accounting",
    );
    assert.equal(
      await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", crashedEmail),
      2,
    );

    const freshEmail = "fresh@example.test";
    await invite(freshEmail);
    const now = Date.now();
    for (let i = 0; i < 4; i += 1) {
      await d1
        .prepare(
          "INSERT INTO auth_send_events (send_id, email, ip, created_at) VALUES (?, ?, ?, ?)",
        )
        .bind(`d:seed-${i}`, freshEmail, "manual", now)
        .run();
    }
    await d1
      .prepare(
        "INSERT INTO auth_send_events (send_id, email, ip, created_at) VALUES (?, ?, ?, ?)",
      )
      .bind("p:fresh", freshEmail, "manual", now - 120_000)
      .run();
    before = sent.length;
    const freshBlocked = await post("email", { email: freshEmail });
    assert.equal(freshBlocked.status, 202);
    assert.equal(freshBlocked.headers.get("set-cookie"), null);
    assert.equal(sent.length, before);
    assert.equal(
      await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", freshEmail),
      5,
    );

    await d1
      .prepare("UPDATE auth_send_events SET created_at = ? WHERE send_id = ?")
      .bind(Date.now() - 15 * 60 * 1000 - 1_000, "p:fresh")
      .run();
    const freshRecovered = await post("email", { email: freshEmail });
    assert.equal(freshRecovered.status, 202);
    assert.ok(challengeCookie(freshRecovered));
    assert.equal(sent.length, before + 1);
    assert.equal(
      (await d1.prepare("SELECT send_id FROM auth_send_events WHERE send_id = ?").bind("p:fresh").first()),
      null,
    );
    assert.equal(
      await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", freshEmail),
      5,
    );
  });

  await t.test("unknown addresses keep the same generic response and quota accounting", async () => {
    mailMode = "success";
    const email = "unknown@example.test";
    const before = sent.length;
    const response = await post("email", { email });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { ok: true });
    assert.ok(challengeCookie(response));
    assert.equal(sent.length, before);
    assert.equal(
      await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email),
      1,
    );
    const rows = (
      await d1.prepare("SELECT send_id FROM auth_send_events WHERE email = ?").bind(email).all()
    ).results;
    assert.ok(rows.every((row) => row.send_id.startsWith("d:")));
  });

  await t.test("delivery timeout is bounded and reconciled like a failure", async () => {
    assert.equal(await withTimeout(async () => 42, 100), 42);
    await assert.rejects(
      withTimeout(() => new Promise(() => {}), 10),
      /Timeout/,
    );

    const email = "timeout@example.test";
    await invite(email);
    mailMode = "hang";
    const originalSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (fn, ms, ...args) =>
      originalSetTimeout(fn, ms === EMAIL_SEND_TIMEOUT_MS ? 20 : ms, ...args);
    try {
      const response = await post("email", { email });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), { ok: true });
      assert.ok(challengeCookie(response));
    } finally {
      globalThis.setTimeout = originalSetTimeout;
    }
    assert.equal(await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email), 1);
    const timeoutRows = (
      await d1.prepare("SELECT send_id FROM auth_send_events WHERE email = ?").bind(email).all()
    ).results;
    assert.ok(timeoutRows.every((row) => row.send_id.startsWith("f:")));
    assert.equal(await count("SELECT count(*) AS n FROM auth_challenges WHERE email = ?", email), 1);
  });

  await t.test("repeated delivery failures cannot bypass email quotas", async () => {
    const email = "failure-quota@example.test";
    await invite(email);
    mailMode = "fail";
    const before = sent.length;
    for (let i = 1; i <= 5; i += 1) {
      await d1.prepare("UPDATE auth_challenges SET created_at = 0 WHERE email = ?").bind(email).run();
      const response = await post("email", { email });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), { ok: true });
      assert.ok(challengeCookie(response), "each allowed attempt issues a challenge");
      assert.equal(
        await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email),
        i,
      );
      const rows = (
        await d1.prepare("SELECT send_id FROM auth_send_events WHERE email = ?").bind(email).all()
      ).results;
      assert.equal(rows.length, i);
      assert.ok(rows.every((row) => row.send_id.startsWith("f:")));
    }
    await d1.prepare("UPDATE auth_challenges SET created_at = 0 WHERE email = ?").bind(email).run();
    const blocked = await post("email", { email });
    assert.equal(blocked.status, 202);
    assert.deepEqual(await blocked.json(), { ok: true });
    assert.equal(blocked.headers.get("set-cookie"), null);
    assert.equal(sent.length, before);
    assert.equal(await count("SELECT count(*) AS n FROM auth_send_events WHERE email = ?", email), 5);
  });
});

test("worker maps transient storage errors to retryable 503 without leaking details", async (t) => {
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  const { origin } = c;
  const email = "storage@example.test";
  await c.d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
  const send = () =>
    c.mf.dispatchFetch(origin + "/auth/email", {
      method: "POST",
      headers: {
        Origin: origin,
        "X-OpenHealth": "auth",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });

  await c.d1
    .prepare(
      "CREATE TRIGGER fail_send_transient BEFORE INSERT ON auth_send_events " +
        "BEGIN SELECT RAISE(ABORT, 'database is locked'); END",
    )
    .run();
  const transient = await send();
  const transientText = await transient.text();
  assert.equal(transient.status, 503);
  assert.deepEqual(JSON.parse(transientText), { error: "Storage" });
  assert.equal(transient.headers.get("Retry-After"), "1");
  assert.equal(transient.headers.get("Cache-Control"), "no-store");
  assert.doesNotMatch(transientText, /locked|D1_ERROR|storage@example\.test/i);
  assert.equal(
    await c.d1.prepare("SELECT count(*) AS n FROM auth_send_events").first().then((r) => r.n),
    0,
  );
  assert.equal(
    await c.d1.prepare("SELECT count(*) AS n FROM auth_challenges").first().then((r) => r.n),
    0,
  );
  await c.d1.prepare("DROP TRIGGER fail_send_transient").run();

  await c.d1
    .prepare(
      "CREATE TRIGGER fail_send_unexpected BEFORE INSERT ON auth_send_events " +
        "BEGIN SELECT RAISE(ABORT, 'unexpected schema failure'); END",
    )
    .run();
  const unexpected = await send();
  const unexpectedText = await unexpected.text();
  assert.equal(unexpected.status, 500);
  assert.deepEqual(JSON.parse(unexpectedText), { error: "Internal" });
  assert.equal(unexpected.headers.get("Retry-After"), null);
  assert.doesNotMatch(unexpectedText, /unexpected|D1_ERROR|storage@example\.test/i);
  await c.d1.prepare("DROP TRIGGER fail_send_unexpected").run();

  const recovered = await send();
  assert.equal(recovered.status, 202);
  assert.deepEqual(await recovered.json(), { ok: true });
  assert.ok(recovered.headers.get("set-cookie"));
});
