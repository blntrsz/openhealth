import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmPath = resolve(cloudDir, "src/openhealth.wasm");

async function sourceModules(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sourceModules(full)));
    else if (entry.name.endsWith(".js")) {
      const rel = relative(cloudDir, full).replaceAll("\\", "/");
      out.push({ type: "ESModule", path: rel, contents: await readFile(full, "utf8") });
    }
  }
  return out;
}

const probeModule = `
import { DurableObject } from "cloudflare:workers";
import { createStore, migrateStore } from "./src/wasm.js";

export class MigrationProbe extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
  }

  seed(statements) {
    this.ctx.storage.transactionSync(() => {
      for (const statement of statements) {
        if (Array.isArray(statement)) {
          const [sql, ...params] = statement;
          this.ctx.storage.sql.exec(sql, ...params);
        } else {
          this.ctx.storage.sql.exec(statement);
        }
      }
    });
    return true;
  }

  upgrade() {
    try {
      this.ctx.storage.transactionSync(() => {
        createStore(this.ctx.storage.sql);
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  }

  migrateCustom(schemas) {
    try {
      this.ctx.storage.transactionSync(() => {
        migrateStore(this.ctx.storage.sql, schemas);
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  }

  query(sql, params = []) {
    return this.ctx.storage.sql.exec(sql, ...params).toArray().map((row) => ({ ...row }));
  }

  tryExec(sql, params = []) {
    try {
      this.ctx.storage.sql.exec(sql, ...params);
      return true;
    } catch {
      return false;
    }
  }

  weightList(person, cursor = null) {
    return this.ctx.storage.transactionSync(() => {
      const dispatch = createStore(this.ctx.storage.sql);
      return dispatch(person, "weight.list", { cursor }, 1700000000000);
    });
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/call") return new Response("probe");
    const { method, args } = await request.json();
    try {
      const stub = env.PROBE.getByName("migration-probe");
      return Response.json(await stub[method](...args));
    } catch (error) {
      return Response.json({ error: String(error) }, { status: 500 });
    }
  },
};
`;

async function createProbe() {
  if (!existsSync(wasmPath)) throw new Error("Missing cloud/src/openhealth.wasm");
  const modules = await sourceModules(resolve(cloudDir, "src"));
  modules.unshift({ type: "ESModule", path: "migration-probe.js", contents: probeModule });
  modules.push({ type: "CompiledWasm", path: "src/openhealth.wasm", contents: await readFile(wasmPath) });
  const mf = new Miniflare({
    workers: [
      {
        name: "migration-probe",
        modules,
        modulesRoot: cloudDir,
        compatibilityDate: "2026-07-01",
        durableObjects: { PROBE: { className: "MigrationProbe", useSQLite: true } },
      },
    ],
  });
  const call = async (method, ...args) => {
    const response = await mf.dispatchFetch("http://localhost/call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, args }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(method + ": " + response.status + " " + text);
    return JSON.parse(text);
  };
  return {
    mf,
    call,
    sql: (method, ...args) => call(method, ...args),
  };
}

const LEGACY_WEIGHT = [
  `CREATE TABLE weight_events (
    id INTEGER PRIMARY KEY,
    person TEXT NOT NULL,
    target INTEGER REFERENCES weight_events(id),
    kg REAL NOT NULL CHECK (kg > 0),
    occurred_ms INTEGER NOT NULL
  )`,
  `CREATE INDEX weight_stream ON weight_events(person, target, id)`,
];

const VERSION_ONE = [
  "CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
  ["INSERT INTO schema_meta(key, value) VALUES ('version', ?)", "1"],
];

test("fresh Durable Object store migrates once and later opens execute no DDL", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.deepEqual(await sql("upgrade"), { ok: true });
  const version = await sql("query", "SELECT value FROM schema_meta WHERE key = 'version'");
  assert.deepEqual(version, [{ value: "2" }]);
  const tables = await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '%_events' ORDER BY name");
  assert.deepEqual(tables.map((row) => row.name), [
    "lab_events",
    "meal_events",
    "medication_events",
    "weight_events",
    "workout_events",
  ]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'weight_requests'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_stream'")).length, 1);
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), [
    { key: "weekly-index:medication_events", value: "1" },
    { key: "weekly-index:weight_events", value: "1" },
  ]);
  for (const name of ["weight_time", "medication_snapshot_range"]) {
    assert.equal((await sql("query",
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", [name])).length, 1, name);
  }

  for (const name of ["weight_stream", "weight_time", "medication_snapshot_range"]) {
    assert.equal(await sql("tryExec", "DROP INDEX " + name), true, name);
  }
  assert.deepEqual(await sql("upgrade"), { ok: true });
  for (const name of ["weight_stream", "weight_time", "medication_snapshot_range"]) {
    assert.equal((await sql("query",
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", [name])).length, 0, name);
  }
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), [
    { key: "weekly-index:medication_events", value: "1" },
    { key: "weekly-index:weight_events", value: "1" },
  ]);
});

test("version 1 Durable Object upgrade preserves rows ids indexes extras and self-FK", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.equal(await sql("seed", [
    ...VERSION_ONE,
    ...LEGACY_WEIGHT,
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 1, "p", null, 70, 100],
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 2, "p", 1, 71, 200],
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 3, "p", 1, 72, 300],
    `CREATE TABLE lab_events (
      id INTEGER PRIMARY KEY,
      person TEXT NOT NULL,
      laboratory TEXT NOT NULL,
      external_id TEXT NOT NULL,
      revision INTEGER NOT NULL,
      collected_ns INTEGER NOT NULL,
      recorded_ns INTEGER NOT NULL,
      kind TEXT NOT NULL,
      reason TEXT,
      body TEXT
    )`,
    "CREATE INDEX lab_timeline ON lab_events(person, revision, collected_ns, id)",
    ["INSERT INTO lab_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      "9007199254740993", "p", "Lab", "ext", 1, 1000, 1000, "recorded", null,
      JSON.stringify({ laboratory: "Lab", externalId: "ext" })],
    ["CREATE TABLE lab_summary_cache (person TEXT NOT NULL, biomarker TEXT NOT NULL, summary TEXT NOT NULL, PRIMARY KEY (person, biomarker))"],
    ["INSERT INTO lab_summary_cache VALUES ('keep', 'glucose', 'summary')"],
    ["CREATE TABLE lab_favorites (person_id TEXT NOT NULL, biomarker TEXT NOT NULL, PRIMARY KEY (person_id, biomarker))"],
    ["INSERT INTO lab_favorites VALUES ('keep', 'glucose')"],
  ]), true);

  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.deepEqual(await sql("query", "SELECT value FROM schema_meta WHERE key = 'version'"), [{ value: "2" }]);

  const rows = await sql("query",
    "SELECT id, person, target, kg, occurred_ms FROM weight_events ORDER BY id");
  assert.deepEqual(rows, [
    { id: 1, person: "p", target: null, kg: 70, occurred_ms: 100 },
    { id: 2, person: "p", target: 1, kg: 71, occurred_ms: 200 },
    { id: 3, person: "p", target: 1, kg: 72, occurred_ms: 300 },
  ]);
  assert.equal((await sql("query",
    "SELECT * FROM lab_summary_cache WHERE person = 'keep'")).length, 1);
  assert.equal((await sql("query",
    "SELECT * FROM lab_favorites WHERE person_id = 'keep'")).length, 1);
  assert.deepEqual(await sql("query",
    "SELECT CAST(id AS TEXT) AS id, laboratory, external_id, revision, kind FROM lab_events"), [
    { id: "9007199254740993", laboratory: "Lab", external_id: "ext", revision: 1, kind: "recorded" },
  ]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'lab_timeline' AND tbl_name = 'lab_events'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'lab_events_by_id' AND tbl_name = 'lab_events'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_stream' AND tbl_name = 'weight_events'")).length, 1);
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), [
    { key: "weekly-index:medication_events", value: "1" },
    { key: "weekly-index:weight_events", value: "1" },
  ]);
  for (const name of ["weight_time", "medication_snapshot_range"]) {
    assert.equal((await sql("query",
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", [name])).length, 1, name);
  }
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'weight_events' ORDER BY name")).length, 2);
  for (const name of ["lab_events", "meal_events", "medication_events", "workout_events"]) {
    assert.equal((await sql("query",
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [name])).length, 1, name);
  }

  // Self-FK and the same-person trigger reject orphan, cross-person and
  // correction-target inserts after rebuilding the table.
  assert.equal(await sql("tryExec",
    "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)",
    ["p", 999, 73, 400]), false);
  assert.equal(await sql("tryExec",
    "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)",
    ["q", 1, 73, 400]), false);
  assert.equal(await sql("tryExec",
    "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)",
    ["p", 2, 73, 400]), false);
  assert.equal(await sql("tryExec",
    "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)",
    ["p", 1, 73, 400]), true);

  const listed = await sql("weightList", "p");
  assert.equal(listed.ok, true, JSON.stringify(listed));
  assert.deepEqual(listed.value.items.map((item) => [item.id, item.kg]), [[1, 73]]);
});

test("failed Durable Object migration rolls back the rebuild and metadata", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.equal(await sql("seed", [
    ...VERSION_ONE,
    ...LEGACY_WEIGHT,
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 1, "p", null, 70, 100],
    // Legacy FK allowed cross-person targets; the strengthened schema rejects it.
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 2, "q", 1, 71, 200],
  ]), true);

  const failed = await sql("upgrade");
  assert.equal(failed.ok, false);
  assert.deepEqual(await sql("query", "SELECT value FROM schema_meta WHERE key = 'version'"), [{ value: "1" }]);
  const rows = await sql("query", "SELECT id, person, target, kg FROM weight_events ORDER BY id");
  assert.deepEqual(rows, [
    { id: 1, person: "p", target: null, kg: 70 },
    { id: 2, person: "q", target: 1, kg: 71 },
  ]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'weight_requests'")).length, 0);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__legacy_weight_events'")).length, 0);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_stream' AND tbl_name = 'weight_events'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'weight_events'")).length, 0);
});

test("future Durable Object schema versions fail closed without changing storage", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.equal(await sql("seed", [
    "CREATE TABLE schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    ["INSERT INTO schema_meta(key, value) VALUES ('version', ?)", "3"],
    ...LEGACY_WEIGHT,
    ["INSERT INTO weight_events VALUES (?, ?, ?, ?, ?)", 1, "p", null, 70, 100],
  ]), true);

  const failed = await sql("upgrade");
  assert.equal(failed.ok, false);
  assert.deepEqual(await sql("query", "SELECT value FROM schema_meta WHERE key = 'version'"), [{ value: "3" }]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'weight_requests'")).length, 0);
  assert.deepEqual(await sql("query", "SELECT id, person, target, kg FROM weight_events"), [
    { id: 1, person: "p", target: null, kg: 70 },
  ]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_stream'")).length, 1);
});

test("version 2 Durable Object store re-upgrades with lost markers and generated workout column", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.equal(await sql("seed", [
    ["INSERT INTO workout_events (seq,person,person_seq,request,command,entity,revision,recorded_ns,day,retracted,body) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      1, "p", 1, "r", '{"type":"log"}', "1", 1, 123, "2026-07-01", 0,
      '{"id":"1","revision":1,"retracted":0,"workout":{"day":"2026-07-01"}}'],
    ["INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES ('p', NULL, 70, 100)"],
    ["INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES ('p', 1, 71, 200)"],
    ["INSERT INTO weight_requests(person, request, command, target_id, kg, measurement_id, occurred_ms) VALUES ('p', 'req-1', 'log', 0, 70, 1, 100)"],
  ]), true);
  assert.deepEqual(await sql("query", "SELECT seq, entity_num FROM workout_events"), [
    { seq: 1, entity_num: 1 },
  ]);

  assert.equal(await sql("tryExec", "DELETE FROM schema_meta WHERE key LIKE 'table:%'"), true);
  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.deepEqual(await sql("query", "SELECT seq, entity_num FROM workout_events"), [
    { seq: 1, entity_num: 1 },
  ]);
  assert.deepEqual(await sql("query", "SELECT id, target, kg FROM weight_events ORDER BY id"), [
    { id: 1, target: null, kg: 70 },
    { id: 2, target: 1, kg: 71 },
  ]);
  assert.deepEqual(await sql("query", "SELECT request, measurement_id FROM weight_requests"), [
    { request: "req-1", measurement_id: 1 },
  ]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'workout_entity_num'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '__legacy_%'")).length, 0);

  assert.equal(await sql("tryExec", "DROP TABLE schema_meta"), true);
  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.deepEqual(await sql("query", "SELECT value FROM schema_meta WHERE key = 'version'"), [{ value: "2" }]);
  assert.deepEqual(await sql("query", "SELECT seq, entity_num FROM workout_events"), [
    { seq: 1, entity_num: 1 },
  ]);
  assert.deepEqual(await sql("query", "SELECT request, measurement_id FROM weight_requests"), [
    { request: "req-1", measurement_id: 1 },
  ]);
});

test("version 2 Durable Object store backfills weekly indexes without rebuilding tables", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.equal(await sql("seed", [
    ["INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)", "p", null, 70, 100],
    ["INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES (?, ?, ?, ?)", "p", 1, 71, 200],
  ]), true);
  const before = await sql("query",
    "SELECT name, rootpage, sql FROM sqlite_master " +
    "WHERE type = 'table' AND name IN ('weight_events', 'medication_events') ORDER BY name");

  // Simulate an existing version 2 store opened before weekly indexes existed.
  for (const statement of [
    "DROP INDEX weight_time",
    "DROP INDEX medication_snapshot_range",
    "DELETE FROM schema_meta WHERE key LIKE 'weekly-index:%'",
  ]) {
    assert.equal(await sql("tryExec", statement), true, statement);
  }

  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.deepEqual(await sql("query",
    "SELECT name, rootpage, sql FROM sqlite_master " +
    "WHERE type = 'table' AND name IN ('weight_events', 'medication_events') ORDER BY name"), before);
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), [
    { key: "weekly-index:medication_events", value: "1" },
    { key: "weekly-index:weight_events", value: "1" },
  ]);
  for (const name of ["weight_time", "medication_snapshot_range"]) {
    assert.equal((await sql("query",
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", [name])).length, 1, name);
  }
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_stream'")).length, 1);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'weight_events'")).length, 2);

  // Stamped markers suppress all later DDL, including lost-index repair.
  assert.equal(await sql("tryExec", "DROP INDEX weight_time"), true);
  assert.deepEqual(await sql("upgrade"), { ok: true });
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_time'")).length, 0);
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), [
    { key: "weekly-index:medication_events", value: "1" },
    { key: "weekly-index:weight_events", value: "1" },
  ]);
});

test("failed weekly index backfill rolls back additive DDL and markers", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.deepEqual(await sql("upgrade"), { ok: true });
  const before = await sql("query",
    "SELECT name, rootpage, sql FROM sqlite_master " +
    "WHERE type = 'table' AND name IN ('weight_events', 'medication_events') ORDER BY name");
  for (const statement of [
    "DROP INDEX weight_time",
    "DROP INDEX medication_snapshot_range",
    "DELETE FROM schema_meta WHERE key LIKE 'weekly-index:%'",
  ]) {
    assert.equal(await sql("tryExec", statement), true, statement);
  }
  // The conflicting view makes the second weekly index fail after the first succeeds.
  assert.equal(await sql("seed", [
    "CREATE VIEW medication_snapshot_range AS SELECT 1 AS blocker",
  ]), true);

  const failed = await sql("upgrade");
  assert.equal(failed.ok, false);
  assert.match(failed.error, /medication_snapshot_range/);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'weight_time'")).length, 0);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'view' AND name = 'medication_snapshot_range'")).length, 1);
  assert.deepEqual(await sql("query",
    "SELECT key, value FROM schema_meta WHERE key LIKE 'weekly-index:%' ORDER BY key"), []);
  assert.deepEqual(await sql("query",
    "SELECT value FROM schema_meta WHERE key = 'version'"), [{ value: "2" }]);
  assert.deepEqual(await sql("query",
    "SELECT name, rootpage, sql FROM sqlite_master " +
    "WHERE type = 'table' AND name IN ('weight_events', 'medication_events') ORDER BY name"), before);
});

test("Durable Object migration fails closed when referencing child rows exist", async (t) => {
  const { mf, sql } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  assert.equal(await sql("seed", [
    `CREATE TABLE custom_events (id INTEGER PRIMARY KEY, value REAL NOT NULL)`,
    `CREATE TABLE custom_children (
      id INTEGER PRIMARY KEY,
      parent_id INTEGER NOT NULL REFERENCES custom_events(id) ON DELETE CASCADE
    )`,
    "INSERT INTO custom_events VALUES (1, 10)",
    "INSERT INTO custom_children VALUES (1, 1)",
  ]), true);
  const target = [`
    CREATE TABLE IF NOT EXISTS custom_events (
      id INTEGER PRIMARY KEY,
      value REAL NOT NULL CHECK (value > 0)
    );
    CREATE INDEX IF NOT EXISTS custom_stream ON custom_events(value, id);
    CREATE TABLE IF NOT EXISTS custom_children (
      id INTEGER PRIMARY KEY,
      parent_id INTEGER NOT NULL REFERENCES custom_events(id) ON DELETE CASCADE
    );
  `];
  const failed = await sql("migrateCustom", target);
  assert.equal(failed.ok, false);
  assert.deepEqual(await sql("query", "SELECT id, value FROM custom_events"), [{ id: 1, value: 10 }]);
  assert.deepEqual(await sql("query", "SELECT id, parent_id FROM custom_children"), [{ id: 1, parent_id: 1 }]);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'custom_stream'")).length, 0);
  assert.equal((await sql("query",
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_meta'")).length, 0);
});
