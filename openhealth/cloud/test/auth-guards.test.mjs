import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createCloud } from "./harness.mjs";
import { HttpError } from "../src/http.js";
import { digest } from "../src/identity.js";
import { getLanguage, resolveMembership, setLanguage } from "../src/registry.js";
import { exchangeCode, issueCode } from "../src/grants.js";

const verifier = "v".repeat(43);
const challenge = createHash("sha256").update(verifier).digest("base64url");

async function seedActive(c, email, tenantId, personId) {
  await c.seed({ email, tenantId, personId });
  await c.d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
}

async function familyCount(c, email) {
  const row = await c.d1
    .prepare("SELECT count(*) AS n FROM oauth_families WHERE email = ?")
    .bind(email)
    .first();
  return row.n;
}

async function codeCount(c, code) {
  const row = await c.d1
    .prepare("SELECT count(*) AS n FROM oauth_credentials WHERE hash = ? AND kind = 'code'")
    .bind(await digest(code))
    .first();
  return row.n;
}

test("D1 authorization guards recheck active membership and invitations inside writes", async (t) => {
  const c = await createCloud();
  t.after(() => c.dispose());
  const env = { REGISTRY: c.d1, AUTH_ORIGIN: c.origin };

  await t.test("resolveMembership stays bounded while preserving owner priority and person selection", async () => {
    const email = "bounded@example.test";
    await c.seed({ email, tenantId: "tenant-bounded-owner", personId: "person-bounded-owner", role: "owner" });
    await c.seed({ email, tenantId: "tenant-bounded-member", personId: "person-bounded-member", role: "member" });

    assert.deepEqual(await resolveMembership(c.d1, email, null), {
      tenantId: "tenant-bounded-owner",
      personId: "person-bounded-owner",
      role: "owner",
    });
    assert.deepEqual(await resolveMembership(c.d1, email, "person-bounded-member"), {
      tenantId: "tenant-bounded-member",
      personId: "person-bounded-member",
      role: "member",
    });
    assert.equal(await resolveMembership(c.d1, email, "person-missing"), null);
    assert.equal(await resolveMembership(c.d1, email, 42), null);

    const token = c.auth.sign(email);
    const selected = await c.request("/api/language", {
      token,
      headers: { "X-OpenHealth-Person": "person-bounded-member" },
    });
    assert.equal(selected.status, 200, selected.text);
    const missing = await c.request("/api/language", {
      token,
      headers: { "X-OpenHealth-Person": "person-missing" },
    });
    assert.equal(missing.status, 403, missing.text);
    assert.equal(missing.json.error, "Forbidden");
  });

  await t.test("setLanguage requires exact membership options and fails closed", async () => {
    const email = "language-guard@example.test";
    const membership = { tenantId: "tenant-language-guard", personId: "person-language-guard" };
    await c.seed({ email, ...membership });
    const options = { membership, requireInvite: false };
    assert.equal(await setLanguage(c.d1, email, "hu", options), "hu");
    assert.equal(await getLanguage(c.d1, email), "hu");

    await assert.rejects(
      setLanguage(c.d1, email, "en"),
      (error) => error instanceof HttpError && error.status === 403,
    );
    await assert.rejects(
      setLanguage(c.d1, email, "en", membership),
      (error) => error instanceof HttpError && error.status === 403,
    );
    await assert.rejects(
      setLanguage(c.d1, email, "en", { membership }),
      (error) => error instanceof HttpError && error.status === 403,
    );
    await assert.rejects(
      setLanguage(c.d1, email, "en", {
        membership: { tenantId: membership.tenantId, personId: "person-other" },
        requireInvite: false,
      }),
      (error) => error instanceof HttpError && error.status === 403,
    );
    assert.equal(await getLanguage(c.d1, email), "hu");

    await c.d1.prepare("DELETE FROM memberships WHERE email = ?").bind(email).run();
    await assert.rejects(
      setLanguage(c.d1, email, "en", options),
      (error) => error instanceof HttpError && error.status === 403,
    );
    assert.equal(await getLanguage(c.d1, email), "hu");

    const neverMember = "language-never@example.test";
    await assert.rejects(
      setLanguage(c.d1, neverMember, "en", {
        membership: { tenantId: "tenant-never", personId: "person-never" },
        requireInvite: false,
      }),
      (error) => error instanceof HttpError && error.status === 403,
    );
    assert.ok(
      !(await c.d1.prepare("SELECT 1 FROM language_preferences WHERE email = ?").bind(neverMember).first()),
    );
  });

  await t.test("setLanguage guards the selected membership and invite policy", async () => {
    const email = "language-policy@example.test";
    await c.seed({ email, tenantId: "tenant-language-owner", personId: "person-language-owner", role: "owner" });
    await c.seed({ email, tenantId: "tenant-language-member", personId: "person-language-member", role: "member" });
    await c.d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
    const owner = { tenantId: "tenant-language-owner", personId: "person-language-owner" };
    const member = { tenantId: "tenant-language-member", personId: "person-language-member" };

    assert.equal(
      await setLanguage(c.d1, email, "hu", { membership: member, requireInvite: true }),
      "hu",
    );
    assert.equal(await getLanguage(c.d1, email), "hu");

    await c.d1
      .prepare("DELETE FROM memberships WHERE email = ? AND tenant_id = ? AND person_id = ?")
      .bind(email, member.tenantId, member.personId)
      .run();
    await assert.rejects(
      setLanguage(c.d1, email, "en", { membership: member, requireInvite: true }),
      (error) => error instanceof HttpError && error.status === 403,
    );
    assert.equal(await getLanguage(c.d1, email), "hu");

    await c.d1.prepare("DELETE FROM auth_invites WHERE email = ?").bind(email).run();
    await assert.rejects(
      setLanguage(c.d1, email, "en", { membership: owner, requireInvite: true }),
      (error) => error instanceof HttpError && error.status === 403,
    );
    assert.equal(await getLanguage(c.d1, email), "hu");

    assert.equal(
      await setLanguage(c.d1, email, "en", { membership: owner, requireInvite: false }),
      "en",
    );
    assert.equal(await getLanguage(c.d1, email), "en");
    await assert.rejects(
      setLanguage(c.d1, email, "hu", { membership: { tenantId: owner.tenantId }, requireInvite: false }),
      (error) => error instanceof HttpError && error.status === 403,
    );
  });

  await t.test("issueCode requires active membership and invitation inside its batch", async () => {
    const active = "issue-active@example.test";
    await seedActive(c, active, "tenant-issue-active", "person-issue-active");
    const code = await issueCode(env, active, challenge);
    assert.equal(typeof code, "string");
    assert.equal(await familyCount(c, active), 1);
    assert.equal(await codeCount(c, code), 1);

    const uninvited = "issue-uninvited@example.test";
    await c.seed({ email: uninvited, tenantId: "tenant-issue-uninvited", personId: "person-issue-uninvited" });
    assert.equal(await issueCode(env, uninvited, challenge), null);
    assert.equal(await familyCount(c, uninvited), 0);

    const revoked = "issue-revoked@example.test";
    await seedActive(c, revoked, "tenant-issue-revoked", "person-issue-revoked");
    await c.d1.prepare("DELETE FROM memberships WHERE email = ?").bind(revoked).run();
    assert.equal(await issueCode(env, revoked, challenge), null);
    assert.equal(await familyCount(c, revoked), 0);

    const withdrawn = "issue-withdrawn@example.test";
    await seedActive(c, withdrawn, "tenant-issue-withdrawn", "person-issue-withdrawn");
    await c.d1.prepare("DELETE FROM auth_invites WHERE email = ?").bind(withdrawn).run();
    assert.equal(await issueCode(env, withdrawn, challenge), null);
    assert.equal(await familyCount(c, withdrawn), 0);
  });

  await t.test("issueCode handles both deterministic removal orderings for memberships and invitations", async () => {
    for (const [label, table] of [
      ["membership", "memberships"],
      ["invitation", "auth_invites"],
    ]) {
      const issueFirst = `issue-then-${label}@example.test`;
      await seedActive(
        c,
        issueFirst,
        `tenant-issue-then-${label}`,
        `person-issue-then-${label}`,
      );
      const code = await issueCode(env, issueFirst, challenge);
      assert.equal(typeof code, "string");
      assert.equal(await familyCount(c, issueFirst), 1);
      assert.equal(await codeCount(c, code), 1);

      await c.d1.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(issueFirst).run();
      assert.equal(await familyCount(c, issueFirst), 0);
      assert.equal(await codeCount(c, code), 0);
      assert.equal(await exchangeCode(env, code, verifier), null);

      const removeFirst = `remove-then-${label}@example.test`;
      await seedActive(
        c,
        removeFirst,
        `tenant-remove-then-${label}`,
        `person-remove-then-${label}`,
      );
      await c.d1.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(removeFirst).run();
      assert.equal(await issueCode(env, removeFirst, challenge), null);
      assert.equal(await familyCount(c, removeFirst), 0);
    }
  });
});
