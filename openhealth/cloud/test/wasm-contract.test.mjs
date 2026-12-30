import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const wasmPath = resolve(dirname(fileURLToPath(import.meta.url)), "../src/openhealth.wasm");
const wasmModule = new WebAssembly.Module(await readFile(wasmPath));
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

const EXPORTS = [
  "openhealth_dispatch",
  "openhealth_lab_validate",
  "openhealth_meal_add_totals",
  "openhealth_meal_display_details",
  "openhealth_meal_display_record",
  "openhealth_meal_display_total",
  "openhealth_meal_ingredient_line",
  "openhealth_meal_recipe_line",
  "openhealth_meal_sum_lines",
  "openhealth_meal_validate_entry",
  "openhealth_meal_validate_ingredient",
  "openhealth_meal_validate_recipe",
  "openhealth_meal_validate_window",
  "openhealth_schema",
  "openhealth_weight_validate",
];

function instantiate({ sql } = {}) {
  let wasm;
  let pending;
  const host_sql = (ptr, length, out, capacity) => {
    if (length) {
      assert.equal(pending, undefined, "host_sql sizing call started while a response was pending");
      const request = JSON.parse(
        decoder.decode(new Uint8Array(wasm.memory.buffer, ptr, length)),
      );
      assert.equal(typeof sql, "function", "unexpected host_sql call");
      pending = encoder.encode(JSON.stringify(sql(request)));
      return pending.length;
    }
    assert.ok(pending, "host_sql copy call without a sized response");
    assert.equal(capacity, pending.length, "host_sql copy capacity must match sized length");
    new Uint8Array(wasm.memory.buffer, out, capacity).set(pending);
    const written = capacity;
    pending = undefined;
    return written;
  };
  const instance = new WebAssembly.Instance(wasmModule, { env: { host_sql } });
  wasm = instance.exports;
  wasm.__wasm_call_ctors?.();
  return wasm;
}

function encodeInput(input) {
  if (input instanceof Uint8Array) return input;
  if (typeof input === "string") return encoder.encode(input);
  return encoder.encode(JSON.stringify(input));
}

function callRaw(wasm, name, inputBytes, outSize) {
  const inPtr = wasm.blood_alloc(inputBytes.length, 16) >>> 0;
  assert.notEqual(inPtr, 0, "input allocation failed");
  new Uint8Array(wasm.memory.buffer, inPtr, inputBytes.length).set(inputBytes);
  const outPtr = wasm.blood_alloc(outSize, 16) >>> 0;
  assert.notEqual(outPtr, 0, "output allocation failed");
  new Uint8Array(wasm.memory.buffer, outPtr, outSize).fill(0xaa);
  const written = wasm[name](inPtr, inputBytes.length, outPtr, outSize);
  const output = new Uint8Array(wasm.memory.buffer, outPtr, outSize).slice();
  wasm.blood_free(outPtr, outSize);
  wasm.blood_free(inPtr, inputBytes.length);
  return { written, output };
}

function callExport(name, input, outSize = 1 << 20, options) {
  const wasm = instantiate(options);
  return callRaw(wasm, name, encodeInput(input), outSize);
}

function decodeBody(result) {
  assert.ok(result.written >= 0, "expected a written envelope");
  return decoder.decode(result.output.subarray(0, result.written));
}

const ingredient = {
  name: "Sugar",
  aliases: ["Sweetener"],
  nutrition: { kcal: 400, protein: 0, fat: 0, carbs: 100 },
  source: { type: "llm_estimate" },
  portions: [{ id: "spoon", name: "Spoon", grams: 12 }],
};
const oats = {
  name: "Oats",
  nutrition: {
    kcal: 200,
    protein: 10,
    carbs: 20,
    fat: 5,
    fiber: 4,
    sugar: 2,
    saturatedFat: 1,
    salt: 0.5,
  },
  source: { type: "food_database" },
  portions: [{ id: "bowl", name: "Bowl", grams: 50 }],
  densityGPerMl: 2,
};
const recipe = {
  name: "Sample",
  ingredients: [{ ingredientId: "1", quantity: { type: "portion", portionId: "spoon", count: 2 } }],
  yield: { grams: 60, portions: [{ id: "piece", name: "Piece", count: 3 }] },
};
const porridge = {
  name: "Porridge",
  ingredients: [{ ingredientId: "1", quantity: { type: "grams", amount: "50" } }],
  yield: { grams: 600, portions: [{ id: "bowl", name: "Bowl", count: 3 }] },
};
const entry = {
  type: "snack",
  eatenAt: "2026-03-01T00:15:00+01:00",
  items: [
    { type: "ingredient", ingredientId: "1", quantity: { type: "grams", amount: "20" } },
  ],
};
const report = {
  laboratory: "example",
  externalId: "sample",
  collectedAt: "2025-01-02T03:04:05Z",
  notes: "café",
  observations: [
    {
      id: "a",
      biomarker: "marker",
      source: { label: "Test", value: ">1,230", page: 1 },
      value: { type: "quantity", amount: "1.230", comparator: ">", unit: "mg/L" },
      referenceRanges: [{ kind: "reference", high: "1.00" }],
      interpretation: "high",
    },
    {
      id: "b",
      source: { label: "Screen", value: "Negative" },
      value: { type: "coded", code: "negative" },
    },
  ],
};
const collectedNs = (BigInt(Date.parse(report.collectedAt)) * 1000000n).toString();
const totalA = {
  nutrition: {
    kcal: 200,
    protein: 10,
    carbs: 20,
    fat: 5,
    fiber: 4,
    sugar: 2,
    saturatedFat: 1,
    salt: 0.5,
  },
  estimated: false,
};
const totalB = {
  nutrition: { kcal: 100, protein: 5, carbs: 10, fat: 2 },
  estimated: true,
};
const line = { name: "Oats", grams: "50", total: totalA };
const lineRound = {
  name: "Oats",
  grams: "50",
  total: {
    nutrition: { kcal: "1.236", protein: "0.125", carbs: "2", fat: "0.5" },
    estimated: false,
  },
};
const totalRound = {
  nutrition: { kcal: "12.345", protein: "1.005", carbs: "2", fat: "0.5" },
  estimated: false,
};
const lineRounded = {
  name: "Oats",
  grams: "50",
  total: {
    nutrition: { kcal: "1.24", protein: "0.12", carbs: "2", fat: "0.5" },
    estimated: false,
  },
};
const totalRounded = {
  nutrition: { kcal: "12.34", protein: "1.00", carbs: "2", fat: "0.5" },
  estimated: false,
};
const record = {
  type: "logged",
  id: "1",
  revision: 1,
  meal: entry,
  lines: [lineRound],
  total: totalRound,
};
const details = { entry, lines: [lineRound], total: totalRound };

let sqlCalls = 0;
const weightLogSql = (statement) => {
  sqlCalls += 1;
  assert.equal(statement.shape, "");
  assert.match(statement.sql, /INSERT INTO weight_events/);
  assert.deepEqual(statement.params, [
    { kind: "text", value: "p" },
    { kind: "null", value: "" },
    { kind: "real", value: "70.5" },
    { kind: "integer", value: "1700000000000" },
  ]);
  return ["1", "1"];
};

const CASES = [
  {
    name: "openhealth_weight_validate",
    input: { person: "p", kg: 70.5 },
    expected: { ok: true, value: true },
  },
  {
    name: "openhealth_weight_validate",
    input: { person: "p", kg: 0 },
    expected: { ok: false, error: "InvalidWeight" },
  },
  {
    name: "openhealth_lab_validate",
    input: report,
    expected: {
      ok: true,
      value: {
        collectedNs,
        report,
      },
    },
  },
  {
    name: "openhealth_lab_validate",
    input: { ...report, observations: [] },
    expected: { ok: false, error: "InvalidObservation" },
  },
  {
    name: "openhealth_meal_validate_ingredient",
    input: ingredient,
    expected: {
      ok: true,
      value: {
        name: "Sugar",
        nutrition: { kcal: "400", protein: "0", carbs: "100", fat: "0" },
        source: { type: "llm_estimate" },
        aliases: ["Sweetener"],
        portions: [{ id: "spoon", name: "Spoon", grams: "12" }],
      },
    },
  },
  {
    name: "openhealth_meal_validate_ingredient",
    input: {
      ...ingredient,
      nutrition: { ...ingredient.nutrition, kcal: -1 },
    },
    expected: { ok: false, error: "InvalidNutrition" },
  },
  {
    name: "openhealth_meal_validate_recipe",
    input: recipe,
    expected: {
      ok: true,
      value: {
        name: "Sample",
        ingredients: [
          {
            ingredientId: "1",
            quantity: { type: "portion", portionId: "spoon", count: "2" },
          },
        ],
        yield: { grams: "60", portions: [{ id: "piece", name: "Piece", count: "3" }] },
      },
    },
  },
  {
    name: "openhealth_meal_validate_recipe",
    input: { ...recipe, name: " " },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_meal_validate_recipe",
    input: {
      ...recipe,
      ingredients: [{ ingredientId: "1", quantity: { type: "grams", amount: "-1" } }],
    },
    expected: { ok: false, error: "InvalidQuantity" },
  },
  {
    name: "openhealth_meal_validate_recipe",
    input: {
      ...recipe,
      ingredients: [{ ingredientId: "1", quantity: { type: "batch", fraction: "1/2" } }],
    },
    expected: { ok: false, error: "InvalidQuantity" },
  },
  {
    name: "openhealth_meal_validate_entry",
    input: entry,
    expected: {
      ok: true,
      value: {
        timestampNs: "1772320500000000000",
        day: "2026-03-01",
        entry,
      },
    },
  },
  {
    name: "openhealth_meal_validate_entry",
    input: { ...entry, items: [] },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_meal_validate_window",
    input: {},
    expected: { ok: true, value: true },
  },
  {
    name: "openhealth_meal_validate_window",
    input: { start: "2026-03-02", end: "2026-03-01" },
    expected: { ok: false, error: "InvalidTime" },
  },
  {
    name: "openhealth_meal_ingredient_line",
    input: { ingredient: oats, quantity: { type: "grams", amount: "50" } },
    expected: {
      ok: true,
      value: {
        name: "Oats",
        grams: "50",
        total: {
          nutrition: {
            kcal: "100",
            protein: "5",
            carbs: "10",
            fat: "2.5",
            fiber: "2",
            sugar: "1",
            saturatedFat: "0.5",
            salt: "0.25",
          },
          estimated: false,
        },
      },
    },
  },
  {
    name: "openhealth_meal_ingredient_line",
    input: { ingredient: oats, quantity: { type: "batch", fraction: "1/2" } },
    expected: { ok: false, error: "InvalidQuantity" },
  },
  {
    name: "openhealth_meal_recipe_line",
    input: { recipe: porridge, batch: totalB, quantity: { type: "batch", fraction: "1/2" } },
    expected: {
      ok: true,
      value: {
        name: "Porridge",
        grams: "300",
        total: {
          nutrition: { kcal: "50", protein: "2.5", carbs: "5", fat: "1" },
          estimated: true,
        },
      },
    },
  },
  {
    name: "openhealth_meal_recipe_line",
    input: {
      recipe: { ...porridge, yield: {} },
      batch: totalB,
      quantity: { type: "grams", amount: "100" },
    },
    expected: { ok: false, error: "MissingYield" },
  },
  {
    name: "openhealth_meal_add_totals",
    input: { a: totalA, b: totalB },
    expected: {
      ok: true,
      value: {
        nutrition: { kcal: "300", protein: "15", carbs: "30", fat: "7" },
        estimated: true,
      },
    },
  },
  {
    name: "openhealth_meal_sum_lines",
    input: { lines: [line, line] },
    expected: {
      ok: true,
      value: {
        nutrition: {
          kcal: "400",
          protein: "20",
          carbs: "40",
          fat: "10",
          fiber: "8",
          sugar: "4",
          saturatedFat: "2",
          salt: "1.0",
        },
        estimated: false,
      },
    },
  },
  {
    name: "openhealth_meal_sum_lines",
    input: { lines: [] },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_meal_display_total",
    input: {
      nutrition: { kcal: "1.236", protein: "1.005", carbs: "2", fat: "0.5" },
      estimated: false,
    },
    expected: {
      ok: true,
      value: {
        nutrition: { kcal: "1.24", protein: "1.00", carbs: "2", fat: "0.5" },
        estimated: false,
      },
    },
  },
  {
    name: "openhealth_meal_display_record",
    input: record,
    expected: {
      ok: true,
      value: {
        type: "logged",
        id: "1",
        revision: 1,
        meal: entry,
        lines: [lineRounded],
        total: totalRounded,
      },
    },
  },
  {
    name: "openhealth_meal_display_details",
    input: details,
    expected: {
      ok: true,
      value: { entry, lines: [lineRounded], total: totalRounded },
    },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "weight.log",
      args: JSON.stringify({ personId: "p", kg: 70.5 }),
      now: 1700000000000,
    },
    options: { sql: weightLogSql },
    expected: {
      ok: true,
      value: { id: 1, kg: 70.5, loggedAtMs: 1700000000000 },
    },
  },
  {
    name: "openhealth_dispatch",
    input: { name: "weight.log", args: "{", now: 0 },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: { name: "weight.log", args: JSON.stringify({ personId: "p", kg: 0 }), now: 0 },
    expected: { ok: false, error: "InvalidWeight" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.log",
      args: JSON.stringify({
        personId: "p",
        report: {
          laboratory: "lab",
          externalId: "x",
          collectedAt: "2025-01-01T00:00:00Z",
          observations: [],
        },
      }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidObservation" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.biomarkers",
      args: JSON.stringify({ personId: "p", biomarker: "glucose" }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.biomarkers",
      args: JSON.stringify({ personId: "p", limit: 0 }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: { name: "lab.trend", args: JSON.stringify({ personId: "p" }), now: 0 },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: { name: "lab.trend", args: JSON.stringify({ personId: "p", biomarker: "" }), now: 0 },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.trend",
      args: JSON.stringify({ personId: "p", biomarker: "glucose", limit: 0 }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.favorite",
      args: JSON.stringify({ personId: "p", biomarker: "", favorite: true }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidInput" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "lab.favorite",
      args: JSON.stringify({ personId: "p", biomarker: "glucose", favorite: true }),
      now: 0,
    },
    options: {
      sql: (statement) => {
        assert.match(statement.sql, /lab_favorites/);
        return statement.shape ? [] : ["1", "0"];
      },
    },
    expected: { ok: true, value: { biomarker: "glucose", favorite: true } },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "meal.preview",
      args: JSON.stringify({
        personId: "p",
        meal: {
          type: "snack",
          eatenAt: "bad",
          items: [
            { type: "ingredient", ingredientId: "1", quantity: { type: "grams", amount: "1" } },
          ],
        },
      }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidTime" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "medication_schedule",
      args: JSON.stringify({ personId: "p", from: "2026-01-01", to: "bad" }),
      now: 0,
    },
    expected: { ok: false, error: "InvalidDate" },
  },
  {
    name: "openhealth_dispatch",
    input: {
      name: "record_workout",
      args: JSON.stringify({
        personId: "p",
        requestId: "w",
        workout: {
          day: "2026-13-01",
          kind: "simple",
          efforts: [{ type: "simple", name: "Synthetic" }],
        },
      }),
      now: 0,
    },
    options: {
      sql: (statement) => {
        assert.match(statement.sql, /SELECT command,body FROM workout_events/);
        assert.equal(statement.shape, "ss");
        return [];
      },
    },
    expected: { ok: false, error: "InvalidDay" },
  },
  {
    name: "openhealth_schema",
    input: {},
    check(value) {
      assert.equal(value.ok, true);
      assert.equal(value.value.length, 5);
      assert.match(value.value[0], /CREATE TABLE IF NOT EXISTS weight_events/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_events/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_observations/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_projection_meta/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_projection_keys/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_projection_edges/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_summary_cache/);
      assert.match(value.value[1], /CREATE TABLE IF NOT EXISTS lab_favorites/);
      assert.match(value.value[1], /CREATE INDEX IF NOT EXISTS lab_observation_marker/);
      assert.match(value.value[2], /CREATE TABLE IF NOT EXISTS meal_events/);
      assert.match(value.value[3], /CREATE TABLE IF NOT EXISTS medication_events/);
      assert.match(value.value[4], /CREATE TABLE IF NOT EXISTS workout_events/);
    },
  },
];

test("Wasm module exposes exactly the 15 contract exports over host_sql", () => {
  const exports = WebAssembly.Module.exports(wasmModule)
    .map((entry) => entry.name)
    .filter((name) => name.startsWith("openhealth_"))
    .sort();
  assert.deepEqual(exports, EXPORTS);
  const imports = WebAssembly.Module.imports(wasmModule).map(
    (entry) => `${entry.module}.${entry.name}:${entry.kind}`,
  );
  assert.deepEqual(imports, ["env.host_sql:function"]);
});

test("all 15 Wasm exports satisfy the envelope and buffer byte contract", async (t) => {
  for (const [index, contract] of CASES.entries()) {
    await t.test(`${index}: ${contract.name}`, () => {
      const wide = callExport(contract.name, contract.input, 1 << 20, contract.options);
      const body = decodeBody(wide);
      const parsed = JSON.parse(body);
      if (contract.check) contract.check(parsed);
      else assert.deepEqual(parsed, contract.expected);
      const bodyBytes = wide.output.subarray(0, wide.written);

      const exact = callExport(contract.name, contract.input, wide.written, contract.options);
      assert.equal(exact.written, wide.written);
      assert.deepEqual(exact.output.subarray(0, exact.written), bodyBytes);

      const roomySize = wide.written + 16;
      const roomy = callExport(contract.name, contract.input, roomySize, contract.options);
      assert.equal(roomy.written, wide.written);
      assert.deepEqual(roomy.output.subarray(0, wide.written), bodyBytes);
      assert.ok(
        roomy.output.subarray(wide.written).every((byte) => byte === 0xaa),
        "oversized output buffer tail was modified",
      );

      const small = callExport(contract.name, contract.input, wide.written - 1, contract.options);
      assert.equal(small.written, -2);
      assert.ok(
        small.output.every((byte) => byte === 0xaa),
        "too-small output buffer received a partial write",
      );
    });
  }
  assert.ok(sqlCalls >= 3, "dispatch success contract did not exercise host_sql");
});

test("all decoding exports reject malformed JSON with MalformedInput", () => {
  const expected = { ok: false, error: "MalformedInput" };
  for (const name of EXPORTS.filter((entry) => entry !== "openhealth_schema")) {
    const result = callExport(name, "{bad", 256);
    assert.equal(result.written, 37, name);
    assert.deepEqual(JSON.parse(decodeBody(result)), expected, name);
    const small = callExport(name, "{bad", 36);
    assert.equal(small.written, -2, name);
    assert.ok(small.output.every((byte) => byte === 0xaa), name);
  }
  for (const name of ["openhealth_weight_validate", "openhealth_dispatch"]) {
    const result = callExport(name, new Uint8Array([0xff, 0xfe]), 256);
    assert.equal(result.written, 37, name);
    assert.deepEqual(JSON.parse(decodeBody(result)), expected, name);
  }
});
