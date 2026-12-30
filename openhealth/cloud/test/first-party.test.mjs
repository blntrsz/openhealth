import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { createCloud } from "./harness.mjs";
import { checkOAuth } from "../scripts/check-oauth.mjs";

const email = "owner@example.test";
const redirect = "http://127.0.0.1:19876/callback";
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");

function cookie(r) {
  const value = r.headers.get("set-cookie");
  assert.match(value, /HttpOnly/i);
  assert.match(value, /Secure/i);
  assert.match(value, /SameSite=Lax/i);
  return value.split(";")[0];
}

test("OpenHealth sign-in and MCP authorization", async (t) => {
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  const { d1, origin, inbox } = c;
  const resource = origin + "/mcp";
  const send = (path, init = {}) => c.mf.dispatchFetch(origin + path, { redirect: "manual", ...init });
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
      body: JSON.stringify(body),
    });
  const account = async (session) => (await send("/api/account", { headers: { Cookie: session } })).json();
  const post = (path, params, headers = {}) =>
    send(path, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
      body: new URLSearchParams(params).toString(),
    });
  const request = {
    client_id: "opencode",
    redirect_uri: redirect,
    resource,
    response_type: "code",
    state: "state-from-client",
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: "mcp",
  };
  const authorize = (params = {}) => "/oauth/authorize?" + new URLSearchParams({ ...request, ...params });
  const exchange = (code, extra = {}) =>
    post("/oauth/token", {
      grant_type: "authorization_code",
      client_id: "opencode",
      resource,
      code,
      redirect_uri: redirect,
      code_verifier: verifier,
      ...extra,
    });
  const refresh = (refresh_token) =>
    post("/oauth/token", { client_id: "opencode", resource, grant_type: "refresh_token", refresh_token });
  const mcp = (token) =>
    send("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
  const start = async (address) => {
    const response = await auth("email", { email: address });
    assert.equal(response.status, 202, await response.text());
    return cookie(response);
  };
  const pin = () => inbox.at(-1).text.match(/\b\d{6}\b/)[0];
  const verify = (session, code, address = email) => auth("verify", { email: address, code }, session);
  await d1.prepare("INSERT INTO auth_invites VALUES (?)").bind(email).run();

  assert.equal((await account("")).status, "signed_out");
  for (const path of ["/", "/app.css", "/app.js", "/labels.js"]) {
    const shell = await send(path);
    assert.equal(shell.status, 200, path);
    assert.equal(shell.headers.get("Cache-Control"), "private, no-store", path);
  }
  assert.equal((await send("/labels.js", { method: "POST" })).status, 401);
  assert.equal((await auth("email", { email }, "", { Origin: "https://other.example" })).status, 403);
  const unknown = await start("unknown@example.test");
  assert.equal(inbox.length, 0);
  assert.equal((await verify(unknown, "100000", "unknown@example.test")).status, 400);
  const first = await start(email);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].to, email);
  const code = pin();
  assert.equal((await verify("", code)).status, 400);
  assert.equal((await verify(unknown, code)).status, 400);
  assert.equal((await auth("email", { email })).status, 202);
  assert.equal(inbox.length, 1);
  const sessions = await Promise.all([verify(first, code), verify(first, code)]);
  assert.deepEqual(sessions.map((r) => r.status).sort(), [200, 400]);
  const session = cookie(sessions.find((r) => r.status === 200));
  assert.equal((await account(session)).status, "invited");
  assert.equal((await send("/api/register", { method: "POST", headers: { Cookie: session } })).status, 403);
  const register = await send("/api/register", {
    method: "POST",
    headers: { Cookie: session, Origin: origin, "X-OpenHealth": "register" },
  });
  assert.equal(register.status, 200, await register.text());
  assert.equal((await account(session)).status, "active");
  const browser = { Cookie: session };
  const view = await send("/api/view", {
    method: "POST",
    headers: { ...browser, Origin: origin, "X-OpenHealth": "read", "Content-Type": "application/json" },
    body: JSON.stringify({ view: "settings" }),
  });
  assert.equal(view.status, 200);
  assert.equal((await send("/mcp", { headers: browser })).status, 401);
  assert.equal((await mcp(c.auth.sign(email))).status, 401);
  assert.equal(
    (
      await (
        await send("/api/account", { headers: { "Cf-Access-Jwt-Assertion": c.auth.sign(email) } })
      ).json()
    ).status,
    "signed_out",
  );
  const discovery = await checkOAuth(resource, {
    expectedIssuer: origin,
    fetch: (url, init) => c.mf.dispatchFetch(url, init),
  });
  assert.equal(discovery.issuer, origin);
  assert.equal((await send(authorize())).status, 303);
  for (const bad of [
    { client_id: "other" },
    { redirect_uri: redirect + "/other" },
    { resource: origin + "/other" },
    { code_challenge_method: "plain" },
    { code_challenge: "" },
    { scope: "admin" },
    { state: "" },
  ]) {
    const res = await send(authorize(bad), { headers: browser });
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("location"), null);
  }
  assert.equal((await send(authorize() + "&client_id=opencode")).status, 400);
  async function consentPage() {
    const page = await send(authorize(), { headers: browser });
    assert.equal(page.status, 200);
    const html = await page.text();
    const fields = Object.create(null);
    for (const input of html.match(/<input\b[^>]*>/g) ?? []) {
      if (!/type="hidden"/.test(input)) continue;
      const name = input.match(/name="([^"]+)"/)?.[1];
      const value = input.match(/value="([^"]*)"/)?.[1];
      if (name !== undefined && value !== undefined) fields[name] = value;
    }
    assert.ok(fields.proof, html);
    const pageCookie = cookie(page);
    return { html, fields, pageCookie, nonce: pageCookie.split("=")[1] };
  }
  async function consent(decision = "allow") {
    const { fields, pageCookie } = await consentPage();
    const headers = { Cookie: session + "; " + pageCookie, Origin: origin };
    const result = await post(authorize(), { ...fields, decision }, headers);
    assert.equal(result.status, 303, await result.text());
    const location = new URL(result.headers.get("location"));
    assert.equal(location.origin + location.pathname, redirect);
    assert.equal(location.searchParams.get("state"), request.state);
    return location.searchParams;
  }
  assert.equal((await post(authorize(), { decision: "allow" }, browser)).status, 403);
  assert.equal((await post(authorize(), { decision: "allow" }, { ...browser, Origin: origin })).status, 403);
  assert.equal((await consent("deny")).get("error"), "access_denied");
  {
    const { fields, pageCookie, nonce } = await consentPage();
    const familyCount = await d1.prepare("SELECT count(*) AS n FROM oauth_families").first();
    const legacyProof = createHash("sha256")
      .update(JSON.stringify([nonce, email, origin + authorize()]))
      .digest("base64url");
    const stale = await post(
      authorize(),
      { ...fields, proof: legacyProof, decision: "allow" },
      { Cookie: session + "; " + pageCookie, Origin: origin },
    );
    assert.equal(stale.status, 303, await stale.text());
    const location = new URL(stale.headers.get("location"), origin);
    assert.equal(location.pathname + location.search, authorize());
    assert.equal(location.searchParams.get("code"), null);
    assert.equal((await d1.prepare("SELECT count(*) AS n FROM oauth_families").first()).n, familyCount.n);
  }
  const grant = (await consent()).get("code");
  for (const bad of [
    { code_verifier: "z".repeat(43) },
    { resource: origin },
    { client_id: "other" },
    { redirect_uri: redirect + "/" },
  ]) {
    assert.equal((await exchange(grant, bad)).status, 400);
  }
  const tokens = await (await exchange(grant)).json();
  assert.equal(tokens.token_type, "Bearer");
  assert.equal(tokens.expires_in, 900);
  const tools = await mcp(tokens.access_token);
  assert.equal(tools.status, 200);
  assert.equal((await tools.json()).result.tools.length, 44);
  const preference = await send("/api/language", {
    method: "POST",
    headers: { ...browser, Origin: origin, "X-OpenHealth": "write", "Content-Type": "application/json" },
    body: JSON.stringify({ language: "hu" }),
  });
  assert.equal(preference.status, 200);
  const localized = await (await mcp(tokens.access_token)).json();
  assert.match(localized.result.tools.find((tool) => tool.name === "weight.log").description, /testsúly/i);
  const hungarianConsent = await send(authorize(), { headers: browser });
  assert.match(await hungarianConsent.text(), /Hozzáférés engedélyezése/);
  assert.equal((await mcp(tokens.refresh_token)).status, 401);
  const next = await (await refresh(tokens.refresh_token)).json();
  assert.notEqual(next.refresh_token, tokens.refresh_token);
  assert.equal((await mcp(next.access_token)).status, 200);
  assert.equal((await refresh(tokens.refresh_token)).status, 400);
  assert.equal((await mcp(next.access_token)).status, 401);
  assert.equal((await refresh(next.refresh_token)).status, 400);
  const grant2 = (await consent()).get("code");
  const pair = await Promise.all([exchange(grant2), exchange(grant2)]);
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await mcp((await pair.find((r) => r.status === 200).json()).access_token)).status, 401);
  const final = await (await exchange((await consent()).get("code"))).json();
  assert.equal(
    (await post("/oauth/revoke", { token: final.refresh_token, client_id: "opencode" })).status,
    200,
  );
  assert.equal((await mcp(final.access_token)).status, 401);
  const fresh = async () => (await exchange((await consent()).get("code"))).json();
  const raced = await fresh();
  const responses = await Promise.all([refresh(raced.refresh_token), refresh(raced.refresh_token)]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
  const winner = await responses.find((r) => r.status === 200).json();
  assert.equal((await mcp(winner.access_token)).status, 401);

  const expired = await fresh();
  await d1.prepare("UPDATE oauth_credentials SET expires_at=0 WHERE kind='access'").run();
  assert.equal((await mcp(expired.access_token)).status, 401);
  assert.equal(
    (await post("/oauth/revoke", { token: expired.access_token, client_id: "opencode" })).status,
    200,
  );
  assert.equal((await refresh(expired.refresh_token)).status, 400);

  const changed = await fresh();
  await d1.prepare("UPDATE memberships SET role='member' WHERE email=?").bind(email).run();
  assert.equal((await mcp(changed.access_token)).status, 401);
  const family = await fresh();
  await d1.prepare("UPDATE oauth_families SET expires_at=0").run();
  assert.equal((await refresh(family.refresh_token)).status, 400);
  assert.equal((await mcp(family.access_token)).status, 401);
  const withdrawn = await fresh();
  await d1.prepare("DELETE FROM auth_invites WHERE email=?").bind(email).run();
  await d1.prepare("INSERT INTO auth_invites VALUES (?)").bind(email).run();
  assert.equal((await account(session)).status, "signed_out");
  assert.equal((await mcp(withdrawn.access_token)).status, 401);
  assert.equal((await refresh(withdrawn.refresh_token)).status, 400);
});

test("email proof expires, caps attempts and never survives invitation withdrawal", async (t) => {
  const c = await createCloud({ owned: true });
  t.after(() => c.dispose());
  const { d1, origin, inbox } = c;
  const send = (path, body, session = "", headers = {}) =>
    c.mf.dispatchFetch(origin + path, {
      method: "POST",
      headers: {
        Cookie: session,
        Origin: origin,
        "X-OpenHealth": "auth",
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const start = async (address) => {
    await d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(address).run();
    const res = await send("/auth/email", { email: address });
    const challenge = cookie(res);
    const pin = inbox.at(-1).text.match(/\b\d{6}\b/)[0];
    return (code = pin) => send("/auth/verify", { email: address, code }, challenge);
  };
  assert.equal((await send("/auth/email", { email }, "", { "X-OpenHealth": "other" })).status, 403);
  assert.equal((await send("/auth/email", { email: "a".repeat(5000) })).status, 413);
  const check = await start(email);
  const attempts = await Promise.all(Array.from({ length: 8 }, () => check("000000")));
  assert.ok(attempts.every((r) => r.status === 400));
  assert.equal(
    (await d1.prepare("SELECT attempts FROM auth_challenges WHERE email=?").bind(email).first()).attempts,
    5,
  );
  assert.equal((await check()).status, 400);
  const expired = await start("expired@example.test");
  await d1.prepare("UPDATE auth_challenges SET expires_at=0").run();
  assert.equal((await expired()).status, 400);
  const removed = await start("removed@example.test");
  await d1.prepare("DELETE FROM auth_invites WHERE email=?").bind("removed@example.test").run();
  assert.equal((await removed()).status, 400);
  const session = cookie(await (await start("session@example.test"))());
  const account = async () =>
    (await c.mf.dispatchFetch(origin + "/api/account", { headers: { Cookie: session } })).json();
  assert.equal((await account()).status, "invited");
  await d1.prepare("UPDATE auth_sessions SET expires_at=0").run();
  assert.equal((await account()).status, "signed_out");
  const loggedIn = cookie(await (await start("logout@example.test"))());
  assert.equal((await send("/auth/logout", undefined, loggedIn)).status, 204);
  assert.equal(
    (await (await c.mf.dispatchFetch(origin + "/api/account", { headers: { Cookie: loggedIn } })).json())
      .status,
    "signed_out",
  );
  const wrongOrigin = await c.mf.dispatchFetch("https://other.example.test/api/account", {
    headers: { Cookie: session },
  });
  assert.equal(wrongOrigin.status, 503);
});
