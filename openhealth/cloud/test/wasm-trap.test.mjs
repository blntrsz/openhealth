import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const workerSource = `
import { createWasmRuntime } from "../src/wasm.js";

const encoder = new TextEncoder();

function writeOk(memory, outPtr, outSize) {
  const bytes = encoder.encode(JSON.stringify({ ok: true, value: true }));
  if (bytes.length > outSize) return -2;
  new Uint8Array(memory.buffer, outPtr, bytes.length).set(bytes);
  return bytes.length;
}

function makeInstance(id, log, handler, options = {}) {
  let next = 16;
  const allocations = new Map();
  const memory = { buffer: new ArrayBuffer(8 * 1024 * 1024) };
  function alloc(size, align) {
    log.push({ type: "alloc", id, size });
    const aligned = Math.ceil(next / align) * align;
    if (aligned + size > memory.buffer.byteLength) return 0;
    next = aligned + size;
    allocations.set(aligned, size);
    return aligned;
  }
  function free(ptr, size) {
    log.push({ type: "free", id, ptr, size });
    if (options.freeThrows) throw new Error("cleanup trap");
    if (allocations.get(ptr) !== size) throw new Error("bad free");
    allocations.delete(ptr);
  }
  let attempt = 0;
  function validate(inPtr, inLen, outPtr, outSize) {
    attempt += 1;
    log.push({ type: "call", id, attempt });
    try {
      return handler({ memory, outPtr, outSize, attempt });
    } catch (error) {
      log.push({ type: "throw", id, attempt });
      throw error;
    }
  }
  const exportName = options.exportName ?? "openhealth_weight_validate";
  return {
    memory,
    blood_alloc: alloc,
    blood_free: free,
    [exportName]: validate,
  };
}

export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/trap/no-cleanup-and-recreate") {
      const log = [];
      let instances = 0;
      const runtime = createWasmRuntime(() => {
        instances += 1;
        const id = instances;
        if (id === 1) {
          return makeInstance(id, log, () => {
            throw new Error("original trap");
          }, { freeThrows: true });
        }
        return makeInstance(id, log, ({ memory, outPtr, outSize }) =>
          writeOk(memory, outPtr, outSize));
      });
      const trapped = runtime.call("openhealth_weight_validate", { person: "p", kg: 1 });
      const succeeded = runtime.call("openhealth_weight_validate", { person: "p", kg: 1 });
      return Response.json({ trapped, succeeded, instances, log });
    }
    if (path === "/trap/during-retry") {
      const log = [];
      const runtime = createWasmRuntime(() =>
        makeInstance(1, log, ({ attempt }) => {
          if (attempt === 1) return -2;
          throw new Error("trap after retry");
        }));
      const result = runtime.call("openhealth_weight_validate", { person: "p", kg: 1 });
      return Response.json({ result, log });
    }
    if (path === "/no-retry/unlisted") {
      const log = [];
      const runtime = createWasmRuntime(() =>
        makeInstance(1, log, () => -2, { exportName: "openhealth_future_validate" }));
      const result = runtime.call("openhealth_future_validate", { person: "p", kg: 1 });
      return Response.json({ result, log });
    }
    if (path === "/normal") {
      const log = [];
      const runtime = createWasmRuntime(() =>
        makeInstance(1, log, ({ memory, outPtr, outSize }) =>
          writeOk(memory, outPtr, outSize)));
      const result = runtime.call("openhealth_weight_validate", { person: "p", kg: 1 });
      return Response.json({ result, log });
    }
    return new Response("Not found", { status: 404 });
  },
};
`;

async function createTrapWorker() {
  const wasmHeader = Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  const modules = [
    {
      type: "ESModule",
      path: "test/wasm-trap-worker.mjs",
      contents: workerSource,
    },
    {
      type: "ESModule",
      path: "src/wasm.js",
      contents: await readFile(resolve(cloudDir, "src/wasm.js"), "utf8"),
    },
    {
      type: "ESModule",
      path: "src/wasm-retry.js",
      contents: await readFile(resolve(cloudDir, "src/wasm-retry.js"), "utf8"),
    },
    {
      type: "ESModule",
      path: "src/sql.js",
      contents: await readFile(resolve(cloudDir, "src/sql.js"), "utf8"),
    },
    {
      type: "CompiledWasm",
      path: "src/openhealth.wasm",
      contents: wasmHeader,
    },
  ];
  return new Miniflare({
    modules,
    modulesRoot: cloudDir,
    compatibilityDate: "2026-07-01",
  });
}

async function jsonRequest(mf, path) {
  const response = await mf.dispatchFetch("http://localhost" + path);
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body;
}

test("Wasm trap retirement: no re-entry, no blood_free, no retry, fresh instance", async (t) => {
  const mf = await createTrapWorker();
  t.after(() => mf.dispose());

  await t.test("a trapped export is abandoned and the next call recreates", async () => {
    const result = await jsonRequest(mf, "/trap/no-cleanup-and-recreate");
    assert.deepEqual(result.trapped, { ok: false, error: "Storage" });
    assert.deepEqual(result.succeeded, { ok: true, value: true });
    assert.equal(result.instances, 2);
    const calls = result.log.filter((entry) => entry.type === "call");
    assert.deepEqual(calls.filter((entry) => entry.id === 1), [
      { type: "call", id: 1, attempt: 1 },
    ], "trapped retryable export must not retry");
    assert.deepEqual(
      result.log.filter((entry) => entry.id === 1 && entry.type === "free"),
      [],
      "no blood_free after a trap",
    );
    assert.deepEqual(
      result.log.filter((entry) => entry.id === 2 && entry.type === "free")
        .map((entry) => entry.size),
      [262144, 21],
      "fresh instance frees its own output and input",
    );
  });

  await t.test("a trap after one retry abandons remaining buffers without retrying again", async () => {
    const result = await jsonRequest(mf, "/trap/during-retry");
    assert.deepEqual(result.result, { ok: false, error: "Storage" });
    const calls = result.log.filter((entry) => entry.type === "call");
    assert.equal(calls.length, 2, "one pre-trap retry only");
    const throwIndex = result.log.findIndex((entry) => entry.type === "throw");
    assert.ok(throwIndex >= 0);
    assert.deepEqual(
      result.log.slice(throwIndex + 1).filter((entry) => entry.type === "free"),
      [],
      "no cleanup after the trapped attempt",
    );
    assert.deepEqual(
      result.log.filter((entry) => entry.type === "free").map((entry) => entry.size),
      [262144],
      "only the first retry buffer is freed before the trap",
    );
  });

  await t.test("an unlisted non-dispatch export is not retried on -2", async () => {
    const result = await jsonRequest(mf, "/no-retry/unlisted");
    assert.deepEqual(result.result, { ok: false, error: "Storage" });
    assert.equal(
      result.log.filter((entry) => entry.type === "call").length,
      1,
      "unknown future export must not retry",
    );
    assert.deepEqual(
      result.log.filter((entry) => entry.type === "free").map((entry) => entry.size),
      [262144, 21],
    );
  });

  await t.test("normal output still frees both buffers with their allocated sizes", async () => {
    const result = await jsonRequest(mf, "/normal");
    assert.deepEqual(result.result, { ok: true, value: true });
    assert.deepEqual(
      result.log.filter((entry) => entry.type === "free").map((entry) => entry.size),
      [262144, 21],
    );
  });
});
