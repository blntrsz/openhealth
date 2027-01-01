#!/usr/bin/env node
// Fail-closed, read-only D1 migration status gate.
//
// This script never creates tables, applies migrations, or runs
// "wrangler d1 migrations list" (that command creates d1_migrations). It only
// runs one constant SELECT against the existing migration table and compares
// the result with the local migration files.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { listLocalMigrations, migrationSelectSql, migrationTable } from "./migration-lib.mjs";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerBin = resolve(cloudDir, "node_modules/wrangler/bin/wrangler.js");
const USAGE = `Usage: node scripts/check-migrations.mjs [options]

Options:
  --config <path>     Wrangler config (default: wrangler.toml)
  --database <name>   D1 binding or database name (default: REGISTRY)
  --migrations <dir>  Local migrations directory (default: migrations)
  --local             Check a local Wrangler D1 database instead of --remote
  --persist-to <dir>  Local persistence directory (required with --local)
  --help              Show this help

Remote mode is read-only: it executes only
  SELECT name FROM d1_migrations ORDER BY id
through the pinned Wrangler CLI and fails closed if the query, authentication,
or exact local/remote migration match cannot be verified.`;

function fail(message) {
  console.error("Migration gate failed: " + message);
  process.exitCode = 1;
}

function parseArgs(argv) {
  const options = {
    config: "wrangler.toml",
    database: "REGISTRY",
    migrations: "migrations",
    local: false,
    persistTo: undefined,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === "--local") {
      options.local = true;
    } else if (arg === "--config" || arg === "--database" || arg === "--migrations" || arg === "--persist-to") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error("Missing value for " + arg);
      i += 1;
      if (arg === "--config") options.config = value;
      else if (arg === "--database") options.database = value;
      else if (arg === "--migrations") options.migrations = value;
      else options.persistTo = value;
    } else {
      throw new Error("Unknown argument: " + arg);
    }
  }
  if (options.local && !options.persistTo) {
    throw new Error("--local requires --persist-to <dir>");
  }
  if (!options.local && options.persistTo) {
    throw new Error("--persist-to is only valid with --local");
  }
  return options;
}

async function validateConfig(configPath, database, local) {
  if (!existsSync(configPath)) throw new Error("Config not found: " + configPath);
  const text = await readFile(configPath, "utf8");
  if (!local && text.includes("REPLACE_WITH_D1_DATABASE_ID")) {
    throw new Error("Config still contains the placeholder database id");
  }
  if (configPath.endsWith(".json")) {
    let config;
    try {
      config = JSON.parse(text);
    } catch {
      throw new Error("Config is not valid JSON: " + configPath);
    }
    const entries = Array.isArray(config.d1_databases) ? config.d1_databases : [];
    const matches = entries.filter((entry) => entry && entry.binding === database);
    if (matches.length !== 1) {
      throw new Error(`Expected exactly one D1 binding named ${database} in ${configPath}`);
    }
    if (!local && !/^[a-f0-9-]{36}$/.test(String(matches[0].database_id ?? ""))) {
      throw new Error(`D1 binding ${database} does not have a valid database id`);
    }
  }
}

function redact(text, secrets) {
  let value = String(text ?? "");
  for (const secret of secrets) {
    if (secret && secret.length > 3) value = value.split(secret).join("[redacted]");
  }
  return value.replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/g, "Bearer [redacted]");
}

function parseD1Rows(stdout) {
  const text = String(stdout ?? "").trim();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Wrangler did not return pure JSON");
  }
  if (!Array.isArray(parsed) || parsed.length !== 1) {
    throw new Error("Unexpected D1 result envelope");
  }
  const [entry] = parsed;
  if (!entry || entry.success !== true || !Array.isArray(entry.results)) {
    throw new Error("D1 query did not succeed");
  }
  return entry.results.map((row) => {
    if (!row || typeof row.name !== "string" || row.name.length === 0) {
      throw new Error("Unexpected migration row shape");
    }
    return row.name;
  });
}

function compareMigrations(local, applied, database) {
  const localSet = new Set(local);
  const appliedSet = new Set(applied);
  if (appliedSet.size !== applied.length) throw new Error("Remote migration list contains duplicate names");
  const pending = local.filter((name) => !appliedSet.has(name));
  const unexpected = applied.filter((name) => !localSet.has(name));
  if (unexpected.length > 0) {
    throw new Error(`Remote database ${database} has migrations not present locally: ${unexpected.join(", ")}`);
  }
  if (pending.length > 0) {
    throw new Error(`Database ${database} has pending migrations: ${pending.join(", ")}`);
  }
  if (local.length !== applied.length || local.some((name, index) => applied[index] !== name)) {
    throw new Error(`Remote migration order does not match local order for ${database}`);
  }
}

async function main() {
  if (!existsSync(wranglerBin)) {
    throw new Error("Wrangler is not installed; run npm ci in openhealth/cloud");
  }
  const options = parseArgs(process.argv.slice(2));
  const configPath = resolve(process.cwd(), options.config);
  const migrationsDir = resolve(process.cwd(), options.migrations);
  const local = await listLocalMigrations(migrationsDir);
  await validateConfig(configPath, options.database, options.local);

  const args = [
    "d1",
    "execute",
    options.database,
    options.local ? "--local" : "--remote",
    ...(options.local ? ["--persist-to", resolve(process.cwd(), options.persistTo)] : []),
    "--config",
    configPath,
    "--json",
    "--command",
    migrationSelectSql(),
  ];
  const result = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd: cloudDir,
    env: {
      ...process.env,
      WRANGLER_HIDE_BANNER: "true",
      WRANGLER_SEND_METRICS: "false",
      NO_COLOR: "1",
    },
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
    timeout: 120_000,
  });
  const secrets = [process.env.CLOUDFLARE_API_TOKEN, process.env.OPENHEALTH_D1_READ_TOKEN];
  if (result.error) {
    throw new Error("Could not run Wrangler: " + redact(result.error.message, secrets));
  }
  if (result.status !== 0) {
    const detail = redact((result.stderr || result.stdout || "").trim(), secrets).slice(0, 800);
    throw new Error(`Wrangler read-only migration query failed (exit ${result.status}): ${detail}`);
  }
  let applied;
  try {
    applied = parseD1Rows(result.stdout);
  } catch (error) {
    const detail = redact((result.stdout || "").trim(), secrets).slice(0, 300);
    throw new Error(error.message + (detail ? `: ${detail}` : ""));
  }
  compareMigrations(local, applied, options.database);
  console.log(
    `ok: ${options.database} matches ${local.length} local migrations (${migrationTable()}, read-only ${options.local ? "local" : "remote"} check)`,
  );
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
