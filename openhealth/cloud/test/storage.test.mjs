import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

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
import { createStore } from "./src/wasm.js";
import { TenantStore } from "./src/tenant.js";

export class StorageProbe extends TenantStore {
  sql(query, params = []) {
    return this.ctx.storage.sql.exec(query, ...params).toArray().map((row) => ({ ...row }));
  }

  labLog(person, report) { return this.tool(person, "lab.log", { report }); }
  labGet(person, id) { return this.tool(person, "lab.get", { reportId: id }); }
  labList(person, filter, cursor, limit) {
    return this.tool(person, "lab.list", { cursor, limit });
  }

  mealWrite(person, requestId, change, now) {
    return this.run(() => this.dispatch(person, "ingredient.create", { requestId, ingredient: change.ingredient }, now));
  }
  mealList(person, filter, cursor, limit) {
    return this.tool(person, "ingredient.search", { query: filter.query, cursor, limit });
  }

  failAfterInsert() {
    const sql = this.ctx.storage.sql;
    let inserted = false;
    const dispatch = createStore({
      exec(statement, ...args) {
        if (inserted) throw new Error("Injected failure reading insert receipt");
        const result = sql.exec(statement, ...args);
        if (statement.startsWith("INSERT INTO weight_events")) inserted = true;
        return result;
      },
    });
    const result = this.run(() => dispatch("rollback", "weight.log", { kg: 73 }));
    return { inserted, result };
  }

  medRegimen(person, requestId, regimen, now) {
    return this.run(() => this.dispatch(person, "medication_set_regimen", { requestId, regimen }, now));
  }
  medUpdate(person, requestId, id, revision, regimen, now) {
    return this.run(() => this.dispatch(person, "medication_set_regimen", {
      requestId, id, revision, regimen,
    }, now));
  }
  medHistory(person, args = {}) {
    return this.tool(person, "medication_history", args);
  }
  failAfterMedicationInsert(person, requestId, regimen, now) {
    const sql = this.ctx.storage.sql;
    let inserted = false;
    const dispatch = createStore({
      exec(statement, ...args) {
        if (inserted) throw new Error("Injected failure reading medication insert receipt");
        const result = sql.exec(statement, ...args);
        if (statement.startsWith("INSERT INTO medication_events")) inserted = true;
        return result;
      },
    });
    const result = this.run(() => dispatch(person, "medication_set_regimen", { requestId, regimen }, now));
    return { inserted, result };
  }

  workoutRecord(person, requestId, workout, now) {
    return this.run(() => this.dispatch(person, "record_workout", { requestId, workout }, now));
  }
  workoutCorrect(person, requestId, id, revision, workout, now) {
    return this.run(() => this.dispatch(person, "correct_workout", {
      requestId, id, revision, workout,
    }, now));
  }
  workoutList(person, args = {}) {
    return this.tool(person, "list_workouts", args);
  }
  workoutHistory(person, args = {}) {
    return this.tool(person, "workout_history", args);
  }
  failAfterWorkoutInsert(person, requestId, workout, now) {
    const sql = this.ctx.storage.sql;
    let inserted = false;
    const dispatch = createStore({
      exec(statement, ...args) {
        if (inserted) throw new Error("Injected failure reading workout insert receipt");
        const result = sql.exec(statement, ...args);
        if (statement.startsWith("INSERT OR IGNORE INTO workout_events")) inserted = true;
        return result;
      },
    });
    const result = this.run(() => dispatch(person, "record_workout", { requestId, workout }, now));
    return { inserted, result };
  }

  weightLog(person, kg, now) {
    return this.run(() => this.dispatch(person, "weight.log", { kg }, now));
  }
  weightAdjust(person, id, kg, now) {
    return this.run(() => this.dispatch(person, "weight.adjust", { id, kg }, now));
  }
  weightList(person, cursor) {
    return this.tool(person, "weight.list", { cursor });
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

test("storage preserves 64-bit IDs and integer time precision without changing weight numbers", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  await t.test("the shared schema stores meal timestamps as integers", async () => {
    const columns = await stub.sql("PRAGMA table_info(meal_events)");
    for (const key of ["recorded_ns", "sort_ns"]) {
      assert.equal(columns.find(column => column.name === key).type, "INTEGER");
    }
  });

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

  await t.test("pre-refactor Worker replay keys keep their original receipts", async () => {
    const person = "legacy";
    const ingredient = {
      name: "Rice", nutrition: { kcal: "120", carbs: "26", fat: "1", protein: "2" },
      source: { type: "product_label" },
    };
    const change = { kind: "ingredient", previous: null, ingredient };
    const original = await stub.mealWrite(person, "prior", change, 1700000000123);
    assert.equal(original.ok, true);
    const legacy = JSON.stringify({ ingredient, kind: "ingredient", previous: null, stream: "ingredient" });
    await stub.sql("UPDATE meal_events SET command=? WHERE person=? AND request=?", [legacy, person, "prior"]);
    assert.deepEqual(await stub.mealWrite(person, "prior", change, 1700000000124), original);
    const altered = { ...change, ingredient: { ...ingredient, name: "Other" } };
    assert.equal((await stub.mealWrite(person, "prior", altered, 1700000000125)).error, "Conflict");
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
    const accepted = await stub.mealWrite("person-utf8", "é".repeat(128),
      { kind: "ingredient", previous: null, ingredient }, 1700000000123);
    assert.equal(accepted.ok, true);
  });

  await t.test("a host exception after the Wasm insert rolls back the event", async () => {
    const { inserted, result } = await stub.failAfterInsert();
    assert.equal(inserted, true);
    assert.deepEqual(result, { ok: false, error: "Storage" });
    assert.deepEqual((await stub.weightList("rollback", null)).value.items, []);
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

test("medication storage uses integer time columns, rolls back failed inserts and keeps append-only revisions", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  const columns = await stub.sql("PRAGMA table_info(medication_events)");
  for (const key of ["seq", "revision", "recorded_ns", "sort_ns", "retracted"]) {
    assert.equal(columns.find((column) => column.name === key).type, "INTEGER", key);
  }

  const regimen = {
    name: "Synthetic Storage Med",
    category: "medicine",
    source: "prescribed",
    dose: { amount: "1.5", unit: "tablet" },
    schedule: { type: "daily", times: ["08:00"] },
    startsOn: "2026-01-01",
    endsOn: "2026-01-02",
    timeZone: "UTC",
  };
  const person = "person-med-rollback";
  const failed = await stub.failAfterMedicationInsert(person, "med-rollback", regimen, 1700000000123);
  assert.equal(failed.inserted, true);
  assert.deepEqual(failed.result, { ok: false, error: "Storage" });
  assert.equal(
    Number((await stub.sql("SELECT COUNT(*) AS n FROM medication_events WHERE person=?", [person]))[0].n),
    0,
  );
  assert.deepEqual((await stub.medHistory(person, {})).value.items, []);

  const first = await stub.medRegimen(person, "med-rollback-ok", regimen, 1700000000124);
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.value.id, "1");
  assert.equal(first.value.revision, 1);

  const second = await stub.medUpdate(
    person,
    "med-update",
    "1",
    1,
    { ...regimen, name: "Synthetic Storage Med v2", dose: { amount: "2", unit: "tablet" } },
    1700000000456,
  );
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(second.value.id, "1");
  assert.equal(second.value.revision, 2);

  const rows = await stub.sql(
    "SELECT CAST(seq AS TEXT) AS seq, entity, revision, typeof(recorded_ns) AS recorded_type, typeof(sort_ns) AS sort_type, body FROM medication_events WHERE person=? ORDER BY seq",
    [person],
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.revision), [1, 2]);
  assert.ok(rows.every((row) => row.entity === "1"));
  assert.ok(rows.every((row) => row.recorded_type === "integer" && row.sort_type === "integer"));
  const bodies = rows.map((row) => JSON.parse(row.body));
  assert.equal(bodies[0].name, "Synthetic Storage Med");
  assert.equal(bodies[0].revision, 1);
  assert.equal(bodies[1].name, "Synthetic Storage Med v2");
  assert.equal(bodies[1].revision, 2);
  assert.deepEqual((await stub.medHistory(person, {})).value.items, []);
});

test("workout storage uses integer time columns, rolls back failed inserts and maps errors", async (t) => {
  const { mf, stub } = await createProbe();
  t.after(async () => { await mf.dispose(); });

  const columns = await stub.sql("PRAGMA table_info(workout_events)");
  for (const key of ["seq", "person_seq", "revision", "recorded_ns", "retracted"]) {
    assert.equal(columns.find((column) => column.name === key).type, "INTEGER", key);
  }
  for (const key of ["person", "request", "command", "entity", "day", "body"]) {
    assert.equal(columns.find((column) => column.name === key).type, "TEXT", key);
  }

  const simple = (name, day = "2026-07-01") => ({
    day,
    kind: "simple",
    efforts: [{ type: "simple", name }],
  });

  await t.test("Wasm dispatch maps every workout error variant", async () => {
    const person = "person-workout-errors";
    const path = (extra = {}) => ({
      day: "2026-07-01",
      kind: "simple",
      efforts: [{ type: "simple", name: "Synthetic valid" }],
      ...extra,
    });
    const cases = [
      ["InvalidInput", { requestId: " ", workout: simple("Synthetic") }],
      ["InvalidDay", { requestId: "e-day", workout: path({ day: "2026-02-30" }) }],
      ["InvalidTime", { requestId: "e-time", workout: path({ time: "24:00" }) }],
      ["InvalidMeasurement", {
        requestId: "e-measure",
        workout: path({ measurements: { distanceM: -1 } }),
      }],
      ["InvalidEffort", {
        requestId: "e-effort",
        workout: {
          day: "2026-07-01",
          kind: "simple",
          efforts: [{ type: "strength", name: "Synthetic", sets: [{ reps: 1 }] }],
        },
      }],
      ["InvalidLoad", {
        requestId: "e-load",
        workout: {
          day: "2026-07-01",
          kind: "strength",
          efforts: [{
            type: "strength",
            name: "Synthetic",
            sets: [{ reps: 1, load: { type: "external" } }],
          }],
        },
      }],
    ];
    for (const [code, args] of cases) {
      const result = await stub.workoutRecord(person, args.requestId, args.workout, 1700000000000);
      assert.deepEqual(result, { ok: false, error: code }, JSON.stringify(args));
    }
    const recorded = await stub.workoutRecord(
      person,
      "workout-errors-ok",
      simple("Synthetic error base"),
      1700000000001,
    );
    assert.equal(recorded.ok, true, JSON.stringify(recorded));
    const id = recorded.value.id;
    const conflict = await stub.workoutRecord(
      person,
      "workout-errors-ok",
      simple("Synthetic different"),
      1700000000002,
    );
    assert.deepEqual(conflict, { ok: false, error: "Conflict" });
    assert.deepEqual(
      await stub.workoutCorrect(person, "e-stale", id, 9, simple("Synthetic stale"), 1700000000003),
      { ok: false, error: "Conflict" },
    );
    assert.deepEqual(await stub.workoutHistory(person, { id: "999" }), { ok: false, error: "NotFound" });
    assert.deepEqual(await stub.workoutHistory(person, { cursor: "999" }), { ok: false, error: "InvalidCursor" });
    assert.deepEqual(await stub.workoutList(person, { day: "2026-07-01", cursor: "999" }), {
      ok: false, error: "InvalidCursor",
    });
    assert.deepEqual(await stub.workoutList(person, { day: "2026-07-01", limit: 101 }), {
      ok: false, error: "InvalidInput",
    });
  });

  await t.test("failed insert rolls back workout history and leaves no partial revision", async () => {
    const person = "person-workout-rollback";
    const failed = await stub.failAfterWorkoutInsert(
      person,
      "workout-rollback",
      simple("Synthetic rolled back"),
      1700000000123,
    );
    assert.equal(failed.inserted, true);
    assert.deepEqual(failed.result, { ok: false, error: "Storage" });
    assert.equal(
      Number((await stub.sql("SELECT COUNT(*) AS n FROM workout_events WHERE person=?", [person]))[0].n),
      0,
    );
    assert.deepEqual((await stub.workoutHistory(person, {})).value.items, []);
  });

  await t.test("workout numbers, revisions and high sequence cursors stay exact", async () => {
    const person = "person-workout-storage";
    const workout = {
      day: "2026-07-02",
      time: "18:00",
      kind: "strength",
      measurements: { durationSeconds: 3600, distanceM: 1234.5, caloriesKcal: 321.25 },
      efforts: [{
        type: "strength",
        name: "Synthetic deadlift",
        sets: [{ reps: 5, distanceM: 12.5, load: { type: "external", kg: 100.25 } }],
      }],
    };
    const first = await stub.workoutRecord(person, "workout-a", workout, 1700000000200);
    assert.equal(first.ok, true, JSON.stringify(first));
    const firstId = first.value.id;
    assert.equal(firstId, "1");
    assert.deepEqual(first.value, {
      id: firstId,
      revision: 1,
      retracted: false,
      workout: {
        day: "2026-07-02",
        time: "18:00",
        kind: "strength",
        measurements: {
          durationSeconds: 3600,
          distanceM: "1234.5",
          caloriesKcal: "321.25",
        },
        efforts: [{
          type: "strength",
          name: "Synthetic deadlift",
          sets: [{ reps: 5, distanceM: "12.5", load: { type: "external", kg: "100.25" } }],
        }],
      },
    });
    const corrected = await stub.workoutCorrect(
      person,
      "workout-a-correct",
      firstId,
      1,
      { ...workout, notes: "Synthetic corrected" },
      1700000000300,
    );
    assert.equal(corrected.ok, true, JSON.stringify(corrected));
    assert.equal(corrected.value.revision, 2);
    assert.equal(corrected.value.workout.measurements.distanceM, "1234.5");

    const second = await stub.workoutRecord(person, "workout-b", simple("Synthetic second", "2026-07-02"), 1700000000400);
    assert.equal(second.ok, true, JSON.stringify(second));
    const secondId = second.value.id;
    const rowTypes = await stub.sql(
      "SELECT typeof(seq) AS seq, typeof(person_seq) AS person_seq, typeof(revision) AS revision, typeof(recorded_ns) AS recorded_type, typeof(retracted) AS retracted FROM workout_events WHERE person=? ORDER BY person_seq",
      [person],
    );
    assert.ok(rowTypes.every((row) =>
      row.seq === "integer" && row.person_seq === "integer"
      && row.revision === "integer"
      && row.recorded_type === "integer" && row.retracted === "integer"));

    const highA = "9007199254740993";
    const highB = "9223372036854775800";
    await stub.sql(
      "UPDATE workout_events SET person_seq=CAST(? AS INTEGER) WHERE person=? AND entity=? AND revision=2",
      [highA, person, firstId],
    );
    await stub.sql(
      "UPDATE workout_events SET person_seq=CAST(? AS INTEGER) WHERE person=? AND entity=? AND revision=1",
      [highB, person, secondId],
    );
    const page1 = await stub.workoutHistory(person, { limit: 1, includeRetracted: true });
    assert.equal(page1.ok, true, JSON.stringify(page1));
    assert.equal(page1.value.items[0].id, secondId);
    assert.ok(page1.value.nextCursor.endsWith(":" + highB));
    const page2 = await stub.workoutHistory(person, { limit: 1, cursor: page1.value.nextCursor });
    assert.equal(page2.ok, true, JSON.stringify(page2));
    assert.equal(page2.value.items[0].id, firstId);
    assert.equal(page2.value.items[0].revision, 2);
    assert.ok(page2.value.nextCursor.endsWith(":" + highA));
    const page3 = await stub.workoutHistory(person, { limit: 1, cursor: page2.value.nextCursor });
    assert.equal(page3.ok, true, JSON.stringify(page3));
    assert.equal(page3.value.items[0].id, firstId);
    assert.equal(page3.value.items[0].revision, 1);
    assert.equal(page3.value.nextCursor, null);
  });
});
