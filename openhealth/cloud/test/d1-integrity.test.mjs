import test from "node:test";
import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { accountStatus } from "../src/registry.js";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationsDir = resolve(cloudDir, "migrations");
const ISSUER = "https://auth.example.test";
const NOW = 1_800_000_000_000;

const workerSource = `
export default {
  async fetch(request, env) {
    try {
      const { op, sql, binds = [] } = await request.json();
      if (op === "run") return Response.json(await env.REGISTRY.prepare(sql).bind(...binds).run());
      if (op === "all") return Response.json(await env.REGISTRY.prepare(sql).bind(...binds).all());
      if (op === "first") return Response.json((await env.REGISTRY.prepare(sql).bind(...binds).first()) ?? null);
      return Response.json({ error: "UnknownOp" }, { status: 400 });
    } catch (error) {
      return Response.json({ error: String(error?.message ?? error) }, { status: 500 });
    }
  },
};
`;

// Matches the harness splitter: migration statements are separated by
// semicolons before CREATE/INSERT/comments; trigger bodies stay intact.
function splitMigration(sql) {
  return sql
    .split(/;\s*(?=(?:CREATE|INSERT|-- )|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.replace(/--[^\n]*/g, "").trim().length > 0);
}

async function createRegistry() {
  const mf = new Miniflare({
    workers: [{
      name: "d1-integrity",
      modules: [{ type: "ESModule", path: "d1-integrity-worker.mjs", contents: workerSource }],
      compatibilityDate: "2026-07-01",
      d1Databases: ["REGISTRY"],
    }],
  });
  const send = async (payload) => {
    const response = await mf.dispatchFetch("http://localhost/sql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(typeof body?.error === "string" ? body.error : JSON.stringify(body));
    return body;
  };
  const statement = (sql, binds = []) => ({
    bind(...values) { return statement(sql, values); },
    run() { return send({ op: "run", sql, binds }); },
    all() { return send({ op: "all", sql, binds }); },
    first() { return send({ op: "first", sql, binds }); },
  });
  return {
    d1: { prepare(sql) { return statement(sql); } },
    dispose: () => mf.dispose(),
  };
}

async function applyMigration(d1, name) {
  const sql = await readFile(join(migrationsDir, name), "utf8");
  for (const statement of splitMigration(sql)) await d1.prepare(statement).run();
}

async function applyThrough(d1, version) {
  const names = (await readdir(migrationsDir)).filter((name) => /^\d{4}_.*\.sql$/.test(name)).sort();
  for (const name of names) {
    if (Number(name.slice(0, 4)) <= version) await applyMigration(d1, name);
  }
}

const exec = (d1, sql, ...binds) => d1.prepare(sql).bind(...binds).run();
async function rows(d1, sql, ...binds) {
  return (await d1.prepare(sql).bind(...binds).all()).results;
}
async function first(d1, sql, ...binds) {
  return d1.prepare(sql).bind(...binds).first();
}
async function count(d1, table, where = "", ...binds) {
  const row = await first(
    d1,
    `SELECT COUNT(*) AS n FROM ${table}${where ? " WHERE " + where : ""}`,
    ...binds,
  );
  return row.n;
}
const addTenant = (d1, id, name = id) =>
  exec(d1, "INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)", id, name, NOW);
const addPerson = (d1, id, tenantId, name = id) =>
  exec(d1, "INSERT INTO persons (id, tenant_id, name, created_at) VALUES (?, ?, ?, ?)", id, tenantId, name, NOW);
const addInvite = (d1, email) => exec(d1, "INSERT INTO auth_invites (email) VALUES (?)", email);
const addMembership = (d1, email, tenantId, personId, role = "member") =>
  exec(d1, "INSERT INTO memberships (email, tenant_id, person_id, role) VALUES (?, ?, ?, ?)", email, tenantId, personId, role);
const addSession = (d1, tokenDigest, email) =>
  exec(d1, "INSERT INTO auth_sessions (token_digest, email, expires_at, created_at) VALUES (?, ?, ?, ?)",
    tokenDigest, email, NOW + 86_400_000, NOW);
const addChallenge = (d1, email, challengeDigest = "challenge", createdAt = NOW) =>
  exec(d1, "INSERT INTO auth_challenges (email, challenge_digest, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?)",
    email, challengeDigest, NOW + 600_000, 0, createdAt);
const addSend = (d1, sendId, email, ip = "ip", createdAt = NOW) =>
  exec(d1, "INSERT INTO auth_send_events (send_id, email, ip, created_at) VALUES (?, ?, ?, ?)",
    sendId, email, ip, createdAt);
const addFamily = (d1, id, email, expiresAt = -1) =>
  exec(d1, "INSERT INTO oauth_families (id, issuer, email, expires_at) VALUES (?, ?, ?, ?)",
    id, ISSUER, email, expiresAt);
const addCredential = (d1, hash, family, kind, challenge, expiresAt, spentBy = null) =>
  exec(d1, "INSERT INTO oauth_credentials (hash, family, kind, challenge, expires_at, spent_by) VALUES (?, ?, ?, ?, ?, ?)",
    hash, family, kind, challenge, expiresAt, spentBy);
const addLanguage = (d1, email, language = "hu") =>
  exec(d1, "INSERT INTO language_preferences (email, language, updated_at) VALUES (?, ?, ?)", email, language, NOW);

async function snapshot(d1) {
  const tables = {
    tenants: "id",
    persons: "id",
    memberships: "email, tenant_id, person_id",
    registrations: "email",
    auth_invites: "email",
    auth_sessions: "token_digest",
    auth_challenges: "email",
    auth_send_events: "send_id",
    oauth_families: "id",
    oauth_credentials: "hash",
    language_preferences: "email",
  };
  const result = {};
  for (const [table, order] of Object.entries(tables)) {
    result[table] = await rows(d1, `SELECT * FROM ${table} ORDER BY ${order}`);
  }
  return result;
}

async function schemaObjects(d1) {
  return rows(
    d1,
    "SELECT type, name FROM sqlite_master WHERE type IN ('table', 'trigger', 'index') AND name NOT LIKE 'sqlite_%' ORDER BY type, name",
  );
}

const AUDIT_QUERY = `
SELECT 'registrations' AS source, email
FROM registrations
WHERE email <> lower(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13)))
   OR length(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) = 0
   OR email GLOB '*[^ -~]*'
UNION ALL
SELECT 'memberships', email
FROM memberships
WHERE email <> lower(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13)))
   OR length(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) = 0
   OR email GLOB '*[^ -~]*'
ORDER BY source, email`;

test("D1 migration 0007 upgrades legacy registry and adds canonical registration tombstones", async (t) => {
  const { d1, dispose } = await createRegistry();
  t.after(dispose);
  await applyThrough(d1, 6);

  const owner = "owner@example.test";
  const tenantId = "tenant-legacy";
  const personId = "person-legacy";
  await addTenant(d1, tenantId, "Legacy");
  await addPerson(d1, personId, tenantId, "Legacy Person");
  await addMembership(d1, owner, tenantId, personId, "owner");
  await addMembership(d1, " Legacy.Member@Example.Test ", tenantId, personId);
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "Legacy.Only@Example.Test");
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "   ");
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "Already@Example.test");
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "already@example.test");
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "\u00c4@example.test");
  await addInvite(d1, owner);
  await addInvite(d1, "perm@example.test");
  await addSession(d1, "session-hash", owner);
  await addChallenge(d1, owner, "challenge-hash");
  await addSend(d1, "send-1", owner);
  await addFamily(d1, "family-legacy", owner, NOW + 86_400_000);
  await addCredential(d1, "code-hash", "family-legacy", "code", "challenge", NOW + 60_000);
  await addCredential(d1, "refresh-hash", "family-legacy", "refresh", null, NOW + 86_400_000, "spent-marker");
  await addCredential(d1, "access-hash", "family-legacy", "access", null, NOW + 900_000);
  await addFamily(d1, "family-permanent", "perm@example.test", -1);
  await addCredential(d1, "perm-code", "family-permanent", "code", "perm-challenge", NOW + 60_000, "spent-by");
  await addCredential(d1, "perm-refresh", "family-permanent", "refresh", null, -1);
  await addLanguage(d1, owner);

  const before = await snapshot(d1);
  assert.equal(await accountStatus(d1, "legacy.only@example.test"), "invited");
  assert.equal(await accountStatus(d1, "legacy.member@example.test"), "invited");
  const oldSchema = await schemaObjects(d1);
  const oldTriggers = oldSchema.filter((row) => row.type === "trigger").map((row) => row.name);
  const oldIndexes = oldSchema.filter((row) => row.type === "index").map((row) => row.name);

  await applyMigration(d1, "0007_d1_integrity.sql");

  const after = await snapshot(d1);
  for (const table of Object.keys(before)) {
    if (table === "registrations") continue;
    assert.deepEqual(after[table], before[table], table);
  }
  const expectedRegistrations = [
    ...before.registrations.map((row) => row.email),
    "legacy.member@example.test",
    "legacy.only@example.test",
  ].sort().map((email) => ({ email }));
  assert.deepEqual(after.registrations, expectedRegistrations);
  assert.equal(await accountStatus(d1, "legacy.only@example.test"), "revoked");
  assert.equal(await accountStatus(d1, "legacy.member@example.test"), "revoked");
  // SQLite lower() is ASCII-only, so Unicode mixed case remains for operator review.
  assert.equal(await accountStatus(d1, "\u00e4@example.test"), "invited");
  assert.equal(await count(d1, "registrations", "email = ?", ""), 0);
  assert.equal(await count(d1, "memberships", "email = ?", "legacy.member@example.test"), 0);
  assert.deepEqual((await d1.prepare("PRAGMA foreign_key_check").all()).results, []);
  const audit = (await rows(d1, AUDIT_QUERY)).map((row) => row.source + ":" + row.email).sort();
  assert.deepEqual(audit, [
    "memberships: Legacy.Member@Example.Test ",
    "registrations:   ",
    "registrations: Legacy.Member@Example.Test ",
    "registrations:Legacy.Only@Example.Test",
    "registrations:Already@Example.test",
    "registrations:\u00c4@example.test",
  ].sort());

  const newSchema = await schemaObjects(d1);
  const triggers = newSchema.filter((row) => row.type === "trigger").map((row) => row.name);
  const indexes = newSchema.filter((row) => row.type === "index").map((row) => row.name);
  for (const name of oldTriggers) assert.ok(triggers.includes(name), "missing legacy trigger " + name);
  for (const table of [
    "memberships", "registrations", "auth_invites", "auth_sessions",
    "auth_challenges", "auth_send_events", "oauth_families", "language_preferences",
  ]) {
    for (const action of ["insert", "update"]) {
      assert.ok(triggers.includes(`${table}_email_normalized_${action}`), table);
    }
  }
  for (const table of ["tenants", "persons"]) {
    for (const action of ["insert", "update"]) {
      assert.ok(triggers.includes(`${table}_id_not_null_${action}`), table);
    }
  }
  for (const name of oldIndexes) {
    if (name === "memberships_email" || name === "oauth_families_expiry") continue;
    assert.ok(indexes.includes(name), "missing legacy index " + name);
  }
  assert.ok(!indexes.includes("memberships_email"));
  assert.ok(!indexes.includes("oauth_families_expiry"));
  assert.ok(indexes.includes("oauth_families_issuer_expires_at"));
  assert.ok(indexes.includes("oauth_credentials_kind_expires_at"));

  // Existing triggers still revoke grants, remember registrations and cascade sessions.
  await addInvite(d1, "second@example.test");
  await addFamily(d1, "family-second", "second@example.test");
  await addCredential(d1, "code-second", "family-second", "code", "challenge-second", NOW + 60_000);
  await addMembership(d1, "second@example.test", tenantId, personId);
  assert.equal(await count(d1, "registrations", "email = ?", "second@example.test"), 1);
  assert.equal(await count(d1, "oauth_families", "id = ?", "family-second"), 0);
  assert.equal(await count(d1, "oauth_credentials", "family = ?", "family-second"), 0);

  await exec(d1, "DELETE FROM auth_invites WHERE email = ?", owner);
  assert.equal(await count(d1, "auth_sessions", "email = ?", owner), 0);
  assert.equal(await count(d1, "auth_challenges", "email = ?", owner), 0);
  assert.equal(await count(d1, "oauth_families", "email = ?", owner), 0);
  assert.equal(await count(d1, "oauth_credentials", "family = ?", "family-legacy"), 0);
  assert.equal(await count(d1, "auth_send_events", "email = ?", owner), 1);
  assert.equal(await count(d1, "language_preferences", "email = ?", owner), 1);
  assert.equal(await count(d1, "registrations", "email = ?", owner), 1);
  assert.equal(await count(d1, "memberships", "email = ?", owner), 1);
  assert.equal(await count(d1, "tenants", "id = ?", tenantId), 1);
  assert.equal(await count(d1, "persons", "id = ?", personId), 1);
  assert.equal(await count(d1, "oauth_families", "id = ?", "family-permanent"), 1);
  assert.equal(await count(d1, "oauth_credentials", "family = ?", "family-permanent"), 2);
  assert.equal(
    await count(d1, "oauth_credentials", "hash = ? AND spent_by = ?", "perm-code", "spent-by"),
    1,
  );

  // Membership removal revokes grants but leaves sessions until expiry/invite withdrawal.
  await addTenant(d1, "tenant-session");
  await addPerson(d1, "person-session", "tenant-session");
  await addInvite(d1, "session@example.test");
  await addMembership(d1, "session@example.test", "tenant-session", "person-session", "owner");
  await addSession(d1, "session-kept", "session@example.test");
  await addFamily(d1, "family-session", "session@example.test");
  await addCredential(d1, "session-access", "family-session", "access", null, NOW + 900_000);
  await addLanguage(d1, "session@example.test", "en");
  await exec(d1, "DELETE FROM memberships WHERE email = ? AND tenant_id = ? AND person_id = ?",
    "session@example.test", "tenant-session", "person-session");
  assert.equal(await count(d1, "oauth_families", "email = ?", "session@example.test"), 0);
  assert.equal(await count(d1, "oauth_credentials", "family = ?", "family-session"), 0);
  assert.equal(await count(d1, "auth_sessions", "email = ?", "session@example.test"), 1);
  assert.equal(await count(d1, "registrations", "email = ?", "session@example.test"), 1);
  assert.equal(await count(d1, "language_preferences", "email = ?", "session@example.test"), 1);
  await exec(d1, "DELETE FROM auth_invites WHERE email = ?", "session@example.test");
  assert.equal(await count(d1, "auth_sessions", "email = ?", "session@example.test"), 0);
  assert.equal(await count(d1, "registrations", "email = ?", "session@example.test"), 1);
  assert.equal(await count(d1, "language_preferences", "email = ?", "session@example.test"), 1);

  await addInvite(d1, "changed@example.test");
  await addMembership(d1, "changed@example.test", "tenant-session", "person-session");
  await addFamily(d1, "family-changed", "changed@example.test");
  await addCredential(d1, "changed-code", "family-changed", "code", "challenge", NOW + 60_000);
  await exec(d1, "UPDATE memberships SET role = 'owner' WHERE email = ? AND tenant_id = ? AND person_id = ?",
    "changed@example.test", "tenant-session", "person-session");
  assert.equal(await count(d1, "oauth_families", "id = ?", "family-changed"), 0);
  assert.equal(await count(d1, "oauth_credentials", "family = ?", "family-changed"), 0);
  assert.equal(await count(d1, "memberships", "email = ?", "changed@example.test"), 1);
  assert.equal(await count(d1, "registrations", "email = ?", "changed@example.test"), 1);
});

test("D1 migration 0007 enforces keys, normalized emails, foreign keys and indexes", async (t) => {
  const { d1, dispose } = await createRegistry();
  t.after(dispose);
  await applyThrough(d1, 9999);

  const tenantId = "tenant-one";
  const personId = "person-one";
  await addTenant(d1, tenantId, "One");
  await addPerson(d1, personId, tenantId, "Person One");
  await addInvite(d1, "user@example.test");

  for (const [sql, binds, pattern] of [
    ["INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)", [null, "Null", NOW], /tenants\.id/],
    ["INSERT INTO persons (id, tenant_id, name, created_at) VALUES (?, ?, ?, ?)", [null, tenantId, "Null", NOW], /persons\.id/],
    ["UPDATE tenants SET id = NULL WHERE id = ?", [tenantId], /tenants\.id/],
    ["UPDATE persons SET id = NULL WHERE id = ?", [personId], /persons\.id/],
  ]) {
    await assert.rejects(d1.prepare(sql).bind(...binds).run(), pattern);
  }

  const badEmails = ["User@Example.Test", " user@example.test ", "user@example.test\n", ""];
  for (const [index, email] of badEmails.entries()) {
    for (const [table, sql, binds] of [
      ["memberships",
        "INSERT INTO memberships (email, tenant_id, person_id, role) VALUES (?, ?, ?, ?)",
        [email, tenantId, personId, "member"]],
      ["registrations", "INSERT INTO registrations (email) VALUES (?)", [email]],
      ["auth_invites", "INSERT INTO auth_invites (email) VALUES (?)", [email]],
      ["auth_sessions",
        "INSERT INTO auth_sessions (token_digest, email, expires_at, created_at) VALUES (?, ?, ?, ?)",
        ["session-" + index, email, NOW + 86_400_000, NOW]],
      ["auth_challenges",
        "INSERT INTO auth_challenges (email, challenge_digest, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, ?)",
        [email, "challenge-" + index, NOW + 600_000, 0, NOW]],
      ["auth_send_events",
        "INSERT INTO auth_send_events (send_id, email, ip, created_at) VALUES (?, ?, ?, ?)",
        ["send-" + index, email, "ip", NOW]],
      ["oauth_families",
        "INSERT INTO oauth_families (id, issuer, email, expires_at) VALUES (?, ?, ?, ?)",
        ["family-" + index, ISSUER, email, -1]],
      ["language_preferences",
        "INSERT INTO language_preferences (email, language, updated_at) VALUES (?, ?, ?)",
        [email, "en", NOW]],
    ]) {
      await assert.rejects(d1.prepare(sql).bind(...binds).run(), new RegExp(table + "\\.email must be normalized"));
    }
  }

  await addMembership(d1, "member@example.test", tenantId, personId);
  await exec(d1, "INSERT INTO registrations (email) VALUES (?)", "registered@example.test");
  await addInvite(d1, "updates@example.test");
  await addSession(d1, "session-valid", "updates@example.test");
  await addChallenge(d1, "challenges@example.test", "challenge-valid");
  await addSend(d1, "send-valid", "events@example.test");
  await addFamily(d1, "family-valid", "updates@example.test");

  for (const [table, sql, binds, pattern] of [
    ["memberships", "UPDATE memberships SET email = ? WHERE email = ?",
      ["MEMBER@example.test", "member@example.test"], /memberships\.email must be normalized/],
    ["registrations", "UPDATE registrations SET email = ? WHERE email = ?",
      ["Registered@example.test", "registered@example.test"], /registrations\.email must be normalized/],
    ["auth_sessions", "UPDATE auth_sessions SET email = ? WHERE token_digest = ?",
      ["UPDATES@example.test", "session-valid"], /auth_sessions\.email must be normalized/],
    ["auth_challenges", "UPDATE auth_challenges SET email = ? WHERE email = ?",
      ["CHALLENGES@example.test", "challenges@example.test"], /auth_challenges\.email must be normalized/],
    ["auth_send_events", "UPDATE auth_send_events SET email = ? WHERE send_id = ?",
      ["EVENTS@example.test", "send-valid"], /auth_send_events\.email must be normalized/],
    ["oauth_families", "UPDATE oauth_families SET email = ? WHERE id = ?",
      ["UPDATES@example.test", "family-valid"], /oauth_families\.email must be normalized/],
  ]) {
    await assert.rejects(d1.prepare(sql).bind(...binds).run(), pattern, table);
  }
  assert.equal(await count(d1, "memberships", "email = ?", "member@example.test"), 1);

  await addTenant(d1, "tenant-two", "Two");
  await addPerson(d1, "person-two", "tenant-two", "Person Two");
  for (const [sql, binds] of [
    ["INSERT INTO persons (id, tenant_id, name, created_at) VALUES (?, ?, ?, ?)",
      ["person-orphan", "tenant-missing", "Orphan", NOW]],
    ["INSERT INTO memberships (email, tenant_id, person_id, role) VALUES (?, ?, ?, ?)",
      ["cross@example.test", tenantId, "person-two", "member"]],
    ["DELETE FROM tenants WHERE id = ?", [tenantId]],
    ["DELETE FROM persons WHERE id = ?", [personId]],
  ]) {
    await assert.rejects(d1.prepare(sql).bind(...binds).run(), /FOREIGN KEY constraint failed/);
  }
  assert.deepEqual((await d1.prepare("PRAGMA foreign_key_check").all()).results, []);

  const plans = [
    [
      "SELECT id FROM oauth_families WHERE issuer = ? AND expires_at != ? AND expires_at <= ?",
      [ISSUER, -1, NOW],
      /oauth_families_issuer_expires_at/,
    ],
    ...["access", "code"].map((kind) => [
      `SELECT hash FROM oauth_credentials
       WHERE kind = ? AND expires_at != ? AND expires_at <= ?
         AND EXISTS (SELECT 1 FROM oauth_families f
           WHERE f.id = oauth_credentials.family AND f.issuer = ?)`,
      [kind, -1, NOW, ISSUER],
      /oauth_credentials_kind_expires_at/,
    ]),
  ];
  for (const [sql, binds, indexPattern] of plans) {
    const details = (await rows(d1, "EXPLAIN QUERY PLAN " + sql, ...binds))
      .map((row) => row.detail).join(" | ");
    assert.match(details, indexPattern);
    assert.doesNotMatch(details, /SCAN oauth_families/);
  }
});
