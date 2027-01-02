import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { createCloud } from "./harness.mjs";
import { digest } from "../src/identity.js";

const DAY = 86_400_000;
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
const SESSION_COOKIE = "__Host-oh-session";
const CHALLENGE_COOKIE = "__Host-oh-challenge";
const token = () => randomBytes(32).toString("base64url");

function setCookie(response, name = SESSION_COOKIE) {
  const header = response.headers.get("set-cookie");
  assert.ok(header, "expected Set-Cookie");
  const [pair, ...attributes] = header.split(";").map((part) => part.trim());
  assert.equal(pair.split("=")[0], name, header);
  return { header, pair, attributes };
}

function assertLongSessionCookie(response) {
  const { header, pair, attributes } = setCookie(response);
  assert.match(pair, /^__Host-oh-session=[A-Za-z0-9_-]{43}$/, header);
  for (const expected of [
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${COOKIE_MAX_AGE}`,
  ]) {
    assert.ok(attributes.includes(expected), `missing ${expected} in ${header}`);
  }
  assert.ok(!attributes.some((attribute) => /^Domain=/i.test(attribute)), header);
  return pair;
}

function assertClearedSessionCookie(response) {
  const { header, pair, attributes } = setCookie(response);
  assert.equal(pair, "__Host-oh-session=", header);
  for (const expected of ["Path=/", "HttpOnly", "Secure", "SameSite=Lax", "Max-Age=0"]) {
    assert.ok(attributes.includes(expected), `missing ${expected} in ${header}`);
  }
}

async function withCloud(t) {
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  return c;
}

function routes(c) {
  const { origin } = c;
  const send = (path, init = {}) =>
    c.mf.dispatchFetch(origin + path, { redirect: "manual", ...init });
  const auth = (path, body, session = "", headers = {}) =>
    send("/auth/" + path, {
      method: "POST",
      headers: {
        Cookie: session,
        Origin: origin,
        "X-OpenHealth": "auth",
        "Content-Type": "application/json",
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const account = (session) =>
    c.mf.dispatchFetch(origin + "/api/account", {
      headers: session ? { Cookie: session } : {},
    });
  const view = (session) =>
    send("/api/view", {
      method: "POST",
      headers: {
        Cookie: session,
        Origin: origin,
        "X-OpenHealth": "read",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ view: "settings" }),
    });
  const logout = (session) =>
    send("/auth/logout", {
      method: "POST",
      headers: { Cookie: session, Origin: origin, "X-OpenHealth": "auth" },
    });
  return { send, auth, account, view, logout };
}

async function invite(c, email) {
  await c.d1.prepare("INSERT OR IGNORE INTO auth_invites(email) VALUES (?)").bind(email).run();
}

async function seedAndInvite(c, email, suffix = email) {
  await c.seed({
    email,
    tenantId: "tenant-" + suffix,
    personId: "person-" + suffix,
    role: "owner",
  });
  await invite(c, email);
}

async function login(c, email) {
  const { auth } = routes(c);
  const started = await auth("email", { email });
  assert.equal(started.status, 202);
  const challenge = setCookie(started, CHALLENGE_COOKIE).pair;
  const code = c.inbox.at(-1).text.match(/\b\d{6}\b/)[0];
  const verified = await auth("verify", { email, code }, challenge);
  assert.equal(verified.status, 200);
  const pair = assertLongSessionCookie(verified);
  return { pair, token: pair.slice(SESSION_COOKIE.length + 1) };
}

async function sessionRow(c, sessionToken) {
  return c.d1
    .prepare(
      "SELECT email, expires_at, created_at FROM auth_sessions WHERE token_digest = ?",
    )
    .bind(await digest(c.origin + "\0" + sessionToken))
    .first();
}

async function insertSession(c, email, expiresAt, { createdAt = Date.now() - DAY, value = token() } = {}) {
  await c.d1
    .prepare(
      "INSERT INTO auth_sessions (token_digest, email, expires_at, created_at) VALUES (?, ?, ?, ?)",
    )
    .bind(await digest(c.origin + "\0" + value), email, expiresAt, createdAt)
    .run();
  return value;
}

test("cloud browser sessions: indefinite server sessions and 400-day cookie renewal", async (t) => {
  const c = await withCloud(t);
  const { account, view } = routes(c);

  await t.test("new login rows are non-expiring and survive days and years of inactivity", async () => {
    const email = "lifetime-session@example.test";
    await seedAndInvite(c, email, "lifetime-session");
    const { pair, token: sessionToken } = await login(c, email);

    const created = await sessionRow(c, sessionToken);
    assert.ok(created);
    assert.equal(created.email, email);
    assert.equal(created.expires_at, -1);

    const first = await account(pair);
    assert.equal(first.status, 200);
    assert.equal((await first.json()).email, email);
    const renewed = assertLongSessionCookie(first);
    const afterRenewal = await sessionRow(c, renewed.slice(SESSION_COOKIE.length + 1));
    assert.ok(afterRenewal);
    assert.equal(afterRenewal.expires_at, -1);

    await c.d1
      .prepare("UPDATE auth_sessions SET created_at = ? WHERE token_digest = ?")
      .bind(Date.now() - 2 * DAY, await digest(c.origin + "\0" + sessionToken))
      .run();
    const afterDays = await account(renewed);
    assert.equal(afterDays.status, 200);
    assert.equal((await afterDays.json()).email, email);
    const afterDaysCookie = assertLongSessionCookie(afterDays);

    await c.d1
      .prepare("UPDATE auth_sessions SET created_at = ? WHERE token_digest = ?")
      .bind(Date.now() - 5 * 365 * DAY, await digest(c.origin + "\0" + sessionToken))
      .run();
    const afterYears = await account(afterDaysCookie);
    assert.equal(afterYears.status, 200);
    assert.equal((await afterYears.json()).email, email);
    const afterYearsCookie = assertLongSessionCookie(afterYears);
    const row = await sessionRow(c, afterYearsCookie.slice(SESSION_COOKIE.length + 1));
    assert.ok(row);
    assert.equal(row.expires_at, -1);
    assert.equal((await view(afterYearsCookie)).status, 200);
  });

  await t.test("expired and legacy finite sessions are not renewed or extended", async () => {
    const email = "legacy-session@example.test";
    await seedAndInvite(c, email, "legacy-session");

    const expiredToken = await insertSession(c, email, Date.now() - 1);
    const expiredCookie = `__Host-oh-session=${expiredToken}`;
    const expiredResponse = await account(expiredCookie);
    assert.equal(expiredResponse.status, 200);
    assert.equal((await expiredResponse.json()).status, "signed_out");
    assert.equal(expiredResponse.headers.get("set-cookie"), null);
    assert.equal((await view(expiredCookie)).status, 401);

    const cap = Date.now() + 60_000;
    const legacyToken = await insertSession(c, email, cap, { createdAt: Date.now() - 23 * 60 * 60 * 1000 });
    const legacyCookie = `__Host-oh-session=${legacyToken}`;
    const legacyResponse = await account(legacyCookie);
    assert.equal(legacyResponse.status, 200);
    const legacyBody = await legacyResponse.json();
    assert.equal(legacyBody.email, email);
    assert.equal(legacyBody.status, "active");
    assert.equal(legacyResponse.headers.get("set-cookie"), null);
    assert.equal((await sessionRow(c, legacyToken)).expires_at, cap);

    const invalidCookie = `__Host-oh-session=${token()}`;
    const invalidResponse = await account(invalidCookie);
    assert.equal(invalidResponse.status, 200);
    assert.equal((await invalidResponse.json()).status, "signed_out");
    assert.equal(invalidResponse.headers.get("set-cookie"), null);

    await c.d1
      .prepare("UPDATE auth_sessions SET expires_at = ? WHERE token_digest = ?")
      .bind(Date.now() - 1, await digest(c.origin + "\0" + legacyToken))
      .run();
    const expiredLegacy = await account(legacyCookie);
    assert.equal(expiredLegacy.status, 200);
    assert.equal((await expiredLegacy.json()).status, "signed_out");
    assert.equal(expiredLegacy.headers.get("set-cookie"), null);
  });

  await t.test("auth email cleanup removes expired finite rows but keeps indefinite sessions", async () => {
    const email = "cleanup-session@example.test";
    await seedAndInvite(c, email, "cleanup-session");
    const { token: permanent } = await login(c, email);
    const expired = await insertSession(c, email, Date.now() - 1);
    const futureCap = Date.now() + DAY;
    const finite = await insertSession(c, email, futureCap);

    const mailEmail = "cleanup-mail@example.test";
    await invite(c, mailEmail);
    const { auth } = routes(c);
    const sent = await auth("email", { email: mailEmail });
    assert.equal(sent.status, 202);

    assert.ok(await sessionRow(c, permanent), "indefinite session must survive cleanup");
    assert.ok(!(await sessionRow(c, expired)), "expired session must be pruned");
    assert.equal((await sessionRow(c, finite)).expires_at, futureCap);

    const response = await account(`__Host-oh-session=${permanent}`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).email, email);
  });

  await t.test("logout clears the cookie and permanently invalidates token replay", async () => {
    const email = "logout-session@example.test";
    await seedAndInvite(c, email, "logout-session");
    const { pair, token: sessionToken } = await login(c, email);
    assert.equal((await account(pair)).status, 200);

    const out = await routes(c).logout(pair);
    assert.equal(out.status, 204);
    assertClearedSessionCookie(out);
    assert.ok(!(await sessionRow(c, sessionToken)));

    const replay = await account(pair);
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).status, "signed_out");
    assert.equal(replay.headers.get("set-cookie"), null);
    assert.equal((await view(pair)).status, 401);
  });

  await t.test("invite withdrawal revokes sessions permanently and membership removal blocks data", async () => {
    const withdrawnEmail = "withdrawn-session@example.test";
    await seedAndInvite(c, withdrawnEmail, "withdrawn-session");
    const withdrawn = await login(c, withdrawnEmail);
    assert.equal((await account(withdrawn.pair)).status, 200);

    await c.d1.prepare("DELETE FROM auth_invites WHERE email = ?").bind(withdrawnEmail).run();
    assert.ok(!(await sessionRow(c, withdrawn.token)));
    const revokedAccount = await account(withdrawn.pair);
    assert.equal(revokedAccount.status, 200);
    assert.equal((await revokedAccount.json()).status, "signed_out");
    assert.equal(revokedAccount.headers.get("set-cookie"), null);
    assert.equal((await view(withdrawn.pair)).status, 401);

    await invite(c, withdrawnEmail);
    const stillRevoked = await account(withdrawn.pair);
    assert.equal(stillRevoked.status, 200);
    assert.equal((await stillRevoked.json()).status, "signed_out");
    assert.equal((await view(withdrawn.pair)).status, 401);

    const memberEmail = "removed-membership@example.test";
    await seedAndInvite(c, memberEmail, "removed-membership");
    const member = await login(c, memberEmail);
    assert.equal((await view(member.pair)).status, 200);

    await c.d1.prepare("DELETE FROM memberships WHERE email = ?").bind(memberEmail).run();
    const blocked = await view(member.pair);
    assert.equal(blocked.status, 403);
    assert.ok(await sessionRow(c, member.token), "session row remains independent of membership");
    const status = await account(member.pair);
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, "revoked");

    await c.seed({
      email: memberEmail,
      tenantId: "tenant-removed-membership",
      personId: "person-removed-membership",
      role: "member",
    });
    assert.equal((await view(member.pair)).status, 200);
  });
});
