import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { createCloud } from "./harness.mjs";
import { digest } from "../src/identity.js";
import { issueCode, exchangeCode, rotate, revoke, bearerEmail } from "../src/grants.js";

const DAY = 86_400_000;
const ACCESS = 900_000;
const email = "lifetime@example.test";
const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const token = () => randomBytes(32).toString("base64url");

test("cloud OAuth grants: non-expiring authorizations and legacy caps", async (t) => {
  const c = await createCloud({ owned: true });
  const realNow = Date.now;
  let now = Date.parse("2027-01-01T00:00:00Z");
  Date.now = () => now;
  try {
    const { d1, origin } = c;
    const env = { REGISTRY: d1, AUTH_ORIGIN: origin };
    await c.seed({ email, tenantId: "tenant-lifetime", personId: "person-lifetime" });
    await d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
    const resetGrants = () => d1.prepare("DELETE FROM oauth_families").run();
    const fresh = async () => {
      const code = await issueCode(env, email, challenge);
      const tokens = await exchangeCode(env, code, verifier);
      assert.ok(tokens);
      return tokens;
    };
    const credential = async (value, kind) =>
      d1
        .prepare(
          `SELECT c.expires_at, f.expires_at AS family_expires_at
           FROM oauth_credentials c JOIN oauth_families f ON f.id = c.family
           WHERE c.hash = ? AND c.kind = ?`,
        )
        .bind(await digest(value), kind)
        .first();

    await t.test("new grants and refresh tokens survive long inactivity while access still expires", async () => {
      await resetGrants();
      now = Date.parse("2027-01-01T00:00:00Z");
      const tokens = await fresh();
      assert.equal(tokens.token_type, "Bearer");
      assert.equal(tokens.expires_in, 900);
      assert.equal(tokens.scope, "mcp");
      assert.equal(await bearerEmail(env, tokens.access_token), email);
      assert.equal(await bearerEmail(env, tokens.refresh_token), null);
      assert.equal(await rotate(env, tokens.access_token), null);

      const refreshRow = await credential(tokens.refresh_token, "refresh");
      assert.equal(refreshRow.expires_at, -1);
      assert.equal(refreshRow.family_expires_at, -1);
      const accessRow = await credential(tokens.access_token, "access");
      assert.equal(accessRow.expires_at, now + ACCESS);
      assert.equal(accessRow.family_expires_at, -1);

      now += ACCESS - 1;
      assert.equal(await bearerEmail(env, tokens.access_token), email);
      now += 1;
      assert.equal(await bearerEmail(env, tokens.access_token), null);

      now += 400 * DAY;
      const rotated = await rotate(env, tokens.refresh_token);
      assert.ok(rotated);
      assert.notEqual(rotated.refresh_token, tokens.refresh_token);
      assert.equal(rotated.expires_in, 900);
      assert.equal(await bearerEmail(env, rotated.access_token), email);
      assert.equal((await credential(rotated.refresh_token, "refresh")).expires_at, -1);

      now += 10 * 365 * DAY;
      const again = await rotate(env, rotated.refresh_token);
      assert.ok(again);
      assert.equal(await bearerEmail(env, again.access_token), email);
      assert.equal((await credential(again.refresh_token, "refresh")).family_expires_at, -1);
    });

    await t.test("browser logout leaves MCP refresh usable after 24 hours and MCP revocation still ends it", async () => {
      await resetGrants();
      now = Date.parse("2027-01-02T00:00:00Z");
      const tokens = await fresh();

      const sessionToken = token();
      const sessionDigest = await digest(origin + "\0" + sessionToken);
      await d1
        .prepare(
          "INSERT INTO auth_sessions (token_digest, email, expires_at, created_at) VALUES (?, ?, -1, ?)",
        )
        .bind(sessionDigest, email, now)
        .run();
      const logout = await c.mf.dispatchFetch(origin + "/auth/logout", {
        method: "POST",
        headers: {
          Origin: origin,
          "X-OpenHealth": "auth",
          Cookie: `__Host-oh-session=${sessionToken}`,
        },
      });
      assert.equal(logout.status, 204, await logout.text());
      assert.match(logout.headers.get("set-cookie") ?? "", /__Host-oh-session=;.*Max-Age=0/);
      assert.equal(
        (
          await d1
            .prepare("SELECT count(*) AS n FROM auth_sessions WHERE token_digest = ?")
            .bind(sessionDigest)
            .first()
        ).n,
        0,
      );

      now += DAY + 60_000;
      assert.equal(await bearerEmail(env, tokens.access_token), null);
      const refreshed = await rotate(env, tokens.refresh_token);
      assert.ok(refreshed);
      assert.equal(await bearerEmail(env, refreshed.access_token), email);

      await revoke(env, refreshed.refresh_token);
      assert.equal(await bearerEmail(env, refreshed.access_token), null);
      assert.equal(await rotate(env, refreshed.refresh_token), null);
    });

    await t.test("authorization codes expire after 60 seconds, spent codes are retained and cleanup drops expired unspent codes", async () => {
      await resetGrants();
      now = Date.parse("2027-02-01T00:00:00Z");
      const wrongVerifier = await issueCode(env, email, challenge);
      assert.equal(await exchangeCode(env, wrongVerifier, "z".repeat(43)), null);
      assert.ok(await exchangeCode(env, wrongVerifier, verifier));
      const spentHash = await digest(wrongVerifier);

      const expiredCode = await issueCode(env, email, challenge);
      const expiredHash = await digest(expiredCode);
      const expiredFamily = await d1
        .prepare("SELECT family FROM oauth_credentials WHERE hash = ?")
        .bind(expiredHash)
        .first();
      assert.ok(expiredFamily?.family);
      now += 60_000;
      assert.equal(await exchangeCode(env, expiredCode, verifier), null);
      now += DAY;
      assert.equal(await exchangeCode(env, expiredCode, verifier), null);

      // BR-006: spent codes stay for replay detection. Expired code exchange
      // denies reuse without deleting the row; the next issuance cleans it up.
      const retainedSpent = await d1
        .prepare("SELECT spent_by FROM oauth_credentials WHERE hash = ? AND kind = 'code'")
        .bind(spentHash)
        .first();
      assert.ok(retainedSpent?.spent_by);
      assert.ok(
        await d1.prepare("SELECT 1 FROM oauth_credentials WHERE hash = ?").bind(expiredHash).first(),
      );

      const nextCode = await issueCode(env, email, challenge);
      assert.ok(
        !(await d1.prepare("SELECT 1 FROM oauth_credentials WHERE hash = ?").bind(expiredHash).first()),
      );
      assert.ok(
        !(await d1.prepare("SELECT 1 FROM oauth_families WHERE id = ?").bind(expiredFamily.family).first()),
      );
      assert.ok(
        await d1
          .prepare("SELECT spent_by FROM oauth_credentials WHERE hash = ?")
          .bind(spentHash)
          .first(),
      );
      assert.ok(
        await d1
          .prepare("SELECT 1 FROM oauth_credentials WHERE hash = ?")
          .bind(await digest(nextCode))
          .first(),
      );
      assert.equal(await exchangeCode(env, expiredCode, verifier), null);
    });

    await t.test("refresh rotation, code replay and explicit revocation end the grant", async () => {
      await resetGrants();
      now = Date.parse("2027-03-01T00:00:00Z");

      const rotated = await fresh();
      const next = await rotate(env, rotated.refresh_token);
      assert.ok(next);
      assert.notEqual(next.refresh_token, rotated.refresh_token);
      assert.equal(await bearerEmail(env, next.access_token), email);
      assert.equal(await rotate(env, rotated.refresh_token), null);
      assert.equal(await bearerEmail(env, next.access_token), null);
      assert.equal(await rotate(env, next.refresh_token), null);

      const code = await issueCode(env, email, challenge);
      const exchanged = await exchangeCode(env, code, verifier);
      assert.ok(exchanged);
      assert.equal(await exchangeCode(env, code, verifier), null);
      assert.equal(await bearerEmail(env, exchanged.access_token), null);
      assert.equal(await rotate(env, exchanged.refresh_token), null);

      const revokedRefresh = await fresh();
      await revoke(env, revokedRefresh.refresh_token);
      assert.equal(await bearerEmail(env, revokedRefresh.access_token), null);
      assert.equal(await rotate(env, revokedRefresh.refresh_token), null);

      const revokedAccess = await fresh();
      await revoke(env, revokedAccess.access_token);
      assert.equal(await bearerEmail(env, revokedAccess.access_token), null);
      assert.equal(await rotate(env, revokedAccess.refresh_token), null);
    });

    await t.test("legacy grant keeps its original cap through rotation and never revives after expiry", async () => {
      await resetGrants();
      now = Date.parse("2027-04-01T00:00:00Z");
      const cap = now + DAY;
      const familyId = crypto.randomUUID();
      const legacyRefresh = token();
      const legacyAccess = token();
      await d1
        .prepare("INSERT INTO oauth_families (id, issuer, email, expires_at) VALUES (?, ?, ?, ?)")
        .bind(familyId, origin, email, cap)
        .run();
      await d1
        .prepare(
          `INSERT INTO oauth_credentials (hash, family, kind, challenge, expires_at)
           VALUES (?, ?, 'refresh', NULL, ?)`,
        )
        .bind(await digest(legacyRefresh), familyId, cap)
        .run();
      await d1
        .prepare(
          `INSERT INTO oauth_credentials (hash, family, kind, challenge, expires_at)
           VALUES (?, ?, 'access', NULL, ?)`,
        )
        .bind(await digest(legacyAccess), familyId, cap)
        .run();
      assert.equal(await bearerEmail(env, legacyAccess), email);

      now = cap - 600_000;
      const rotated = await rotate(env, legacyRefresh);
      assert.ok(rotated);
      assert.notEqual(rotated.refresh_token, legacyRefresh);
      assert.equal(rotated.expires_in, 600);
      const rotatedAccess = await d1
        .prepare(
          `SELECT expires_at FROM oauth_credentials
           WHERE family = ? AND kind = 'access' AND hash = ?`,
        )
        .bind(familyId, await digest(rotated.access_token))
        .first();
      const rotatedRefresh = await d1
        .prepare(
          `SELECT expires_at FROM oauth_credentials
           WHERE family = ? AND kind = 'refresh' AND hash = ?`,
        )
        .bind(familyId, await digest(rotated.refresh_token))
        .first();
      assert.equal(rotatedAccess.expires_at, cap);
      assert.equal(rotatedRefresh.expires_at, cap);
      assert.equal(
        (await d1.prepare("SELECT expires_at FROM oauth_families WHERE id = ?").bind(familyId).first())
          .expires_at,
        cap,
      );

      now = cap - 300_000;
      const rotatedAgain = await rotate(env, rotated.refresh_token);
      assert.ok(rotatedAgain);
      assert.equal(rotatedAgain.expires_in, 300);
      assert.equal(
        (
          await d1
            .prepare(
              `SELECT expires_at FROM oauth_credentials
               WHERE family = ? AND kind = 'refresh' AND hash = ?`,
            )
            .bind(familyId, await digest(rotatedAgain.refresh_token))
            .first()
        ).expires_at,
        cap,
      );

      now = cap + 1;
      assert.equal(await rotate(env, rotatedAgain.refresh_token), null);
      assert.equal(await bearerEmail(env, rotatedAgain.access_token), null);
      assert.equal(
        (await d1.prepare("SELECT count(*) AS n FROM oauth_families WHERE id = ?").bind(familyId).first())
          .n,
        0,
      );
      now += DAY;
      assert.equal(await rotate(env, rotatedAgain.refresh_token), null);
      assert.equal(await rotate(env, legacyRefresh), null);
      assert.equal(
        (await d1.prepare("SELECT count(*) AS n FROM oauth_families WHERE email = ?").bind(email).first())
          .n,
        0,
      );
    });
  } finally {
    Date.now = realNow;
    await c.dispose();
  }
});
