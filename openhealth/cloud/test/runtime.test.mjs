import test from "node:test";
import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

const workerSource = `
import { TenantStore } from "../src/tenant.js";
import { pure, createWasmRuntime } from "../src/wasm.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class RuntimeTestTenant extends TenantStore {
  async rollbackCase() {
    const sql = this.ctx.storage.sql;
    const result = this.run((db) => {
      db.exec(
        "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES(?, NULL, ?, ?)",
        "runtime-person",
        70.5,
        1,
      );
      return { ok: false, error: "InvalidWeight" };
    });
    const malformed = this.run((db) => {
      db.exec("INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES(?,NULL,?,?)",
        "runtime-person", 70, 1);
    });
    const afterFailure = sql
      .exec("SELECT COUNT(*) AS n FROM weight_events WHERE person = ?", "runtime-person")
      .one().n;
    const success = this.run((db) => {
      db.exec(
        "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES(?, NULL, ?, ?)",
        "runtime-person",
        71,
        2,
      );
      return { ok: true, value: { id: 1 } };
    });
    const afterSuccess = sql
      .exec("SELECT COUNT(*) AS n FROM weight_events WHERE person = ?", "runtime-person")
      .one().n;
    return {
      result,
      malformed,
      afterFailure: Number(afterFailure),
      success,
      afterSuccess: Number(afterSuccess),
    };
  }
}

function makeRuntime(options = {}) {
  let instances = 0;
  const freeErrors = [];
  const freeSizes = [];

  function createInstance() {
    instances += 1;
    const instanceId = instances;
    const memory = { buffer: new ArrayBuffer(16 * 1024 * 1024) };
    let next = 16;
    const allocations = new Map();

    function alloc(size, align) {
      if (options.allocFail) return 0;
      const aligned = Math.ceil(next / align) * align;
      if (aligned + size > memory.buffer.byteLength) return 0;
      next = aligned + size;
      allocations.set(aligned, size);
      return aligned;
    }

    function free(ptr, size) {
      const expected = allocations.get(ptr);
      if (expected !== size) {
        freeErrors.push({ instanceId, ptr, expected, actual: size });
        throw new Error("bad free size: " + size + " expected " + expected);
      }
      allocations.delete(ptr);
      freeSizes.push({ instanceId, size });
    }

    function validate(inPtr, inLen, outPtr, outSize) {
      const input = JSON.parse(
        decoder.decode(new Uint8Array(memory.buffer, inPtr, inLen)),
      );
      if (input.kg === "trap") throw new Error("wasm trap");
      let body;
      if (input.kg === "grow") {
        body = JSON.stringify({ ok: true, value: "x".repeat(300000) });
      } else if (input.kg === "malformed") {
        body = "{bad";
      } else if (input.kg === "shape") {
        body = JSON.stringify({ ok: true });
      } else if (input.kg === "malformedInput") {
        body = JSON.stringify({ ok: false, error: "MalformedInput" });
      } else if (input.kg === "domain") {
        body = JSON.stringify({ ok: false, error: "InvalidWeight" });
      } else if (input.kg === "internal") {
        body = JSON.stringify({ ok: false, error: "Internal" });
      } else if (input.kg === "negative") {
        return -1;
      } else if (input.kg === "retryForever") {
        return -2;
      } else {
        body = JSON.stringify({ ok: true, value: true });
      }
      const bytes = encoder.encode(body);
      if (bytes.length > outSize) return -2;
      new Uint8Array(memory.buffer, outPtr, bytes.length).set(bytes);
      return bytes.length;
    }

    return {
      memory,
      blood_alloc: alloc,
      blood_free: free,
      openhealth_weight_validate: validate,
    };
  }

  const runtime = createWasmRuntime(createInstance);
  return { runtime, freeErrors, freeSizes, getInstances: () => instances };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/tenant/rollback") {
        const stub = env.TENANT.getByName("runtime-tenant");
        return Response.json(await stub.rollbackCase());
      }
      if (url.pathname === "/wasm/no-retry") {
        let calls = 0;
        const runtime = createWasmRuntime(() => ({
          memory: { buffer: new ArrayBuffer(256) },
          blood_alloc: () => 16,
          blood_free: () => {},
          openhealth_dispatch() { calls++; return -2; },
        }));
        const response = runtime.call("openhealth_dispatch", {});
        return Response.json({ calls, response });
      }
      if (url.pathname === "/wasm/retry-size") {
        const fake = makeRuntime();
        const result = fake.runtime.call("openhealth_weight_validate", {
          person: "p",
          kg: "grow",
        });
        return Response.json({
          ok: result.ok,
          length: result.ok ? result.value.length : null,
          error: result.ok ? null : result.error,
          freeErrors: fake.freeErrors,
          instances: fake.getInstances(),
        });
      }
      if (url.pathname === "/wasm/trap-reset") {
        const fake = makeRuntime();
        const before = fake.runtime.call("openhealth_weight_validate", {
          person: "p",
          kg: "ok",
        });
        const trapped = fake.runtime.call("openhealth_weight_validate", {
          person: "p",
          kg: "trap",
        });
        const after = fake.runtime.call("openhealth_weight_validate", {
          person: "p",
          kg: "ok",
        });
        return Response.json({
          before,
          trapped,
          after,
          instances: fake.getInstances(),
        });
      }
      if (url.pathname === "/wasm/error-mapping") {
        const fake = makeRuntime();
        const call = (kg) =>
          fake.runtime.call("openhealth_weight_validate", { person: "p", kg });
        const allocFailure = makeRuntime({ allocFail: true }).runtime.call(
          "openhealth_weight_validate",
          { person: "p", kg: "ok" },
        );
        return Response.json({
          malformedInput: call("malformedInput"),
          domain: call("domain"),
          internal: call("internal"),
          malformedOutput: call("malformed"),
          badShape: call("shape"),
          negative: call("negative"),
          retryForever: call("retryForever"),
          missingExport: fake.runtime.call("missing_export", {}),
          allocFailure,
        });
      }
      if (url.pathname === "/wasm/real") {
        const report = {
          laboratory: "Synthetic",
          externalId: "runtime-large",
          collectedAt: "2026-02-01T10:00:00Z",
          notes: "x".repeat(300000),
          observations: [
            {
              id: "a",
              source: { label: "Test", value: "1" },
              value: { type: "quantity", amount: "1" },
            },
          ],
        };
        const large = pure.call("openhealth_lab_validate", report);
        return Response.json({
          largeOk: large.ok,
          largeNotes: large.ok ? large.value.report.notes.length : null,
          invalidWeight: pure.call("openhealth_weight_validate", { person: "p", kg: 0 }),
          badLab: pure.call("openhealth_lab_validate", null),
        });
      }
      return new Response("Not found", { status: 404 });
    } catch (error) {
      return Response.json(
        { threw: String(error), stack: error && error.stack },
        { status: 500 },
      );
    }
  },
};
`;

async function createRuntimeWorker() {
  const modules = await sourceModules(resolve(cloudDir, "src"));
  modules.unshift({
    type: "ESModule",
    path: "test/runtime-worker.mjs",
    contents: workerSource,
  });
  modules.push({
    type: "CompiledWasm",
    path: "src/openhealth.wasm",
    contents: await readFile(wasmPath),
  });
  return await new Miniflare({
    modules,
    modulesRoot: cloudDir,
    compatibilityDate: "2026-07-01",
    durableObjects: {
      TENANT: { className: "RuntimeTestTenant", useSQLite: true },
    },
  });
}

async function jsonRequest(mf, path) {
  const response = await mf.dispatchFetch("http://localhost" + path);
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body;
}

test("cloud runtime: transaction rollback, Wasm buffers, traps and error mapping", async (t) => {
  const mf = await createRuntimeWorker();
  try {
    await t.test("failed envelopes roll back partial Durable Object writes", async () => {
      const result = await jsonRequest(mf, "/tenant/rollback");
      assert.deepEqual(result.result, { ok: false, error: "InvalidWeight" });
      assert.deepEqual(result.malformed, { ok: false, error: "Storage" });
      assert.equal(result.afterFailure, 0);
      assert.deepEqual(result.success, { ok: true, value: { id: 1 } });
      assert.equal(result.afterSuccess, 1);
    });

    await t.test("dispatch cannot repeat a write to resize its output", async () => {
      const result = await jsonRequest(mf, "/wasm/no-retry");
      assert.equal(result.calls, 1);
      assert.deepEqual(result.response, { ok: false, error: "Storage" });
    });

    await t.test("Wasm output retry frees the allocated buffer size", async () => {
      const result = await jsonRequest(mf, "/wasm/retry-size");
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(result.length, 300000);
      assert.deepEqual(result.freeErrors, []);
      assert.equal(result.instances, 1);
    });

    await t.test("Wasm traps reset the instance and subsequent calls succeed", async () => {
      const result = await jsonRequest(mf, "/wasm/trap-reset");
      assert.deepEqual(result.before, { ok: true, value: true });
      assert.deepEqual(result.trapped, { ok: false, error: "Storage" });
      assert.deepEqual(result.after, { ok: true, value: true });
      assert.equal(result.instances, 2);
    });

    await t.test("Wasm errors map centrally to client or storage failures", async () => {
      const result = await jsonRequest(mf, "/wasm/error-mapping");
      assert.deepEqual(result.malformedInput, { ok: false, error: "InvalidInput" });
      assert.deepEqual(result.domain, { ok: false, error: "InvalidWeight" });
      assert.deepEqual(result.internal, { ok: false, error: "Storage" });
      assert.deepEqual(result.malformedOutput, { ok: false, error: "Storage" });
      assert.deepEqual(result.badShape, { ok: false, error: "Storage" });
      assert.deepEqual(result.negative, { ok: false, error: "Storage" });
      assert.deepEqual(result.retryForever, { ok: false, error: "Storage" });
      assert.deepEqual(result.missingExport, { ok: false, error: "Storage" });
      assert.deepEqual(result.allocFailure, { ok: false, error: "Storage" });
    });

    await t.test("compiled Blood module maps malformed input and retries large output", async () => {
      const result = await jsonRequest(mf, "/wasm/real");
      assert.equal(result.largeOk, true, JSON.stringify(result));
      assert.equal(result.largeNotes, 300000);
      assert.deepEqual(result.invalidWeight, { ok: false, error: "InvalidWeight" });
      assert.deepEqual(result.badLab, { ok: false, error: "InvalidInput" });
    });
  } finally {
    await mf.dispose();
  }
});
