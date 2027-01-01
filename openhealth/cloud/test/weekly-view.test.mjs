import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const WEEK = "2026-03-23";
const WEEK_START = "2026-03-23";
const WEEK_END_INCLUSIVE = "2026-03-29";
const WEEK_END_EXCLUSIVE = "2026-03-30";
const TIME_ZONE = "Europe/Budapest";

const ingredient = {
  name: "Alice weekly oats",
  nutrition: { kcal: "380", protein: "13", carbs: "66", fat: "7" },
  source: { type: "product_label" },
};

const meal = (ingredientId) => ({
  type: "breakfast",
  eatenAt: "2026-03-24T08:00:00+01:00",
  items: [{ type: "ingredient", ingredientId, quantity: { type: "grams", amount: "100" } }],
});

const workout = (name) => ({
  day: "2026-03-25",
  time: "07:30",
  kind: "strength",
  measurements: { durationSeconds: 1800 },
  efforts: [{
    type: "strength",
    name,
    sets: [{ reps: 5, load: { type: "bodyweight" } }],
  }],
});

const report = (laboratory, externalId, amount) => ({
  laboratory,
  externalId,
  collectedAt: "2026-03-26T09:00:00+01:00",
  documentRef: "synthetic-document",
  observations: [{
    id: "marker",
    biomarker: "synthetic-marker",
    source: { label: "Synthetic marker", value: amount },
    value: { type: "quantity", amount, unit: "mmol/L" },
    interpretation: "high",
  }],
});

async function mint(c, tenantId, personId, email, role = "owner") {
  await c.seed({ email, tenantId, personId, role });
  return { email, tenantId, personId, token: c.auth.sign(email) };
}

async function ok(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, undefined, name + ": " + JSON.stringify(result));
  return result.structuredContent;
}

function currentWeekStartUtc() {
  const now = new Date();
  const days = now.getUTCDay() === 0 ? 6 : now.getUTCDay() - 1;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
  return monday.toISOString().slice(0, 10);
}

test("cloud weekly view returns a structured report, isolates profiles and validates input", async (t) => {
  const c = await createCloud();
  t.after(() => c.dispose());
  const alice = await mint(c, "tenant-weekly", "person-weekly-a", "alice-weekly@example.test");
  const bob = await mint(c, "tenant-weekly", "person-weekly-b", "bob-weekly@example.test");
  const outsider = await mint(c, "tenant-weekly-other", "person-weekly-c", "carol-weekly@example.test");

  const aliceFood = await ok(c, alice.token, "ingredient.create", {
    requestId: "weekly-food-a", ingredient,
  });
  const bobFood = await ok(c, bob.token, "ingredient.create", {
    requestId: "weekly-food-b",
    ingredient: { ...ingredient, name: "Bob weekly oats" },
  });
  assert.ok(aliceFood.id);
  assert.ok(bobFood.id);
  const aliceMeal = await ok(c, alice.token, "meal.log", {
    requestId: "weekly-meal-a", meal: meal(aliceFood.id),
  });
  await ok(c, bob.token, "meal.log", { requestId: "weekly-meal-b", meal: meal(bobFood.id) });
  const aliceWorkout = await ok(c, alice.token, "record_workout", {
    requestId: "weekly-workout-a", workout: workout("Alice weekly squat"),
  });
  await ok(c, bob.token, "record_workout", { requestId: "weekly-workout-b", workout: workout("Bob weekly squat") });
  const aliceLab = await ok(c, alice.token, "lab.log", { report: report("Alice Weekly Lab", "A", "5.4") });
  await ok(c, bob.token, "lab.log", { report: report("Bob Weekly Lab", "A", "5.4") });
  assert.ok(aliceMeal.id);
  assert.ok(aliceWorkout.id);
  assert.ok(aliceLab.reportId);
  const aliceRegimen = await ok(c, alice.token, "medication_set_regimen", {
    requestId: "weekly-med-a",
    regimen: {
      name: "Alice Weekly Med",
      category: "medicine",
      strength: "10 mg",
      source: "prescribed",
      dose: { amount: "1", unit: "tablet" },
      schedule: { type: "daily", times: ["08:00"] },
      startsOn: WEEK_START,
      endsOn: WEEK_END_INCLUSIVE,
      timeZone: "UTC",
    },
  });
  await ok(c, bob.token, "medication_set_regimen", {
    requestId: "weekly-med-b",
    regimen: {
      name: "Bob Weekly Med",
      category: "supplement",
      source: "self_directed",
      dose: { amount: "1", unit: "tablet" },
      schedule: { type: "daily", times: ["08:00"] },
      startsOn: WEEK_START,
      endsOn: WEEK_END_INCLUSIVE,
      timeZone: "UTC",
    },
  });
  assert.ok(aliceRegimen.id);
  await ok(c, alice.token, "medication_record_intake", {
    requestId: "weekly-med-intake-a",
    occurrenceId: `${aliceRegimen.id}:2026-03-24:08:00`,
    occurredAt: "2026-03-24T08:05:00Z",
  });

  await t.test("returns the exact week and all structured domains", async () => {
    const response = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "weekly", date: WEEK, timeZone: TIME_ZONE, comparison: "previous_week" },
    });
    assert.equal(response.status, 200, response.text);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const report = response.json;
    assert.deepEqual(Object.keys(report).sort(), [
      "calendar", "comparison", "comparisonPeriods", "domains", "errors", "highlights", "labs",
      "medications", "metrics", "nutrition", "period", "trend", "trendErrors", "weight", "workouts",
    ].sort());
    assert.equal(report.period.weekStart, WEEK_START);
    assert.equal(report.period.weekEndInclusive, WEEK_END_INCLUSIVE);
    assert.equal(report.period.weekEndExclusive, WEEK_END_EXCLUSIVE);
    assert.equal(report.period.timeZone, TIME_ZONE);
    assert.equal(report.period.status, "completed");
    assert.equal(report.comparison, "previous_week");
    assert.ok(Array.isArray(report.comparisonPeriods));
    assert.ok(Array.isArray(report.errors));
    assert.deepEqual(report.trendErrors, []);
    assert.ok(Array.isArray(report.metrics));
    for (const metric of report.metrics) {
      assert.equal(typeof metric.baselineCoverage, "number", metric.key + ".baselineCoverage");
      assert.equal(typeof metric.baselineSampleSize, "number", metric.key + ".baselineSampleSize");
    }
    assert.ok(Array.isArray(report.highlights));
    assert.ok(Array.isArray(report.trend));
    assert.equal(report.labs.count, 1);
    assert.equal(report.labs.observations, 1);
    assert.equal(report.labs.flagged, 1);
    assert.equal(report.labs.reports[0].reportId, aliceLab.reportId);
    assert.equal(report.labs.reports[0].laboratory, "Alice Weekly Lab");
    assert.equal(report.labs.reports[0].documentRef, "synthetic-document");
    assert.equal(report.medications.expected, 7);
    assert.equal(report.medications.taken, 1);
    assert.equal(report.medications.unlogged, 6);
    assert.ok(Array.isArray(report.medications.standalone));
    assert.deepEqual(report.medications.standalone, []);
    assert.equal(report.medications.regimens[0].id, aliceRegimen.id);
    assert.equal(report.medications.regimens[0].name, "Alice Weekly Med");
    assert.equal(report.workouts.sessions, 1);
    assert.equal(report.workouts.durationSeconds, 1800);
    assert.ok(report.nutrition);

    assert.equal(report.calendar.length, 7);
    assert.deepEqual(report.calendar.map((day) => day.date), [
      "2026-03-23", "2026-03-24", "2026-03-25", "2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29",
    ]);
    const byDate = Object.fromEntries(report.calendar.map((day) => [day.date, day]));
    assert.equal(byDate["2026-03-24"].nutrition, "partial");
    assert.equal(byDate["2026-03-25"].workouts, "recorded");
    assert.equal(byDate["2026-03-26"].labs, "recorded");
    assert.equal(byDate["2026-03-24"].medications, "recorded");
    assert.equal(byDate["2026-03-23"].medications, "unlogged");
    assert.deepEqual(byDate["2026-03-24"].nutritionRefs, [{
      domain: "nutrition",
      id: aliceMeal.id,
      revision: 1,
      pointer: "/nutrition/refs/0",
    }]);
    assert.deepEqual(byDate["2026-03-25"].workoutsRefs, [{
      domain: "workouts",
      id: aliceWorkout.id,
      revision: 1,
      pointer: "/workouts/refs/0",
    }]);
    assert.deepEqual(byDate["2026-03-24"].medicationsRefs, [{
      domain: "medications",
      id: aliceRegimen.id,
      revision: 1,
      pointer: "/medications/regimens/0",
    }]);
    assert.deepEqual(byDate["2026-03-26"].labsRefs, [{
      domain: "labs",
      id: aliceLab.reportId,
      revision: 1,
      pointer: "/labs/reports/0",
    }]);
    assert.deepEqual(report.domains, [
      { domain: "weight", status: "empty" },
      { domain: "nutrition", status: "available" },
      { domain: "workouts", status: "available" },
      { domain: "medications", status: "available" },
      { domain: "labs", status: "available" },
    ]);

    const serialized = JSON.stringify(report);
    assert.match(serialized, /Alice weekly/);
    assert.doesNotMatch(serialized, /Bob weekly/);
  });

  await t.test("supports selected_week and previous_four_weeks comparisons", async () => {
    for (const comparison of ["previous_four_weeks", "selected_week"]) {
      const response = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        body: {
          view: "weekly",
          date: WEEK,
          timeZone: TIME_ZONE,
          comparison,
          ...(comparison === "selected_week" ? { comparisonDate: "2026-03-16" } : {}),
        },
      });
      assert.equal(response.status, 200, response.text);
      assert.equal(response.json.comparison, comparison);
    }
  });

  await t.test("MCP weekly_review matches the view and applies server-side personId", async () => {
    const args = { date: WEEK, timeZone: TIME_ZONE, comparison: "previous_week" };
    const mcpResult = await ok(c, alice.token, "weekly_review", args);
    const viewResult = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "weekly", ...args },
    });
    assert.equal(viewResult.status, 200, viewResult.text);
    assert.deepEqual(mcpResult, viewResult.json);

    const bobResult = await ok(c, bob.token, "weekly_review", args);
    assert.equal(bobResult.labs.reports[0].laboratory, "Bob Weekly Lab");
    const serialized = JSON.stringify(bobResult);
    assert.match(serialized, /Bob weekly/);
    assert.match(serialized, /Bob weekly squat/);
    assert.doesNotMatch(serialized, /Alice weekly/);

    const carol = await ok(c, outsider.token, "weekly_review", args);
    assert.equal(carol.labs.count, 0);
    assert.equal(carol.workouts.sessions, 0);
  });

  await t.test("current week includes live weight measurements per profile", async () => {
    const start = currentWeekStartUtc();
    await ok(c, alice.token, "weight.log", { kg: 70 });
    await ok(c, alice.token, "weight.log", { kg: 72 });
    await ok(c, bob.token, "weight.log", { kg: 60 });
    const response = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "weekly", date: start, timeZone: "UTC" },
    });
    assert.equal(response.status, 200, response.text);
    assert.equal(response.json.period.weekStart, start);
    assert.equal(response.json.period.status, "in_progress");
    assert.equal(response.json.weight.count, 2);
    assert.equal(response.json.weight.averageKg, 71);
    const bobReport = await ok(c, bob.token, "weekly_review", { date: start, timeZone: "UTC" });
    assert.equal(bobReport.weight.count, 1);
    assert.equal(bobReport.weight.averageKg, 60);
  });

  await t.test("rejects client person overrides, unknown fields and invalid arguments", async () => {
    const anonymous = await c.request("/api/view", {
      method: "POST",
      body: { view: "weekly", date: WEEK },
    });
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.json.error, "Unauthorized");

    const wrongHeader = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      headers: { "X-OpenHealth-Person": bob.personId },
      body: { view: "weekly", date: WEEK },
    });
    assert.equal(wrongHeader.status, 403);
    assert.equal(wrongHeader.json.error, "Forbidden");

    const cases = [
      [{ view: "weekly", personId: bob.personId }, 400, "InvalidRequest"],
      [{ view: "weekly", tenantId: "tenant-other" }, 400, "InvalidRequest"],
      [{ view: "weekly", date: 20260323 }, 400, "InvalidRequest"],
      [{ view: "weekly", timeZone: ["UTC"] }, 400, "InvalidRequest"],
      [{ view: "weekly", comparison: true }, 400, "InvalidRequest"],
      [{ view: "weekly", comparisonDate: 7 }, 400, "InvalidRequest"],
      [{ view: "weekly", date: "2026-02-30" }, 400, "InvalidDate"],
      [{ view: "weekly", date: "2099-12-28" }, 400, "InvalidDate"],
      [{ view: "weekly", comparison: "last_year" }, 400, "InvalidComparison"],
      [{ view: "weekly", comparison: "selected_week" }, 400, "InvalidComparison"],
      [{ view: "weekly", timeZone: "Invalid/Zone" }, 400, "InvalidTimeZone"],
    ];
    for (const [body, status, error] of cases) {
      const response = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        body,
      });
      assert.equal(response.status, status, JSON.stringify(body) + " => " + response.text);
      assert.equal(response.json.error, error, JSON.stringify(body));
    }

    for (const [args, error] of [
      [{ personId: bob.personId }, "InvalidInput"],
      [{ date: "2026-02-30" }, "InvalidInput"],
      [{ comparison: "last_year" }, "InvalidInput"],
      [{ extra: true }, "InvalidInput"],
    ]) {
      const result = await c.mcpCall(alice.token, "weekly_review", args);
      assert.equal(result.isError, true, JSON.stringify(args));
      assert.equal(result.content[0].text, "Invalid weekly review arguments. Check the input schema.");
    }
    const invalidDate = await c.mcpCall(alice.token, "weekly_review", { date: "2099-12-28" });
    assert.equal(invalidDate.isError, true);
    assert.equal(
      invalidDate.content[0].text,
      "Use a valid YYYY-MM-DD date within the supported week range.",
    );
  });
});
