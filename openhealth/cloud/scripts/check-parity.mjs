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

function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function mondayOf(date) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(date, -(weekday === 0 ? 6 : weekday - 1));
}

// The harness uses the real clock. Select a fixed-offset zone whose local time
// is far from midnight so the in-progress week cannot race a date rollover.
const currentReview = (() => {
  const fixedZones = [
    ["UTC", 0],
    ["Asia/Tokyo", 9 * 60],
    ["Asia/Shanghai", 8 * 60],
    ["Asia/Kolkata", 5 * 60 + 30],
    ["Asia/Dubai", 4 * 60],
    ["Africa/Johannesburg", 2 * 60],
    ["Pacific/Honolulu", -10 * 60],
    ["America/Phoenix", -7 * 60],
  ];
  const now = Date.now();
  const utc = new Date(now);
  const utcMinutes = utc.getUTCHours() * 60 + utc.getUTCMinutes();
  const selected = fixedZones.find(([, offset]) => {
    const localMinutes = (utcMinutes + offset + 24 * 60) % (24 * 60);
    return localMinutes >= 8 * 60 && localMinutes < 16 * 60;
  });
  if (!selected) throw new Error("No fixed-offset zone with a safe midday local time");
  const [timeZone, offset] = selected;
  const date = new Date(now + offset * 60_000).toISOString().slice(0, 10);
  const weekStart = mondayOf(date);
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return { timeZone, date, weekStart, elapsedDays: weekday === 0 ? 7 : weekday };
})();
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
      items: [{ type: "ingredient", ingredientId: "4", quantity: { type: "grams", amount: "100" } }],
    },
  }],
  ["meal.log", {
    requestId: "weekly-meal-2",
    meal: {
      type: "snack",
      eatenAt: "2026-03-25T16:30:00+01:00",
      items: [{ type: "ingredient", ingredientId: "4", quantity: { type: "grams", amount: "50" } }],
    },
  }],
  ["lab.log", {
    report: {
      laboratory: "Weekly Synthetic Lab",
      externalId: "W-P1",
      collectedAt: "2026-03-12T09:00:00+01:00",
      documentRef: "weekly-doc-p1",
      observations: [
        {
          id: "g",
          biomarker: "synthetic_glucose",
          specimen: "serum",
          method: "enzymatic",
          source: { label: "Synthetic glucose", value: "4.50" },
          value: { type: "quantity", amount: "4.50", comparator: "=", unit: "mmol/L" },
          interpretation: "normal",
        },
        {
          id: "d-early",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "22" },
          value: { type: "quantity", amount: "22", unit: "ng/mL" },
          interpretation: "low",
        },
        {
          id: "d-unit",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "100" },
          value: { type: "quantity", amount: "100", unit: "nmol/L" },
        },
        {
          id: "d-specimen",
          biomarker: "synthetic_vitamin_d",
          specimen: "plasma",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "28" },
          value: { type: "quantity", amount: "28", unit: "ng/mL" },
        },
        {
          id: "d-method",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "lc_ms",
          source: { label: "Synthetic vitamin D", value: "27" },
          value: { type: "quantity", amount: "27", unit: "ng/mL" },
        },
        {
          id: "d-missing",
          biomarker: "synthetic_vitamin_d",
          source: { label: "Synthetic vitamin D", value: "26" },
          value: { type: "quantity", amount: "26", unit: "ng/mL" },
        },
        {
          id: "d-censored",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "<0.01" },
          value: { type: "quantity", amount: "0.01", comparator: "<", unit: "ng/mL" },
        },
      ],
    },
  }],
  ["lab.log", {
    report: {
      laboratory: "Weekly Synthetic Lab",
      externalId: "W-P2",
      collectedAt: "2026-03-19T09:00:00+01:00",
      documentRef: "weekly-doc-p2",
      observations: [
        {
          id: "g",
          biomarker: "synthetic_glucose",
          specimen: "serum",
          method: "enzymatic",
          source: { label: "Synthetic glucose", value: "5.00" },
          value: { type: "quantity", amount: "5.00", unit: "mmol/L" },
          interpretation: "normal",
          referenceRanges: [{ kind: "reference", low: "3.9", high: "5.6" }],
        },
        {
          id: "d",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "25.0" },
          value: { type: "quantity", amount: "25.0", unit: "ng/mL" },
          interpretation: "low",
        },
      ],
    },
  }],
  ["lab.log", {
    report: {
      laboratory: "Weekly Synthetic Lab",
      externalId: "W",
      collectedAt: "2026-03-26T09:00:00+01:00",
      documentRef: "weekly-doc",
      observations: [
        {
          id: "weekly-marker",
          biomarker: "weekly-marker",
          source: { label: "Weekly marker", value: "5.4" },
          value: { type: "quantity", amount: "5.4", unit: "mmol/L" },
          interpretation: "high",
        },
        {
          id: "g",
          biomarker: "synthetic_glucose",
          specimen: "serum",
          method: "enzymatic",
          source: { label: "Synthetic glucose", value: "5.40" },
          value: { type: "quantity", amount: "5.40", unit: "mmol/L" },
          interpretation: "high",
          referenceRanges: [{ kind: "reference", low: "3.9", high: "5.6" }],
        },
        {
          id: "d",
          biomarker: "synthetic_vitamin_d",
          specimen: "serum",
          method: "immunoassay",
          source: { label: "Synthetic vitamin D", value: "30.0" },
          value: { type: "quantity", amount: "30.0", unit: "ng/mL" },
          interpretation: "normal",
        },
      ],
    },
  }],
  ["lab.biomarkers", {}],
  ["lab.biomarkers", { limit: 2 }],
  ["lab.biomarkers", { cursor: "synthetic_vitamin_d" }],
  ["lab.trend", { biomarker: "synthetic_glucose" }],
  ["lab.trend", { biomarker: "synthetic_vitamin_d" }],
  ["lab.trend", { biomarker: "synthetic_vitamin_d", limit: 2 }],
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
    occurrenceId: "11:2026-03-24:08:00",
    occurredAt: "2026-03-24T08:05:00Z",
  }],
  ["weekly_review", { date: "2026-03-25", timeZone: "UTC", comparison: "previous_week" }],
  ["weekly_review", { date: "2026-03-23", timeZone: "Europe/Budapest", comparison: "previous_four_weeks" }],
  ["weekly_review", { date: "2026-10-25", timeZone: "Europe/Budapest", comparison: "previous_week" }],
  ["weekly_review", { date: "2090-01-09", timeZone: "Europe/Budapest", comparison: "previous_week" }],
  ["weekly_review", {
    date: currentReview.date, timeZone: currentReview.timeZone, comparison: "previous_week",
  }],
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
const biomarkersIndex = calls.findIndex(([name, args]) =>
  name === "lab.biomarkers" && !args.cursor && args.limit === undefined,
);
const biomarkersPageIndex = calls.findIndex(([name, args]) =>
  name === "lab.biomarkers" && args.limit === 2,
);
const biomarkersCursorIndex = calls.findIndex(([name, args]) =>
  name === "lab.biomarkers" && args.cursor === "synthetic_vitamin_d",
);
const glucoseTrendIndex = calls.findIndex(([name, args]) =>
  name === "lab.trend" && args.biomarker === "synthetic_glucose",
);
const vitaminTrendIndex = calls.findIndex(([name, args]) =>
  name === "lab.trend" && args.biomarker === "synthetic_vitamin_d" && args.limit === undefined,
);
const vitaminTrendPageIndex = calls.findIndex(([name, args]) =>
  name === "lab.trend" && args.biomarker === "synthetic_vitamin_d" && args.limit === 2,
);
const weeklyCurrentIndex = calls.findIndex(([name, args]) =>
  name === "weekly_review" && args.date === "2026-03-25" && args.timeZone === "UTC" &&
  args.comparison === "previous_week",
);
const springDstIndex = calls.findIndex(([name, args]) =>
  name === "weekly_review" && args.date === "2026-03-23" && args.timeZone === "Europe/Budapest" &&
  args.comparison === "previous_four_weeks",
);
const autumnDstIndex = calls.findIndex(([name, args]) =>
  name === "weekly_review" && args.date === "2026-10-25" && args.timeZone === "Europe/Budapest" &&
  args.comparison === "previous_week",
);
const futureWeekIndex = calls.findIndex(([name, args]) =>
  name === "weekly_review" && args.date === "2090-01-09" && args.timeZone === "Europe/Budapest",
);
const elapsedWeekIndex = calls.findIndex(([name, args]) =>
  name === "weekly_review" && args.date === currentReview.date &&
  args.timeZone === currentReview.timeZone && args.comparison === "previous_week",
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
    if (i === biomarkersIndex) {
      const overview = actual.structuredContent;
      assert.deepEqual(overview.items.map((item) => item.biomarker), [
        "synthetic_glucose", "synthetic_vitamin_d", "weekly-marker",
      ]);
      const byKey = Object.fromEntries(overview.items.map((item) => [item.biomarker, item]));
      const glucose = byKey.synthetic_glucose;
      assert.equal(glucose.count, 3);
      assert.equal(glucose.latest.observation.value.amount, "5.40");
      assert.equal(glucose.previous.observation.value.amount, "5.00");
      assert.equal(glucose.change, "0.40");
      assert.equal(glucose.percentChange, "8.00");
      assert.equal(glucose.minimum, "4.50");
      assert.equal(glucose.maximum, "5.40");
      assert.deepEqual(glucose.sparkline.map((item) => item.observation.value.amount), [
        "4.50", "5.00", "5.40",
      ]);
      const vitamin = byKey.synthetic_vitamin_d;
      assert.equal(vitamin.count, 8);
      assert.equal(vitamin.latest.observation.value.amount, "30.0");
      assert.equal(vitamin.previous.observation.value.amount, "25.0");
      assert.equal(vitamin.change, "5.00");
      assert.equal(vitamin.percentChange, "20.00");
      assert.equal(vitamin.minimum, "22");
      assert.equal(vitamin.maximum, "30.0");
      assert.deepEqual(vitamin.sparkline.map((item) => item.observation.value.amount), [
        "22", "25.0", "30.0",
      ]);
      const weeklyMarker = byKey["weekly-marker"];
      assert.equal(weeklyMarker.count, 1);
      assert.equal(weeklyMarker.previous, null);
      assert.equal(weeklyMarker.change, null);
    }
    if (i === biomarkersPageIndex) {
      const page = actual.structuredContent;
      assert.deepEqual(page.items.map((item) => item.biomarker), [
        "synthetic_glucose", "synthetic_vitamin_d",
      ]);
      assert.equal(page.nextCursor, "synthetic_vitamin_d");
    }
    if (i === biomarkersCursorIndex) {
      const page = actual.structuredContent;
      assert.deepEqual(page.items.map((item) => item.biomarker), ["weekly-marker"]);
      assert.equal(page.nextCursor, null);
    }
    if (i === glucoseTrendIndex) {
      const trend = actual.structuredContent;
      assert.equal(trend.summary.count, 3);
      assert.equal(trend.summary.change, "0.40");
      assert.equal(trend.summary.percentChange, "8.00");
      assert.equal(trend.summary.latest.observation.value.comparator, undefined);
      assert.equal(trend.summary.previous.observation.value.amount, "5.00");
      assert.equal(trend.items[2].observation.value.comparator, "=");
      assert.deepEqual(trend.items.map((item) => item.observation.value.amount), [
        "5.40", "5.00", "4.50",
      ]);
    }
    if (i === vitaminTrendIndex) {
      const trend = actual.structuredContent;
      assert.equal(trend.summary.count, 8);
      assert.equal(trend.summary.change, "5.00");
      assert.equal(trend.summary.percentChange, "20.00");
      assert.equal(trend.summary.minimum, "22");
      assert.equal(trend.summary.maximum, "30.0");
      assert.deepEqual(trend.summary.sparkline.map((item) => item.observation.value.amount), [
        "22", "25.0", "30.0",
      ]);
      assert.equal(trend.items.length, 8);
      const observations = trend.items.map((item) => item.observation);
      assert.ok(observations.some((observation) => observation.value.unit === "nmol/L"));
      assert.ok(observations.some((observation) => observation.specimen === "plasma"));
      assert.ok(observations.some((observation) => observation.method === "lc_ms"));
      assert.ok(observations.some((observation) => observation.specimen === undefined && observation.method === undefined));
      assert.ok(observations.some((observation) => observation.value.comparator === "<"));
    }
    if (i === vitaminTrendPageIndex) {
      const page = actual.structuredContent;
      assert.equal(page.items.length, 2);
      assert.ok(page.nextCursor);
      assert.equal(page.summary.count, 8);
      assert.equal(page.summary.change, "5.00");
      assert.deepEqual(page.items.map((item) => item.observation.value.amount), ["30.0", "25.0"]);
    }
    if (i === weeklyCurrentIndex) {
      const weekly = actual.structuredContent;
      assert.equal(weekly.labs.count, 1);
      assert.equal(weekly.labs.observations, 3);
      assert.equal(weekly.labs.flagged, 2);
      assert.equal(weekly.labs.reports[0].count, 3);
      assert.equal(weekly.labs.reports[0].flagged, 2);
      const reportObservations = Object.fromEntries(
        weekly.labs.reports[0].observations.map((item) => [item.id, item]),
      );
      assert.equal(reportObservations["weekly-marker"].specimen, undefined);
      assert.equal(reportObservations["weekly-marker"].method, undefined);
      assert.equal(reportObservations.g.specimen, "serum");
      assert.equal(reportObservations.g.method, "enzymatic");
      assert.equal(reportObservations.d.specimen, "serum");
      assert.equal(reportObservations.d.method, "immunoassay");
      assert.deepEqual(weekly.trendErrors, []);
      assert.equal(weekly.labs.changes.length, 2);
      const changes = Object.fromEntries(weekly.labs.changes.map((change) => [change.biomarker, change]));
      assert.equal(changes.synthetic_glucose.currentAmount, "5.40");
      assert.equal(changes.synthetic_glucose.previousAmount, "5.00");
      assert.equal(changes.synthetic_glucose.difference, "0.4");
      assert.equal(changes.synthetic_vitamin_d.currentAmount, "30.0");
      assert.equal(changes.synthetic_vitamin_d.previousAmount, "25.0");
      assert.equal(changes.synthetic_vitamin_d.difference, "5");
      const metric = (key) => weekly.metrics.find((item) => item.key === key);
      assert.equal(metric("reports").current, 1);
      assert.equal(metric("reports").previous, 1);
      assert.equal(metric("reports").baselineCoverage, 1);
      assert.equal(metric("reports").baselineSampleSize, 1);
      assert.equal(metric("labObservations").current, 3);
      assert.equal(metric("labObservations").previous, 2);
      assert.equal(metric("labObservations").baselineCoverage, 1);
      assert.equal(metric("labObservations").baselineSampleSize, 2);
      assert.equal(metric("labFlagged").current, 2);
      assert.equal(metric("labFlagged").previous, 1);
      assert.equal(metric("labFlagged").baselineCoverage, 2);
      assert.equal(metric("labFlagged").baselineSampleSize, 1);
      assert.equal(metric("labComparableChanges").current, 2);
      assert.equal(metric("labComparableChanges").previous, 2);
      assert.equal(metric("labComparableChanges").baselineCoverage, 2);
      assert.equal(metric("labComparableChanges").baselineSampleSize, 2);
    }
    if (i === springDstIndex) {
      const review = actual.structuredContent;
      assert.equal(review.period.weekStart, "2026-03-23");
      assert.equal(review.period.weekEndInclusive, "2026-03-29");
      assert.equal(review.period.weekEndExclusive, "2026-03-30");
      assert.equal(review.period.timeZone, "Europe/Budapest");
      assert.equal(review.period.status, "completed");
      assert.equal(review.period.elapsedDays, 7);
      assert.equal(review.period.through, "2026-03-29");
      assert.equal(review.comparisonPeriods.length, 4);
      assert.equal(review.labs.count, 1);
      assert.equal(review.labs.observations, 3);
      assert.equal(review.labs.flagged, 2);
      assert.equal(review.labs.changes.length, 2);
      assert.deepEqual(review.trendErrors, []);
      assert.equal(review.workouts.sessions, 2);
      assert.equal(review.nutrition.meals, 2);
      assert.equal(review.medications.expected, 7);
      assert.equal(review.medications.taken, 1);
      assert.equal(review.medications.unlogged, 6);
      assert.deepEqual(review.calendar.map((day) => day.date), [
        "2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29",
      ]);
    }
    if (i === autumnDstIndex) {
      const review = actual.structuredContent;
      assert.equal(review.period.weekStart, "2026-10-19");
      assert.equal(review.period.weekEndInclusive, "2026-10-25");
      assert.equal(review.period.weekEndExclusive, "2026-10-26");
      assert.equal(review.period.timeZone, "Europe/Budapest");
      assert.equal(review.period.status, "completed");
      assert.equal(review.period.elapsedDays, 7);
      assert.equal(review.period.through, "2026-10-25");
      assert.equal(review.comparisonPeriods.length, 1);
      assert.deepEqual(review.trendErrors, []);
      assert.equal(review.comparisonPeriods[0].weekStart, "2026-10-12");
      assert.equal(review.comparisonPeriods[0].weekEndInclusive, "2026-10-18");
      assert.equal(review.comparisonPeriods[0].weekEndExclusive, "2026-10-19");
      assert.ok(review.domains.every((domain) => domain.status === "empty"));
      assert.ok(review.calendar.every((day) =>
        day.weight === "none" && day.nutrition === "none" && day.workouts === "none" &&
        day.medications === "none" && day.labs === "none"));
    }
    if (i === futureWeekIndex) {
      const review = actual.structuredContent;
      assert.equal(review.period.weekStart, "2090-01-09");
      assert.equal(review.period.weekEndInclusive, "2090-01-15");
      assert.equal(review.period.weekEndExclusive, "2090-01-16");
      assert.equal(review.period.timeZone, "Europe/Budapest");
      assert.equal(review.period.status, "future");
      assert.equal(review.period.elapsedDays, 0);
      assert.equal(review.period.through, "2090-01-09");
      assert.deepEqual(review.comparisonPeriods, []);
      assert.equal(review.weight, null);
      assert.equal(review.nutrition, null);
      assert.equal(review.workouts, null);
      assert.equal(review.medications, null);
      assert.equal(review.labs, null);
      assert.deepEqual(review.metrics, []);
      assert.deepEqual(review.highlights, []);
      assert.deepEqual(review.trendErrors, []);
      assert.ok(review.calendar.every((day) =>
        day.weight === "future" && day.nutrition === "future" && day.workouts === "future" &&
        day.medications === "future" && day.labs === "future"));
      assert.ok(review.domains.every((domain) => domain.status === "future"));
    }
    if (i === elapsedWeekIndex) {
      const review = actual.structuredContent;
      assert.equal(review.period.weekStart, currentReview.weekStart);
      assert.equal(review.period.weekEndInclusive, addDays(currentReview.weekStart, 6));
      assert.equal(review.period.weekEndExclusive, addDays(currentReview.weekStart, 7));
      assert.equal(review.period.timeZone, currentReview.timeZone);
      assert.equal(review.period.status, "in_progress");
      assert.equal(review.period.elapsedDays, currentReview.elapsedDays);
      assert.equal(review.period.through, currentReview.date);
      assert.deepEqual(review.trendErrors, []);
      assert.equal(review.weight.count, 101);
      assert.equal(review.weight.days, 1);
      assert.equal(review.weight.daily.length, 1);
      assert.equal(review.weight.daily[0].date, currentReview.date);
      assert.equal(review.weight.daily[0].count, 101);
      assert.deepEqual(review.calendar.map((day) => day.date), [
        currentReview.weekStart,
        addDays(currentReview.weekStart, 1),
        addDays(currentReview.weekStart, 2),
        addDays(currentReview.weekStart, 3),
        addDays(currentReview.weekStart, 4),
        addDays(currentReview.weekStart, 5),
        addDays(currentReview.weekStart, 6),
      ]);
      assert.equal(
        review.calendar.find((day) => day.date === currentReview.date).weight,
        "recorded",
      );
    }
  }
  console.log(`${calls.length} native and cloud tool results matched`);
} finally {
  await cloud?.dispose();
  await rm(dir, { recursive: true, force: true });
}
