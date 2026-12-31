// Compare both transports using new, synthetic databases. Never use OPENHEALTH_DB.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCloud } from "../test/harness.mjs";

const binary = process.argv[2];
if (!binary) throw new Error("Usage: node scripts/check-parity.mjs /path/to/openhealth-mcp");
const personId = "synthetic";

function fnv1a64(value) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(value)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash.toString(10);
}

function reviewCursor(person, day, value) {
  return `${fnv1a64(`workout|review|${person}|${day}`)}:${value}`;
}

function historyCursor(person, id, includeRetracted, value) {
  const scope = `workout|history|${person}|${id ?? ""}|${includeRetracted ? 1 : 0}`;
  return `${fnv1a64(scope)}:${value}`;
}
const ingredient = {
  name: "Rice",
  nutrition: { kcal: "120.00", protein: "2.123456789012345678", carbs: "26", fat: "1" },
  source: { type: "product_label" },
};
const meal = {
  type: "lunch", eatenAt: "2026-03-01T12:15:00.000000001+01:00",
  items: [{ type: "ingredient", ingredientId: "1", quantity: { type: "grams", amount: "125.25" } }],
};
const report = {
  laboratory: "Synthetic", externalId: "A", collectedAt: "2026-03-01T08:00:00.000000001Z",
  observations: [{ id: "one", source: { label: "Example", value: "1.230" }, value: { type: "quantity", amount: "1.230" } }],
};
const workoutStrength = {
  day: "2026-03-01",
  time: "08:30",
  kind: "strength",
  notes: "Synthetic session",
  measurements: {
    durationSeconds: 1800,
    distanceM: 320.5,
    avgHeartRateBpm: 120,
    caloriesKcal: 250.5,
  },
  efforts: [
    {
      type: "strength",
      name: "Synthetic squat",
      sets: [
        { reps: 5, load: { type: "external", kg: 60.25 } },
        { reps: 5, load: { type: "bodyweight" } },
      ],
    },
  ],
};
const workoutMoved = {
  day: "2026-03-02",
  time: "09:00:15",
  kind: "mixed",
  efforts: [
    { type: "simple", name: "Synthetic warm-up" },
    { type: "cardio", name: "Synthetic run", measurements: { durationSeconds: 600, distanceM: 1500.5 } },
  ],
};
const workoutCardio = {
  day: "2026-03-02",
  kind: "cardio",
  efforts: [
    { type: "cardio", name: "Synthetic row", measurements: { durationSeconds: 300, distanceM: 1000 } },
  ],
};
const workoutSimple = {
  day: "2026-03-02",
  kind: "simple",
  efforts: [{ type: "simple", name: "Synthetic stretch" }],
};
const medRegimen = {
  name: "Synthetic Med",
  category: "medicine",
  strength: "10 mg",
  source: "prescribed",
  dose: { amount: "1.5", unit: "tablet" },
  schedule: { type: "daily", times: ["08:00", "20:00"] },
  startsOn: "2026-01-01",
  endsOn: "2026-01-07",
  timeZone: "Europe/Berlin",
};
const calls = [
  ...Array.from({ length: 101 }, (_, i) => ["weight.log", { kg: 65 + i / 10 }]),
  ["weight.adjust", { id: 1, kg: 67.125 }],
  ["weight.list", {}], ["weight.list", { cursor: 2 }], ["weight.getLatest", {}],
  ["lab.log", { report }], ["lab.log", { report }], ["lab.get", { reportId: "1" }],
  ["ingredient.create", { requestId: "food", ingredient }],
  ["meal.preview", { meal }], ["meal.log", { requestId: "meal", meal }],
  ["ingredient.archive", { requestId: "archive", id: "1", revision: 1 }],
  ["meal.log", { requestId: "meal", meal }],
  ["meal.summary", { from: "2026-03-01", to: "2026-03-02", groupBy: "day" }],
  ["medication_set_regimen", { requestId: "med-regimen", regimen: medRegimen }],
  ["medication_set_regimen", { requestId: "med-regimen", regimen: medRegimen }],
  ["medication_schedule", { from: "2026-01-01", to: "2026-01-08" }],
  ["medication_record_intake", {
    requestId: "med-intake-1",
    occurrenceId: "1:2026-01-01:08:00",
    occurredAt: "2026-01-01T08:05:00+01:00",
  }],
  ["medication_record_intake", {
    requestId: "med-intake-1",
    occurrenceId: "1:2026-01-01:08:00",
    occurredAt: "2026-01-01T08:05:00+01:00",
  }],
  ["medication_record_intake", {
    requestId: "med-intake-override",
    occurrenceId: "1:2026-01-02:08:00",
    dose: { amount: "2", unit: "tablet" },
    occurredAt: "2026-01-02T08:10:00+01:00",
  }],
  ["medication_record_intake", {
    requestId: "med-standalone",
    occurredAt: "2026-01-02T10:00:00+01:00",
    standalone: {
      name: "Synthetic Vitamin D",
      category: "supplement",
      strength: "1000 IU",
      source: "self_directed",
      dose: { amount: "1", unit: "drop" },
    },
  }],
  ["medication_skip_dose", { requestId: "med-skip", occurrenceId: "1:2026-01-03:20:00" }],
  ["medication_correct_record", {
    requestId: "med-correct-skip",
    recordId: "3",
    revision: 1,
    reason: "synthetic correction",
    replacement: { state: "skipped" },
  }],
  ["medication_correct_record", {
    requestId: "med-correct-taken",
    recordId: "3",
    revision: 2,
    replacement: { state: "taken", occurredAt: "2026-01-02T09:10:00Z" },
  }],
  ["medication_correct_record", {
    requestId: "med-retract",
    recordId: "3",
    revision: 3,
    reason: "synthetic retraction",
  }],
  ["medication_record_intake", {
    requestId: "med-intake-replacement",
    occurrenceId: "1:2026-01-02:08:00",
    occurredAt: "2026-01-02T09:20:00Z",
  }],
  ["medication_history", { includeRetracted: true, limit: 100 }],
  ["medication_history", { regimenId: "1", includeRetracted: false }],
  ["medication_adherence", { from: "2026-01-01", to: "2026-01-07" }],
  ["medication_regimens", {}],
  ["medication_schedule", { from: "2026-01-01", to: "2026-01-08" }],
  ["medication_end_regimen", { requestId: "med-end", id: "1", revision: 1, endsOn: "2026-01-05" }],
  ["medication_schedule", { from: "2026-01-01", to: "2026-01-08" }],
  ["record_workout", { requestId: "workout-1", workout: workoutStrength }],
  ["record_workout", { requestId: "workout-1", workout: workoutStrength }],
  ["list_workouts", { day: "2026-03-01" }],
  ["correct_workout", {
    requestId: "workout-2", id: "1", revision: 1, reason: "Synthetic move", workout: workoutMoved,
  }],
  ["correct_workout", {
    requestId: "workout-2", id: "1", revision: 1, reason: "Synthetic move", workout: workoutMoved,
  }],
  ["list_workouts", { day: "2026-03-01" }],
  ["record_workout", { requestId: "workout-3", workout: workoutCardio }],
  ["record_workout", { requestId: "workout-4", workout: workoutSimple }],
  ["list_workouts", { day: "2026-03-02" }],
  ["list_workouts", { day: "2026-03-02", limit: 1 }],
  ["list_workouts", {
    day: "2026-03-02", cursor: reviewCursor(personId, "2026-03-02", "1"), limit: 1,
  }],
  ["list_workouts", {
    day: "2026-03-02", cursor: reviewCursor(personId, "2026-03-02", "2"), limit: 1,
  }],
  ["workout_history", { id: "1" }],
  ["retract_workout", {
    requestId: "workout-5", id: "1", revision: 2, reason: "Synthetic retraction",
  }],
  ["retract_workout", {
    requestId: "workout-5", id: "1", revision: 2, reason: "Synthetic retraction",
  }],
  ["list_workouts", { day: "2026-03-02" }],
  ["workout_history", { id: "1" }],
  ["workout_history", { id: "1", includeRetracted: false }],
  ["workout_history", {}],
  ["workout_history", { limit: 2 }],
  ["workout_history", {
    cursor: historyCursor(personId, null, true, "4"), limit: 2,
  }],
  ["workout_history", {
    cursor: historyCursor(personId, null, true, "2"), limit: 2,
  }],
  ["record_workout", { requestId: "workout-1", workout: workoutStrength }],
  ["record_workout", {
    requestId: "workout-err-time",
    workout: { ...workoutSimple, day: "2026-03-03", time: "24:00" },
  }],
  ["record_workout", {
    requestId: "workout-err-measure",
    workout: {
      ...workoutSimple,
      day: "2026-03-03",
      measurements: { distanceM: 1000000001 },
    },
  }],
  ["record_workout", {
    requestId: "workout-err-effort",
    workout: {
      day: "2026-03-03",
      kind: "simple",
      efforts: [{ type: "strength", name: "Synthetic mismatch", sets: [{ reps: 1 }] }],
    },
  }],
  ["record_workout", {
    requestId: "workout-err-load",
    workout: {
      day: "2026-03-03",
      kind: "strength",
      efforts: [{
        type: "strength",
        name: "Synthetic load",
        sets: [{ reps: 1, load: { type: "external", kg: 1000001 } }],
      }],
    },
  }],
  ["correct_workout", {
    requestId: "workout-err-id",
    id: "abc",
    revision: 1,
    workout: workoutSimple,
  }],
  ["correct_workout", {
    requestId: "workout-err-stale",
    id: "3",
    revision: 99,
    workout: workoutSimple,
  }],
  ["retract_workout", { requestId: "workout-err-missing", id: "999", revision: 1 }],
  ["list_workouts", { day: "2026-03-02", cursor: "999" }],
  ["workout_history", { id: "999" }],
  ["workout_history", {
    id: "1", cursor: historyCursor(personId, null, true, "4"), limit: 2,
  }],
  ["list_workouts", {
    day: "2026-03-02", cursor: reviewCursor(personId, "2026-03-01", "1"), limit: 1,
  }],
  ["record_workout", {
    requestId: "workout-1",
    workout: { ...workoutStrength, notes: "Synthetic changed payload" },
  }],
  ["record_workout", {
    requestId: "workout-err-day",
    workout: { ...workoutSimple, day: "2026-02-30" },
  }, { looseError: true }],
  ["record_workout", {
    requestId: "workout-err-extra",
    workout: { ...workoutSimple, extra: true },
  }, { looseError: true }],
  ["ingredient.create", {
    requestId: "weekly-food",
    ingredient: {
      name: "Weekly Oats",
      nutrition: { kcal: "380", protein: "13", carbs: "66", fat: "7", fiber: "10" },
      source: { type: "product_label" },
    },
  }],
  ["meal.log", {
    requestId: "weekly-meal-1",
    meal: {
      type: "breakfast",
      eatenAt: "2026-03-24T08:00:00+01:00",
      items: [{ type: "ingredient", ingredientId: "2", quantity: { type: "grams", amount: "100" } }],
    },
  }],
  ["meal.log", {
    requestId: "weekly-meal-2",
    meal: {
      type: "snack",
      eatenAt: "2026-03-25T16:30:00+01:00",
      items: [{ type: "ingredient", ingredientId: "2", quantity: { type: "grams", amount: "50" } }],
    },
  }],
  ["lab.log", {
    report: {
      laboratory: "Weekly Synthetic Lab",
      externalId: "W",
      collectedAt: "2026-03-26T09:00:00+01:00",
      documentRef: "weekly-doc",
      observations: [{
        id: "weekly-marker",
        biomarker: "weekly-marker",
        source: { label: "Weekly marker", value: "5.4" },
        value: { type: "quantity", amount: "5.4", unit: "mmol/L" },
        interpretation: "high",
      }],
    },
  }],
  ["record_workout", {
    requestId: "weekly-workout-1",
    workout: {
      day: "2026-03-23",
      time: "07:30",
      kind: "strength",
      measurements: { durationSeconds: 1800 },
      efforts: [{
        type: "strength",
        name: "Weekly Squat",
        sets: [{ reps: 5, load: { type: "external", kg: 60 } }],
      }],
    },
  }],
  ["record_workout", {
    requestId: "weekly-workout-2",
    workout: {
      day: "2026-03-25",
      kind: "cardio",
      efforts: [{
        type: "cardio",
        name: "Weekly Run",
        measurements: { durationSeconds: 1200, distanceM: 4000 },
      }],
    },
  }],
  ["medication_set_regimen", {
    requestId: "weekly-med",
    regimen: {
      name: "Weekly Med",
      category: "medicine",
      source: "prescribed",
      dose: { amount: "1", unit: "tablet" },
      schedule: { type: "daily", times: ["08:00"] },
      startsOn: "2026-03-23",
      endsOn: "2026-03-29",
      timeZone: "UTC",
    },
  }],
  ["medication_record_intake", {
    requestId: "weekly-med-intake",
    occurrenceId: "2:2026-03-24:08:00",
    occurredAt: "2026-03-24T08:05:00Z",
  }],
  ["weekly_review", { date: "2026-03-25", timeZone: "UTC", comparison: "previous_week" }],
  ["weekly_review", { date: "2026-03-23", timeZone: "Europe/Budapest", comparison: "previous_four_weeks" }],
  ["weekly_review", {
    date: "2026-03-25", timeZone: "UTC", comparison: "selected_week", comparisonDate: "2026-03-16",
  }],
  ["weekly_review", { date: "2007-01-01", timeZone: "UTC", comparison: "previous_week" }],
  ["weekly_review", { date: "2090-01-04", timeZone: "UTC" }],
  ["weekly_review", { date: "2099-12-28", timeZone: "UTC" }],
  ["weekly_review", { date: "2026-03-25", timeZone: "Invalid/Zone" }],
  ["weekly_review", { date: "2026-03-25", comparison: "selected_week" }],
];
const scheduleIndex = calls.findIndex(([name, args]) =>
  name === "medication_schedule" && args.from === "2026-01-01" && args.to === "2026-01-08",
);
const messages = [
  { id: 1, method: "initialize", params: {
    protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "parity", version: "1" },
  } },
  { method: "notifications/initialized" },
  ...calls.map(([name, args], i) => ({
    id: i + 2, method: "tools/call", params: { name, arguments: { ...args, personId } },
  })),
];
const dir = await mkdtemp(join(tmpdir(), "openhealth-parity-"));
let cloud;
try {
  const local = spawnSync(binary, [], {
    input: messages.map(m => JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n").join(""),
    encoding: "utf8", env: { ...process.env, OPENHEALTH_DB: join(dir, "test.sqlite3") },
  });
  assert.equal(local.status, 0, local.error?.message ?? local.stderr);
  const responses = local.stdout.trim().split("\n").map(line => JSON.parse(line)).slice(1);
  assert.equal(responses.length, calls.length);
  cloud = await createCloud();
  const email = "parity@example.test";
  await cloud.seed({ email, tenantId: "parity", personId });
  const token = cloud.auth.sign(email);
  // Wall times differ between processes. Compare everything else, including IDs.
  const normalize = value => JSON.parse(JSON.stringify(value, (k, v) => k === "loggedAtMs" ? undefined : v));
  for (const [i, [name, args, options]] of calls.entries()) {
    const expected = responses[i];
    assert.equal(expected.id, i + 2);
    const actual = await cloud.mcpCall(token, name, args);
    const expectedError = expected.result?.isError === true;
    const actualError = actual.isError === true;
    assert.equal(actualError, expectedError, name + ": " + JSON.stringify({ expected, actual }));
    if (expectedError) {
      if (options?.looseError) continue;
      assert.equal(
        actual.content?.[0]?.text,
        expected.result?.content?.[0]?.text,
        name + " error text",
      );
      continue;
    }
    assert.ok(expected.result?.structuredContent, JSON.stringify(expected));
    assert.ok(actual.structuredContent, JSON.stringify(actual));
    assert.deepEqual(normalize(actual.structuredContent), normalize(expected.result.structuredContent), name);
    if (i === scheduleIndex) {
      const schedule = actual.structuredContent;
      assert.equal(schedule.items.length, 14);
      assert.deepEqual(schedule.items.slice(0, 4).map((item) => item.scheduledAt), [
        "2026-01-01T08:00:00+01:00",
        "2026-01-01T20:00:00+01:00",
        "2026-01-02T08:00:00+01:00",
        "2026-01-02T20:00:00+01:00",
      ]);
      assert.ok(schedule.items.every((item) => !item.scheduledAt.endsWith("Z") && item.localDate <= "2026-01-07"));
      assert.equal(schedule.items.some((item) => item.localDate === "2026-01-08"), false);
    }
  }
  console.log(`${calls.length} native and cloud tool results matched`);
} finally {
  await cloud?.dispose();
  await rm(dir, { recursive: true, force: true });
}
