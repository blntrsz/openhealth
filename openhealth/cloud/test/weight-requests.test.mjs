import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { validateToolInput } from "../src/schema-validation.js";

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
import { TenantStore } from "./src/tenant.js";

export class WeightProbe extends TenantStore {
  sql(query, params = []) {
    return this.ctx.storage.sql.exec(query, ...params).toArray().map((row) => ({ ...row }));
  }
  log(person, args, now) {
    return this.run(() => this.dispatch(person, "weight.log", args, now));
  }
  adjust(person, args, now) {
    return this.run(() => this.dispatch(person, "weight.adjust", args, now));
  }
  list(person, args = {}) {
    return this.tool(person, "weight.list", args);
  }
  latest(person) {
    return this.tool(person, "weight.getLatest", {});
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/call") return new Response("probe");
    const { method, args } = await request.json();
    try {
      const stub = env.PROBE.getByName("weight-probe");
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
  modules.unshift({ type: "ESModule", path: "weight-probe.js", contents: probeModule });
  modules.push({ type: "CompiledWasm", path: "src/openhealth.wasm", contents: await readFile(wasmPath) });
  const mf = new Miniflare({
    workers: [
      {
        name: "probe",
        modules,
        modulesRoot: cloudDir,
        compatibilityDate: "2026-07-01",
        durableObjects: { PROBE: { className: "WeightProbe", useSQLite: true } },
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
    stub: new Proxy({}, { get: (_target, method) => (...args) => call(String(method), ...args) }),
  };
}

test("hosted weight schema preserves events columns and enforces finite same-person original targets", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  const eventColumns = await stub.sql("PRAGMA table_info(weight_events)");
  assert.deepEqual(
    eventColumns.map((column) => column.name),
    ["id", "person", "target", "kg", "occurred_ms"],
  );
  const requestColumns = await stub.sql("PRAGMA table_info(weight_requests)");
  assert.ok(requestColumns.some((column) => column.name === "request"));
  assert.ok(requestColumns.some((column) => column.name === "measurement_id"));

  await assert.rejects(
    stub.sql("INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES('a',NULL,9e999,1)"),
  );
  await stub.sql("INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES('a',NULL,70,1)");
  const logId = (await stub.sql("SELECT id FROM weight_events WHERE person='a' AND target IS NULL"))[0].id;

  await assert.rejects(
    stub.sql(
      "INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES(?,?,?,?)",
      ["b", logId, 80, 2],
    ),
  );

  await stub.sql(
    "INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES(?,?,?,?)",
    ["a", logId, 71, 2],
  );
  const correctionId = (await stub.sql(
    "SELECT id FROM weight_events WHERE person='a' AND target IS NOT NULL",
  ))[0].id;
  await assert.rejects(
    stub.sql(
      "INSERT INTO weight_events(person,target,kg,occurred_ms) VALUES(?,?,?,?)",
      ["a", correctionId, 72, 3],
    ),
  );
});

test("hosted weight request ids replay receipts atomically and reject conflicts", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  const person = "weight-a";
  const logged = await stub.log(person, { kg: 70.5, requestId: "log-1" }, 1700000000000);
  assert.equal(logged.ok, true, JSON.stringify(logged));
  assert.equal(logged.value.kg, 70.5);
  assert.equal(logged.value.loggedAtMs, 1700000000000);

  const logRetry = await stub.log(person, { kg: 70.5, requestId: "log-1" }, 1700000005000);
  assert.deepEqual(logRetry, logged);
  assert.deepEqual(
    await stub.log(person, { kg: 71.5, requestId: "log-1" }, 1700000006000),
    { ok: false, error: "Conflict" },
  );
  assert.deepEqual(
    await stub.adjust(person, { id: logged.value.id, kg: 71.5, requestId: "log-1" }, 1700000007000),
    { ok: false, error: "Conflict" },
  );
  let rows = await stub.sql(
    "SELECT COUNT(*) AS n FROM weight_events WHERE person=?",
    [person],
  );
  assert.equal(Number(rows[0].n), 1);

  const other = "weight-b";
  const otherLog = await stub.log(other, { kg: 80, requestId: "log-1" }, 1700000000000);
  assert.equal(otherLog.ok, true, JSON.stringify(otherLog));
  assert.equal((await stub.list(other, {})).value.items.length, 1);
  assert.equal((await stub.list(person, {})).value.items.length, 1);

  const first = await stub.adjust(person, { id: logged.value.id, kg: 71.5, requestId: "adjust-1" }, 1700000008000);
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.value.kg, 71.5);
  assert.equal(first.value.loggedAtMs, logged.value.loggedAtMs);
  const second = await stub.adjust(person, { id: logged.value.id, kg: 72.5, requestId: "adjust-2" }, 1700000009000);
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(second.value.kg, 72.5);

  const delayed = await stub.adjust(person, { id: logged.value.id, kg: 71.5, requestId: "adjust-1" }, 1700000010000);
  assert.deepEqual(delayed, first);
  assert.deepEqual(
    await stub.adjust(person, { id: logged.value.id, kg: 73.5, requestId: "adjust-1" }, 1700000011000),
    { ok: false, error: "Conflict" },
  );
  assert.equal((await stub.latest(person)).value.measurement.kg, 72.5);
  rows = await stub.sql(
    "SELECT COUNT(*) AS n FROM weight_events WHERE person=?",
    [person],
  );
  assert.equal(Number(rows[0].n), 3);

  assert.deepEqual(
    await stub.log(person, { kg: 70.5, requestId: " " }, 1700000012000),
    { ok: false, error: "InvalidInput" },
  );
  assert.deepEqual(
    await stub.log(person, { kg: 70.5, requestId: "x".repeat(257) }, 1700000013000),
    { ok: false, error: "InvalidInput" },
  );

  const withoutKey = await stub.log(person, { kg: 70.5 }, 1700000014000);
  const withoutKeyAgain = await stub.log(person, { kg: 70.5 }, 1700000015000);
  assert.equal(withoutKey.ok, true, JSON.stringify(withoutKey));
  assert.equal(withoutKeyAgain.ok, true, JSON.stringify(withoutKeyAgain));
  assert.notEqual(withoutKey.value.id, withoutKeyAgain.value.id);

  const cross = await stub.adjust(other, { id: logged.value.id, kg: 81, requestId: "cross-request" }, 1700000016000);
  assert.deepEqual(cross, { ok: false, error: "NotFound" });
  const own = await stub.adjust(other, { id: otherLog.value.id, kg: 81, requestId: "cross-request" }, 1700000017000);
  assert.equal(own.ok, true, JSON.stringify(own));
  assert.equal(own.value.kg, 81);
});

test("cloud weight schemas accept optional request id without weakening validation", () => {
  assert.equal(validateToolInput("weight.log", { kg: 70.5 }), true);
  assert.equal(validateToolInput("weight.log", { kg: 70.5, requestId: "log-1" }), true);
  assert.equal(validateToolInput("weight.log", { kg: 70.5, requestId: "" }), false);
  assert.equal(validateToolInput("weight.log", { kg: 70.5, requestId: 1 }), false);
  assert.equal(validateToolInput("weight.adjust", { id: 1, kg: 70.5 }), true);
  assert.equal(validateToolInput("weight.adjust", { id: 1, kg: 70.5, requestId: "adjust-1" }), true);
  assert.equal(validateToolInput("weight.adjust", { id: 1, kg: 70.5, extra: true }), false);
});
