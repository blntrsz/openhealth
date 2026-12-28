import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const ORIGIN = "http://localhost";
const WRITE = { Origin: ORIGIN, "X-OpenHealth": "write" };

test("cloud language preference persists per authenticated user", async (t) => {
  const c = await createCloud();
  t.after(() => c.dispose());
  const alice = await (async () => {
    const email = "alice@example.test";
    await c.seed({ email, tenantId: "tenant-alice", personId: "person-alice" });
    return { email, token: c.auth.sign(email) };
  })();
  const bob = await (async () => {
    const email = "bob@example.test";
    await c.seed({ email, tenantId: "tenant-bob", personId: "person-bob" });
    return { email, token: c.auth.sign(email) };
  })();
  const get = (token, headers = {}) => c.request("/api/language", { token, headers });
  const post = (token, body, headers = WRITE) =>
    c.request("/api/language", { method: "POST", token, body, headers });

  await t.test("requires authentication and membership", async () => {
    assert.equal((await get(undefined)).status, 401);
    const invited = c.auth.sign("invited@example.test");
    assert.equal((await get(invited)).status, 403);
    assert.equal((await post(invited, { language: "en" })).status, 403);
    assert.deepEqual((await get(alice.token)).json, { language: "" });
  });

  await t.test("supports GET and guarded POST only", async () => {
    for (const method of ["PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"]) {
      const response = await c.request("/api/language", { method, token: alice.token });
      assert.equal(response.status, 405, method);
    }
    assert.equal((await c.request("/api/language?x=1", { token: alice.token })).status, 400);
    assert.equal((await c.request("/api/language", { method: "POST", token: alice.token, body: { language: "en" } })).status, 403);
    for (const headers of [
      { Origin: "https://evil.example", "X-OpenHealth": "write" },
      { Origin: "http://localhost:3000", "X-OpenHealth": "write" },
      { Origin: "null", "X-OpenHealth": "write" },
      { Origin: ORIGIN, "X-OpenHealth": "read" },
      { Origin: ORIGIN, "X-OpenHealth": "WRITE" },
      { Origin: ORIGIN },
    ]) {
      assert.equal((await post(alice.token, { language: "en" }, headers)).status, 403, JSON.stringify(headers));
    }
  });

  await t.test("validates the JSON body", async () => {
    for (const body of [
      {},
      { language: "" },
      { language: "fr" },
      { language: "es" },
      { language: "EN" },
      { language: null },
      { language: "en", extra: true },
      ["en"],
      "en",
    ]) {
      assert.equal((await post(alice.token, body)).status, 400, JSON.stringify(body));
    }
    const malformed = await c.mf.dispatchFetch(ORIGIN + "/api/language", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + alice.token,
        "Content-Type": "application/json",
        ...WRITE,
      },
      body: "{bad",
    });
    assert.equal(malformed.status, 400);
    assert.equal((await get(alice.token)).json.language, "");
  });

  await t.test("persists updates and isolates accounts", async () => {
    assert.deepEqual((await post(alice.token, { language: "en" })).json, { language: "en" });
    assert.deepEqual((await get(alice.token)).json, { language: "en" });
    assert.deepEqual((await post(bob.token, { language: "hu" })).json, { language: "hu" });
    assert.deepEqual((await get(alice.token)).json, { language: "en" });
    assert.deepEqual((await get(bob.token)).json, { language: "hu" });
    assert.deepEqual((await post(alice.token, { language: "hu" })).json, { language: "hu" });
    assert.deepEqual((await get(alice.token)).json, { language: "hu" });
    const row = await c.d1
      .prepare("SELECT email, language FROM language_preferences WHERE email = ?")
      .bind(alice.email)
      .first();
    assert.deepEqual({ ...row }, { email: alice.email, language: "hu" });
    assert.equal((await get(alice.token, { "X-OpenHealth-Person": "person-bob" })).status, 403);
    assert.equal((await get(alice.token, { "X-OpenHealth-Person": "person-alice" })).status, 200);
  });

  await t.test("stops serving revoked members and keeps other users", async () => {
    await c.d1.prepare("DELETE FROM memberships WHERE email = ?").bind(alice.email).run();
    assert.equal((await get(alice.token)).status, 403);
    assert.equal((await post(alice.token, { language: "en" })).status, 403);
    assert.deepEqual((await get(bob.token)).json, { language: "hu" });
  });

  await t.test("pre-migration registries keep serving English without claiming to save", async () => {
    await c.d1.prepare("DROP TABLE language_preferences").run();
    assert.deepEqual((await get(bob.token)).json, { language: "en" });
    assert.equal((await post(bob.token, { language: "hu" })).status, 500);
  });
});

test("local first-party demo saves language with session, origin and write header", async (t) => {
  const email = "demo@example.test";
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  const { origin, inbox } = c;
  await c.d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
  const send = (path, init = {}) => c.mf.dispatchFetch(origin + path, { redirect: "manual", ...init });
  const authHeaders = {
    Origin: origin,
    "X-OpenHealth": "auth",
    "Content-Type": "application/json",
  };
  const start = await send("/auth/email", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ email }),
  });
  assert.equal(start.status, 202);
  const challenge = start.headers.get("set-cookie").split(";")[0];
  const code = inbox.at(-1).text.match(/\b\d{6}\b/)[0];
  const verified = await send("/auth/verify", {
    method: "POST",
    headers: { ...authHeaders, Cookie: challenge },
    body: JSON.stringify({ email, code }),
  });
  assert.equal(verified.status, 200);
  const session = verified.headers.get("set-cookie").split(";")[0];
  const browser = { Cookie: session };
  const register = await send("/api/register", {
    method: "POST",
    headers: { ...browser, Origin: origin, "X-OpenHealth": "register" },
  });
  assert.equal(register.status, 200);

  const get = () => send("/api/language", { headers: browser });
  assert.equal((await send("/api/language")).status, 401);
  assert.deepEqual(await (await get()).json(), { language: "" });
  const write = (body, headers = {}) =>
    send("/api/language", {
      method: "POST",
      headers: {
        ...browser,
        Origin: origin,
        "X-OpenHealth": "write",
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  assert.equal((await write({ language: "en" }, { Origin: "https://evil.example" })).status, 403);
  assert.equal((await write({ language: "en" }, { "X-OpenHealth": "read" })).status, 403);
  const saved = await write({ language: "en" });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { language: "en" });
  assert.deepEqual(await (await get()).json(), { language: "en" });

  assert.equal((await write({ language: "hu" })).status, 200);
  await c.d1.prepare("DELETE FROM auth_challenges WHERE email = ?").bind(email).run();
  const next = await send("/auth/email", {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ email }),
  });
  assert.equal(next.status, 202);
  assert.match(inbox.at(-1).subject, /ellenőrző kód/);
  assert.match(inbox.at(-1).text, /\b\d{6}\b.*10 percig érvényes/);
});
