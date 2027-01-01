#!/usr/bin/env node
// Verify the real local Wrangler D1 migration runner and registry invariants.
// Everything runs against a temporary local persistence directory; no remote
// Cloudflare API, D1, or Worker calls are made.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { listLocalMigrations } from "./migration-lib.mjs";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerBin = resolve(cloudDir, "node_modules/wrangler/bin/wrangler.js");
const checkScript = resolve(cloudDir, "scripts/check-migrations.mjs");
const configPath = resolve(cloudDir, "wrangler.toml");
const migrationsDir = resolve(cloudDir, "migrations");
const root = mkdtempSync(join(tmpdir(), "openhealth-migrations-"));
const persist = join(root, "state");
const env = {
  ...process.env,
  WRANGLER_HIDE_BANNER: "true",
  WRANGLER_SEND_METRICS: "false",
  NO_COLOR: "1",
  CI: "1",
};

function redact(text) {
  let value = String(text ?? "");
  const secret = process.env.CLOUDFLARE_API_TOKEN;
  if (secret && secret.length > 3) value = value.split(secret).join("[redacted]");
  return value;
}

function run(args, { expectFailure = false, timeout = 120_000 } = {}) {
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: cloudDir,
    env,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
    timeout,
  });
  if (result.error) throw result.error;
  if (!expectFailure && result.status !== 0) {
    throw new Error(
      `wrangler ${args.join(" ")} failed (exit ${result.status}): ${redact((result.stderr || result.stdout || "").trim()).slice(0, 1500)}`,
    );
  }
  return result;
}

function localArgs(command) {
  return [
    "d1",
    "execute",
    "REGISTRY",
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--json",
    "--command",
    command,
  ];
}

function parseRows(result) {
  const parsed = JSON.parse(String(result.stdout ?? "").trim());
  assert.ok(Array.isArray(parsed) && parsed.length === 1, "expected one D1 result entry");
  assert.equal(parsed[0].success, true);
  assert.ok(Array.isArray(parsed[0].results));
  return parsed[0].results;
}

function query(sql) {
  return parseRows(run(localArgs(sql)));
}

function execute(sql) {
  run(localArgs(sql));
}

function expectReject(sql, pattern, label) {
  const result = run(localArgs(sql), { expectFailure: true });
  const output = redact((result.stdout || "") + "\n" + (result.stderr || ""));
  const failed = result.status !== 0 || /"error"|"success"\s*:\s*false/i.test(output);
  assert.ok(failed, `expected rejection for ${label}, got exit ${result.status}: ${output.slice(0, 600)}`);
  assert.match(output, pattern, `unexpected rejection reason for ${label}: ${output.slice(0, 600)}`);
}

function checkGate(extraArgs) {
  return spawnSync(process.execPath, [checkScript, ...extraArgs], {
    cwd: cloudDir,
    env,
    encoding: "utf8",
    timeout: 120_000,
  });
}

async function main() {
  if (!existsSync(wranglerBin)) {
    throw new Error("Wrangler is not installed; run npm ci in openhealth/cloud");
  }
  const names = await listLocalMigrations(migrationsDir);
  assert.ok(names.length > 0, "no local migrations found");

  // The gate must fail closed before the migration table exists and must not create it.
  const before = checkGate([
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--database",
    "REGISTRY",
  ]);
  assert.notEqual(before.status, 0, "gate must fail closed on an unmigrated local database");
  assert.match((before.stderr || "") + (before.stdout || ""), /Migration gate failed/);

  const first = run([
    "d1",
    "migrations",
    "apply",
    "REGISTRY",
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--force",
  ]);
  assert.equal(first.status, 0);
  assert.deepEqual(query("SELECT name FROM d1_migrations ORDER BY id").map((row) => row.name), names);

  const second = run([
    "d1",
    "migrations",
    "apply",
    "REGISTRY",
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--force",
  ]);
  assert.equal(second.status, 0);
  assert.match((second.stdout || "") + (second.stderr || ""), /No migrations to apply/i);
  assert.deepEqual(query("SELECT name FROM d1_migrations ORDER BY id").map((row) => row.name), names);

  const pass = checkGate([
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--database",
    "REGISTRY",
  ]);
  assert.equal(pass.status, 0, (pass.stderr || "") + (pass.stdout || ""));
  assert.match(pass.stdout, /ok: REGISTRY matches/);

  // A pending local migration must fail closed even when the database is otherwise valid.
  const pendingDir = join(root, "pending-migrations");
  await mkdir(pendingDir, { recursive: true });
  for (const name of names) await copyFile(join(migrationsDir, name), join(pendingDir, name));
  const pendingName = `${String(names.length + 1).padStart(4, "0")}_pending_smoke.sql`;
  await writeFile(join(pendingDir, pendingName), "-- synthetic pending gate check\nSELECT 1;\n");
  const pending = checkGate([
    "--local",
    "--persist-to",
    persist,
    "--config",
    configPath,
    "--database",
    "REGISTRY",
    "--migrations",
    pendingDir,
  ]);
  assert.notEqual(pending.status, 0, "gate must fail when a local migration is pending");
  assert.match((pending.stderr || "") + (pending.stdout || ""), new RegExp(pendingName.replaceAll(".", "\\.")));

  assert.equal(query("PRAGMA foreign_keys")[0]?.foreign_keys, 1, "local D1 must enforce foreign keys");
  assert.deepEqual(query("PRAGMA foreign_key_check"), [], "migrations must leave no FK violations");

  const tables = new Set(
    query("SELECT name FROM sqlite_master WHERE type = 'table'").map((row) => row.name),
  );
  for (const table of [
    "d1_migrations",
    "tenants",
    "persons",
    "memberships",
    "registrations",
    "auth_invites",
    "auth_sessions",
    "auth_challenges",
    "auth_send_events",
    "oauth_families",
    "oauth_credentials",
    "language_preferences",
  ]) {
    assert.ok(tables.has(table), "missing table " + table);
  }
  const triggers = new Set(
    query("SELECT name FROM sqlite_master WHERE type = 'trigger'").map((row) => row.name),
  );
  for (const trigger of [
    "remember_registration",
    "discard_invite_challenge",
    "revoke_grants_on_removal",
    "revoke_grants_on_addition",
    "revoke_grants_on_update",
  ]) {
    assert.ok(triggers.has(trigger), "missing trigger " + trigger);
  }

  // Foreign-key rejection: an orphan membership must fail and leave no row.
  execute("INSERT INTO tenants(id, name, created_at) VALUES ('t-smoke', 'Smoke', 1)");
  execute("INSERT INTO persons(id, tenant_id, name, created_at) VALUES ('p-smoke', 't-smoke', 'Smoke', 1)");
  expectReject(
    "INSERT INTO memberships(email, tenant_id, person_id, role) VALUES ('orphan@example.test', 't-smoke', 'p-missing', 'member')",
    /FOREIGN KEY constraint failed/i,
    "orphan membership",
  );
  assert.equal(query("SELECT COUNT(*) AS n FROM memberships")[0].n, 0);

  // Foreign-key cascades and triggers on real local D1.
  execute("INSERT INTO auth_invites(email) VALUES ('cascade@example.test')");
  execute(
    "INSERT INTO auth_sessions(token_digest, email, expires_at, created_at) VALUES ('smoke-session', 'cascade@example.test', 10, 1)",
  );
  execute(
    "INSERT INTO auth_challenges(email, challenge_digest, expires_at, attempts, created_at) VALUES ('cascade@example.test', 'smoke-challenge', 10, 0, 1)",
  );
  execute(
    "INSERT INTO oauth_families(id, issuer, email, expires_at) VALUES ('smoke-family', 'https://smoke.test', 'cascade@example.test', -1)",
  );
  execute(
    "INSERT INTO oauth_credentials(hash, family, kind, challenge, expires_at, spent_by) VALUES ('smoke-hash', 'smoke-family', 'code', 'smoke-challenge', 10, NULL)",
  );
  execute("DELETE FROM auth_invites WHERE email = 'cascade@example.test'");
  assert.equal(query("SELECT COUNT(*) AS n FROM auth_sessions WHERE email = 'cascade@example.test'")[0].n, 0);
  assert.equal(query("SELECT COUNT(*) AS n FROM auth_challenges WHERE email = 'cascade@example.test'")[0].n, 0);
  assert.equal(query("SELECT COUNT(*) AS n FROM oauth_families WHERE email = 'cascade@example.test'")[0].n, 0);
  assert.equal(query("SELECT COUNT(*) AS n FROM oauth_credentials WHERE family = 'smoke-family'")[0].n, 0);

  execute("INSERT INTO auth_invites(email) VALUES ('member@example.test')");
  execute(
    "INSERT INTO oauth_families(id, issuer, email, expires_at) VALUES ('smoke-member-family', 'https://smoke.test', 'member@example.test', -1)",
  );
  execute(
    "INSERT INTO memberships(email, tenant_id, person_id, role) VALUES ('member@example.test', 't-smoke', 'p-smoke', 'member')",
  );
  assert.equal(query("SELECT COUNT(*) AS n FROM oauth_families WHERE email = 'member@example.test'")[0].n, 0);
  assert.equal(query("SELECT COUNT(*) AS n FROM registrations WHERE email = 'member@example.test'")[0].n, 1);

  execute(
    "INSERT INTO oauth_families(id, issuer, email, expires_at) VALUES ('smoke-member-family-2', 'https://smoke.test', 'member@example.test', -1)",
  );
  execute("DELETE FROM memberships WHERE email = 'member@example.test'");
  assert.equal(query("SELECT COUNT(*) AS n FROM oauth_families WHERE email = 'member@example.test'")[0].n, 0);
  assert.equal(query("SELECT COUNT(*) AS n FROM registrations WHERE email = 'member@example.test'")[0].n, 1);

  expectReject(
    "INSERT INTO auth_invites(email) VALUES ('MixedCase@example.test')",
    /CHECK constraint failed|must be normalized/i,
    "unnormalized invite",
  );
  assert.deepEqual(query("PRAGMA foreign_key_check"), [], "smoke operations must leave no FK violations");

  console.log(
    `ok: real local Wrangler applied ${names.length} migrations, verified FK checks/cascades/triggers, and gate pass/fail-closed behavior`,
  );
}

main()
  .catch((error) => {
    console.error("Migration verification failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => {
    rmSync(root, { recursive: true, force: true });
  });
