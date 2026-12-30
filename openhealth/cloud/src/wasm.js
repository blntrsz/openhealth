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

export function createStore(db) {
  const runtime = createWasmRuntime(() => instantiate(db));
  const schema = runtime.call("openhealth_schema", {});
  if (!schema.ok) throw new Error("Cannot load OpenHealth schema");
  db.exec("CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  db.exec("INSERT OR IGNORE INTO schema_meta(key, value) VALUES ('version', '1')");
  for (const ddl of schema.value) db.exec(ddl);
  return (person, name, args, now = Date.now()) =>
    runtime.call("openhealth_dispatch", {
      name, now, args: JSON.stringify({ ...args, personId: person }),
    });
}

export const pure = createWasmRuntime(instantiate);
