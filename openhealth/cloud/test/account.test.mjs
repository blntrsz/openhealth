import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const ORIGIN = "http://localhost";
const REGISTER_HEADERS = { Origin: ORIGIN, "X-OpenHealth": "register" };

function assertAccount(response, email, status) {
  assert.equal(response.status, 200, response.text);
  assert.deepEqual(response.json, { email, status });
  assert.deepEqual(Object.keys(response.json).sort(), ["email", "status"]);
}

async function register(c, token, headers = {}) {
  return c.request("/api/register", {
    method: "POST",
    headers: { ...REGISTER_HEADERS, "Cf-Access-Jwt-Assertion": token, ...headers },
  });
}

function account(c, token) {
  return c.request("/api/account", { headers: { "Cf-Access-Jwt-Assertion": token } });
}

async function counts(d1) {
  return d1.prepare(`SELECT
    (SELECT COUNT(*) FROM tenants) AS tenants,
    (SELECT COUNT(*) FROM persons) AS persons,
    (SELECT COUNT(*) FROM memberships) AS memberships,
    (SELECT COUNT(*) FROM registrations) AS registrations`).first();
}

test("cloud accounts: invite-only registration, isolation, revocation and returning owner", async (t) => {
  const c = await createCloud();
  const d1 = await c.mf.getD1Database("REGISTRY", "openhealth");
  try {
    await t.test("requires a signed Access assertion and serves static assets before registration", async () => {
      const email = "invited@example.test";
      const token = c.auth.sign(email);

      assert.equal((await c.request("/api/account")).status, 401);
      assert.equal((await c.request("/api/account", { token })).status, 401);
      assert.equal((await c.request("/api/account", { token: "not-a-jwt" })).status, 401);
      assert.equal((await c.request("/api/account", { headers: { "Cf-Access-Jwt-Assertion": "bad" } })).status, 401);
      for (const bad of [
        c.auth.sign(email, { aud: "wrong" }),
        c.auth.sign(email, { iss: "https://wrong.cloudflareaccess.com" }),
        c.auth.sign(email, { exp: Math.floor(Date.now() / 1000) - 10 }),
      ]) {
        assert.equal((await c.request("/api/account", { token: bad })).status, 401);
      }
      assert.equal((await c.request("/api/register", { method: "POST", headers: REGISTER_HEADERS })).status, 401);
      assert.equal((await c.request("/api/register", { method: "POST", token: "bad", headers: REGISTER_HEADERS })).status, 401);

      assert.equal((await c.request("/health")).status, 200);
      const initial = await c.request("/api/account", { headers: { "Cf-Access-Jwt-Assertion": token } });
      assertAccount(initial, email, "invited");

      for (const path of ["/", "/app.js", "/app.css", "/labels.js"]) {
        const asset = await c.request(path, { token });
        assert.equal(asset.status, 200, path + ": " + asset.text);
        assert.ok(asset.text.length > 0, path);
        assert.equal((await c.request(path)).status, 401, path);
      }

      const view = await c.request("/api/view", { method: "POST", token, body: { view: "weight" } });
      assert.equal(view.status, 403, view.text);
      const mcp = await c.mcp(token, { jsonrpc: "2.0", id: 1, method: "ping" });
      assert.equal(mcp.status, 403, mcp.text);
    });

    await t.test("registration requires exact origin, register header, empty body and no person header", async () => {
      const email = "guarded@example.test";
      const token = c.auth.sign(email);

      for (const headers of [
        { "X-OpenHealth": "register" },
        { Origin: "https://evil.example", "X-OpenHealth": "register" },
        { Origin: "http://localhost:3000", "X-OpenHealth": "register" },
        { Origin: "http://127.0.0.1", "X-OpenHealth": "register" },
        { Origin: "https://localhost", "X-OpenHealth": "register" },
        { Origin: "http://localhost.evil.example", "X-OpenHealth": "register" },
        { Origin: "http://localhost/", "X-OpenHealth": "register" },
        { Origin: "null", "X-OpenHealth": "register" },
      ]) {
        const response = await c.request("/api/register", {
          method: "POST",
          headers: { ...headers, "Cf-Access-Jwt-Assertion": token },
        });
        assert.equal(response.status, 403, JSON.stringify(headers));
      }

      for (const headers of [
        { Origin: ORIGIN },
        { Origin: ORIGIN, "X-OpenHealth": "REGISTER" },
        { Origin: ORIGIN, "X-OpenHealth": "registration" },
      ]) {
        const response = await c.request("/api/register", { method: "POST", headers: { ...headers, "Cf-Access-Jwt-Assertion": token } });
        assert.equal(response.status, 403, JSON.stringify(headers));
      }

      const body = await c.request("/api/register", {
        method: "POST",
        headers: { ...REGISTER_HEADERS, "Cf-Access-Jwt-Assertion": token },
        body: { email: "victim@example.test" },
      });
      assert.equal(body.status, 400, body.text);

      const rawBody = await c.mf.dispatchFetch(ORIGIN + "/api/register", {
        method: "POST",
        headers: { ...REGISTER_HEADERS, "Cf-Access-Jwt-Assertion": token },
        body: "{}",
      });
      assert.equal(rawBody.status, 400);

      const person = await register(c, token, { "X-OpenHealth-Person": "victim" });
      assert.equal(person.status, 400, person.text);

      assertAccount(await account(c, token), email, "invited");
      assertAccount(await account(c, c.auth.sign("victim@example.test")), "victim@example.test", "invited");

      const created = await c.request("/api/register", {
        method: "POST",
        headers: { ...REGISTER_HEADERS, "Cf-Access-Jwt-Assertion": token },
      });
      assertAccount(created, email, "active");
      assertAccount(await account(c, token), email, "active");
      assertAccount(await register(c, token), email, "active");
    });

    await t.test("concurrent registration creates one active account and replays cleanly", async () => {
      const email = "race@example.test";
      const token = c.auth.sign(email);
      const before = await counts(d1);
      const responses = await Promise.all(
        Array.from({ length: 12 }, () => register(c, token)),
      );
      for (const response of responses) assertAccount(response, email, "active");

      const after = await counts(d1);
      for (const key of Object.keys(before)) assert.equal(after[key], before[key] + 1, key);

      const logged = await c.mcpCall(token, "weight.log", { kg: 72.5 });
      assert.equal(logged.isError, undefined, JSON.stringify(logged));
      assertAccount(await register(c, token), email, "active");
      const list = await c.mcpCall(token, "weight.list");
      assert.equal(list.structuredContent.items.length, 1);
      assert.equal(list.structuredContent.items[0].kg, 72.5);
    });

    await t.test("registered users get isolated tenants and responses expose no client ids", async () => {
      const aliceEmail = "alice@example.test";
      const bobEmail = "bob@example.test";
      const aliceToken = c.auth.sign(aliceEmail);
      const bobToken = c.auth.sign(bobEmail);
      assertAccount(await register(c, aliceToken), aliceEmail, "active");
      assertAccount(await register(c, bobToken), bobEmail, "active");

      const aliceWeight = await c.mcpCall(aliceToken, "weight.log", { kg: 70.5 });
      const bobWeight = await c.mcpCall(bobToken, "weight.log", { kg: 80 });
      assert.equal(aliceWeight.isError, undefined, JSON.stringify(aliceWeight));
      assert.equal(bobWeight.isError, undefined, JSON.stringify(bobWeight));
      assert.equal(aliceWeight.structuredContent.id, 1);
      assert.equal(bobWeight.structuredContent.id, 1);

      const aliceList = await c.mcpCall(aliceToken, "weight.list");
      const bobList = await c.mcpCall(bobToken, "weight.list");
      assert.deepEqual(aliceList.structuredContent.items.map((item) => item.kg), [70.5]);
      assert.deepEqual(bobList.structuredContent.items.map((item) => item.kg), [80]);

      const aliceView = await c.request("/api/view", {
        method: "POST",
        token: aliceToken,
        body: { view: "weight" },
      });
      assert.equal(aliceView.status, 200, aliceView.text);
      assert.deepEqual(aliceView.json.items.map((item) => item.kg), [70.5]);
      const bobView = await c.request("/api/view", {
        method: "POST",
        token: bobToken,
        body: { view: "weight" },
      });
      assert.equal(bobView.status, 200, bobView.text);
      assert.deepEqual(bobView.json.items.map((item) => item.kg), [80]);

      const selected = await c.request("/api/view", {
        method: "POST",
        token: aliceToken,
        headers: { "X-OpenHealth-Person": "not-alice" },
        body: { view: "weight" },
      });
      assert.equal(selected.status, 403, selected.text);
      const selectedMcp = await c.request("/mcp", {
        method: "POST",
        token: aliceToken,
        headers: { "X-OpenHealth-Person": "not-alice" },
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      assert.equal(selectedMcp.status, 403, selectedMcp.text);
    });

    await t.test("revocation blocks registration and data routes without affecting other tenants", async () => {
      const revokedEmail = "revoked@example.test";
      const activeEmail = "still-active@example.test";
      const revokedToken = c.auth.sign(revokedEmail);
      const activeToken = c.auth.sign(activeEmail);
      assertAccount(await register(c, revokedToken), revokedEmail, "active");
      assertAccount(await register(c, activeToken), activeEmail, "active");

      const revokedWeight = await c.mcpCall(revokedToken, "weight.log", { kg: 65 });
      const activeWeight = await c.mcpCall(activeToken, "weight.log", { kg: 82 });
      assert.equal(revokedWeight.isError, undefined, JSON.stringify(revokedWeight));
      assert.equal(activeWeight.isError, undefined, JSON.stringify(activeWeight));

      await d1.prepare("DELETE FROM memberships WHERE email = ?").bind(revokedEmail).run();

      assertAccount(await account(c, revokedToken), revokedEmail, "revoked");
      assert.equal((await register(c, revokedToken)).status, 403);
      assertAccount(await account(c, revokedToken), revokedEmail, "revoked");
      const view = await c.request("/api/view", {
        method: "POST",
        token: revokedToken,
        body: { view: "weight" },
      });
      assert.equal(view.status, 403, view.text);
      const mcp = await c.mcp(revokedToken, { jsonrpc: "2.0", id: 1, method: "ping" });
      assert.equal(mcp.status, 403, mcp.text);

      assertAccount(await account(c, activeToken), activeEmail, "active");
      const list = await c.mcpCall(activeToken, "weight.list");
      assert.deepEqual(list.structuredContent.items.map((item) => item.kg), [82]);
    });

    await t.test("returning seeded owner stays active and keeps membership and data", async () => {
      const email = "owner@example.test";
      const tenantId = "tenant-returning-owner";
      const personId = "person-returning-owner";
      await c.seed({ email, tenantId, personId, role: "owner" });
      const token = c.auth.sign(email);

      assertAccount(await account(c, token), email, "active");
      const logged = await c.mcpCall(token, "weight.log", { kg: 61.5 });
      assert.equal(logged.isError, undefined, JSON.stringify(logged));

      assertAccount(await register(c, token), email, "active");
      assertAccount(await account(c, token), email, "active");

      const list = await c.mcpCall(token, "weight.list");
      assert.deepEqual(list.structuredContent.items.map((item) => item.kg), [61.5]);
      const selected = await c.request("/api/view", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": personId },
        body: { view: "weight" },
      });
      assert.equal(selected.status, 200, selected.text);
      assert.deepEqual(selected.json.items.map((item) => item.kg), [61.5]);

      assert.equal((await d1.prepare("SELECT count(*) AS n FROM memberships WHERE email = ?").bind(email).first()).n, 1);
    });
  } finally {
    await c.dispose();
  }
});
