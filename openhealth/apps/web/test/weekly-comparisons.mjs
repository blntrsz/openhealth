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
const fixedShift = (days, now = false) => {
  const base = now ? "2026-12-30" : "2026-12-21";
  const value = new Date(`${base}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
let sampleModule;
const loadSample = async () => (sampleModule ||= await import(pathToFileURL(asset("sample.js")).href));
const baseFixture = async (options = {}) => {
  const { sampleWeekly } = await loadSample();
  return sampleWeekly("2026-12-21", fixedShift, (key) => key, {
    timeZone: "UTC",
    comparison: "previous_four_weeks",
    ...options,
  });
};

const comparisonFixture = async () => {
  const report = await baseFixture();
  const baselineTotals = {
    averageKg: [8, 14],
    averageKcal: [5, 12],
    averageProtein: [5, 12],
    averageCarbs: [5, 12],
    averageFat: [5, 12],
    meals: [5, 12],
    nutritionDays: [5, 12],
    sessions: [2, 4],
    workoutDays: [2, 4],
    durationSeconds: [4, 4],
    distanceM: [1, 3],
    adherence: [21, 15],
    reports: [2, 2],
    labObservations: [2, 5],
    labFlagged: [2, 4],
    labComparableChanges: [2, 2],
  };
  const metrics = report.metrics.map((metric) => {
    const [baselineCoverage, baselineSampleSize] = baselineTotals[metric.key] || [0, 0];
    const next = { ...metric, baselineCoverage, baselineSampleSize };
    if (metric.key === "averageKg") next.contributingWeeks = 3;
    if (metric.key === "durationSeconds") next.contributingWeeks = 2;
    if (metric.key === "adherence") {
      Object.assign(next, {
        current: 100,
        previous: 75,
        change: 25,
        relativePercent: null,
        contributingWeeks: 3,
        coverage: 4,
        sampleSize: 4,
        baselineCoverage: 21,
        baselineSampleSize: 15,
        commonRegimens: 1,
      });
      delete next.reason;
    }
    return next;
  });
  const medications = {
    ...report.medications,
    expected: 4,
    taken: 2,
    skipped: 0,
    unlogged: 2,
    adherence: 50,
    adherencePercent: "50.00",
  };
  const baseMedHighlight = report.highlights.find((highlight) => highlight.code === "medication_outcomes");
  const baseWeightHighlight = report.highlights.find((highlight) => highlight.code === "weight_average_change");
  const sourceRefs = baseMedHighlight?.sourceRefs?.length
    ? baseMedHighlight.sourceRefs
    : [{ domain: "medications", id: "901", pointer: "/medications/regimens/0", revision: 1 }];
  const medicationHighlight = {
    code: "medication_outcomes",
    metric: "adherence",
    direction: "increase",
    priority: 1,
    current: 100,
    previous: 75,
    change: 25,
    relativePercent: null,
    contributingWeeks: 3,
    coverage: 4,
    sampleSize: 4,
    metricPointer: "/metrics/12",
    sourceRefs,
    facts: [
      { key: "expected", count: 4 },
      { key: "taken", count: 2 },
      { key: "skipped", count: 0 },
      { key: "unlogged", count: 2 },
      { key: "upcoming", count: 0 },
      { key: "commonRegimens", count: 1 },
      { key: "coursesStarted", count: 0 },
      { key: "coursesCompleted", count: 0 },
      { key: "overallAdherence", count: 0, value: 50 },
    ],
  };
  const weightHighlight = {
    ...(baseWeightHighlight || {
      code: "weight_average_change",
      metric: "averageKg",
      direction: "increase",
      priority: 2,
      current: 74.995,
      previous: 74.74,
      change: 0.255,
      relativePercent: null,
      coverage: 4,
      sampleSize: 5,
      metricPointer: "/metrics/0",
      sourceRefs: [],
      facts: [
        { key: "days", count: 4 },
        { key: "readings", count: 5 },
      ],
    }),
    contributingWeeks: 3,
  };
  const highlights = [
    medicationHighlight,
    weightHighlight,
    ...report.highlights.filter((highlight) => !["medication_outcomes", "weight_average_change"].includes(highlight.code)),
  ];
  return {
    ...report,
    comparison: "previous_four_weeks",
    medications,
    metrics,
    highlights,
    trendErrors: ["weight.Storage", "meal.TooLarge", "workout.Storage"],
  };
};

const unavailableAdherenceFixture = async () => {
  const report = await comparisonFixture();
  return {
    ...report,
    metrics: report.metrics.map((metric) =>
      metric.key === "adherence"
        ? {
            ...metric,
            current: 50,
            previous: null,
            change: 25,
            relativePercent: null,
            contributingWeeks: 0,
            coverage: 4,
            sampleSize: 2,
            baselineCoverage: 0,
            baselineSampleSize: 0,
            commonRegimens: 0,
            reason: "no_common_regimens",
          }
        : metric,
    ),
    highlights: report.highlights.map((highlight) =>
      highlight.code === "medication_outcomes"
        ? {
            ...highlight,
            current: 100,
            previous: 75,
            change: 25,
            contributingWeeks: 0,
            commonRegimens: 0,
            facts: highlight.facts.map((fact) =>
              fact.key === "commonRegimens" ? { ...fact, count: 0 } : fact,
            ),
          }
        : highlight,
    ),
  };
};

async function setup(browser, options = {}) {
  const {
    language = "en",
    viewport = { width: 375, height: 900 },
    timeZone = "UTC",
    clock = "2026-12-30T12:00:00Z",
    weekly,
  } = options;
  const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: timeZone });
  context.setDefaultTimeout(10000);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") {
      return route.fulfill({ json: { auth: "openhealth", status: "active", email: "weekly@example.test" } });
    }
    if (url.pathname === "/api/view") {
      const query = request.postDataJSON();
      if (query.view === "settings") return route.fulfill({ json: { connected: true } });
      if (query.view === "weekly") {
        const result = typeof weekly === "function" ? await weekly(query) : weekly;
        return route.fulfill({ json: result });
      }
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
  return { context, page };
}

test("weekly comparisons label common-regimen adherence, distinguish overall and render baseline totals", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser, { weekly: await comparisonFixture() });
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#weekly/2026-12-21?comparison=previous_four_weeks");
  await page.locator("#weekly-glance").waitFor();

  const glance = page.locator("#weekly-glance");
  const glanceText = await glance.innerText();
  assert.match(glanceText, /3\/4 weeks/);
  assert.match(glanceText, /Coverage: 8 days · Sample size: 14 readings/);
  assert.match(glanceText, /Coverage: 5 days · Sample size: 12 meals/);
  assert.match(glanceText, /Coverage: 2 days · Sample size: 4 sessions recorded/);
  assert.match(glanceText, /Expected doses: 21 · Taken doses: 15 · Common regimens: 1/);

  const medRow = glance.locator(".glanceRow").filter({ hasText: "Medications" });
  const medText = await medRow.innerText();
  assert.match(medText, /100%/);
  assert.match(medText, /Compared adherence \(common regimens\)/);
  assert.match(medText, /Common regimens: 1/);
  assert.match(medText, /Overall recorded adherence: 50(?:[.,]00)?%/);
  assert.match(medText, /75%/);
  assert.match(medText, /\+25 pp/);
  const currentCell = await medRow.locator(".glanceCell").nth(0).innerText();
  assert.match(currentCell, /100%/);
  assert.match(currentCell, /Compared adherence \(common regimens\)/);
  assert.match(currentCell, /Common regimens: 1/);
  assert.match(currentCell, /Overall recorded adherence: 50(?:[.,]00)?%/);
  const comparisonCell = await medRow.locator(".glanceCell").nth(1).innerText();
  assert.match(comparisonCell, /75%/);
  const changeCell = await medRow.locator(".glanceCell").nth(2).innerText();
  assert.match(changeCell, /\+25 pp/);
  assert.match(changeCell, /Compared adherence \(common regimens\)/);
  const coverageCell = await medRow.locator(".glanceCell").nth(3).innerText();
  assert.match(coverageCell, /Expected doses: 4 · Taken doses: 4 · Common regimens: 1/);
  assert.match(coverageCell, /Expected doses: 21 · Taken doses: 15 · Common regimens: 1/);

  const medSection = page.locator("#weekly-medications");
  assert.match(await medSection.locator(".weeklyHero").innerText(), /Overall recorded adherence/i);
  assert.equal(await medSection.locator(".medicationCompare").count(), 1);
  assert.match(await medSection.locator(".medicationCompare").innerText(), /Compared adherence \(common regimens\)/);
  assert.match(await medSection.locator(".medicationCompare").innerText(), /Common regimens: 1/);

  const weightRow = glance.locator(".glanceRow").filter({ hasText: "Weight" });
  const weightCoverage = await weightRow.locator(".glanceCell").nth(3).innerText();
  assert.match(weightCoverage, /4\/7 days · 5 readings/);
  assert.match(weightCoverage, /3\/4 weeks/);
  assert.match(weightCoverage, /Coverage: 8 days · Sample size: 14 readings/);

  const medHighlight = page.locator('#weekly-highlights .highlightItem[data-highlight-code="medication_outcomes"] p');
  const medHighlightText = await medHighlight.innerText();
  assert.match(medHighlightText, /Medication outcomes: 2 of 4 elapsed scheduled doses were recorded as taken\./);
  assert.match(medHighlightText, /Overall recorded adherence: 50%/);
  assert.match(medHighlightText, /Compared adherence \(common regimens\): 100%/);
  assert.match(medHighlightText, /Compared with 75%/);
  assert.match(medHighlightText, /\+25 pp/);
  assert.match(medHighlightText, /Common regimens: 1/);
  assert.equal(medHighlightText.includes("Recorded adherence changed by"), false);
  assert.ok(medHighlightText.indexOf("Overall recorded adherence") < medHighlightText.indexOf("Compared adherence (common regimens)"));

  const weightHighlightText = await page
    .locator('#weekly-highlights .highlightItem[data-highlight-code="weight_average_change"] p')
    .innerText();
  assert.match(weightHighlightText, /Baseline includes 3 contributing weeks\./);
  assert.match(weightHighlightText, /Coverage: 8 days/);
  assert.match(weightHighlightText, /Sample size: 14 readings/);

  const weightCompare = await page.locator("#weekly-weight .weeklyCompare").innerText();
  assert.match(weightCompare, /Compared with [\d.,]+ kg/);
  assert.match(weightCompare, /3\/4 weeks/);
  assert.match(weightCompare, /Coverage: 8 days · Sample size: 14 readings/);

  const trendSection = page.locator("#weekly-history");
  const trendNotices = trendSection.locator(".notice[role=status]");
  assert.equal(await trendNotices.count(), 2);
  const trendText = await trendSection.innerText();
  assert.match(trendText, /Some comparison data for this section was unavailable \(Storage error\)\./);
  assert.match(trendText, /Some comparison data for this section was unavailable \(Too large to summarize\)\./);
  assert.equal(trendText.includes("weight.Storage"), false);

  await trendSection.locator("details.metricsDetail summary").click();
  const metricTableText = await trendSection.locator(".metricsTable tbody").innerText();
  assert.match(metricTableText, /3\/4 weeks/);
  assert.match(metricTableText, /Coverage: 8 days/);
  assert.match(metricTableText, /Sample size: 14 readings/);
  assert.match(metricTableText, /Coverage: 4\/4 sessions with known duration/);
  assert.match(metricTableText, /Expected doses: 21 · Taken doses: 15 · Common regimens: 1/);

  await page.goto(origin + "/#overview");
  await page.locator("#weekly-summary").waitFor();
  const medSummary = page.locator("#weekly-summary .summaryMetric").filter({ hasText: "Medications" });
  const medSummaryText = await medSummary.innerText();
  assert.match(medSummaryText, /100%/);
  assert.match(medSummaryText, /Compared adherence \(common regimens\)/);
  assert.match(medSummaryText, /Common regimens: 1/);
  assert.match(medSummaryText, /Overall recorded adherence: 50(?:[.,]00)?%/);
  assert.match(medSummaryText, /\+25 pp/);
});

test("unavailable common-regimen adherence is labelled overall without a misleading delta", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser, { weekly: await unavailableAdherenceFixture() });
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#weekly/2026-12-21?comparison=previous_four_weeks");
  await page.locator("#weekly-glance").waitFor();

  const medRow = page.locator("#weekly-glance .glanceRow").filter({ hasText: "Medications" });
  const medText = await medRow.innerText();
  assert.match(medText, /50%/);
  assert.match(medText, /Overall recorded adherence/);
  assert.equal(medText.includes("Compared adherence (common regimens)"), false);
  assert.equal(medText.includes("+25 pp"), false);
  assert.match(medText, /No common regimens with elapsed doses/);

  const medSection = page.locator("#weekly-medications");
  assert.match(await medSection.locator(".weeklyHero").innerText(), /Overall recorded adherence/i);
  assert.equal(await medSection.locator(".medicationCompare").count(), 0);
  assert.equal((await medSection.innerText()).includes("Compared adherence (common regimens)"), false);

  const highlightParagraph = page.locator('#weekly-highlights .highlightItem[data-highlight-code="medication_outcomes"] p');
  const highlightText = await highlightParagraph.innerText();
  assert.match(highlightText, /Overall recorded adherence: 50%/);
  assert.equal(highlightText.includes("Compared adherence (common regimens)"), false);
  assert.equal(highlightText.includes("+25 pp"), false);
  assert.equal(highlightText.includes("Recorded adherence changed by"), false);

  await page.goto(origin + "/#overview");
  await page.locator("#weekly-summary").waitFor();
  const medSummary = page.locator("#weekly-summary .summaryMetric").filter({ hasText: "Medications" });
  const summaryText = await medSummary.innerText();
  assert.match(summaryText, /50%/);
  assert.match(summaryText, /Overall recorded adherence/);
  assert.equal(summaryText.includes("Compared adherence (common regimens)"), false);
  assert.equal(summaryText.includes("+25 pp"), false);
});

test("weekly comparison labels and trend warnings are localized in Hungarian", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const opened = await setup(browser, { language: "hu", weekly: await comparisonFixture() });
  t.after(() => opened.context.close());
  const { page } = opened;

  await page.goto(origin + "/#weekly/2026-12-21?comparison=previous_four_weeks");
  await page.locator("#weekly-glance").waitFor();
  const glanceText = await page.locator("#weekly-glance").innerText();
  assert.match(glanceText, /Összehasonlított követés \(közös szedési tervek\)/);
  assert.match(glanceText, /Közös szedési tervek: 1/);
  assert.match(glanceText, /Teljes rögzített követés: 50(?:[.,]00)?%/);
  assert.match(glanceText, /Lefedettség: 8 nap/);
  assert.match(glanceText, /Mintaméret: 14 mérés/);
  assert.match(glanceText, /Mintaméret: 4 edzés rögzítve/);
  assert.match(glanceText, /3\/4 hét/);
  assert.match(glanceText, /Várható adagok: 21 · Bevett adagok: 15 · Közös szedési tervek: 1/);
  assert.match(glanceText, /25 százalékpont/);
  assert.equal(glanceText.includes("Compared adherence (common regimens)"), false);
  assert.equal(glanceText.includes("Overall recorded adherence"), false);
  const medSection = page.locator("#weekly-medications");
  assert.match(await medSection.locator(".weeklyHero").innerText(), /Teljes rögzített követés/i);
  assert.equal(await medSection.locator(".medicationCompare").count(), 1);
  assert.match(await medSection.locator(".medicationCompare").innerText(), /Összehasonlított követés \(közös szedési tervek\)/);

  const medHighlightText = await page
    .locator('#weekly-highlights .highlightItem[data-highlight-code="medication_outcomes"] p')
    .innerText();
  assert.match(medHighlightText, /Teljes rögzített követés: 50%/);
  assert.match(medHighlightText, /Összehasonlított követés \(közös szedési tervek\): 100%/);
  assert.match(medHighlightText, /Összehasonlítva: 75%/);
  assert.match(medHighlightText, /Közös szedési tervek: 1/);
  assert.equal(medHighlightText.includes("Compared adherence (common regimens)"), false);

  const trendText = await page.locator("#weekly-history").innerText();
  assert.match(trendText, /Egyes összehasonlítási adatok nem érhetők el ebben a szakaszban \(Tárolási hiba\)\./);
  assert.match(trendText, /Egyes összehasonlítási adatok nem érhetők el ebben a szakaszban \(Túl nagy az összegzéshez\)\./);
  assert.equal(trendText.includes("Some comparison data for this section was unavailable"), false);
});
