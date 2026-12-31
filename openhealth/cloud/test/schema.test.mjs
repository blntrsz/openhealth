import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema, validateToolInput } from "../src/schema-validation.js";
import { dispatchTool } from "../src/handlers.js";
import { parseRpc } from "../src/parse-rpc.js";
import { toolSchemas } from "../src/tool-schemas.js";
import { labels } from "../src/labels.js";

test("schema validation enforces the actual MCP schema subset", () => {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["n"],
    properties: {
      n: { type: "number", minimum: 1, maximum: 10, exclusiveMinimum: 0 },
      i: { type: "integer", minimum: 1 },
      s: { type: "string", minLength: 2 },
      b: { type: "boolean" },
      e: { enum: ["a", "b"] },
      c: { const: "fixed" },
      arr: {
        type: "array",
        minItems: 1,
        maxItems: 2,
        items: { type: "string" },
      },
      nested: {
        type: "object",
        additionalProperties: false,
        properties: { q: { type: "number" } },
      },
      date: { type: "string", format: "date" },
      at: { type: "string", format: "date-time" },
      decimal: { oneOf: [{ type: "number" }, { type: "string" }] },
    },
  };
  const valid = {
    n: 5,
    i: 2,
    s: "ab",
    b: true,
    e: "a",
    c: "fixed",
    arr: ["x"],
    nested: { q: 1 },
    date: "2026-03-01",
    at: "2026-03-01T08:30:00.125+01:00",
    decimal: "1.230",
  };

  assert.equal(validateSchema(schema, valid), true);
  assert.equal(validateSchema(schema, { ...valid, decimal: 1.23 }), true);

  assert.equal(validateSchema(schema, null), false);
  assert.equal(validateSchema(schema, []), false);
  assert.equal(validateSchema(schema, { n: 5, extra: true }), false);
  assert.equal(validateSchema(schema, {}), false);
  assert.equal(validateSchema(schema, { ...valid, n: "5" }), false);
  assert.equal(validateSchema(schema, { ...valid, n: 0 }), false);
  assert.equal(validateSchema(schema, { ...valid, n: 11 }), false);
  assert.equal(validateSchema(schema, { ...valid, i: 1.5 }), false);
  assert.equal(validateSchema(schema, { ...valid, i: 0 }), false);
  assert.equal(validateSchema(schema, { ...valid, s: "a" }), false);
  assert.equal(validateSchema(schema, { ...valid, b: "true" }), false);
  assert.equal(validateSchema(schema, { ...valid, e: "c" }), false);
  assert.equal(validateSchema(schema, { ...valid, c: "other" }), false);
  assert.equal(validateSchema(schema, { ...valid, arr: [] }), false);
  assert.equal(validateSchema(schema, { ...valid, arr: ["x", "y", "z"] }), false);
  assert.equal(validateSchema(schema, { ...valid, arr: [1] }), false);
  assert.equal(validateSchema(schema, { ...valid, nested: { q: "1" } }), false);
  assert.equal(validateSchema(schema, { ...valid, nested: { q: 1, extra: true } }), false);
  assert.equal(validateSchema(schema, { ...valid, date: "2026-02-30" }), false);
  assert.equal(validateSchema(schema, { ...valid, at: "2026-03-01 08:30:00" }), false);
  assert.equal(validateSchema(schema, { ...valid, decimal: true }), false);
  assert.equal(
    validateSchema({ oneOf: [{ type: "number" }, { type: "number" }] }, 1),
    false,
  );
});

test("actual tool schemas accept decimal strings where permitted", () => {
  assert.equal(
    validateToolInput("ingredient.create", {
      requestId: "synthetic-request-1",
      ingredient: {
        name: "Synthetic food",
        nutrition: {
          kcal: "143.5",
          protein: 12,
          carbs: "0.7",
          fat: 9.5,
        },
        source: { type: "product_label" },
        densityGPerMl: "1.03",
        portions: [{ id: "large", name: "Large", grams: "50.5" }],
      },
    }),
    true,
  );
  assert.equal(
    validateToolInput("meal.summary", {
      from: "2026-03-01",
      to: "2026-03-02",
      groupBy: "mealType",
    }),
    true,
  );
  assert.equal(
    validateToolInput("meal.summary", {
      from: "2026-02-30",
      to: "2026-03-02",
    }),
    false,
  );
  assert.equal(
    validateToolInput("weight.log", { kg: 70.5, extra: true }),
    false,
  );
  assert.equal(validateToolInput("weight.log", {}), false);
  assert.equal(validateToolInput("missing.tool", {}), false);

  assert.equal(validateToolInput("lab.biomarkers", {}), true);
  assert.equal(validateToolInput("lab.biomarkers", { cursor: "glucose", limit: 2 }), true);
  assert.equal(validateToolInput("lab.biomarkers", { limit: 0 }), false);
  assert.equal(validateToolInput("lab.biomarkers", { limit: 101 }), false);
  assert.equal(validateToolInput("lab.biomarkers", { biomarker: "glucose" }), false);
  assert.equal(validateToolInput("lab.trend", { biomarker: "glucose" }), true);
  assert.equal(validateToolInput("lab.trend", { biomarker: "glucose", cursor: "1:g", limit: 100 }), true);
  assert.equal(validateToolInput("lab.trend", {}), false);
  assert.equal(validateToolInput("lab.trend", { biomarker: "" }), false);
  assert.equal(validateToolInput("lab.trend", { biomarker: "glucose", limit: 0 }), false);
  assert.equal(validateToolInput("lab.trend", { biomarker: "glucose", query: "x" }), false);
});

test("decimal precision survives JSON-RPC parsing, validation and dispatch", async () => {
  const exact = {
    kcal: "143.500000000000000001",
    protein: "12.0000000000000000009",
    carbs: "0.7000000000000000001",
    fat: "9.5",
  };
  const args = parseRpc(
    '{"requestId":"synthetic-request-precision","ingredient":{"name":"Synthetic food","nutrition":{"kcal":143.500000000000000001,"protein":12.0000000000000000009,"carbs":0.7000000000000000001,"fat":9.5},"source":{"type":"product_label"}}}',
  );

  assert.deepEqual(args.ingredient.nutrition, exact);
  assert.equal(validateToolInput("ingredient.create", args), true);

  let received;
  const stub = {
    tool: async (person, name, args) => {
      received = { person, name, args };
      return { ok: true, value: { id: "synthetic-ingredient-1" } };
    },
  };
  assert.deepEqual(
    await dispatchTool(stub, "synthetic-person", "ingredient.create", args),
    { ok: true, value: { id: "synthetic-ingredient-1" } },
  );
  assert.equal(received.person, "synthetic-person");
  assert.equal(received.name, "ingredient.create");
  assert.equal(received.args.requestId, "synthetic-request-precision");
  assert.deepEqual(received.args.ingredient.nutrition, exact);
});

test("dispatchTool preserves tool error envelopes for schema failures", async () => {
  let calls = 0;
  const stub = {
    tool: async (person, name) => {
      calls += 1;
      return name === "weight.log" ? { ok: false, error: "InvalidWeight" }
        : { ok: true, value: { measurement: { id: 1, kg: 70.5, loggedAtMs: 1 } } };
    },
  };

  assert.deepEqual(await dispatchTool(stub, "synthetic-person", "weight.log", { kg: 70, extra: true }), {
    ok: false,
    error: "InvalidInput",
  });
  assert.deepEqual(await dispatchTool(stub, "synthetic-person", "weight.log", { kg: "70" }), {
    ok: false,
    error: "InvalidInput",
  });
  assert.deepEqual(await dispatchTool(stub, "synthetic-person", "weight.log", null), {
    ok: false,
    error: "InvalidInput",
  });
  assert.deepEqual(await dispatchTool(stub, "synthetic-person", "missing.tool", {}), {
    ok: false,
    error: "InvalidInput",
  });
  assert.equal(calls, 0);

  assert.deepEqual(await dispatchTool(stub, "synthetic-person", "weight.log", { kg: 70.5 }), {
    ok: false,
    error: "InvalidWeight",
  });
  assert.deepEqual(
    await dispatchTool(stub, "synthetic-person", "weight.getLatest", undefined),
    { ok: true, value: { measurement: { id: 1, kg: 70.5, loggedAtMs: 1 } } },
  );
  assert.equal(calls, 2);
});

test("medication tool schemas accept exact doses and document unsupported keyword limits", () => {
  const regimen = {
    name: "Synthetic Med",
    category: "medicine",
    source: "prescribed",
    dose: { amount: "1.5", unit: "tablet" },
    schedule: { type: "daily", times: ["08:00", "20:00"] },
    startsOn: "2026-01-01",
    endsOn: "2026-01-07",
    timeZone: "Europe/Berlin",
  };
  const args = (extra = {}) => ({ requestId: "synthetic-med", regimen, ...extra });

  assert.equal(validateToolInput("medication_set_regimen", args()), true);
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, dose: { amount: 1.5, unit: "tablet" } },
    })),
    true,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: {
        ...regimen,
        schedule: { type: "weekdays", weekdays: ["mon", "wed"], times: ["08:00"] },
      },
    })),
    true,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({ regimen: { ...regimen, category: "food" } })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({ regimen: { ...regimen, source: "doctor" } })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, schedule: { type: "weekly", times: ["08:00"] } },
    })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, schedule: { type: "daily", times: [] } },
    })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, schedule: { type: "weekdays", weekdays: ["monday"], times: ["08:00"] } },
    })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, dose: { amount: true, unit: "tablet" } },
    })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({ regimen: { ...regimen, startsOn: "2026-02-30" } })),
    false,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({ regimen: { ...regimen, timeZone: 5 } })),
    false,
  );

  // The cloud JSON Schema subset ignores pattern, uniqueItems and dependentRequired.
  // These pass the schema layer and are enforced by the shared Blood tool/core.
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, schedule: { type: "daily", times: ["25:00"] } },
    })),
    true,
  );
  assert.equal(
    validateToolInput("medication_set_regimen", args({
      regimen: { ...regimen, schedule: { type: "daily", times: ["08:00", "08:00"] } },
    })),
    true,
  );
  assert.equal(validateToolInput("medication_set_regimen", args({ id: "1" })), true);
  assert.equal(validateToolInput("medication_set_regimen", args({ revision: 1 })), true);
  assert.equal(validateToolInput("medication_set_regimen", args({ id: "1", revision: 1 })), true);

  const intake = {
    requestId: "synthetic-intake",
    occurredAt: "2026-01-01T08:05:00+01:00",
    occurrenceId: "1:2026-01-01:08:00",
  };
  const standalone = {
    name: "Synthetic Vitamin D",
    category: "supplement",
    source: "self_directed",
    dose: { amount: "1", unit: "drop" },
  };
  assert.equal(validateToolInput("medication_record_intake", intake), true);
  assert.equal(
    validateToolInput("medication_record_intake", {
      ...intake,
      dose: { amount: 2, unit: "tablet" },
    }),
    true,
  );
  assert.equal(
    validateToolInput("medication_record_intake", {
      requestId: "synthetic-intake",
      occurredAt: "2026-01-01T08:05:00+01:00",
      standalone,
    }),
    true,
  );
  assert.equal(
    validateToolInput("medication_record_intake", {
      requestId: "synthetic-intake",
      occurredAt: "2026-01-01T08:05:00+01:00",
    }),
    false,
  );
  assert.equal(
    validateToolInput("medication_record_intake", {
      ...intake,
      standalone,
    }),
    false,
  );
  // The oneOf branch disallowing standalone+dose uses nested boolean schemas,
  // which this subset ignores; the Blood tool rejects the combination.
  assert.equal(
    validateToolInput("medication_record_intake", {
      requestId: "synthetic-intake",
      occurredAt: "2026-01-01T08:05:00+01:00",
      standalone,
      dose: { amount: 2, unit: "tablet" },
    }),
    true,
  );
  assert.equal(
    validateToolInput("medication_record_intake", {
      ...intake,
      occurredAt: "2026-01-01 08:05:00",
    }),
    false,
  );

  assert.equal(
    validateToolInput("medication_schedule", { from: "2026-01-01", to: "2026-01-07" }),
    true,
  );
  assert.equal(
    validateToolInput("medication_schedule", { from: "2026-02-30", to: "2026-01-07" }),
    false,
  );
  assert.equal(
    validateToolInput("medication_schedule", { from: "2026-1-1", to: "2026-01-07" }),
    false,
  );
  assert.equal(
    validateToolInput("medication_history", { includeRetracted: true, limit: 100 }),
    true,
  );
  assert.equal(validateToolInput("medication_history", { limit: 101 }), false);
  assert.equal(validateToolInput("medication_history", { from: "2026-02-30" }), false);
  assert.equal(
    validateToolInput("medication_adherence", { from: "2026-01-01", to: "2026-13-01" }),
    false,
  );

  const correction = {
    requestId: "synthetic-correct",
    recordId: "1",
    revision: 1,
    replacement: { state: "taken", occurredAt: "2026-01-01T08:05:00Z" },
  };
  assert.equal(validateToolInput("medication_correct_record", correction), true);
  assert.equal(
    validateToolInput("medication_correct_record", { ...correction, replacement: null }),
    true,
  );
  assert.equal(
    validateToolInput("medication_correct_record", {
      ...correction,
      replacement: { state: "unlogged" },
    }),
    false,
  );
  assert.equal(
    validateToolInput("medication_correct_record", {
      ...correction,
      replacement: { state: "taken", occurredAt: "2026-01-01 08:05:00" },
    }),
    false,
  );
});

test("workout tool schemas accept declared effort, load and measurement shapes", () => {
  const simple = {
    day: "2026-03-01",
    time: "08:30:15",
    kind: "simple",
    notes: "Synthetic session",
    efforts: [{ type: "simple", name: "Synthetic stretch" }],
  };
  const mixed = {
    day: "2026-03-02",
    kind: "mixed",
    measurements: { durationSeconds: 1800, distanceM: 1500.5, avgHeartRateBpm: 120, caloriesKcal: 250 },
    efforts: [
      { type: "simple", name: "Synthetic warm-up" },
      { type: "cardio", name: "Synthetic run", measurements: { durationSeconds: 600, distanceM: 1500 } },
      {
        type: "strength",
        name: "Synthetic squat",
        sets: [
          { reps: 5, load: { type: "external", kg: 60 } },
          { reps: 5, load: { type: "bodyweight" } },
          { durationSeconds: 30, load: { type: "added", kg: 10 } },
          { distanceM: 20, load: { type: "assisted", kg: 15 } },
        ],
      },
    ],
  };
  assert.equal(validateToolInput("record_workout", { requestId: "w1", workout: simple }), true);
  assert.equal(validateToolInput("record_workout", { requestId: "w2", workout: mixed }), true);
  assert.equal(
    validateToolInput("record_workout", { requestId: "w1", personId: "forged", workout: simple }),
    false,
  );
  assert.equal(validateToolInput("record_workout", { requestId: "w1" }), false);
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: { ...simple, kind: "mobility" },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: { ...simple, day: "2026-02-30" },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", { requestId: "w1", workout: { ...simple, efforts: [] } }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: { ...simple, measurements: { durationSeconds: 0 } },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: { ...simple, measurements: { caloriesKcal: 0 } },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: {
        day: "2026-03-01",
        kind: "strength",
        efforts: [{ type: "strength", name: "Synthetic squat", sets: [] }],
      },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: {
        day: "2026-03-01",
        kind: "strength",
        efforts: [{
          type: "strength",
          name: "Synthetic squat",
          sets: [{ reps: 5, load: { type: "bodyweight", kg: 0 } }],
        }],
      },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: {
        day: "2026-03-01",
        kind: "strength",
        efforts: [{
          type: "strength",
          name: "Synthetic squat",
          sets: [{ reps: 5, load: { type: "external" } }],
        }],
      },
    }),
    false,
  );
  assert.equal(
    validateToolInput("record_workout", {
      requestId: "w1",
      workout: {
        day: "2026-03-01",
        kind: "strength",
        efforts: [{
          type: "strength",
          name: "Synthetic squat",
          sets: [{ reps: 5, load: { type: "external", kg: 0 } }],
        }],
      },
    }),
    false,
  );

  assert.equal(
    validateToolInput("correct_workout", {
      requestId: "w2",
      id: "1",
      revision: 1,
      reason: "Synthetic correction",
      workout: mixed,
    }),
    true,
  );
  assert.equal(
    validateToolInput("correct_workout", {
      requestId: "w2",
      id: "1",
      revision: 0,
      workout: mixed,
    }),
    false,
  );
  assert.equal(
    validateToolInput("retract_workout", {
      requestId: "w3",
      id: "1",
      revision: 2,
      reason: "Synthetic retraction",
    }),
    true,
  );
  assert.equal(
    validateToolInput("list_workouts", { day: "2026-03-02", cursor: "1", limit: 100 }),
    true,
  );
  assert.equal(validateToolInput("list_workouts", { day: "2026-03-02", limit: 101 }), false);
  assert.equal(validateToolInput("list_workouts", { day: "2026-03-02", limit: 0 }), false);
  assert.equal(validateToolInput("workout_history", {}), true);
  assert.equal(
    validateToolInput("workout_history", { id: "1", includeRetracted: false, cursor: "2", limit: 25 }),
    true,
  );
  assert.equal(validateToolInput("workout_history", { includeRetracted: "false" }), false);
  assert.equal(validateToolInput("record_workout", { requestId: "w1", workout: simple, extra: true }), false);
});

test("weekly_review schema validates optional arguments and omits client personId", () => {
  const schema = toolSchemas.find((tool) => tool.name === "weekly_review");
  assert.ok(schema, "weekly_review is in the generated tool schemas");
  assert.equal(schema.inputSchema.additionalProperties, false);
  assert.equal(schema.inputSchema.properties.personId, undefined);
  assert.equal(Object.hasOwn(schema.inputSchema.properties, "comparisonDate"), true);
  assert.equal(
    schema.inputSchema.properties.comparisonDate.description,
    labels.en.weekly_comparison_date,
  );
  const allDescriptions = [];
  const collect = (value) => {
    if (Array.isArray(value)) {
      for (const item of value) collect(item);
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (key === "description" && typeof child === "string") allDescriptions.push(child);
        else collect(child);
      }
    }
  };
  collect(toolSchemas);
  assert.deepEqual(
    allDescriptions.filter((text) => /__[A-Z][A-Z0-9_]*__/.test(text)),
    [],
    "tool schema descriptions contain no template placeholders",
  );
  assert.deepEqual(schema.inputSchema.properties.comparison.enum, [
    "previous_week", "previous_four_weeks", "selected_week",
  ]);
  assert.equal(validateToolInput("weekly_review", {}), true);
  assert.equal(validateToolInput("weekly_review", {
    date: "2026-03-25",
    timeZone: "Europe/Budapest",
    comparison: "previous_four_weeks",
  }), true);
  assert.equal(validateToolInput("weekly_review", {
    comparison: "selected_week",
    comparisonDate: "2026-03-18",
  }), true);
  assert.equal(validateToolInput("weekly_review", { personId: "forged" }), false);
  assert.equal(validateToolInput("weekly_review", { extra: true }), false);
  assert.equal(validateToolInput("weekly_review", { date: "2026-02-30" }), false);
  assert.equal(validateToolInput("weekly_review", { date: 20260325 }), false);
  assert.equal(validateToolInput("weekly_review", { comparison: "last_year" }), false);
  assert.equal(validateToolInput("weekly_review", { timeZone: 1 }), false);
});

test("parseRpc preserves workout decimal tokens only in declared contexts", () => {
  const args = parseRpc(
    '{"requestId":"precise","workout":{"day":"2026-08-01","kind":"mixed","measurements":{"distanceM":123.450000000000000001,"caloriesKcal":250.500000000000000002},"efforts":[{"type":"simple","name":"Synthetic"},{"type":"strength","name":"Synthetic","sets":[{"reps":1,"distanceM":10.000000000000000004,"load":{"type":"external","kg":60.250000000000000003}},{"load":{"type":"added","kg":2.500000000000000005}},{"load":{"type":"assisted","kg":15.000000000000000006}}]}]}}',
  );
  assert.equal(args.workout.measurements.distanceM, "123.450000000000000001");
  assert.equal(args.workout.measurements.caloriesKcal, "250.500000000000000002");
  const sets = args.workout.efforts[1].sets;
  assert.equal(sets[0].distanceM, "10.000000000000000004");
  assert.equal(sets[0].load.kg, "60.250000000000000003");
  assert.equal(sets[1].load.kg, "2.500000000000000005");
  assert.equal(sets[2].load.kg, "15.000000000000000006");
  assert.equal(validateToolInput("record_workout", args), true);

  const weight = parseRpc('{"personId":"demo","kg":70.125000000000000001}');
  assert.equal(typeof weight.kg, "number");
  assert.equal(weight.kg, 70.125);
  const bodyweight = parseRpc('{"type":"bodyweight","kg":70.5}');
  assert.equal(typeof bodyweight.kg, "number");
  assert.equal(bodyweight.kg, 70.5);
  const strings = parseRpc(
    '{"requestId":"s","workout":{"day":"2026-08-02","kind":"strength","measurements":{"distanceM":"1.2300","caloriesKcal":"20.5000"},"efforts":[{"type":"strength","name":"Synthetic","sets":[{"reps":1,"load":{"type":"external","kg":"60.2500"}}]}]}}',
  );
  assert.equal(strings.workout.measurements.distanceM, "1.2300");
  assert.equal(strings.workout.efforts[0].sets[0].load.kg, "60.2500");
});
