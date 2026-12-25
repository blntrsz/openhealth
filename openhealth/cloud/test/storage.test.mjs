import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { isKey, parseRowId, parseStringRowId, nowNs } from "../src/util.js";
import { schema } from "../src/schema.js";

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
import { initSchema } from "./src/schema.js";
import * as lab from "./src/storage/lab.js";
import * as meal from "./src/storage/meal.js";
import * as weight from "./src/storage/weight.js";

export class StorageProbe extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initSchema(ctx.storage.sql);
  }

  sql(query, params = []) {
    return this.ctx.storage.sql.exec(query, ...params).toArray().map((row) => ({ ...row }));
  }

  labLog(person, report) { return lab.log(this.ctx.storage.sql, person, report); }
  labGet(person, id) { return lab.get(this.ctx.storage.sql, person, id); }
  labList(person, filter, cursor, limit) {
    return lab.list(this.ctx.storage.sql, person, filter, cursor, limit);
  }

  mealWrite(person, request, change, nowMs) {
    return meal.write(this.ctx.storage.sql, person, request, change, nowMs);
  }
  mealList(person, filter, cursor, limit) {
    return meal.list(this.ctx.storage.sql, person, filter, cursor, limit);
  }

  weightLog(person, kg, nowMs) {
    return weight.log(this.ctx.storage.sql, person, kg, nowMs);
  }
  weightAdjust(person, id, kg, nowMs) {
    return weight.adjust(this.ctx.storage.sql, person, id, kg, nowMs);
  }
  weightList(person, cursor) {
    return weight.list(this.ctx.storage.sql, person, cursor);
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/call") return new Response("probe");
    const { method, args } = await request.json();
    try {
      const stub = env.PROBE.getByName("storage-probe");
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
  modules.unshift({ type: "ESModule", path: "storage-probe.js", contents: probeModule });
  modules.push({ type: "CompiledWasm", path: "src/openhealth.wasm", contents: await readFile(wasmPath) });
  const mf = new Miniflare({
    workers: [
      {
        name: "probe",
        modules,
        modulesRoot: cloudDir,
        compatibilityDate: "2026-07-01",
        durableObjects: { PROBE: { className: "StorageProbe", useSQLite: true } },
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

test("keys use UTF-8 byte length and string row IDs preserve signed 64-bit decimals", () => {
  assert.equal(isKey("é".repeat(128)), true);
  assert.equal(isKey("é".repeat(129)), false);
  assert.equal(isKey("€".repeat(86)), false);
  assert.equal(parseStringRowId("9007199254740993"), "9007199254740993");
  assert.equal(parseStringRowId("9223372036854775807"), "9223372036854775807");
  assert.equal(parseStringRowId("9223372036854775808"), null);
  assert.equal(parseStringRowId("01"), null);
  assert.equal(parseStringRowId(1), null);
  assert.equal(parseRowId(42), 42);
  assert.equal(parseRowId("9007199254740992"), null);
  assert.equal(nowNs(1700000000123), "1700000000123000000");
});

test("meal timestamps and indexes use integer storage columns", () => {
  const mealTable = schema.find((statement) => statement.includes("CREATE TABLE IF NOT EXISTS meal_events"));
  assert.match(mealTable, /recorded_ns INTEGER NOT NULL/);
  assert.match(mealTable, /sort_ns INTEGER NOT NULL/);
  assert.doesNotMatch(mealTable, /sort_ns TEXT/);
});

test("storage preserves 64-bit IDs and integer time precision without changing weight numbers", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  await t.test("lab report IDs and nanosecond cursors stay exact text", async () => {
    const person = "person-lab-storage";
    const base = {
      laboratory: "Synthetic Lab",
      collectedAt: "2026-02-01T10:00:00.000000002Z",
      observations: [{ id: "a", source: { label: "Marker", value: "1" }, value: { type: "quantity", amount: "1.000" } }],
    };
    const first = await stub.labLog(person, { ...base, externalId: "first" });
    const second = await stub.labLog(person, { ...base, externalId: "second", collectedAt: "2026-02-01T10:00:00.000000001Z" });
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    const highIdA = "9007199254740993";
    const highIdB = "9223372036854775799";
    const highTimeA = "9223372036854775001";
    const highTimeB = "9223372036854775800";
    await stub.sql(
      "UPDATE lab_events SET id=CAST(? AS INTEGER), collected_ns=CAST(? AS INTEGER), recorded_ns=CAST(? AS INTEGER) WHERE id=CAST(? AS INTEGER)",
      [highIdA, highTimeA, highTimeA, first.value.reportId],
    );
    await stub.sql(
      "UPDATE lab_events SET id=CAST(? AS INTEGER), collected_ns=CAST(? AS INTEGER), recorded_ns=CAST(? AS INTEGER) WHERE id=CAST(? AS INTEGER)",
      [highIdB, highTimeB, highTimeB, second.value.reportId],
    );
    const page1 = await stub.labList(person, { kind: "reports" }, null, 1);
    assert.equal(page1.ok, true);
    assert.equal(page1.value.items[0].reportId, highIdB);
    assert.equal(page1.value.nextCursor, highIdB);
    const page2 = await stub.labList(person, { kind: "reports" }, page1.value.nextCursor, 1);
    assert.equal(page2.ok, true);
    assert.equal(page2.value.items[0].reportId, highIdA);
    assert.equal(page2.value.nextCursor, null);
    const found = await stub.labGet(person, highIdA);
    assert.equal(found.ok, true);
    assert.equal(found.value.report.observations[0].value.amount, "1.000");
  });

  await t.test("meal row IDs and sort indexes use integer columns and exact string contracts", async () => {
    const person = "person-meal-storage";
    const flour = {
      name: "Flour",
      nutrition: { kcal: 364, protein: 10, carbs: 76, fat: 1 },
      source: { type: "product_label" },
    };
    const sugar = {
      name: "Sugar",
      nutrition: { kcal: 400, protein: 0, carbs: 100, fat: 0 },
      source: { type: "product_label" },
    };
    const nowMs = 1700000000123;
    const first = await stub.mealWrite(person, "meal-req-1", { kind: "ingredient", previous: null, ingredient: flour }, nowMs);
    const second = await stub.mealWrite(person, "meal-req-2", { kind: "ingredient", previous: null, ingredient: sugar }, nowMs);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    const storedTypes = await stub.sql(
      "SELECT typeof(recorded_ns) AS recorded_ns, typeof(sort_ns) AS sort_ns FROM meal_events WHERE person=? ORDER BY seq",
      [person],
    );
    assert.deepEqual(storedTypes, [
      { recorded_ns: "integer", sort_ns: "integer" },
      { recorded_ns: "integer", sort_ns: "integer" },
    ]);

    const highIdA = "9007199254740993";
    const highIdB = "9223372036854775799";
    const highSortA = "9223372036854775001";
    const highSortB = "9223372036854775800";
    await stub.sql(
      "UPDATE meal_events SET seq=CAST(? AS INTEGER), entity=?, sort_ns=CAST(? AS INTEGER), recorded_ns=CAST(? AS INTEGER) WHERE person=? AND entity=?",
      [highIdA, highIdA, highSortA, highSortA, person, first.value.id],
    );
    await stub.sql(
      "UPDATE meal_events SET seq=CAST(? AS INTEGER), entity=?, sort_ns=CAST(? AS INTEGER), recorded_ns=CAST(? AS INTEGER) WHERE person=? AND entity=?",
      [highIdB, highIdB, highSortB, highSortB, person, second.value.id],
    );
    const page1 = await stub.mealList(person, { kind: "ingredients", query: "" }, null, 1);
    assert.equal(page1.ok, true);
    assert.equal(page1.value.items[0].ingredient.name, "Sugar");
    assert.equal(page1.value.nextCursor, highIdB);
    const page2 = await stub.mealList(person, { kind: "ingredients", query: "" }, page1.value.nextCursor, 1);
    assert.equal(page2.ok, true);
    assert.equal(page2.value.items[0].ingredient.name, "Flour");
    assert.equal(page2.value.nextCursor, null);

    const third = await stub.mealWrite(
      person,
      "meal-req-3",
      { kind: "ingredient", previous: null, ingredient: { ...flour, name: "Oats" } },
      nowMs,
    );
    assert.equal(third.ok, true);
    assert.equal(third.value.id, "9223372036854775800");
    const next = await stub.sql(
      "SELECT CAST(seq AS TEXT) AS seq FROM meal_events WHERE person=? ORDER BY seq DESC LIMIT 1",
      [person],
    );
    assert.equal(next[0].seq, "9223372036854775800");
  });

  await t.test("meal request keys enforce the UTF-8 byte limit", async () => {
    const ingredient = {
      name: "Flour",
      nutrition: { kcal: 364, protein: 10, carbs: 76, fat: 1 },
      source: { type: "product_label" },
    };
    const rejected = await stub.mealWrite(
      "person-utf8",
      "é".repeat(129),
      { kind: "ingredient", previous: null, ingredient },
      1700000000123,
    );
    assert.equal(rejected.ok, false);
    assert.equal(rejected.error, "InvalidInput");
  });

  await t.test("weight keeps its native numeric API", async () => {
    const person = "person-weight-storage";
    const logged = await stub.weightLog(person, 70.5, 1700000000123);
    assert.equal(logged.ok, true);
    assert.equal(typeof logged.value.id, "number");
    assert.equal(typeof logged.value.loggedAtMs, "number");
    assert.equal(logged.value.kg, 70.5);
    const adjusted = await stub.weightAdjust(person, logged.value.id, 71.5, 1700000000456);
    assert.equal(adjusted.ok, true);
    assert.equal(adjusted.value.kg, 71.5);
    assert.equal(adjusted.value.loggedAtMs, 1700000000123);
    const page = await stub.weightList(person, null);
    assert.equal(page.ok, true);
    assert.equal(typeof page.value.items[0].id, "number");
    assert.equal(page.value.items[0].kg, 71.5);
  });
});
