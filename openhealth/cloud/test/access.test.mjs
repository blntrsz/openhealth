import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { createCloud } from "./harness.mjs";
import { resolveMembership } from "../src/registry.js";
import { authenticateAccess, HttpError } from "../src/auth.js";

function makeKey(kid) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = kid;
  jwk.alg = "RS256";
  jwk.use = "sig";
  return { kid, privateKey, jwk };
}

function signToken(key, { team, aud, email = "owner@example.test", kid = key.kid }) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT", kid };
  const payload = {
    iss: "https://" + team,
    aud,
    email,
    sub: email,
    iat: now,
    exp: now + 3600,
  };
  const data =
    Buffer.from(JSON.stringify(header)).toString("base64url") +
    "." +
    Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = cryptoSign("RSA-SHA256", Buffer.from(data), key.privateKey).toString("base64url");
  return data + "." + signature;
}

function authRequest(token) {
  return new Request("https://worker.example.test/mcp", {
    headers: { Authorization: "Bearer " + token },
  });
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("cloud registry: tenant-scoped memberships, multiple people and revocation", async (t) => {
  const c = await createCloud();
  try {
    await t.test("schema and resolveMembership reject cross-tenant memberships and preserve global person IDs", async () => {
      await c.seed({ email: "one@example.test", tenantId: "tenant-one", personId: "person-shared" });
      await c.seed({ email: "two@example.test", tenantId: "tenant-two", personId: "person-other" });
      const d1 = await c.mf.getD1Database("REGISTRY");

      await assert.rejects(
        d1
          .prepare("INSERT INTO persons(id, tenant_id, name, created_at) VALUES (?, ?, ?, ?)")
          .bind("person-shared", "tenant-two", "Synthetic Duplicate", Date.now())
          .run(),
      );
      await assert.rejects(
        d1
          .prepare("INSERT INTO memberships(email, tenant_id, person_id, role) VALUES (?, ?, ?, ?)")
          .bind("cross@example.test", "tenant-one", "person-other", "member")
          .run(),
      );

      const fakeDb = {
        prepare(sql) {
          assert.match(sql, /JOIN persons/);
          assert.match(sql, /p\.tenant_id = m\.tenant_id/);
          return {
            bind() {
              return {
                async all() {
                  return {
                    results: [
                      {
                        tenant_id: "tenant-one",
                        person_id: "person-other",
                        person_tenant_id: "tenant-two",
                        role: "owner",
                      },
                      {
                        tenant_id: "tenant-one",
                        person_id: "person-shared",
                        person_tenant_id: "tenant-one",
                        role: "member",
                      },
                    ],
                  };
                },
              };
            },
          };
        },
      };
      assert.deepEqual(await resolveMembership(fakeDb, "cross@example.test", null), {
        tenantId: "tenant-one",
        personId: "person-shared",
        role: "member",
      });
      assert.equal(await resolveMembership(fakeDb, "cross@example.test", "person-other"), null);
    });

    await t.test("same tenant supports multiple people and membership revocation takes effect", async () => {
      const email = "family@example.test";
      const tenantId = "tenant-family";
      await c.seed({ email, tenantId, personId: "person-family-a", role: "owner" });
      await c.seed({ email, tenantId, personId: "person-family-b", role: "member" });
      const token = c.auth.sign(email);

      const logA = await c.request("/mcp", {
        method: "POST",
        token,
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "weight.log", arguments: { kg: 70 } },
        },
      });
      assert.equal(logA.status, 200, logA.text);
      assert.equal(logA.json.result.isError, undefined, logA.text);

      const viewB = await c.request("/api/view", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": "person-family-b" },
        body: { view: "weight" },
      });
      assert.equal(viewB.status, 200, viewB.text);
      assert.deepEqual(viewB.json, { items: [], nextCursor: null });

      const logB = await c.request("/mcp", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": "person-family-b" },
        body: {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "weight.log", arguments: { kg: 80 } },
        },
      });
      assert.equal(logB.status, 200, logB.text);
      assert.equal(logB.json.result.isError, undefined, logB.text);

      const viewBAfter = await c.request("/api/view", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": "person-family-b" },
        body: { view: "weight" },
      });
      assert.equal(viewBAfter.json.items.length, 1);
      assert.equal(viewBAfter.json.items[0].kg, 80);

      const viewADefault = await c.request("/api/view", {
        method: "POST",
        token,
        body: { view: "weight" },
      });
      assert.equal(viewADefault.status, 200, viewADefault.text);
      assert.equal(viewADefault.json.items.length, 1);
      assert.equal(viewADefault.json.items[0].kg, 70);

      const wrongHeader = await c.request("/api/view", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": "person-not-a-member" },
        body: { view: "weight" },
      });
      assert.equal(wrongHeader.status, 403);

      const d1 = await c.mf.getD1Database("REGISTRY");
      await d1
        .prepare("DELETE FROM memberships WHERE email = ? AND tenant_id = ? AND person_id = ?")
        .bind(email, tenantId, "person-family-b")
        .run();
      const revokedB = await c.request("/api/view", {
        method: "POST",
        token,
        headers: { "X-OpenHealth-Person": "person-family-b" },
        body: { view: "weight" },
      });
      assert.equal(revokedB.status, 403);
      const stillA = await c.request("/api/view", {
        method: "POST",
        token,
        body: { view: "weight" },
      });
      assert.equal(stillA.status, 200, stillA.text);

      await d1
        .prepare("DELETE FROM memberships WHERE email = ? AND tenant_id = ? AND person_id = ?")
        .bind(email, tenantId, "person-family-a")
        .run();
      const revokedA = await c.request("/api/view", {
        method: "POST",
        token,
        body: { view: "weight" },
      });
      assert.equal(revokedA.status, 403);
    });
  } finally {
    await c.dispose();
  }
});

test("cloud auth: JWKS rotates on unknown key IDs with single-flight refresh and overlap retention", async (t) => {
  const oldKey = makeKey("key-old");
  const newKey = makeKey("key-new");
  const originalFetch = globalThis.fetch;
  let fetchHandler = null;
  globalThis.fetch = (...args) => {
    if (!fetchHandler) throw new Error("Unexpected fetch: " + args[0]);
    return fetchHandler(...args);
  };

  try {
    await t.test("unknown kid refreshes once, retains prior keys and rate limits forced refreshes", async () => {
      const team = "rotation-rate.example.test";
      const env = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: "openhealth-access-test" };
      let serverKeys = [oldKey.jwk];
      let fetchCalls = 0;
      fetchHandler = async () => {
        fetchCalls += 1;
        return jsonResponse({ keys: serverKeys });
      };

      const oldToken = signToken(oldKey, { team, aud: env.ACCESS_AUD });
      const first = await authenticateAccess(authRequest(oldToken), env);
      assert.equal(first.email, "owner@example.test");
      assert.equal(fetchCalls, 1);

      serverKeys = [newKey.jwk];
      const newToken = signToken(newKey, { team, aud: env.ACCESS_AUD });
      const rotated = await authenticateAccess(authRequest(newToken), env);
      assert.equal(rotated.email, "owner@example.test");
      assert.equal(fetchCalls, 2);

      const oldStillValid = await authenticateAccess(authRequest(oldToken), env);
      assert.equal(oldStillValid.email, "owner@example.test");
      assert.equal(fetchCalls, 2);

      const missingToken = signToken(oldKey, { team, aud: env.ACCESS_AUD, kid: "key-missing" });
      await assert.rejects(
        authenticateAccess(authRequest(missingToken), env),
        (error) => error instanceof HttpError && error.status === 401,
      );
      assert.equal(fetchCalls, 2);
      await assert.rejects(
        authenticateAccess(authRequest(missingToken), env),
        (error) => error instanceof HttpError && error.status === 401,
      );
      assert.equal(fetchCalls, 2);
    });

    await t.test("concurrent unknown-kid requests share one refresh and retain old keys while pending", async () => {
      const team = "rotation-concurrent.example.test";
      const env = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: "openhealth-access-test" };
      let fetchCalls = 0;
      let pendingResolve = null;
      let phase = "initial";
      fetchHandler = async () => {
        fetchCalls += 1;
        if (phase === "initial") return jsonResponse({ keys: [oldKey.jwk] });
        return await new Promise((resolve) => {
          pendingResolve = () => resolve(jsonResponse({ keys: [newKey.jwk] }));
        });
      };

      const oldToken = signToken(oldKey, { team, aud: env.ACCESS_AUD });
      const newToken = signToken(newKey, { team, aud: env.ACCESS_AUD });
      assert.equal((await authenticateAccess(authRequest(oldToken), env)).email, "owner@example.test");
      assert.equal(fetchCalls, 1);

      phase = "pending";
      const first = authenticateAccess(authRequest(newToken), env);
      const second = authenticateAccess(authRequest(newToken), env);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(fetchCalls, 2);
      assert.ok(pendingResolve, "rotation refresh should be in flight");

      const oldDuringRefresh = await authenticateAccess(authRequest(oldToken), env);
      assert.equal(oldDuringRefresh.email, "owner@example.test");
      assert.equal(fetchCalls, 2);

      try {
        pendingResolve();
      } catch {
        await Promise.allSettled([first, second]);
        throw new Error("rotation refresh was not pending");
      }
      const [firstResult, secondResult] = await Promise.all([first, second]);
      assert.equal(firstResult.email, "owner@example.test");
      assert.equal(secondResult.email, "owner@example.test");
      assert.equal(fetchCalls, 2);

      const oldAfterRefresh = await authenticateAccess(authRequest(oldToken), env);
      assert.equal(oldAfterRefresh.email, "owner@example.test");
      assert.equal(fetchCalls, 2);
    });

    await t.test("retired keys expire and are not accepted permanently", async () => {
      const team = "rotation-expiry.example.test";
      const env = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: "openhealth-access-test" };
      let serverKeys = [oldKey.jwk];
      let fetchCalls = 0;
      fetchHandler = async () => {
        fetchCalls += 1;
        return jsonResponse({ keys: serverKeys });
      };

      const oldToken = signToken(oldKey, { team, aud: env.ACCESS_AUD });
      const newToken = signToken(newKey, { team, aud: env.ACCESS_AUD });
      const realNow = Date.now;
      let now = realNow();
      Date.now = () => now;
      try {
        assert.equal((await authenticateAccess(authRequest(oldToken), env)).email, "owner@example.test");
        assert.equal(fetchCalls, 1);

        serverKeys = [newKey.jwk];
        assert.equal((await authenticateAccess(authRequest(newToken), env)).email, "owner@example.test");
        assert.equal(fetchCalls, 2);
        assert.equal((await authenticateAccess(authRequest(oldToken), env)).email, "owner@example.test");

        now += 5 * 60 * 1000 + 1;
        await assert.rejects(
          authenticateAccess(authRequest(oldToken), env),
          (error) => error instanceof HttpError && error.status === 401,
        );
        assert.equal(fetchCalls, 3);
        assert.equal((await authenticateAccess(authRequest(newToken), env)).email, "owner@example.test");
        assert.equal(fetchCalls, 3);
      } finally {
        Date.now = realNow;
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
