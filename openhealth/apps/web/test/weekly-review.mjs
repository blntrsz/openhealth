import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "../../../cloud/node_modules/playwright-core/index.mjs";

const origin = "https://dashboard.example.test";
const asset = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const launchOptions = process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {};
const contentTypes = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  ico: "image/x-icon",
};

let sampleModule;
const loadSample = async () => (sampleModule ||= await import(pathToFileURL(asset("sample.js")).href));
const fixedShift = (days, now = false) => {
  const base = now ? "2026-12-30" : "2026-12-21";
  const date = new Date(`${base}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const fixture = async (date = "2026-12-21", options = {}) => {
  const { sampleWeekly } = await loadSample();
  return sampleWeekly(date, fixedShift, (key) => key, { timeZone: "UTC", ...options });
};
const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const weekDays = (start) => Array.from({ length: 7 }, (_, index) => addDays(start, index));
const emptyReport = async () => {
  const report = await fixture();
  const days = weekDays(report.period.weekStart);
  const zeroMedDay = (date) => ({
    date,
    expected: 0,
    taken: 0,
    skipped: 0,
    unlogged: 0,
    upcoming: 0,
    upcomingTaken: 0,
    upcomingSkipped: 0,
    upcomingUnlogged: 0,
  });
  return {
    ...report,
    weight: {
      count: 0,
      days: 0,
      averageKg: null,
      daily: [],
      first: null,
      last: null,
      changeKg: null,
      lowest: null,
      highest: null,
      refs: [],
      refsTruncated: false,
    },
    nutrition: {
      meals: 0,
      days: 0,
      elapsedDays: 7,
      total: null,
      estimated: false,
      averageKcal: null,
      averageProtein: null,
      averageCarbs: null,
      averageFat: null,
      calendarAverageKcal: null,
      calendarAverageProtein: null,
      calendarAverageCarbs: null,
      calendarAverageFat: null,
      macros: null,
      frequencies: [],
      daily: days.map((date) => ({
        date,
        meals: 0,
        total: null,
        kcal: null,
        protein: null,
        carbs: null,
        fat: null,
        estimated: false,
      })),
      refs: [],
      refsTruncated: false,
    },
    workouts: {
      sessions: 0,
      days: 0,
      durationSeconds: null,
      knownDurations: 0,
      averageDurationSeconds: null,
      distanceM: null,
      knownDistances: 0,
      kinds: { simple: 0, strength: 0, cardio: 0, mixed: 0 },
      efforts: { simple: 0, strength: 0, cardio: 0 },
      sets: 0,
      setsWithReps: 0,
      reps: 0,
      loads: { bodyweight: 0, external: 0, added: 0, assisted: 0 },
      frequencies: [],
      daily: [],
      timeline: [],
      refs: [],
    },
    medications: {
      from: report.period.weekStart,
      to: report.period.weekEndInclusive,
      expected: 0,
      taken: 0,
      skipped: 0,
      unlogged: 0,
      upcoming: 0,
      upcomingTaken: 0,
      upcomingSkipped: 0,
      upcomingUnlogged: 0,
      adherence: null,
      adherencePercent: null,
      coursesStarted: [],
      coursesCompleted: [],
      regimens: [],
      daily: days.map(zeroMedDay),
    },
    labs: { count: 0, observations: 0, flagged: 0, reports: [], changes: [] },
    calendar: days.map((date) => ({
      date,
      weight: "none",
      nutrition: "none",
      workouts: "none",
      medications: "none",
      labs: "none",
      weightRefs: [],
      nutritionRefs: [],
      workoutsRefs: [],
      medicationsRefs: [],
      labsRefs: [],
    })),
    domains: ["weight", "nutrition", "workouts", "medications", "labs"].map((domain) => ({
      domain,
      status: "empty",
    })),
    errors: [],
    metrics: report.metrics.map((metric) => {
      const reason =
        {
          averageKg: "no_measurements",
          weightDays: "no_measurements",
          averageKcal: "no_recorded_days",
          averageProtein: "no_recorded_days",
          averageCarbs: "no_recorded_days",
          averageFat: "no_recorded_days",
          meals: "no_recorded_days",
          nutritionDays: "no_recorded_days",
          sessions: "no_workouts",
          workoutDays: "no_workouts",
          durationSeconds: "no_sessions",
          distanceM: "no_sessions",
          adherence: "zero_expected",
          medicationExpected: "no_medications",
          medicationTaken: "no_medications",
          medicationSkipped: "no_medications",
          medicationUnlogged: "no_medications",
          medicationUpcoming: "no_medications",
          reports: "no_reports",
          labObservations: "no_reports",
          labFlagged: "no_reports",
          labComparableChanges: "no_reports",
        }[metric.key] || "no_data"
      return {
        ...metric,
        current: null,
        previous: null,
        change: null,
        relativePercent: null,
        contributingWeeks: 0,
        coverage: 0,
        sampleSize: 0,
        commonRegimens: 0,
        reason,
      }
    }),
    highlights: [],
    trend: report.trend.map((point) => ({ weekStart: point.weekStart, averageKg: null, days: 0, count: 0, partial: false })),
  };
};
const partialReport = async () => {
  const report = await fixture();
  const missingKeys = new Set([
    "averageKg",
    "weightDays",
    "averageKcal",
    "averageProtein",
    "averageCarbs",
    "averageFat",
    "meals",
    "nutritionDays",
  ]);
  return {
    ...report,
    weight: null,
    nutrition: null,
    calendar: report.calendar.map((day) => ({ ...day, weight: "unavailable", nutrition: "unavailable" })),
    domains: [
      { domain: "weight", status: "unavailable", reason: "Storage" },
      { domain: "nutrition", status: "incomplete", reason: "TooLarge" },
      { domain: "workouts", status: "available" },
      { domain: "medications", status: "available" },
      { domain: "labs", status: "available" },
    ],
    errors: ["weight.Storage", "meal.TooLarge", "workout.Storage"],
    metrics: report.metrics.map((metric) =>
      missingKeys.has(metric.key)
        ? {
            ...metric,
            current: null,
            previous: null,
            change: null,
            relativePercent: null,
            contributingWeeks: 0,
            coverage: 0,
            sampleSize: 0,
            reason: "unavailable",
          }
        : metric,
    ),
    highlights: report.highlights.filter((highlight) => !["weight_average_change", "nutrition_kcal_change", "nutrition_protein_change", "nutrition_carbs_change", "nutrition_fat_change"].includes(highlight.code)),
  };
};

async function setup(browser, options = {}) {
  const {
    connected = false,
    language = "en",
    viewport = { width: 375, height: 760 },
    timeZone = "UTC",
    clock = "2026-12-30T12:00:00Z",
  } = options;
  const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: timeZone });
  context.setDefaultTimeout(10000);
  const calls = [];
  const state = {
    connected,
    weekly: options.weekly || null,
    beforeWeekly: options.beforeWeekly || null,
  };
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") {
      return route.fulfill({
        json: connected
          ? { auth: "openhealth", status: "active", email: "weekly@example.test" }
          : { status: "local" },
      });
    }
    if (url.pathname === "/api/view") {
      const query = request.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: state.connected } });
      if (query.view === "weekly") {
        if (state.beforeWeekly) await state.beforeWeekly(query);
        if (state.weekly) {
          const result = typeof state.weekly === "function" ? await state.weekly(query) : state.weekly;
          if (result && typeof result.status === "number") {
            return route.fulfill({ status: result.status, json: result.json || { error: "Error" } });
          }
          return route.fulfill({ json: result });
        }
        return route.fulfill({ status: 500, json: { error: "MissingWeeklyFixture" } });
      }
      if (!state.connected) return route.fulfill({ status: 404, json: { error: "InvalidView" } });
      if (query.view === "summary") return route.fulfill({ json: { total: null } });
      if (query.view === "medicationAdherence") {
        return route.fulfill({
          json: {
            from: "2026-11-30",
            to: "2026-12-29",
            expected: 0,
            taken: 0,
            skipped: 0,
            unlogged: 0,
            recordedAdherencePercent: null,
            currentStreak: 0,
            longestStreak: 0,
            courses: [],
          },
        });
      }
      if (query.view === "medicationHistory") return route.fulfill({ json: { items: [], nextCursor: null } });
      return route.fulfill({ json: { items: [], nextCursor: null } });
    }
    const staticFiles = {
      "/": "index.html",
      "/app.js": "app.js",
      "/labels.js": "labels.js",
      "/app.css": "app.css",
      "/sample.js": "sample.js",
      "/favicon.ico": "index.html",
    };
    const file = staticFiles[url.pathname];
    if (!file) return route.abort();
    const extension = file.split(".").pop();
    return route.fulfill({ path: asset(file), contentType: contentTypes[extension] || "application/octet-stream" });
  });
  const page = await context.newPage();
  if (clock) await page.clock.install({ time: new Date(clock) });
  return { context, page, calls, state };
}

test("sample weekly preview exposes seven-day states, domain statuses, traceable highlights and trend partial flags", async () => {
  const complete = await fixture();
  assert.deepEqual(Object.keys(complete).sort(), [
    "calendar",
    "comparison",
    "comparisonPeriods",
    "domains",
    "errors",
    "highlights",
    "labs",
    "medications",
    "metrics",
    "nutrition",
    "period",
    "trend",
    "weight",
    "workouts",
  ]);
  assert.equal(complete.calendar.length, 7);
  assert.deepEqual(
    complete.calendar.map((day) => day.date),
    ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"],
  );
  const allowedStates = new Set(["recorded", "partial", "scheduled", "unlogged", "unknown", "none", "future", "unavailable"]);
  const fields = ["weight", "nutrition", "workouts", "medications", "labs"];
  const refFields = ["weightRefs", "nutritionRefs", "workoutsRefs", "medicationsRefs", "labsRefs"];
  for (const day of complete.calendar) {
    assert.deepEqual(Object.keys(day).sort(), ["date", ...fields, ...refFields].sort());
    for (const field of fields) assert.equal(allowedStates.has(day[field]), true, field + " = " + day[field]);
  }
  assert.equal(complete.calendar.some((day) => day.weight === "recorded"), true);
  assert.equal(complete.calendar.some((day) => day.nutrition === "partial"), true);
  assert.equal(complete.calendar.some((day) => day.workouts === "partial"), true);
  assert.equal(complete.calendar.some((day) => day.labs === "recorded"), true);
  assert.equal(complete.calendar.some((day) => day.medications === "partial"), true);
  const partialMedDay = complete.calendar.find((day) => {
    const daily = complete.medications.daily.find((item) => item.date === day.date);
    return daily && daily.unlogged > 0 && (daily.taken > 0 || daily.skipped > 0);
  });
  assert.ok(partialMedDay, "a mixed recorded and unlogged medication day should exist");
  assert.equal(partialMedDay.medications, "partial");
  assert.equal(complete.calendar.some((day) => day.weightRefs.length > 0), true);
  assert.equal(complete.calendar.some((day) => day.nutritionRefs.length > 0), true);
  assert.equal(complete.calendar.some((day) => day.workoutsRefs.length > 0), true);
  assert.equal(complete.calendar.some((day) => day.medicationsRefs.length > 0), true);
  assert.equal(complete.calendar.some((day) => day.labsRefs.length > 0), true);
  assert.deepEqual(complete.domains, [
    { domain: "weight", status: "available" },
    { domain: "nutrition", status: "available" },
    { domain: "workouts", status: "available" },
    { domain: "medications", status: "available" },
    { domain: "labs", status: "available" },
  ]);
  assert.equal(complete.weight.refsTruncated, false);
  assert.equal(complete.nutrition.refsTruncated, false);
  const failedAdherence = complete.metrics.find((metric) => metric.key === "adherence");
  assert.equal(failedAdherence.coverage, 21);
  assert.equal(failedAdherence.sampleSize, 16);
  assert.equal(complete.calendar.every((day) => day.weightRefs.length <= 12), true);
  assert.equal(complete.trend.length, 8);
  assert.equal(complete.trend.every((point) => point.partial === false), true);
  for (const point of complete.trend) {
    assert.deepEqual(Object.keys(point).sort(), [
      "averageKcal",
      "averageKg",
      "averageProtein",
      "count",
      "days",
      "nutritionDays",
      "partial",
      "sessions",
      "weekStart",
      "workoutDays",
    ]);
  }
  assert.equal(complete.highlights.length > 0, true);
  for (const highlight of complete.highlights) {
    assert.equal(Array.isArray(highlight.sourceRefs), true);
    assert.equal(highlight.sourceRefs.length > 0, true);
    assert.equal(Number.isInteger(highlight.sampleSize), true);
    assert.match(highlight.metricPointer, /^\/metrics\/\d+$/);
  }
  const current = await fixture("", {});
  assert.equal(current.period.status, "in_progress");
  assert.equal(current.calendar.length, 7);
  assert.equal(current.calendar.slice(0, 3).every((day) => day.weight !== "future"), true);
  assert.equal(current.calendar.slice(3).every((day) => day.weight === "future" && day.labs === "future"), true);
  assert.equal(current.calendar.slice(3).every((day) => day.medications === "scheduled"), true);
  assert.deepEqual(current.domains.map((item) => item.status), ["available", "available", "available", "available", "empty"]);
  const currentAdherence = current.metrics.find((metric) => metric.key === "adherence");
  assert.equal(currentAdherence.coverage, current.medications.expected);
  assert.equal(currentAdherence.sampleSize, current.medications.taken);
  assert.equal(currentAdherence.coverage, 9);
  assert.equal(currentAdherence.sampleSize, 8);
  const currentReports = current.metrics.find((metric) => metric.key === "reports");
  assert.equal(currentReports.current, null);
  assert.equal(currentReports.reason, "no_reports");
  assert.equal(current.trend.slice(0, 7).every((point) => point.partial === false), true);
  assert.equal(current.trend[7].partial, true);
  const partial = await partialReport();
  assert.equal(partial.domains.find((item) => item.domain === "weight").reason, "Storage");
  assert.equal(partial.domains.find((item) => item.domain === "nutrition").status, "incomplete");
  assert.equal(partial.domains.find((item) => item.domain === "nutrition").reason, "TooLarge");
  for (const item of partial.domains) {
    if ("reason" in item) assert.equal(item.reason.includes("."), false, "domain reason must be bare");
  }
  assert.equal(partial.calendar.every((day) => day.weight === "unavailable"), true);
});

test("sample weekly lab fixtures align with the main sample trend metadata, series IDs and exact values", async () => {
  const { sampleWeekly, sampleLabFixture, sample } = await loadSample();
  const t = (key) => key;
  const main = sampleLabFixture("2026-12-30", fixedShift, t);
  const week = sampleWeekly("2026-12-21", fixedShift, t, { timeZone: "UTC" });
  const report = week.labs.reports[0];
  assert.equal(report.reportId, "weekly-lab-2026-12-21");
  assert.equal(report.observations.length, 3);
  for (const observation of report.observations) {
    const latest = main.biomarkerTrends[observation.biomarker].summary.latest.observation;
    assert.equal(observation.id, `obs-${observation.biomarker}-weekly-lab-2026-12-21`);
    assert.equal(observation.value.amount, latest.value.amount);
    assert.equal(observation.value.unit, latest.value.unit);
    assert.equal(observation.specimen, latest.specimen);
    assert.equal(observation.method, latest.method);
    assert.ok(observation.specimen && observation.specimen.trim());
    assert.ok(observation.method && observation.method.trim());
    assert.ok(observation.value.comparator == null || observation.value.comparator === "=");
  }
  assert.equal(week.labs.changes[0].currentObservationId, "obs-ldl_cholesterol-weekly-lab-2026-12-21");

  const weekWithMain = sampleWeekly("2026-12-14", fixedShift, t, { timeZone: "UTC" });
  assert.equal(weekWithMain.labs.reports[0].reportId, "sample-report-2");
  assert.equal(weekWithMain.labs.reports[0].observations.length, 8);
  assert.equal(weekWithMain.labs.flagged, 0);
  for (const observation of weekWithMain.labs.reports[0].observations) {
    const measurements = main.biomarkerTrends[observation.biomarker].items;
    const source = measurements.find(
      (measurement) =>
        measurement.reportId === "sample-report-2" && measurement.observation.id === observation.id,
    );
    assert.ok(source, observation.id + " should come from the main trend series");
    assert.equal(observation.value.unit, source.observation.value.unit);
    assert.equal(observation.specimen, source.observation.specimen);
    assert.equal(observation.method, source.observation.method);
    assert.equal(observation.value.comparator, source.observation.value.comparator);
  }

  const full = sample("2026-12-30", fixedShift, t);
  const fullWeekly = full.reports.find((item) => item.reportId === "weekly-lab-2026-12-21");
  assert.ok(fullWeekly);
  for (const observation of fullWeekly.observations) {
    const latest = main.biomarkerTrends[observation.biomarker].summary.latest.observation;
    assert.ok(observation.specimen && observation.specimen.trim());
    assert.ok(observation.method && observation.method.trim());
    assert.equal(observation.specimen, latest.specimen);
    assert.equal(observation.method, latest.method);
    assert.equal(observation.value.unit, latest.value.unit);
    assert.equal(observation.value.comparator, latest.value.comparator);
    assert.equal(observation.id, `obs-${observation.biomarker}-weekly-lab-2026-12-21`);
  }
  assert.equal(full.reports.filter((item) => item.reportId === "sample-report-2").length, 1);
  assert.equal(full.reports.some((item) => item.reportId === "weekly-lab-2026-12-14"), false);
  assert.equal(new Set(full.reports.map((item) => item.reportId)).size, full.reports.length);
});

test("sample weekly preview metrics, highlights, cutoff calendar states and trend gaps stay consistent", async () => {
  const complete = await fixture();
  const weightMetric = complete.metrics.find((metric) => metric.key === "averageKg");
  const previous = await fixture("2026-12-14");
  assert.equal(weightMetric.current, complete.weight.averageKg);
  assert.equal(weightMetric.previous, previous.weight.averageKg);
  assert.equal(weightMetric.coverage, complete.weight.days);
  assert.equal(weightMetric.sampleSize, complete.weight.count);
  const kcalMetric = complete.metrics.find((metric) => metric.key === "averageKcal");
  assert.equal(kcalMetric.current, complete.nutrition.averageKcal);
  assert.equal(kcalMetric.previous, previous.nutrition.averageKcal);
  const adherence = complete.metrics.find((metric) => metric.key === "adherence");
  assert.equal(Math.round(adherence.current * 100) / 100, complete.medications.adherence);
  assert.equal(adherence.coverage, complete.medications.expected);
  assert.equal(adherence.sampleSize, complete.medications.taken);
  assert.equal(adherence.commonRegimens, 3);
  assert.equal(complete.metrics.find((metric) => metric.key === "reports").current, complete.labs.count);
  assert.equal(complete.metrics.find((metric) => metric.key === "labObservations").current, complete.labs.observations);
  assert.equal(complete.metrics.find((metric) => metric.key === "labFlagged").current, complete.labs.flagged);
  assert.equal(complete.metrics.find((metric) => metric.key === "labComparableChanges").current, complete.labs.changes.length);
  assert.equal(complete.metrics.find((metric) => metric.key === "labFlagged").previous, previous.labs.flagged);
  const medHighlight = complete.highlights.find((highlight) => highlight.code === "medication_outcomes");
  const factValue = (highlight, key) => highlight.facts.find((fact) => fact.key === key)?.count;
  assert.equal(factValue(medHighlight, "expected"), complete.medications.expected);
  assert.equal(factValue(medHighlight, "taken"), complete.medications.taken);
  assert.equal(factValue(medHighlight, "skipped"), complete.medications.skipped);
  assert.equal(factValue(medHighlight, "unlogged"), complete.medications.unlogged);
  assert.equal(factValue(medHighlight, "coursesStarted"), complete.medications.coursesStarted.length);
  assert.equal(factValue(medHighlight, "coursesCompleted"), complete.medications.coursesCompleted.length);

  const arbitrary = await fixture("2026-11-16");
  assert.deepEqual(arbitrary.highlights, []);
  assert.equal(arbitrary.metrics.find((metric) => metric.key === "averageKg").current, arbitrary.weight.averageKg);
  assert.equal(arbitrary.metrics.find((metric) => metric.key === "averageKcal").current, arbitrary.nutrition.averageKcal);
  assert.equal(arbitrary.metrics.find((metric) => metric.key === "sessions").current, arbitrary.workouts.sessions);
  const arbitraryPrevious = await fixture("2026-11-09");
  assert.equal(arbitrary.metrics.find((metric) => metric.key === "averageKg").previous, arbitraryPrevious.weight.averageKg);
  assert.equal(arbitrary.metrics.find((metric) => metric.key === "averageKcal").previous, arbitraryPrevious.nutrition.averageKcal);
  assert.equal(
    Math.round(arbitrary.metrics.find((metric) => metric.key === "adherence").current * 100) / 100,
    arbitrary.medications.adherence,
  );

  const current = await fixture("");
  const currentAdherence = current.metrics.find((metric) => metric.key === "adherence");
  assert.equal(currentAdherence.coverage, current.medications.expected);
  assert.equal(currentAdherence.sampleSize, current.medications.taken);
  assert.equal(currentAdherence.coverage, 9);
  assert.equal(currentAdherence.sampleSize, 8);
  assert.equal(current.metrics.find((metric) => metric.key === "reports").current, null);
  assert.equal(current.metrics.find((metric) => metric.key === "reports").reason, "no_reports");
  const mixedMedDay = current.calendar.find((day) => {
    const daily = current.medications.daily.find((item) => item.date === day.date);
    return daily && daily.unlogged > 0 && (daily.taken > 0 || daily.skipped > 0);
  });
  assert.ok(mixedMedDay, "current week needs a mixed recorded and unlogged medication day");
  assert.equal(mixedMedDay.medications, "partial");

  const earliest = await fixture("2007-01-01");
  assert.equal(earliest.trend.length, 8);
  assert.equal(earliest.labs.changes.length, 0);
  for (const point of earliest.trend.slice(0, 7)) {
    assert.equal(point.weekStart < "2007-01-01", true);
    assert.equal(point.averageKg, null);
    assert.equal(point.averageKcal, null);
    assert.equal(point.averageProtein, null);
    assert.equal(point.days, 0);
    assert.equal(point.count, 0);
    assert.equal(point.sessions, 0);
    assert.equal(point.nutritionDays, 0);
    assert.equal(point.workoutDays, 0);
    assert.equal(point.partial, false);
  }
  assert.equal(earliest.trend[7].weekStart, "2007-01-01");
  assert.equal(earliest.trend[7].averageKg, earliest.weight.averageKg);
});

test("sample weekly overview summary, complete week domains, dates and linked diaries", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser);
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#overview");
  const summary = page.locator("#weekly-summary");
  await summary.waitFor();
  await summary.getByRole("heading", { name: "Weekly review", exact: true }).waitFor();
  const summaryText = await summary.innerText();
  assert.match(summaryText, /Dec 28, 2026 – Jan 3, 2027/);
  assert.match(summaryText, /In progress/);
  assert.match(summaryText, /Time zone: UTC/);
  const summaryLinks = summary.locator(".summaryMetric");
  assert.equal(await summaryLinks.count(), 5);
  assert.deepEqual(
    await summaryLinks.evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
    ["#weight", "#meals", "#weekly/2026-12-28", "#medications", "#labs"],
  );
  assert.deepEqual(
    await summaryLinks.evaluateAll((links) => links.map((link) => link.getAttribute("data-weekly-target"))),
    [null, null, "weekly-workouts", null, null],
  );
  assert.equal(await summary.getByRole("link", { name: /Open weekly review/ }).getAttribute("href"), "#weekly");

  await summary.getByRole("link", { name: /Open weekly review/ }).click();
  await page.waitForURL(/#weekly$/);
  await page.locator("#weekly-weight").waitFor();
  assert.match(await page.locator("#weeklyTitle").innerText(), /Dec 28, 2026 – Jan 3, 2027/);
  const currentWeekText = await page.locator("#content").innerText();
  assert.match(currentWeekText, /In progress/);
  assert.match(currentWeekText, /3 of 7 days elapsed/);
  assert.match(currentWeekText, /No laboratory reports collected during this week\./);
  assert.match(currentWeekText, /Future day/);
  assert.match(currentWeekText, /Hollow points mark partial weeks\./);
  assert.equal(await page.locator('[data-weekly-chart="weekly-weight-trend"] .chartPoint.partial').count() > 0, true);
  assert.equal(await page.locator("#weekly-labs.compact").count(), 1);

  await page.goto(origin + "/#weekly/2026-12-21");
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator("#weeklyTitle").innerText(), "Dec 21 – Dec 27, 2026");
  assert.equal(await page.locator(".weeklyMasthead .badge").first().innerText(), "Completed");
  const sectionIds = await page.locator("#content section[id]").evaluateAll((sections) => sections.map((section) => section.id));
  assert.deepEqual(sectionIds, [
    "weekly-highlights",
    "weekly-glance",
    "weekly-weight",
    "weekly-nutrition",
    "weekly-workouts",
    "weekly-medications",
    "weekly-labs",
    "weekly-calendar",
    "weekly-history",
  ]);

  const weightText = await page.locator("#weekly-weight").innerText();
  assert.match(weightText, /4\/7 days · 5 readings/);
  assert.match(weightText, /Average recorded weight/i);
  assert.match(weightText, /First measurement/);
  assert.match(weightText, /Last measurement/);
  assert.match(weightText, /Lowest reading/);
  assert.match(weightText, /Highest reading/);
  assert.match(weightText, /Weekly average uses one mean per measured day/);
  assert.match(weightText, /do not establish changes in body composition/);

  const nutritionText = await page.locator("#weekly-nutrition").innerText();
  assert.match(nutritionText, /7 meals · 4\/7 days/);
  assert.match(nutritionText, /Average recorded calories per recorded day/i);
  assert.match(nutritionText, /Average across elapsed days/);
  assert.match(nutritionText, /Not every elapsed day has meal records/);
  assert.match(nutritionText, /Optional recorded nutrients/);
  assert.match(nutritionText, /Not recorded/);
  assert.match(nutritionText, /Approximate macronutrient distribution/);
  assert.match(nutritionText, /Oats/);
  assert.match(nutritionText, /Meal diary by day/);

  const workoutsText = await page.locator("#weekly-workouts").innerText();
  assert.match(workoutsText, /3 sessions · 3\/7 days/);
  assert.match(workoutsText, /Known training duration/);
  assert.match(workoutsText, /2\/3 sessions with known duration/);
  assert.match(workoutsText, /Average known session duration/i);
  assert.match(workoutsText, /Strength sets/);
  assert.match(workoutsText, /Bodyweight/);
  assert.match(workoutsText, /External load/);
  assert.match(workoutsText, /Added load/);
  assert.match(workoutsText, /Assisted/);
  assert.match(workoutsText, /Sample back squat/);
  assert.match(workoutsText, /Personal records are not inferred/);
  assert.match(workoutsText, /Day-by-day timeline/);

  const medsText = await page.locator("#weekly-medications").innerText();
  assert.match(medsText, /Medications and supplements/);
  assert.match(medsText, /Per-regimen breakdown/);
  assert.match(medsText, /Sample daily supplement/);
  assert.match(medsText, /Sample weekday tablet/);
  assert.match(medsText, /Sample short course/);
  assert.match(medsText, /Europe\/Budapest/);
  assert.match(medsText, /America\/New_York/);
  assert.match(medsText, /Started this week/);
  assert.match(medsText, /Completed this week/);
  assert.match(medsText, /Courses started or completed this week/);
  assert.match(medsText, /Recorded adherence is taken doses divided by elapsed scheduled doses/);

  const labsText = await page.locator("#weekly-labs").innerText();
  assert.match(labsText, /1 reports · 3 observations/);
  assert.match(labsText, /Sample laboratory/);
  assert.match(labsText, /LDL cholesterol/);
  assert.match(labsText, /high/);
  assert.match(labsText, /Source document: sample-report-2026-12-21/);
  assert.match(labsText, /Latest comparable changes/);
  assert.match(labsText, /Flags come only from laboratory-provided interpretations/);

  const calendar = page.locator(".activityCalendar");
  assert.equal(await calendar.locator("thead th").count(), 8);
  assert.equal(await calendar.locator("tbody tr").count(), 5);
  assert.deepEqual(
    await calendar.locator("tbody th").allInnerTexts(),
    ["Weight measurements", "Meal records", "Workouts", "Medication outcomes", "Laboratory reports"],
  );
  assert.equal((await page.locator(".activityLegend .legendItem").count()) >= 7, true);
  assert.equal(await calendar.locator('a.actCell[href="#weight/2026-12-22?week=2026-12-21"]').count(), 1);
  assert.equal(await calendar.locator('a.actCell[href="#meals/2026-12-22?week=2026-12-21"]').count(), 1);
  assert.equal(await calendar.locator('a.actCell[href="#workouts/2026-12-21?week=2026-12-21"]').count(), 1);
  assert.equal(await calendar.locator('a.actCell[href="#medications/2026-12-21?week=2026-12-21"]').count(), 1);
  assert.equal(await calendar.locator('a.actCell[href="#labs/weekly-lab-2026-12-21?week=2026-12-21"]').count(), 1);

  const dayLink = page.locator("#weekly-nutrition .dayLinks a", { hasText: "Tue 22" });
  assert.equal(await dayLink.getAttribute("aria-label"), "Open meal diary for Tuesday, Dec 22");
  await dayLink.click();
  await page.waitForURL(/#meals\/2026-12-22\?week=2026-12-21$/);
  const weeklyBackLink = page.getByRole("link", { name: "Back to weekly review" });
  await weeklyBackLink.waitFor();
  assert.equal(await weeklyBackLink.getAttribute("href"), "#weekly/2026-12-21");
  await weeklyBackLink.click();
  await page.locator("#weekly-weight").waitFor();
  assert.equal(new URL(page.url()).hash, "#weekly/2026-12-21");

  const labLink = page.locator("#weekly-labs a.link", { hasText: "Open report" }).first();
  assert.equal(await labLink.getAttribute("href"), "#labs/weekly-lab-2026-12-21?week=2026-12-21");
  await labLink.click();
  await page.getByRole("heading", { name: "Sample laboratory", exact: true }).waitFor();
  assert.equal(await weeklyBackLink.getAttribute("href"), "#weekly/2026-12-21");
  await weeklyBackLink.click();
  await page.locator("#weekly-labs").waitFor();

  const workoutLink = page.locator(".activityCalendar a.actCell", { has: page.locator("span") }).filter({ has: page.locator("xpath=ancestor::tr[th[normalize-space()='Workouts']]") }).first();
  const workoutHref = "#workouts/2026-12-21?week=2026-12-21";
  await page.locator(`.activityCalendar a.actCell[href="${workoutHref}"]`).click();
  await page.waitForURL(/#overview/);
  await page.getByRole("heading", { name: "Workout diary", exact: true }).waitFor();
  assert.equal(await weeklyBackLink.getAttribute("href"), "#weekly/2026-12-21");
  await weeklyBackLink.click();
  await page.locator("#weekly-calendar").waitFor();
  assert.equal(new URL(page.url()).hash, "#weekly/2026-12-21");
});

test("sample weekly navigation, comparison controls, direct selection and future week", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser);
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#weekly/2026-12-21");
  await page.locator("#weeklyTitle").waitFor();
  assert.equal(await page.locator("#weeklyTitle").innerText(), "Dec 21 – Dec 27, 2026");
  assert.equal(await page.locator("[data-weekly-prev]").isEnabled(), true);
  assert.equal(await page.locator("[data-weekly-next]").isEnabled(), true);

  await page.locator("[data-weekly-prev]").click();
  await page.waitForURL(/#weekly\/2026-12-14$/);
  await page.waitForFunction(() => document.querySelector("#weeklyTitle")?.textContent.includes("Dec 14"));
  assert.equal(await page.locator("#weeklyTitle").innerText(), "Dec 14 – Dec 20, 2026");

  await page.locator("[data-weekly-next]").click();
  await page.waitForURL(/#weekly\/2026-12-21$/);
  await page.waitForFunction(() => document.querySelector("#weeklyTitle")?.textContent.includes("Dec 21"));

  await page.locator("[data-weekly-next]").click();
  await page.waitForURL(/#weekly\/2026-12-28$/);
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator("[data-weekly-next]").isDisabled(), true);
  assert.equal(await page.locator(".weeklyMasthead .badge").first().innerText(), "In progress");

  await page.goto(origin + "/#weekly/2026-12-21");
  await page.locator("#weeklyTitle").waitFor();
  await page.locator('[data-weekly-comparison="previous_four_weeks"]').click();
  await page.waitForURL(/#weekly\/2026-12-21\?comparison=previous_four_weeks$/);
  await page.waitForFunction(() => document.querySelectorAll(".comparisonPeriod").length === 4);
  assert.equal(await page.locator('[data-weekly-comparison="previous_four_weeks"]').getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".comparisonPeriod").count(), 4);
  assert.match(await page.locator("#weekly-history").innerText(), /Previous 4 weeks/);
  assert.match(await page.locator("#weekly-glance").innerText(), /4\/4 weeks/);

  await page.locator('[data-weekly-comparison="selected_week"]').click();
  await page.waitForURL(/#weekly\/2026-12-21\?comparison=selected_week&comparisonDate=2026-12-14$/);
  await page.locator("[data-comparison-date]").waitFor();
  assert.equal(await page.locator("[data-comparison-date]").inputValue(), "2026-12-14");
  await page.locator("[data-comparison-date]").fill("2026-11-16");
  await page.locator("[data-comparison-date]").dispatchEvent("change");
  await page.waitForURL(/#weekly\/2026-12-21\?comparison=selected_week&comparisonDate=2026-11-16$/);
  await page.locator(".comparisonPeriod").first().getByText("Nov 16 – Nov 22, 2026").waitFor();
  assert.equal(await page.locator(".comparisonPeriod").count(), 1);

  await page.locator("[data-week-date]").fill("2026-12-02");
  await page.locator("[data-week-date]").dispatchEvent("change");
  await page.waitForURL(/#weekly\/2026-11-30\?comparison=selected_week&comparisonDate=2026-11-16$/);
  await page.waitForFunction(() => document.querySelector("#weeklyTitle")?.textContent.includes("Nov 30"));
  assert.equal(await page.locator("#weeklyTitle").innerText(), "Nov 30 – Dec 6, 2026");

  await page.locator("[data-weekly-current]").click();
  await page.waitForURL(/#weekly\?comparison=selected_week&comparisonDate=2026-11-16$/);
  await page.waitForFunction(() => document.querySelector("#weeklyTitle")?.textContent.includes("Dec 28"));
  assert.equal(await page.locator("[data-weekly-current]").isDisabled(), true);
  assert.equal(await page.locator(".weeklyMasthead .badge").first().innerText(), "In progress");

  await page.goto(origin + "/#weekly/2027-01-06");
  await page.locator("#weeklyTitle").waitFor();
  await page.getByText("This week is in the future. Choose a week up to the current week.").waitFor();
  assert.equal(await page.locator(".weeklyMasthead .badge").first().innerText(), "Future week");
  assert.equal(await page.locator("#weekly-weight").count(), 0);
  assert.equal(await page.locator("#weekly-calendar").count(), 0);
});

test("sample weekly keyboard, chart alternatives, calendar semantics and Hungarian localization", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const english = await setup(browser);
  t.after(() => english.context.close());
  const page = english.page;
  await page.goto(origin + "/#weekly/2026-12-21");
  await page.locator("#weekly-weight").waitFor();
  await page.waitForFunction(() => document.querySelectorAll("[data-weekly-chart] svg").length === 4);

  const charts = page.locator("[data-weekly-chart]");
  assert.equal(await charts.count(), 4);
  const chartIds = await charts.evaluateAll((items) => items.map((item) => item.dataset.weeklyChart));
  assert.deepEqual(chartIds, ["weight-daily", "nutrition-kcal", "nutrition-protein", "weekly-weight-trend"]);
  for (const id of chartIds) {
    const chart = page.locator(`[data-weekly-chart="${id}"]`);
    const label = await chart.locator("svg").getAttribute("aria-label");
    assert.ok(label && label.length > 10, id + " needs accessible chart name");
    assert.equal(await chart.locator("svg").getAttribute("role"), "img");
    assert.ok((await chart.locator("[data-chart-point]").count()) > 0, id + " needs keyboard chart points");
  }
  assert.equal(await page.locator(".chartData").count(), 4);
  const weightTables = page.locator(".chartData");
  const firstSummary = weightTables.first().locator("summary");
  assert.equal(await firstSummary.innerText(), "View data table");
  await firstSummary.click();
  const weightTable = weightTables.first().locator("table");
  assert.deepEqual(await weightTable.locator("thead th").allTextContents(), ["Day", "Average weight", "Readings"]);
  assert.equal(await weightTable.locator("tbody tr").count(), 7);
  assert.match(await weightTable.locator("tbody tr").first().innerText(), /Monday, Dec 21/);
  assert.match(await weightTable.locator("tbody tr").nth(1).innerText(), /2/);
  assert.equal(await page.locator(".chartData").nth(3).locator("tbody tr").count(), 8);

  const point = page.locator('[data-weekly-chart="weight-daily"] [data-chart-point]').first();
  await point.focus();
  const output = page.locator('[data-weekly-chart="weight-daily"] output');
  assert.equal(await output.isVisible(), true);
  assert.match(await output.innerText(), /kg/);
  await point.blur();
  assert.equal(await output.isHidden(), true);

  const calendar = page.locator(".activityCalendar");
  const rowHeaders = calendar.locator("tbody th");
  assert.equal(await rowHeaders.first().getAttribute("scope"), "row");
  assert.equal(await calendar.locator('thead th[scope="col"]').count(), 8);
  assert.equal(await page.locator("#weekly-calendar td.actTd").count(), 35);
  assert.equal(await page.locator("#weekly-calendar .actCell.state-recorded").count() > 0, true);
  assert.equal(await page.locator("#weekly-calendar .actCell.state-partial").count() > 0, true);
  assert.equal(
    (await page.locator("#weekly-calendar .actCell.state-unknown").count()) +
      (await page.locator("#weekly-calendar .actCell.state-unlogged").count()) +
      (await page.locator("#weekly-calendar .actCell.state-partial").count()) >
      0,
    true,
  );
  assert.equal(await page.locator("#weekly-calendar .actCell.state-none").count() > 0, true);
  assert.equal(await page.locator("#weekly-calendar .actCell.state-future").count(), 0);
  const allowedCellStates = ["recorded", "partial", "scheduled", "unlogged", "unknown", "none", "future", "unavailable"];
  const stateClasses = await page.locator("#weekly-calendar .actCell").evaluateAll((cells) =>
    [...new Set(cells.flatMap((cell) => [...cell.classList].filter((name) => name.startsWith("state-"))))],
  );
  for (const state of stateClasses) assert.equal(allowedCellStates.includes(state.slice(6)), true, state);
  const actBox = await page.locator(".activityCalendar a.actCell").first().boundingBox();
  assert.ok(actBox && actBox.height >= 44 && actBox.width >= 44, "calendar links need 44px touch targets");
  const cellLabel = await page.locator('.activityCalendar a.actCell[href="#meals/2026-12-22?week=2026-12-21"]').getAttribute("aria-label");
  assert.match(cellLabel, /Tuesday, Dec 22 · Meal records:/);

  await page.locator("[data-weekly-prev]").focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/#weekly\/2026-12-14$/);
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === "weeklyTitle");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "weeklyTitle");

  await page.locator('[data-weekly-comparison="previous_week"]').focus();
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("data-weekly-comparison")), "previous_four_weeks");
  await page.keyboard.press("Enter");
  await page.waitForURL(/#weekly\/2026-12-14\?comparison=previous_four_weeks$/);

  const hungarian = await setup(browser, { language: "hu" });
  t.after(() => hungarian.context.close());
  const hu = hungarian.page;
  await hu.goto(origin + "/#weekly/2026-12-21");
  await hu.locator("#weekly-weight").waitFor();
  const huText = await hu.locator("#content").textContent();
  assert.match(huText, /Heti áttekintés/);
  assert.match(huText, /Kiemelések/);
  assert.match(huText, /Egy pillantásra/);
  assert.match(huText, /Történeti összehasonlítás és trend/);
  assert.match(huText, /Heti aktivitási naptár/);
  assert.match(huText, /Befejezve/);
  assert.match(huText, /Előző hét/);
  assert.match(huText, /Vissza az aktuális héthez/);
  assert.match(huText, /Táplálkozás/);
  assert.match(huText, /Edzések/);
  assert.match(huText, /Gyógyszerek és étrend-kiegészítők/);
  assert.match(huText, /Laboratóriumi aktivitás/);
  assert.match(huText, /Étkezési napló naponként/);
  assert.match(huText, /Napi diagramok/);
  assert.match(huText, /Adattáblázat megtekintése/);
  assert.match(huText, /Időzóna: UTC/);
  assert.match(huText, /Hétfő–vasárnap/);
  assert.equal(huText.includes("Historical comparison and trend"), false);
  assert.equal(huText.includes("Weekly activity calendar"), false);
  assert.equal(huText.includes("View data table"), false);
  assert.equal(huText.includes("Return to current week"), false);
  assert.equal((await hu.locator(".activityLegend .legendItem").count()) >= 7, true);

  await hu.goto(origin + "/#weekly/2027-01-06");
  await hu.getByText("Ez a hét a jövőben van. Válassz legfeljebb az aktuális hétig terjedő hetet.").waitFor();
  assert.equal(await hu.locator(".weeklyMasthead .badge").first().innerText(), "Jövőbeli hét");
});

test("weekly connected states: skeleton, empty week, partial failures, invalid and failed retries", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  const complete = await fixture();
  const gate = Promise.withResolvers();
  const loading = await setup(browser, { connected: true, beforeWeekly: () => gate.promise, weekly: complete });
  t.after(() => loading.context.close());
  await loading.page.goto(origin + "/#weekly/2026-12-21");
  await loading.page.locator("#content .skeleton").first().waitFor();
  assert.equal(await loading.page.locator("#content .skeleton").first().getAttribute("aria-hidden"), "true");
  assert.equal(await loading.page.locator(".weeklyErrorCard").count(), 0);
  assert.equal(await loading.page.locator("#weekly-weight").count(), 0);
  gate.resolve();
  await loading.page.locator("#weekly-weight").waitFor();
  assert.equal(await loading.page.locator("#content .skeleton").count(), 0);
  assert.equal(await loading.page.locator(".weeklyMasthead .skeleton").count(), 0);
  assert.deepEqual(
    loading.calls.filter((query) => query.view === "weekly"),
    [{ view: "weekly", date: "2026-12-21", timeZone: "UTC", comparison: "previous_week" }],
  );

  const empty = await setup(browser, { connected: true, weekly: await emptyReport() });
  t.after(() => empty.context.close());
  await empty.page.goto(origin + "/#weekly/2026-12-21");
  await empty.page.locator("#weekly-weight").waitFor();
  const emptyText = await empty.page.locator("#content").innerText();
  assert.match(emptyText, /No weight measurements recorded this week\./);
  assert.match(emptyText, /No meal records this week\./);
  assert.match(emptyText, /No workout sessions recorded this week\./);
  assert.match(emptyText, /No elapsed scheduled doses/);
  assert.match(emptyText, /No regimens recorded\./);
  assert.match(emptyText, /No laboratory reports collected during this week\./);
  assert.match(emptyText, /No notable changes to highlight for this period\./);
  assert.equal(await empty.page.locator('[data-weekly-chart="weight-daily"]').count(), 0);
  assert.equal(await empty.page.locator("#weekly-weight .empty").count(), 1);
  const emptyGlance = await empty.page.locator("#weekly-glance").innerText();
  assert.match(emptyGlance, /No weight measurements recorded/);
  assert.match(emptyGlance, /No workouts recorded/);
  assert.match(emptyGlance, /No laboratory reports/);
  await empty.page.goto(origin + "/#overview");
  await empty.page.locator("#weekly-summary").waitFor();
  await empty.page.getByText("No health records were available for this week.").waitFor();
  assert.equal(await empty.page.locator("#weekly-summary .summaryMetric").count(), 0);

  const partial = await setup(browser, { connected: true, weekly: await partialReport() });
  t.after(() => partial.context.close());
  await partial.page.goto(origin + "/#weekly/2026-12-21");
  await partial.page.locator("#weekly-weight").waitFor();
  const partialText = await partial.page.locator("#content").innerText();
  assert.match(partialText, /Weight summary is unavailable for this week: Storage error/);
  assert.match(partialText, /Nutrition summary is unavailable for this week: Too large to summarize/);
  assert.match(partialText, /Some comparison data for this section was unavailable \(Storage error\)\./);
  assert.equal(await partial.page.locator("#weekly-weight .sectionError button[data-weekly-retry]").count(), 1);
  assert.equal(await partial.page.locator("#weekly-nutrition .sectionError button[data-weekly-retry]").count(), 1);
  assert.equal(await partial.page.locator("#weekly-workouts .workoutSkeletonEntry").count(), 0);
  assert.match(await partial.page.locator("#weekly-workouts").innerText(), /Sample back squat/);
  assert.equal(await partial.page.locator("#weekly-labs").count(), 1);
  assert.equal(await partial.page.locator("#weekly-calendar").count(), 1);
  const partialGlance = await partial.page.locator("#weekly-glance").innerText();
  assert.match(partialGlance, /Storage error/);
  assert.match(partialGlance, /Too large to summarize/);
  await partial.page.goto(origin + "/#overview");
  await partial.page.locator("#weekly-summary").waitFor();
  const partialSummary = await partial.page.locator("#weekly-summary").innerText();
  assert.match(partialSummary, /Storage error/);
  assert.match(partialSummary, /Too large to summarize/);

  const retry = await setup(browser, { connected: true });
  t.after(() => retry.context.close());
  let mode = "invalid";
  retry.state.weekly = async () => {
    if (mode === "invalid") return { status: 400, json: { error: "InvalidDate" } };
    if (mode === "failed") return { status: 500, json: { error: "Storage" } };
    return await fixture();
  };
  await retry.page.goto(origin + "/#weekly/2026-12-21");
  const errorCard = retry.page.locator(".weeklyErrorCard");
  await errorCard.waitFor();
  assert.equal(await errorCard.getAttribute("role"), "alert");
  assert.match(await errorCard.innerText(), /This week or comparison selection is outside the supported range/);
  assert.equal(await errorCard.getByRole("link", { name: "Return to current week" }).getAttribute("href"), "#weekly");
  mode = "failed";
  await errorCard.getByRole("button", { name: "Try again" }).click();
  await retry.page.getByText("Unable to load the weekly review. Check the connection and try again.").waitFor();
  mode = "ok";
  await errorCard.getByRole("button", { name: "Try again" }).click();
  await retry.page.locator("#weekly-weight").waitFor();
  assert.equal(await errorCard.count(), 0);
  assert.equal(retry.calls.filter((query) => query.view === "weekly").length, 3);
});

test("sample weekly overview workout target, comparison-preserving links and earliest week guards", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser);
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#overview");
  const workoutsSummary = page.locator("#weekly-summary .summaryMetric").filter({ hasText: "Workouts" });
  await workoutsSummary.waitFor();
  assert.equal(await workoutsSummary.getAttribute("href"), "#weekly/2026-12-28");
  assert.equal(await workoutsSummary.getAttribute("data-weekly-target"), "weekly-workouts");
  await workoutsSummary.click();
  await page.waitForURL(/#weekly\/2026-12-28$/);
  await page.locator("#weekly-workouts").waitFor();
  await page.waitForFunction(() => document.activeElement?.closest("#weekly-workouts"));
  assert.equal(await page.evaluate(() => document.activeElement?.closest("#weekly-workouts") !== null), true);

  await page.goto(origin + "/#weekly/2026-12-21?comparison=previous_four_weeks");
  await page.locator("#weekly-weight").waitFor();
  const fourWeekDayLink = page.locator("#weekly-nutrition .dayLinks a", { hasText: "Tue 22" });
  assert.equal(
    await fourWeekDayLink.getAttribute("href"),
    "#meals/2026-12-22?week=2026-12-21&comparison=previous_four_weeks",
  );
  assert.equal(
    await page.locator('.activityCalendar a.actCell[href^="#weight/2026-12-22"]').getAttribute("href"),
    "#weight/2026-12-22?week=2026-12-21&comparison=previous_four_weeks",
  );
  assert.equal(
    await page.locator("#weekly-labs a.link", { hasText: "Open report" }).first().getAttribute("href"),
    "#labs/weekly-lab-2026-12-21?week=2026-12-21&comparison=previous_four_weeks",
  );
  await fourWeekDayLink.click();
  await page.waitForURL(/#meals\/2026-12-22\?week=2026-12-21&comparison=previous_four_weeks$/);
  const backFromFour = page.getByRole("link", { name: "Back to weekly review" });
  assert.equal(await backFromFour.getAttribute("href"), "#weekly/2026-12-21?comparison=previous_four_weeks");
  await backFromFour.click();
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator('[data-weekly-comparison="previous_four_weeks"]').getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(".comparisonPeriod").count(), 4);

  await page.goto(origin + "/#weekly/2026-12-21?comparison=selected_week&comparisonDate=2026-11-16");
  await page.locator("#weekly-weight").waitFor();
  const selectedQuery = "week=2026-12-21&comparison=selected_week&comparisonDate=2026-11-16";
  assert.equal(
    await page.locator("#weekly-nutrition .dayLinks a", { hasText: "Tue 22" }).getAttribute("href"),
    "#meals/2026-12-22?" + selectedQuery,
  );
  const selectedLabLink = page.locator("#weekly-labs a.link", { hasText: "Open report" }).first();
  assert.equal(await selectedLabLink.getAttribute("href"), "#labs/weekly-lab-2026-12-21?" + selectedQuery);
  await selectedLabLink.click();
  await page.getByRole("heading", { name: "Sample laboratory", exact: true }).waitFor();
  const backFromReport = page.getByRole("link", { name: "Back to weekly review" });
  assert.equal(await backFromReport.getAttribute("href"), "#weekly/2026-12-21?comparison=selected_week&comparisonDate=2026-11-16");
  await backFromReport.click();
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator("[data-comparison-date]").inputValue(), "2026-11-16");
  assert.equal(await page.locator('[data-weekly-comparison="selected_week"]').getAttribute("aria-pressed"), "true");

  await page.goto(origin + "/#weekly/2007-01-01");
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator("[data-weekly-prev]").isDisabled(), true);
  const earliestSelected = page.locator('[data-weekly-comparison="selected_week"]');
  assert.equal(await earliestSelected.isDisabled(), true);
  assert.equal(await earliestSelected.getAttribute("title"), "No comparable earlier week");
  assert.match(await page.locator("#weekly-history").innerText(), /No comparable earlier weeks are available for this week\./);

  await page.goto(origin + "/#weekly/2007-01-01?comparison=selected_week&comparisonDate=2006-12-25");
  await page.locator("#weekly-weight").waitFor();
  assert.equal(await page.locator('[data-weekly-comparison="previous_week"]').getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator('[data-weekly-comparison="selected_week"]').isDisabled(), true);
  assert.equal(await page.locator("[data-comparison-date]").count(), 0);
});

test("weekly source references, trend history, lab source link and common versus overall adherence", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  const sample = await setup(browser);
  t.after(() => sample.context.close());
  await sample.page.goto(origin + "/#weekly/2026-12-21");
  await sample.page.locator("#weekly-weight").waitFor();
  const firstHighlight = sample.page.locator("#weekly-highlights .highlightItem").first();
  assert.equal(await firstHighlight.getAttribute("data-highlight-code"), "medication_outcomes");
  await firstHighlight.locator("details.evidence summary").click();
  const evidenceText = await firstHighlight.locator("details.evidence").textContent();
  assert.match(evidenceText, /Metric pointer/);
  assert.match(evidenceText, /\/metrics\/\d+/);
  assert.match(evidenceText, /Source references/);
  assert.match(evidenceText, /Revision 1/);
  const sourceRefs = firstHighlight.locator(".sourceRefs li");
  assert.equal(await sourceRefs.count(), 3);
  assert.match(await sourceRefs.first().innerText(), /Medications/);
  assert.match(await sourceRefs.first().innerText(), /901/);
  assert.match(await sourceRefs.first().innerText(), /\/medications\/regimens\/0/);
  const medDetails = firstHighlight.locator('.sourceRefs a[data-scroll="weekly-medications"]').first();
  assert.equal(await medDetails.getAttribute("href"), "#weekly/2026-12-21");
  await medDetails.click();
  await sample.page.waitForFunction(() => document.activeElement?.closest("#weekly-medications"));
  assert.equal(await sample.page.evaluate(() => document.activeElement?.closest("#weekly-medications") !== null), true);

  const trendHistory = sample.page.locator("#weekly-history details[data-trend-history]");
  assert.equal(await trendHistory.count(), 1);
  await trendHistory.locator("summary").click();
  const trendTable = trendHistory.locator("table");
  assert.equal(await trendTable.locator("tbody tr").count(), 8);
  const trendHeaders = await trendTable.locator("thead th").allTextContents();
  for (const header of [
    "Week",
    "Average weight",
    "Average calories per recorded day",
    "Average protein per recorded day",
    "Workout sessions",
    "Days with meal records",
    "Days with workouts",
    "Status",
  ]) {
    assert.equal(trendHeaders.includes(header), true, "missing trend header: " + header);
  }
  assert.match(await trendTable.locator("tbody tr").last().innerText(), /Completed/);

  const base = await fixture();
  const custom = {
    ...base,
    medications: {
      ...base.medications,
      adherence: 50,
      adherencePercent: "50.00",
      taken: 2,
      expected: 4,
      skipped: 0,
      unlogged: 2,
    },
    metrics: base.metrics.map((metric) =>
      metric.key === "adherence"
        ? { ...metric, current: 100, previous: 75, change: 25, coverage: 1, sampleSize: 1, commonRegimens: 1 }
        : metric,
    ),
    highlights: [
      {
        code: "lab_activity",
        metric: "reports",
        direction: "same",
        priority: 1,
        current: 1,
        previous: 1,
        change: null,
        relativePercent: null,
        contributingWeeks: 1,
        coverage: 1,
        sampleSize: 1,
        metricPointer: "/metrics/16",
        sourceRefs: [
          {
            domain: "labs",
            id: "weekly-lab-2026-12-21",
            revision: 1,
            pointer: "/labs/reports/0",
          },
        ],
        facts: [
          { key: "reports", count: 1 },
          { key: "observations", count: 3 },
          { key: "flagged", count: 1 },
          { key: "comparableChanges", count: 1 },
        ],
      },
      ...base.highlights,
    ],
  };
  const connected = await setup(browser, { connected: true, weekly: custom });
  t.after(() => connected.context.close());
  await connected.page.goto(origin + "/#weekly/2026-12-21");
  await connected.page.locator("#weekly-medications").waitFor();
  const medText = await connected.page.locator("#weekly-medications").innerText();
  assert.match(medText, /Compared adherence \(common regimens\)/);
  assert.match(medText, /2 of 4 elapsed scheduled doses taken/);
  assert.match(medText, /Expected doses: 1 · Taken doses: 1 · Common regimens: 1/);
  const heroText = await connected.page.locator("#weekly-medications .weeklyHero").innerText();
  const compareText = await connected.page.locator("#weekly-medications .medicationCompare").innerText();
  assert.match(heroText, /50/);
  assert.match(compareText, /100%/);
  assert.match(compareText, /Compared with 75%/);
  const labHighlight = connected.page.locator('#weekly-highlights .highlightItem[data-highlight-code="lab_activity"]');
  await labHighlight.locator("details.evidence summary").click();
  const labSourceLink = labHighlight.locator('.sourceRefs a', { hasText: "Open report" });
  assert.equal(await labSourceLink.getAttribute("href"), "#labs/weekly-lab-2026-12-21?week=2026-12-21");
  assert.equal(await labHighlight.locator(".sourceRefs li").innerText().then((text) => text.includes("Laboratory")), true);
});

test("weekly lab view trend, report and back links preserve the same weekly comparison", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser);
  t.after(() => opened.context.close());
  const { page } = opened;

  const runFlow = async ({ startHash, comparisonSuffix, expectSelectedDate }) => {
    await page.goto(origin + "/" + startHash);
    await page.locator("#weekly-labs").waitFor();
    const trendHref =
      "#labs/trends/ldl_cholesterol?from=weekly-lab-2026-12-21&week=2026-12-21" + comparisonSuffix;
    const observations = page.locator("#weekly-labs details.weeklyObservations").first();
    assert.equal(await observations.count(), 1);
    assert.equal(await observations.evaluate((node) => node.open), false);
    const summary = observations.locator("summary");
    assert.match(await summary.innerText(), /Laboratory observations/);
    assert.match(await summary.innerText(), /3 observations/);
    await summary.click();
    assert.equal(await observations.evaluate((node) => node.open), true);
    assert.equal(await observations.locator("a.weeklyObsTrend").count(), 3);
    const flaggedTrend = observations.locator('li[data-biomarker="ldl_cholesterol"] a.weeklyObsTrend');
    assert.equal(await flaggedTrend.getAttribute("href"), trendHref);
    assert.match(await flaggedTrend.getAttribute("aria-label"), /View trend — LDL cholesterol/);
    const unflaggedTrend = observations.locator('li[data-biomarker="hemoglobin"] a.weeklyObsTrend');
    assert.equal(await unflaggedTrend.count(), 1);
    assert.equal(
      await unflaggedTrend.getAttribute("href"),
      "#labs/trends/hemoglobin?from=weekly-lab-2026-12-21&week=2026-12-21" + comparisonSuffix,
    );
    assert.match(await unflaggedTrend.getAttribute("aria-label"), /View trend — Hemoglobin/);
    assert.equal(await observations.locator('li[data-biomarker="glucose"] a.weeklyObsTrend').count(), 1);
    const changeTrend = page.locator("#weekly-labs .labChangeRow a.link", { hasText: "View trend" });
    assert.equal(await changeTrend.count(), 1);
    assert.equal(await changeTrend.getAttribute("href"), trendHref);
    assert.equal(
      await page.locator("#weekly-labs a.weeklyObsTrend, #weekly-labs .labChangeRow a.link", { hasText: "View trend" }).count(),
      4,
      "all keyed observations and the comparable change should expose trend links",
    );
    await flaggedTrend.click();
    await page.waitForFunction((expected) => location.hash === expected, trendHref);
    await page.locator('#trendDetail[data-biomarker="ldl_cholesterol"]').waitFor();
    assert.match(await page.locator("#trendDetail").innerText(), /LDL cholesterol/);
    assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /132/);
    assert.equal(await page.locator("#trendHistory tr.history-row").count() > 0, true);
    const reportBack = page.locator('#trendDetail a.back[data-back="report"]');
    const reportHash = "#labs/weekly-lab-2026-12-21?week=2026-12-21" + comparisonSuffix;
    assert.equal(await reportBack.getAttribute("href"), reportHash);
    await reportBack.click();
    await page.waitForFunction((expected) => location.hash === expected, reportHash);
    await page.getByRole("heading", { name: "Sample laboratory", exact: true }).waitFor();
    const reportTrend = page.locator('#content .obsTrendLink[data-biomarker="ldl_cholesterol"]');
    assert.equal(await reportTrend.count(), 1);
    assert.equal(await reportTrend.getAttribute("href"), trendHref);
    const weeklyBack = page.locator(".back", { hasText: "Back to weekly review" });
    const weeklyHash = expectSelectedDate
      ? "#weekly/2026-12-21?comparison=selected_week&comparisonDate=" + expectSelectedDate
      : "#weekly/2026-12-21?comparison=previous_four_weeks";
    assert.equal(await weeklyBack.getAttribute("href"), weeklyHash);
    await weeklyBack.click();
    await page.waitForFunction((expected) => location.hash === expected, weeklyHash);
    await page.locator("#weekly-labs").waitFor();
    assert.equal(await page.locator(".comparisonPeriod").count() > 0, true);
    if (expectSelectedDate) {
      assert.equal(await page.locator("[data-comparison-date]").inputValue(), expectSelectedDate);
      assert.equal(await page.locator('[data-weekly-comparison="selected_week"]').getAttribute("aria-pressed"), "true");
    } else {
      assert.equal(await page.locator(".comparisonPeriod").count(), 4);
      assert.equal(await page.locator('[data-weekly-comparison="previous_four_weeks"]').getAttribute("aria-pressed"), "true");
    }
  };

  await runFlow({
    startHash: "#weekly/2026-12-21?comparison=previous_four_weeks",
    comparisonSuffix: "&comparison=previous_four_weeks",
    expectSelectedDate: "",
  });
  await runFlow({
    startHash: "#weekly/2026-12-21?comparison=selected_week&comparisonDate=2026-11-16",
    comparisonSuffix: "&comparison=selected_week&comparisonDate=2026-11-16",
    expectSelectedDate: "2026-11-16",
  });
});

test("weekly lab progressive disclosure exposes unflagged, over-four and first-report observations with preserved state", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  const sample = await setup(browser);
  t.after(() => sample.context.close());
  await sample.page.goto(origin + "/#weekly/2007-01-01");
  await sample.page.locator("#weekly-labs").waitFor();
  assert.equal(await sample.page.locator("#weekly-labs .labChangeRow").count(), 0);
  const earliest = sample.page.locator("#weekly-labs details.weeklyObservations").first();
  await earliest.locator("summary").click();
  assert.equal(await earliest.locator("a.weeklyObsTrend").count(), 3);
  const earliestHref = await earliest.locator('li[data-biomarker="hemoglobin"] a.weeklyObsTrend').getAttribute("href");
  assert.equal(earliestHref, "#labs/trends/hemoglobin?from=weekly-lab-2007-01-01&week=2007-01-01");
  await earliest.locator('li[data-biomarker="hemoglobin"] a.weeklyObsTrend').click();
  await sample.page.waitForFunction((expected) => location.hash === expected, earliestHref);
  await sample.page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  const earliestReportBack = sample.page.locator('#trendDetail a.back[data-back="report"]');
  const earliestReportHash = "#labs/weekly-lab-2007-01-01?week=2007-01-01";
  assert.equal(await earliestReportBack.getAttribute("href"), earliestReportHash);
  await earliestReportBack.click();
  await sample.page.waitForFunction((expected) => location.hash === expected, earliestReportHash);
  await sample.page.getByRole("heading", { name: "Sample laboratory", exact: true }).waitFor();
  const earliestWeeklyBack = sample.page.locator(".back", { hasText: "Back to weekly review" });
  assert.equal(await earliestWeeklyBack.getAttribute("href"), "#weekly/2007-01-01");
  await earliestWeeklyBack.click();
  await sample.page.locator("#weekly-labs").waitFor();
  assert.equal(new URL(sample.page.url()).hash, "#weekly/2007-01-01");

  const base = await fixture();
  const observations = [
    { id: "multi-ldl", label: "LDL cholesterol", biomarker: "ldl_cholesterol", value: { type: "quantity", amount: "132", unit: "mg/dL" }, interpretation: "high", flagged: true },
    { id: "multi-hgb", label: "Hemoglobin", biomarker: "hemoglobin", value: { type: "quantity", amount: "14.2", unit: "g/dL" }, interpretation: "normal", flagged: false },
    { id: "multi-glu", label: "Glucose", biomarker: "glucose", value: { type: "quantity", amount: "88", unit: "mg/dL" }, interpretation: "normal", flagged: false },
    { id: "multi-tsh", label: "Thyroid stimulating hormone", biomarker: "tsh", value: { type: "quantity", amount: "1.7", unit: "mIU/L" }, interpretation: "normal", flagged: false },
    { id: "multi-crp", label: "C-reactive protein", biomarker: "crp", value: { type: "quantity", amount: "1.1", unit: "mg/L" }, interpretation: "normal", flagged: false },
    { id: "multi-ferritin", label: "Ferritin", biomarker: "ferritin", value: { type: "quantity", amount: "86", unit: "ng/mL" }, interpretation: "normal", flagged: false },
    { id: "multi-unkeyed", label: "Unkeyed result", value: { type: "quantity", amount: "5", unit: "mg/dL" } },
  ];
  const report = {
    ...base,
    labs: {
      count: 1,
      observations: observations.length,
      flagged: 1,
      reports: [
        {
          reportId: "multi-lab-report",
          revision: 1,
          laboratory: "Sample laboratory",
          collectedAt: "2026-12-24T09:00:00+01:00",
          date: "2026-12-24",
          documentRef: "sample-report-multi",
          count: observations.length,
          flagged: 1,
          observations,
        },
      ],
      changes: [],
    },
  };
  const connected = await setup(browser, { connected: true, weekly: report });
  t.after(() => connected.context.close());
  await connected.page.goto(origin + "/#weekly/2026-12-21?comparison=selected_week&comparisonDate=2026-11-16");
  await connected.page.locator("#weekly-labs").waitFor();
  const detail = connected.page.locator("#weekly-labs details.weeklyObservations").first();
  assert.match(await detail.locator("summary").innerText(), /7 observations/);
  await detail.locator("summary").click();
  assert.equal(await detail.locator("a.weeklyObsTrend").count(), 6);
  assert.equal(await detail.locator('li:not([data-biomarker]) a.weeklyObsTrend').count(), 0);
  const suffix = "?from=multi-lab-report&week=2026-12-21&comparison=selected_week&comparisonDate=2026-11-16";
  for (const key of ["ldl_cholesterol", "hemoglobin", "glucose", "tsh", "crp", "ferritin"]) {
    const link = detail.locator(`li[data-biomarker="${key}"] a.weeklyObsTrend`);
    assert.equal(await link.count(), 1, key + " trend link");
    assert.equal(await link.getAttribute("href"), `#labs/trends/${key}${suffix}`);
  }
  assert.equal(await connected.page.locator("#weekly-labs .labChangeRow").count(), 0);
});
test("weekly layout fits 320, 375, desktop and desktop 200% zoom", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  for (const [label, viewport, expectNav] of [
    ["320", { width: 320, height: 720 }, false],
    ["375", { width: 375, height: 760 }, false],
    ["desktop", { width: 1280, height: 900 }, true],
    ["desktop-zoom-200", { width: 640, height: 512 }, false],
  ]) {
    const opened = await setup(browser, { viewport });
    t.after(() => opened.context.close());
    const { page } = opened;
    await page.goto(origin + "/#weekly/2026-12-21");
    await page.locator("#weekly-weight").waitFor();
    await page.waitForFunction(() => document.querySelectorAll("[data-weekly-chart] svg").length === 4);
    const layout = await page.evaluate(() => {
      const sections = [...document.querySelectorAll("#content > section")];
      return {
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        sectionOverflow: sections.some((section) => section.getBoundingClientRect().right > window.innerWidth + 1),
        mastheadWidth: document.querySelector(".weeklyMasthead")?.getBoundingClientRect().width || 0,
        navVisible: !!document.querySelector("header nav") && getComputedStyle(document.querySelector("header nav")).display !== "none",
        calendarScroll: (() => {
          const el = document.querySelector(".calendarScroll");
          return el ? { client: el.clientWidth, scroll: el.scrollWidth } : null;
        })(),
        controlsFit: [...document.querySelectorAll(".weeklyMasthead button, .weeklyMasthead input")].every((control) => {
          const box = control.getBoundingClientRect();
          return box.left >= -1 && box.right <= window.innerWidth + 1;
        }),
      };
    });
    assert.equal(layout.scrollWidth <= layout.innerWidth + 1, true, label + " page overflows horizontally");
    assert.equal(layout.sectionOverflow, false, label + " section overflows viewport");
    assert.equal(layout.controlsFit, true, label + " weekly controls overflow viewport");
    assert.equal(layout.navVisible, expectNav, label + " nav visibility");
    assert.ok(layout.mastheadWidth > 0);
    assert.ok(layout.calendarScroll && layout.calendarScroll.scroll >= layout.calendarScroll.client, label + " calendar should stay contained");
    if (label === "320") {
      const summary = await setup(browser, { viewport });
      t.after(() => summary.context.close());
      await summary.page.goto(origin + "/#overview");
      await summary.page.locator("#weekly-summary").waitFor();
      const summaryLayout = await summary.page.evaluate(() => ({
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        summaryRight: document.querySelector("#weekly-summary")?.getBoundingClientRect().right || 0,
      }));
      assert.equal(summaryLayout.scrollWidth <= summaryLayout.innerWidth + 1, true);
      assert.equal(summaryLayout.summaryRight <= summaryLayout.innerWidth + 1, true);
    }
  }
});