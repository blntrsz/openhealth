// Native MCP startup concurrency check on fresh SQLite databases.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const binary = process.argv[2];
if (!binary) throw new Error("Usage: node scripts/check-startup-concurrency.mjs /path/to/openhealth-mcp");
const binaryPath = resolve(binary);
if (!existsSync(binaryPath)) throw new Error("Native MCP binary not found: " + binaryPath);

const rounds = Number(process.env.OPENHEALTH_STARTUP_ROUNDS ?? 25);
const processes = Number(process.env.OPENHEALTH_STARTUP_PROCESSES ?? 5);
const timeoutMs = Number(process.env.OPENHEALTH_STARTUP_TIMEOUT_MS ?? 15000);
const dir = await mkdtemp(join(tmpdir(), "openhealth-startup-concurrency-"));
const configDir = join(dir, "config");
await mkdir(configDir, { recursive: true });

function openOne(db, label) {
  const child = spawn(binaryPath, [], {
    env: {
      ...process.env,
      OPENHEALTH_DB: db,
      OPENHEALTH_CONFIG_DIR: configDir,
    },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let settled = false;
  return new Promise((resolveOpen) => {
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.kill("SIGKILL"); } catch {}
      resolveOpen({ label, ...result });
    };
    const timer = setTimeout(
      () => finish({ ok: false, timeout: true, stderr: stderr.trim() }),
      timeoutMs,
    );
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.includes("\n")) finish({ ok: true, stderr: stderr.trim() });
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-8192);
    });
    child.on("error", (error) => finish({ ok: false, error: String(error), stderr: stderr.trim() }));
    child.once("exit", (code, signal) => {
      if (!settled) {
        finish({
          ok: false,
          code,
          signal,
          error: "process exited before initialize response",
          stderr: stderr.trim(),
        });
      }
    });
    const message = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "startup-concurrency", version: "1" },
      },
    };
    child.stdin.write(JSON.stringify(message) + "\n");
  });
}

let exitCode = 1;
const started = Date.now();
try {
  const failures = [];
  for (let round = 0; round < rounds; round += 1) {
    const db = join(dir, "round-" + round + ".sqlite3");
    const results = await Promise.all(
      Array.from({ length: processes }, (_, index) => openOne(db, "r" + round + "p" + index)),
    );
    for (const result of results) if (!result.ok) failures.push({ round, ...result });
    for (const suffix of ["", "-wal", "-shm"]) {
      await rm(db + suffix, { force: true });
    }
    assert.equal(
      failures.length,
      0,
      "startup failures: " + JSON.stringify(failures, null, 2),
    );
  }
  console.log(
    "startup concurrency: " + rounds + " rounds x " + processes +
    " processes passed in " + (Date.now() - started) + "ms",
  );
  exitCode = 0;
} finally {
  await rm(dir, { recursive: true, force: true });
}
process.exit(exitCode);
