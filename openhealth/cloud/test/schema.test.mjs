import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema, validateToolInput } from "../src/schema-validation.js";
import { dispatchTool } from "../src/handlers.js";
import { parseRpc } from "../src/parse-rpc.js";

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
