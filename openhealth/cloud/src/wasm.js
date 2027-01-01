import { sqlImport } from "./sql.js";
import { shouldRetryExport } from "./wasm-retry.js";
import wasmModule from "./openhealth.wasm";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const INITIAL_OUTPUT_BYTES = 262144;
const MAX_OUTPUT_ATTEMPTS = 5;
const INTERNAL_ERROR_CODES = new Set([
  "Internal",
  "WasmAllocationFailed",
  "MissingWasmExport",
  "OutputTooLarge",
]);

function storageError() {
  return { ok: false, error: "Storage" };
}

function instantiate(db) {
  const host_sql = sqlImport(db, () => instance.exports.memory);
  const instance = new WebAssembly.Instance(wasmModule, { env: { host_sql } });
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();
  return wasm;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isEnvelope(value) {
  if (!isObject(value) || typeof value.ok !== "boolean") return false;
  if (value.ok) return Object.prototype.hasOwnProperty.call(value, "value");
  return typeof value.error === "string" && value.error.length > 0;
}

function normalizeError(code) {
  if (code === "MalformedInput") return "InvalidInput";
  if (INTERNAL_ERROR_CODES.has(code)) return "Storage";
  return code;
}

export function createWasmRuntime(createInstance) {
  let wasm;
  function call(name, input) {
    try {
      wasm ??= createInstance();
      const fn = wasm[name];
      if (typeof fn !== "function") return storageError();
      const bytes = encoder.encode(JSON.stringify(input));
      const inPtr = wasm.blood_alloc(bytes.length, 16) >>> 0;
      if (!inPtr) return storageError();
      new Uint8Array(wasm.memory.buffer, inPtr, bytes.length).set(bytes);

      let result = storageError();
      for (let attempt = 0; attempt < MAX_OUTPUT_ATTEMPTS; attempt++) {
        // Only allowlisted read-only exports may repeat; dispatch writes events.
        const effectful = name === "openhealth_dispatch";
        const size = effectful ? 4194304 : INITIAL_OUTPUT_BYTES * 2 ** attempt;
        const outPtr = wasm.blood_alloc(size, 16) >>> 0;
        if (!outPtr) break;
        const written = fn(inPtr, bytes.length, outPtr, size);
        if (Number.isInteger(written) && written >= 0 && written <= size) {
          const raw = new Uint8Array(wasm.memory.buffer, outPtr, written);
          const parsed = JSON.parse(decoder.decode(raw));
          if (isEnvelope(parsed)) {
            result = parsed.ok ? parsed : { ok: false, error: normalizeError(parsed.error) };
          }
        }
        wasm.blood_free(outPtr, size);
        if (!shouldRetryExport(name, written)) break;
      }
      wasm.blood_free(inPtr, bytes.length);
      return result;
    } catch {
      // Blood 0.0.27+ retires wasm32 instances after a trap or escaping host
      // exception and rejects re-entry into exports and blood_alloc/blood_free.
      // Leave outstanding buffers unfreed instead of retrapping in cleanup
      // (which would mask the original failure), and recreate on next call.
      wasm = undefined;
      return storageError();
    }
  }

  return { call };
}

const SCHEMA_VERSION = 2;
const SCHEMA_VERSION_TEXT = String(SCHEMA_VERSION);
const WEEKLY_INDEX_VERSION = "1";
const WEEKLY_INDEXES = [
  { table: "weight_events", index: "weight_time" },
  { table: "medication_events", index: "medication_snapshot_range" },
];

function quoteIdentifier(name) {
  return '"' + String(name).replaceAll('"', '""') + '"';
}

function tableExists(db, table) {
  return db.exec(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    table,
  ).toArray().length > 0;
}

function storedSchemaVersion(db) {
  if (!tableExists(db, "schema_meta")) return null;
  const rows = db.exec("SELECT value FROM schema_meta WHERE key = 'version'").toArray();
  if (rows.length !== 1 || rows[0].value === null || rows[0].value === undefined) {
    throw new Error("Unsupported OpenHealth schema");
  }
  return String(rows[0].value);
}

function storedTableVersion(db, table) {
  const rows = db.exec(
    "SELECT value FROM schema_meta WHERE key = ?",
    "table:" + table,
  ).toArray();
  if (rows.length === 0) return null;
  if (rows.length !== 1 || rows[0].value === null || rows[0].value === undefined) {
    throw new Error("Unsupported OpenHealth schema");
  }
  return String(rows[0].value);
}

function setTableVersion(db, table) {
  db.exec(
    "INSERT INTO schema_meta(key, value) VALUES (?, ?) " +
    "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    "table:" + table,
    SCHEMA_VERSION_TEXT,
  );
}

function storedWeeklyIndexVersion(db, table) {
  const rows = db.exec(
    "SELECT value FROM schema_meta WHERE key = ?",
    "weekly-index:" + table,
  ).toArray();
  if (rows.length === 0) return null;
  if (rows.length !== 1 || rows[0].value === null || rows[0].value === undefined) {
    throw new Error("Unsupported OpenHealth weekly index marker");
  }
  return String(rows[0].value);
}

function setWeeklyIndexVersion(db, table) {
  db.exec(
    "INSERT INTO schema_meta(key, value) VALUES (?, ?) " +
    "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    "weekly-index:" + table,
    WEEKLY_INDEX_VERSION,
  );
}

function eventTableName(ddl) {
  const tables = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_][A-Za-z0-9_]*)/gi;
  let match;
  while ((match = tables.exec(ddl)) !== null) {
    if (match[1].endsWith("_events")) return match[1];
  }
  throw new Error("OpenHealth schema has no event table");
}

function tableColumns(db, table) {
  const rows = db.exec(
    "PRAGMA table_info(" + quoteIdentifier(table) + ")",
  ).toArray();
  if (rows.length === 0) throw new Error("OpenHealth table has no columns");
  return rows.map((row) => quoteIdentifier(row.name));
}

function hasReferencingRows(db, table) {
  const tables = db.exec(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  ).toArray();
  for (const row of tables) {
    const child = String(row.name);
    if (child === table) continue;
    const keys = db.exec(
      "PRAGMA foreign_key_list(" + quoteIdentifier(child) + ")",
    ).toArray();
    if (!keys.some((key) => String(key.table) === table)) continue;
    const present = db.exec(
      "SELECT 1 AS present FROM " + quoteIdentifier(child) + " LIMIT 1",
    ).toArray();
    if (present.length > 0) return true;
  }
  return false;
}

function weeklyIndexDDL(ddl, table, index) {
  const pattern = new RegExp(
    "CREATE\\s+INDEX\\s+IF\\s+NOT\\s+EXISTS\\s+" + index +
      "\\s+ON\\s+" + table + "\\s*\\([^)]*\\)\\s*;?",
    "i",
  );
  const match = ddl.match(pattern);
  if (!match) throw new Error("OpenHealth schema is missing weekly index " + index);
  return match[0];
}

function migrateWeeklyIndexes(db, entries, rebuiltTables) {
  for (const { table, index } of WEEKLY_INDEXES) {
    const entry = entries.find((candidate) => candidate.table === table);
    if (!entry) continue;
    const marker = storedWeeklyIndexVersion(db, table);
    if (marker === WEEKLY_INDEX_VERSION) continue;
    if (marker !== null) {
      throw new Error("Unsupported OpenHealth weekly index version: " + marker);
    }
    const ddl = weeklyIndexDDL(entry.ddl, table, index);
    if (!rebuiltTables.has(table)) {
      db.exec(ddl);
    }
    setWeeklyIndexVersion(db, table);
  }
}

/**
 * Upgrade an OpenHealth Durable Object store to the current schema version.
 * MUST be called inside DurableObjectStorage.transactionSync so the schema and
 * row rebuild rolls back atomically on any failure.
 */
export function migrateStore(db, schemas) {
  const version = storedSchemaVersion(db);
  if (version !== null && version !== "1" && version !== SCHEMA_VERSION_TEXT) {
    throw new Error("Unsupported OpenHealth schema version: " + version);
  }

  const entries = schemas.map((ddl) => {
    if (typeof ddl !== "string") throw new Error("Invalid OpenHealth schema");
    return { ddl, table: eventTableName(ddl) };
  });
  const pending = [];
  for (const entry of entries) {
    const marker = version === null ? null : storedTableVersion(db, entry.table);
    if (marker === SCHEMA_VERSION_TEXT) continue;
    if (marker !== null && marker !== "1") {
      throw new Error("Unsupported OpenHealth schema version: " + marker);
    }
    pending.push(entry);
  }
  const rebuiltTables = new Set();
  if (pending.length > 0 || version !== SCHEMA_VERSION_TEXT) {
    db.exec("CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    for (const { ddl, table } of pending) {
      if (tableExists(db, table)) {
        const legacy = "__legacy_" + table;
        if (tableExists(db, legacy)) throw new Error("Incomplete OpenHealth migration");
        const quotedTable = quoteIdentifier(table);
        const quotedLegacy = quoteIdentifier(legacy);
        // Dropping a parent with referencing child rows can cascade-delete or
        // reject them; fail closed instead of losing data such as requests.
        if (hasReferencingRows(db, table)) {
          throw new Error("OpenHealth migration would affect referencing rows");
        }
        const columns = tableColumns(db, table);
        const columnList = columns.join(", ");
        // Stage only ordinary columns; generated columns are recomputed when the
        // target schema is recreated. Free old indexes/triggers via DROP TABLE.
        db.exec("CREATE TABLE " + quotedLegacy + " (" + columnList + ")");
        db.exec(
          "INSERT INTO " + quotedLegacy + " (" + columnList + ")" +
          " SELECT " + columnList + " FROM " + quotedTable,
        );
        db.exec("DROP TABLE " + quotedTable);
        db.exec(ddl);
        db.exec(
          "INSERT INTO " + quotedTable + " (" + columnList + ")" +
          " SELECT " + columnList + " FROM " + quotedLegacy + " ORDER BY 1",
        );
        db.exec("DROP TABLE " + quotedLegacy);
      } else {
        db.exec(ddl);
      }
      rebuiltTables.add(table);
      setTableVersion(db, table);
    }
    db.exec(
      "INSERT INTO schema_meta(key, value) VALUES ('version', ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      SCHEMA_VERSION_TEXT,
    );
  }
  migrateWeeklyIndexes(db, entries, rebuiltTables);
}

// MUST be called inside DurableObjectStorage.transactionSync (as TenantStore
// does) so migration and store creation are atomic.
export function createStore(db) {
  const runtime = createWasmRuntime(() => instantiate(db));
  const schema = runtime.call("openhealth_schema", {});
  if (!schema.ok) throw new Error("Cannot load OpenHealth schema");
  migrateStore(db, schema.value);
  return (person, name, args, now = Date.now()) =>
    runtime.call("openhealth_dispatch", {
      name, now, args: JSON.stringify({ ...args, personId: person }),
    });
}

export const pure = createWasmRuntime(instantiate);
