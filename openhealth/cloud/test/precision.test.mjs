import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { parseRpc } from "../src/parse-rpc.js";
import { validateToolInput } from "../src/schema-validation.js";
import { dispatchTool } from "../src/handlers.js";
import { sqlImport } from "../src/sql.js";
import { handleMcp } from "../src/mcp.js";

const wasmPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/openhealth.wasm",
);
const hasWasm = existsSync(wasmPath);
const MARKER = "__RAW_DOSE_AMOUNT__";
const SET_REGIMEN = "0.123456789012345678";
const RECORD_OVERRIDE = "0.123456789012345679";
const STANDALONE = "0.123456789012345680";
const CORRECT_REPLACEMENT = "0.123456789012345681";
const QUOTED_STANDALONE = "0.1234567890123456800";

function regimen(amount) {
  return {
    name: "Synthetic Precision Med",
    category: "medicine",
    source: "prescribed",
    dose: { amount, unit: "tablet" },
    schedule: { type: "daily", times: ["08:00"] },
    startsOn: "2026-01-01",
    endsOn: "2026-01-02",
    timeZone: "UTC",
  };
}

function toolAndArgs(scenario, amount, requestSuffix = "") {
  switch (scenario) {
    case "set_regimen":
      return {
        name: "medication_set_regimen",
        args: {
          requestId: "precision-regimen" + requestSuffix,
          regimen: regimen(amount),
        },
      };
    case "record_override":
      return {
        name: "medication_record_intake",
        args: {
          requestId: "precision-override" + requestSuffix,
          occurrenceId: "1:2026-01-01:08:00",
          occurredAt: "2026-01-01T08:05:00Z",
          dose: { amount, unit: "tablet" },
        },
      };
    case "standalone":
      return {
        name: "medication_record_intake",
        args: {
          requestId: "precision-standalone" + requestSuffix,
          occurredAt: "2026-01-02T10:00:00Z",
          standalone: {
            name: "Synthetic Vitamin",
            category: "supplement",
            source: "self_directed",
            dose: { amount, unit: "drop" },
          },
        },
      };
    case "correct_replacement":
      return {
        name: "medication_correct_record",
        args: {
          requestId: "precision-correct" + requestSuffix,
          recordId: "2",
          revision: 1,
          replacement: {
            state: "taken",
            occurredAt: "2026-01-01T08:10:00Z",
            dose: { amount, unit: "capsule" },
          },
        },
      };
    default:
      throw new Error("Unknown scenario: " + scenario);
  }
}

function doseAt(scenario, args) {
  switch (scenario) {
    case "set_regimen": return args.regimen.dose;
    case "record_override": return args.dose;
    case "standalone": return args.standalone.dose;
    case "correct_replacement": return args.replacement.dose;
    default: throw new Error("Unknown scenario: " + scenario);
  }
}

function rpcText(name, args) {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
}

function rawAmountRpcText(name, args, rawToken) {
  const body = rpcText(name, args);
  const marker = JSON.stringify(MARKER);
  assert.equal(body.split(marker).length, 2, "expected one raw amount marker");
  return body.replace(marker, rawToken);
}

function labArgs(amount) {
  return {
    report: {
      laboratory: "Synthetic Lab",
      externalId: "precision-lab",
      collectedAt: "2026-01-01T00:00:00Z",
      observations: [{
        id: "a",
        source: { label: "Marker", value: "1" },
        value: { type: "quantity", amount },
      }],
    },
  };
}

const numericCases = [
  ["set_regimen", SET_REGIMEN],
  ["record_override", RECORD_OVERRIDE],
  ["standalone", STANDALONE],
  ["correct_replacement", CORRECT_REPLACEMENT],
];

test("parseRpc preserves numeric and quoted medication doses at every dose path", async () => {
  for (const [scenario, exact] of numericCases) {
    const { name, args } = toolAndArgs(scenario, MARKER);
    const parsed = parseRpc(rawAmountRpcText(name, args, exact));
    const parsedArgs = parsed.params.arguments;
    const dose = doseAt(scenario, parsedArgs);
    assert.equal(dose.amount, exact, scenario + " numeric token");
    assert.equal(validateToolInput(name, parsedArgs), true, scenario + " schema");

    let received;
    let calls = 0;
    const stub = {
      tool: async (person, toolName, toolArgs) => {
        calls += 1;
        received = { person, toolName, toolArgs };
        return { ok: true, value: { accepted: true } };
      },
    };
    assert.deepEqual(
      await dispatchTool(stub, "synthetic-person", name, parsedArgs),
      { ok: true, value: { accepted: true } },
    );
    assert.equal(calls, 1);
    assert.equal(received.toolName, name);
    assert.equal(doseAt(scenario, received.toolArgs).amount, exact, scenario + " dispatch");
  }

  for (const scenario of numericCases.map(([name]) => name)) {
    const { name, args } = toolAndArgs(scenario, QUOTED_STANDALONE);
    const parsed = parseRpc(rpcText(name, args));
    const parsedArgs = parsed.params.arguments;
    assert.equal(doseAt(scenario, parsedArgs).amount, QUOTED_STANDALONE, scenario + " quoted");
    assert.equal(validateToolInput(name, parsedArgs), true, scenario + " quoted schema");
    let received;
    const stub = {
      tool: async (_person, _name, toolArgs) => {
        received = toolArgs;
        return { ok: true, value: {} };
      },
    };
    await dispatchTool(stub, "synthetic-person", name, parsedArgs);
    assert.equal(doseAt(scenario, received).amount, QUOTED_STANDALONE);
  }

  const numericLab = parseRpc(rawAmountRpcText("lab.log", labArgs(MARKER), SET_REGIMEN));
  const numericQuantity = numericLab.params.arguments.report.observations[0].value;
  assert.equal(typeof numericQuantity.amount, "number", "lab numeric quantity stays numeric");
  assert.equal(validateToolInput("lab.log", numericLab.params.arguments), false);
  let labCalls = 0;
  assert.deepEqual(
    await dispatchTool({
      tool: async () => {
        labCalls += 1;
        return { ok: true, value: {} };
      },
    }, "synthetic-person", "lab.log", numericLab.params.arguments),
    { ok: false, error: "InvalidInput" },
  );
  assert.equal(labCalls, 0);

  const quotedLab = parseRpc(rpcText("lab.log", labArgs(QUOTED_STANDALONE)));
  assert.equal(quotedLab.params.arguments.report.observations[0].value.amount, QUOTED_STANDALONE);
  assert.equal(validateToolInput("lab.log", quotedLab.params.arguments), true);

  const unrelated = parseRpc(rpcText("weight.log", {
    kg: 70.5,
    dose: { amount: MARKER, unit: "tablet" },
  }).replace(JSON.stringify(MARKER), SET_REGIMEN));
  assert.equal(typeof unrelated.params.arguments.dose.amount, "number");

  const medicine = toolAndArgs("set_regimen", MARKER);
  const batchText = "[" +
    rawAmountRpcText(medicine.name, medicine.args, SET_REGIMEN) + "," +
    rawAmountRpcText("lab.log", labArgs(MARKER), SET_REGIMEN) +
    "]";
  const batch = parseRpc(batchText);
  assert.equal(batch[0].params.arguments.regimen.dose.amount, SET_REGIMEN);
  assert.equal(typeof batch[1].params.arguments.report.observations[0].value.amount, "number");

  const unsafe = parseRpc(
    '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"weight.adjust","arguments":{"id":9007199254740993,"kg":70}}}',
  );
  assert.equal(unsafe.params.arguments.id, 9007199254740992, "JSON parses rounded integer");
  assert.equal(validateToolInput("weight.adjust", unsafe.params.arguments), false);
  assert.equal(
    validateToolInput("weight.adjust", { id: Number.MAX_SAFE_INTEGER, kg: 70 }),
    true,
  );
});

test("legacy positive exponential dose tokens stay accepted as exact decimal strings", async () => {
  for (const [scenario] of numericCases) {
    for (const token of ["1e2", "1E+2", "4e-1"]) {
      const { name, args } = toolAndArgs(scenario, MARKER);
      const parsed = parseRpc(rawAmountRpcText(name, args, token));
      const parsedArgs = parsed.params.arguments;
      assert.equal(doseAt(scenario, parsedArgs).amount, token, scenario + " " + token);
      assert.equal(validateToolInput(name, parsedArgs), true, scenario + " " + token);

      let received;
      await dispatchTool({
        tool: async (_person, _name, toolArgs) => {
          received = toolArgs;
          return { ok: true, value: {} };
        },
      }, "synthetic-person", name, parsedArgs);
      assert.equal(doseAt(scenario, received).amount, token);
    }
    for (const token of ["0e2", "-1e2"]) {
      const { name, args } = toolAndArgs(scenario, MARKER);
      const parsed = parseRpc(rawAmountRpcText(name, args, token));
      assert.equal(typeof doseAt(scenario, parsed.params.arguments).amount, "number");
      assert.equal(validateToolInput(name, parsed.params.arguments), false);
    }
  }
});

test("parseRpc preserves mixed workout and medication batch tokens", () => {
  const workoutCall = '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"record_workout","arguments":{"requestId":"mixed-batch-workout","workout":{"day":"2026-08-01","kind":"mixed","measurements":{"durationSeconds":120,"distanceM":123.450000000000000001,"caloriesKcal":250.500000000000000002},"efforts":[{"type":"simple","name":"Synthetic warm-up"},{"type":"cardio","name":"Synthetic run","measurements":{"durationSeconds":60,"distanceM":1000.000000000000000003}},{"type":"strength","name":"Synthetic lift","sets":[{"reps":5,"load":{"type":"external","kg":60.250000000000000003}}]}]}}}}';
  const medicine = toolAndArgs("set_regimen", MARKER);
  const lab = rawAmountRpcText("lab.log", labArgs(MARKER), SET_REGIMEN);
  const batch = parseRpc("[" + workoutCall + "," +
    rawAmountRpcText(medicine.name, medicine.args, SET_REGIMEN) + "," + lab + "]");
  assert.equal(batch.length, 3);

  const workoutArgs = batch[0].params.arguments;
  assert.equal(workoutArgs.workout.measurements.distanceM, "123.450000000000000001");
  assert.equal(workoutArgs.workout.measurements.caloriesKcal, "250.500000000000000002");
  assert.equal(
    workoutArgs.workout.efforts[1].measurements.distanceM,
    "1000.000000000000000003",
  );
  assert.equal(workoutArgs.workout.efforts[2].sets[0].load.kg, "60.250000000000000003");
  assert.equal(validateToolInput("record_workout", workoutArgs), true);

  assert.equal(batch[1].params.arguments.regimen.dose.amount, SET_REGIMEN);
  assert.equal(validateToolInput("medication_set_regimen", batch[1].params.arguments), true);
  assert.equal(typeof batch[2].params.arguments.report.observations[0].value.amount, "number");
  assert.equal(validateToolInput("lab.log", batch[2].params.arguments), false);

  const bodyweight = parseRpc('{"type":"bodyweight","kg":70.125000000000000001}');
  assert.equal(typeof bodyweight.kg, "number");
  assert.equal(bodyweight.kg, 70.125);
});

class TestCursor {
  constructor(rows) {
    this.rows = rows;
  }

  raw() {
    return this.rows[Symbol.iterator]();
  }
}

class TestDatabase {
  constructor() {
    this.db = new DatabaseSync(":memory:");
  }

  exec(sql, ...values) {
    const statement = this.db.prepare(sql);
    if (/^\s*(select|with|pragma)\b/i.test(sql)) {
      const names = statement.columns().map((column) => column.name);
      const rows = statement.all(...values).map((row) =>
        names.map((name) => row[name])
      );
      return new TestCursor(rows);
    }
    statement.run(...values);
    return new TestCursor([]);
  }

  rows(sql, ...values) {
    return Array.from(this.exec(sql, ...values).raw());
  }
}

async function createCompiledWasm() {
  const module = await WebAssembly.compile(await readFile(wasmPath));
  const database = new TestDatabase();
  let memory;
  const hostSql = sqlImport(database, () => memory);
  const instance = new WebAssembly.Instance(module, { env: { host_sql: hostSql } });
  memory = instance.exports.memory;
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  function call(name, input) {
    const bytes = encoder.encode(JSON.stringify(input));
    const inPtr = wasm.blood_alloc(bytes.length, 16) >>> 0;
    assert.notEqual(inPtr, 0);
    new Uint8Array(wasm.memory.buffer, inPtr, bytes.length).set(bytes);
    const outSize = 4194304;
    const outPtr = wasm.blood_alloc(outSize, 16) >>> 0;
    assert.notEqual(outPtr, 0);
    const written = wasm[name](inPtr, bytes.length, outPtr, outSize);
    assert.ok(written >= 0, name + " returned " + written);
    const parsed = JSON.parse(
      decoder.decode(new Uint8Array(wasm.memory.buffer, outPtr, written)),
    );
    wasm.blood_free(outPtr, outSize);
    wasm.blood_free(inPtr, bytes.length);
    return parsed;
  }

  const schema = call("openhealth_schema", {});
  assert.equal(schema.ok, true, JSON.stringify(schema));
  for (const ddl of schema.value) database.exec(ddl);

  return {
    database,
    dispatch(name, args, now = 1700000000000) {
      return call("openhealth_dispatch", {
        name,
        args: JSON.stringify(args),
        now,
      });
    },
  };
}

test("compiled Wasm stores exact numeric medication dose commands and bodies", {
  skip: hasWasm ? false : "openhealth.wasm must be rebuilt before this test",
}, async () => {
  const { database, dispatch } = await createCompiledWasm();
  const person = "precision-person";
  let recordId;

  const dispatchScenario = (scenario, exact, rawToken, requestSuffix = "") => {
    const { name, args } = toolAndArgs(scenario, rawToken === undefined ? exact : MARKER, requestSuffix);
    if (scenario === "correct_replacement") args.recordId = recordId;
    const text = rawToken === undefined ? rpcText(name, args) : rawAmountRpcText(name, args, rawToken);
    const parsedArgs = parseRpc(text).params.arguments;
    assert.equal(doseAt(scenario, parsedArgs).amount, exact, scenario + " parsed");
    return dispatch(name, { ...parsedArgs, personId: person });
  };

  const setResult = dispatchScenario("set_regimen", SET_REGIMEN, SET_REGIMEN);
  assert.equal(setResult.ok, true, JSON.stringify(setResult));
  assert.equal(setResult.value.dose.amount, SET_REGIMEN);

  const overrideResult = dispatchScenario("record_override", RECORD_OVERRIDE, RECORD_OVERRIDE);
  assert.equal(overrideResult.ok, true, JSON.stringify(overrideResult));
  assert.equal(overrideResult.value.dose.amount, RECORD_OVERRIDE);
  recordId = overrideResult.value.id;

  const standaloneResult = dispatchScenario("standalone", STANDALONE, STANDALONE);
  assert.equal(standaloneResult.ok, true, JSON.stringify(standaloneResult));
  assert.equal(standaloneResult.value.dose.amount, STANDALONE);

  const correctResult = dispatchScenario("correct_replacement", CORRECT_REPLACEMENT, CORRECT_REPLACEMENT);
  assert.equal(correctResult.ok, true, JSON.stringify(correctResult));
  assert.equal(correctResult.value.dose.amount, CORRECT_REPLACEMENT);

  const quotedResult = dispatchScenario("standalone", QUOTED_STANDALONE, undefined, "-quoted");
  assert.equal(quotedResult.ok, true, JSON.stringify(quotedResult));
  assert.equal(quotedResult.value.dose.amount, QUOTED_STANDALONE);

  const rows = database.rows(
    "SELECT command, body FROM medication_events WHERE person = ? ORDER BY seq",
    person,
  );
  assert.equal(rows.length, 5);
  const commands = rows.map((row) => JSON.parse(row[0]));
  const bodies = rows.map((row) => JSON.parse(row[1]));
  assert.equal(commands[0].regimen.dose.amount, SET_REGIMEN);
  assert.equal(bodies[0].dose.amount, SET_REGIMEN);
  assert.equal(commands[1].dose.amount, RECORD_OVERRIDE);
  assert.equal(bodies[1].dose.amount, RECORD_OVERRIDE);
  assert.equal(commands[2].standalone.dose.amount, STANDALONE);
  assert.equal(bodies[2].dose.amount, STANDALONE);
  assert.equal(commands[3].replacement.dose.amount, CORRECT_REPLACEMENT);
  assert.equal(bodies[3].dose.amount, CORRECT_REPLACEMENT);
  assert.equal(commands[4].standalone.dose.amount, QUOTED_STANDALONE);
  assert.equal(bodies[4].dose.amount, QUOTED_STANDALONE);

  for (const body of bodies) {
    assert.ok(!JSON.stringify(body).includes("0.12345678901234568\""), "no JS-rounded amount");
  }

  const numericLab = parseRpc(rawAmountRpcText("lab.log", labArgs(MARKER), SET_REGIMEN));
  const labResult = dispatch("lab.log", {
    ...numericLab.params.arguments,
    personId: person,
  });
  assert.deepEqual(labResult, { ok: false, error: "InvalidInput" });
  assert.equal(
    Number(database.rows("SELECT COUNT(*) AS n FROM lab_events WHERE person = ?", person)[0][0]),
    0,
  );
});

test("compiled Wasm accepts positive exponential medication dose tokens", {
  skip: hasWasm ? false : "openhealth.wasm must be rebuilt before this test",
}, async () => {
  const { database, dispatch } = await createCompiledWasm();
  const person = "precision-exponent-person";

  const setArgs = toolAndArgs("set_regimen", MARKER).args;
  const setParsed = parseRpc(
    rawAmountRpcText("medication_set_regimen", setArgs, "1e2"),
  ).params.arguments;
  assert.equal(setParsed.regimen.dose.amount, "1e2");
  const setResult = dispatch("medication_set_regimen", {
    ...setParsed,
    personId: person,
  });
  assert.equal(setResult.ok, true, JSON.stringify(setResult));
  assert.equal(typeof setResult.value.dose.amount, "string");
  assert.equal(Number(setResult.value.dose.amount), 100);

  const standaloneArgs = toolAndArgs("standalone", MARKER, "-exp").args;
  const standaloneParsed = parseRpc(
    rawAmountRpcText("medication_record_intake", standaloneArgs, "4e-1"),
  ).params.arguments;
  assert.equal(standaloneParsed.standalone.dose.amount, "4e-1");
  const standaloneResult = dispatch("medication_record_intake", {
    ...standaloneParsed,
    personId: person,
  });
  assert.equal(standaloneResult.ok, true, JSON.stringify(standaloneResult));
  assert.equal(typeof standaloneResult.value.dose.amount, "string");
  assert.equal(Number(standaloneResult.value.dose.amount), 0.4);

  const rows = database.rows(
    "SELECT command, body FROM medication_events WHERE person = ? ORDER BY seq",
    person,
  );
  assert.equal(rows.length, 2);
  const commands = rows.map((row) => JSON.parse(row[0]));
  const bodies = rows.map((row) => JSON.parse(row[1]));
  assert.equal(Number(commands[0].regimen.dose.amount), 100);
  assert.equal(Number(bodies[0].dose.amount), 100);
  assert.equal(Number(commands[1].standalone.dose.amount), 0.4);
  assert.equal(Number(bodies[1].dose.amount), 0.4);
});

test("raw MCP transport preserves numeric and quoted medication doses through Wasm", {
  skip: hasWasm ? false : "openhealth.wasm must be rebuilt before this test",
}, async () => {
  const { database, dispatch } = await createCompiledWasm();
  const person = "precision-person";
  const stub = {
    tool: async (caller, name, args) => dispatch(name, { ...args, personId: caller }),
  };
  let nextId = 0;

  async function rawRequest(name, args, rawToken) {
    let body = JSON.stringify({
      jsonrpc: "2.0",
      id: ++nextId,
      method: "tools/call",
      params: { name, arguments: args },
    });
    if (rawToken !== undefined) {
      const marker = JSON.stringify(MARKER);
      assert.equal(body.split(marker).length, 2, "expected one raw amount marker");
      body = body.replace(marker, rawToken);
    }
    const response = await handleMcp(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body,
      }),
      { stub, person },
    );
    const json = await response.json();
    assert.equal(response.status, 200, JSON.stringify(json));
    return json;
  }

  async function rawCall(scenario, exact, rawToken, requestSuffix = "") {
    const { name, args } = toolAndArgs(
      scenario,
      rawToken === undefined ? exact : MARKER,
      requestSuffix,
    );
    const json = await rawRequest(name, args, rawToken);
    assert.equal(json.result?.isError, undefined, JSON.stringify(json));
    return json.result.structuredContent;
  }

  const setRegimen = await rawCall("set_regimen", SET_REGIMEN, SET_REGIMEN);
  assert.equal(setRegimen.dose.amount, SET_REGIMEN);

  const override = await rawCall("record_override", RECORD_OVERRIDE, RECORD_OVERRIDE);
  assert.equal(override.dose.amount, RECORD_OVERRIDE);

  const standalone = await rawCall("standalone", STANDALONE, STANDALONE);
  assert.equal(standalone.dose.amount, STANDALONE);

  {
    const { name, args } = toolAndArgs("correct_replacement", MARKER);
    args.recordId = override.id;
    const json = await rawRequest(name, args, CORRECT_REPLACEMENT);
    assert.equal(json.result?.isError, undefined, JSON.stringify(json));
    assert.equal(json.result.structuredContent.dose.amount, CORRECT_REPLACEMENT);
    assert.equal(json.result.structuredContent.revision, 2);
  }

  const quoted = await rawCall("standalone", QUOTED_STANDALONE, undefined, "-quoted");
  assert.equal(quoted.dose.amount, QUOTED_STANDALONE);

  const regimens = await rawRequest("medication_regimens", {});
  assert.equal(regimens.result.structuredContent.items[0].dose.amount, SET_REGIMEN);

  const history = await rawRequest("medication_history", { includeRetracted: true });
  const items = history.result.structuredContent.items;
  const byId = new Map(items.map((item) => [item.id, item]));
  assert.equal(byId.get(override.id).dose.amount, CORRECT_REPLACEMENT);
  assert.equal(byId.get(standalone.id).dose.amount, STANDALONE);
  assert.equal(byId.get(quoted.id).dose.amount, QUOTED_STANDALONE);

  const numericLab = await rawRequest("lab.log", labArgs(MARKER), SET_REGIMEN);
  assert.equal(numericLab.result.isError, true);
  assert.match(numericLab.result.content[0].text, /Invalid input/i);
  assert.equal(
    Number(database.rows("SELECT COUNT(*) AS n FROM lab_events")[0][0]),
    0,
  );
});
