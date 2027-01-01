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

async function setup(browser, options = {}) {
  const {
    connected = true,
    language = "en",
    viewport = { width: 1280, height: 900 },
    timeZone = "UTC",
    weekly = null,
    clock = "2026-12-30T12:00:00Z",
  } = options;
  const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: timeZone });
  context.setDefaultTimeout(10000);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") {
      return route.fulfill({
        json: connected
          ? { auth: "openhealth", status: "active", email: "weekly-intakes@example.test" }
          : { status: "local" },
      });
    }
    if (url.pathname === "/api/view") {
      const query = request.postDataJSON();
      if (query.view === "settings") return route.fulfill({ json: { connected } });
      if (query.view === "weekly" && weekly) return route.fulfill({ json: weekly });
      if (!connected) return route.fulfill({ status: 404, json: { error: "InvalidView" } });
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

const standaloneEntries = [
  {
    date: "2026-12-22",
    name: "Synthetic magnesium",
    id: "standalone-2",
    revision: 1,
    category: "supplement",
    dose: { amount: "1", unit: "capsule" },
  },
  {
    date: "2026-12-23",
    name: "Synthetic ibuprofen",
    id: "standalone-1",
    revision: 2,
    category: "medicine",
    dose: { amount: "200", unit: "mg" },
  },
  { date: "2026-12-24", name: "Synthetic vitamin C", id: "standalone-3" },
];

const withStandalone = async (mutate = (report) => report) => {
  const base = await fixture();
  const report = {
    ...base,
    medications: {
      ...base.medications,
      expected: 4,
      taken: 2,
      skipped: 1,
      unlogged: 1,
      upcoming: 0,
      adherence: 50,
      adherencePercent: "50.00",
      standalone: standaloneEntries,
    },
    highlights: [
      {
        ...base.highlights[0],
        sourceRefs: [
          {
            domain: "medications",
            id: "standalone-1",
            revision: 2,
            pointer: "/medications/standalone/0",
          },
        ],
      },
      ...base.highlights.slice(1),
    ],
  };
  return mutate(report);
};

test("weekly medications render synthetic standalone intakes separately from scheduled adherence in EN and HU", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const weekly = await withStandalone();

  const english = await setup(browser, { weekly });
  t.after(() => english.context.close());
  await english.page.goto(origin + "/#weekly/2026-12-21");
  await english.page.locator("#weekly-standalone").waitFor();

  const section = english.page.locator("#weekly-standalone");
  assert.match(await section.locator("h3").innerText(), /^Standalone intakes\s+3 taken$/);
  assert.equal(await section.locator(".regimenRow").count(), 3);
  const rows = section.locator(".regimenRow");
  const firstRow = await rows.nth(0).innerText();
  assert.match(firstRow, /Synthetic magnesium/);
  assert.match(firstRow, /Dec 22, 2026/);
  assert.match(firstRow, /Taken/);
  assert.match(firstRow, /Supplement/);
  assert.match(firstRow, /1 capsule/);
  assert.match(firstRow, /Revision 1/);
  assert.match(firstRow, /standalone-2/);
  const secondRow = await rows.nth(1).innerText();
  assert.match(secondRow, /Synthetic ibuprofen/);
  assert.match(secondRow, /Dec 23, 2026/);
  assert.match(secondRow, /Medicine/);
  assert.match(secondRow, /200 mg/);
  assert.match(secondRow, /Revision 2/);
  const minimalRow = await rows.nth(2).innerText();
  assert.match(minimalRow, /Synthetic vitamin C/);
  assert.match(minimalRow, /Dec 24, 2026/);
  assert.match(minimalRow, /standalone-3/);
  assert.equal(/undefined|null|NaN/.test(await section.innerText()), false);
  assert.equal(await rows.nth(0).locator("a").getAttribute("href"), "#medications/2026-12-22?week=2026-12-21");
  assert.equal(await rows.nth(0).locator("a").innerText(), "Open diary");

  // Standalone intakes never change scheduled totals or recorded adherence.
  const topStats = english.page.locator("#weekly-medications > .medStats .medStat");
  assert.deepEqual(await topStats.allInnerTexts(), [
    "Elapsed scheduled doses\n4",
    "Taken\n2",
    "Skipped\n1",
    "No recorded outcome\n1",
  ]);
  assert.match(await english.page.locator("#weekly-medications > .weeklyHero").innerText(), /50/);
  assert.match(await english.page.locator("#weekly-medications").innerText(), /2 of 4 elapsed scheduled doses taken/);
  const subSections = english.page.locator("#weekly-medications > .subSection h3");
  assert.deepEqual((await subSections.allInnerTexts()).map((text) => text.replace(/\s+/g, " ")).slice(-2), ["Per-regimen breakdown", "Standalone intakes 3 taken"]);

  // Highlight evidence with standalone source refs keeps localized source links.
  const evidence = english.page.locator("#weekly-highlights .highlightItem details.evidence").first();
  await evidence.locator("summary").click();
  const sourceRef = evidence.locator(".sourceRefs li").first();
  const sourceText = await sourceRef.innerText();
  assert.match(sourceText, /Medications/);
  assert.match(sourceText, /standalone-1/);
  assert.match(sourceText, /\/medications\/standalone\/0/);
  assert.match(sourceText, /Revision 2/);
  const detailsLink = sourceRef.locator('a[data-scroll="weekly-medications"]');
  assert.equal(await detailsLink.innerText(), "Details");
  assert.equal(await detailsLink.getAttribute("href"), "#weekly/2026-12-21");

  const hungarian = await setup(browser, {
    weekly,
    language: "hu",
    viewport: { width: 375, height: 760 },
  });
  t.after(() => hungarian.context.close());
  await hungarian.page.goto(origin + "/#weekly/2026-12-21");
  await hungarian.page.locator("#weekly-standalone").waitFor();
  const huSection = hungarian.page.locator("#weekly-standalone");
  assert.equal((await huSection.locator("h3").innerText()).replace(/\s+/g, " "), "Önállóan rögzített bevételek 3 bevéve");
  const huText = await huSection.innerText();
  assert.match(huText, /Synthetic magnesium/);
  assert.match(huText, /2026\. dec\. 22\./);
  assert.match(huText, /Bevéve/);
  assert.match(huText, /Étrend-kiegészítő/);
  assert.match(huText, /Verzió 1/);
  assert.match(huText, /Napló megnyitása/);
  assert.match(huText, /3 bevéve/);
  assert.equal(/\{count\}|undefined|null|NaN/.test(huText), false);
  assert.equal((await hungarian.page.locator("#weekly-medications").innerText()).includes("Standalone intakes"), false);
  assert.equal(
    await hungarian.page.locator("#weekly-standalone .regimenRow a").first().getAttribute("href"),
    "#medications/2026-12-22?week=2026-12-21",
  );
  const huEvidence = hungarian.page.locator("#weekly-highlights .highlightItem details.evidence").first();
  await huEvidence.locator("summary").click();
  const huSourceRef = huEvidence.locator(".sourceRefs li").first();
  assert.match(await huSourceRef.innerText(), /Gyógyszerek/);
  assert.equal(await huSourceRef.locator('a[data-scroll="weekly-medications"]').innerText(), "Részletek");
  const overflow = await hungarian.page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert.equal(overflow.scrollWidth <= overflow.innerWidth + 1, true, JSON.stringify(overflow));
});

test("weekly medications render standalone intakes even without any regimens", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const weekly = await withStandalone((report) => {
    const adherence = report.metrics.find((metric) => metric.key === "adherence");
    return {
      ...report,
      medications: {
        ...report.medications,
        expected: 0,
        taken: 0,
        skipped: 0,
        unlogged: 0,
        upcoming: 0,
        adherence: null,
        adherencePercent: null,
        coursesStarted: [],
        coursesCompleted: [],
        regimens: [],
      },
      metrics: report.metrics.map((metric) =>
        metric === adherence
          ? {
              ...metric,
              current: null,
              previous: null,
              change: null,
              relativePercent: null,
              contributingWeeks: 0,
              coverage: 0,
              sampleSize: 0,
              commonRegimens: 0,
              reason: "no_data",
            }
          : metric,
      ),
    };
  });
  const opened = await setup(browser, { weekly });
  t.after(() => opened.context.close());
  const { page } = opened;
  await page.goto(origin + "/#weekly/2026-12-21");
  await page.locator("#weekly-standalone").waitFor();
  const medsText = await page.locator("#weekly-medications").innerText();
  assert.match(medsText, /No regimens recorded\./);
  assert.match(medsText, /Standalone intakes/);
  assert.equal(await page.locator("#weekly-standalone .regimenRow").count(), 3);
  assert.match(await page.locator("#weekly-standalone").innerText(), /Synthetic magnesium/);
  assert.match(await page.locator("#weekly-medications > .weeklyHero").innerText(), /No elapsed scheduled doses/);
  const topStats = page.locator("#weekly-medications > .medStats .medStat");
  assert.deepEqual(await topStats.allInnerTexts(), [
    "Elapsed scheduled doses\n0",
    "Taken\n0",
    "Skipped\n0",
    "No recorded outcome\n0",
  ]);
});

test("older weekly responses and samples without standalone keep the medications section unchanged", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const base = await fixture();
  const { standalone: omitted, ...medicationsWithoutStandalone } = base.medications;
  assert.equal(omitted, undefined);

  const missing = await setup(browser, { weekly: { ...base, medications: medicationsWithoutStandalone } });
  t.after(() => missing.context.close());
  await missing.page.goto(origin + "/#weekly/2026-12-21");
  await missing.page.locator("#weekly-medications").waitFor();
  await missing.page.waitForFunction(() => !document.querySelector("#content").hasAttribute("aria-busy"));
  assert.equal(await missing.page.locator("#weekly-standalone").count(), 0);
  assert.equal((await missing.page.locator("#weekly-medications").innerText()).includes("Standalone intakes"), false);
  assert.equal(await missing.page.locator("#weekly-medications .regimenRow").count() > 0, true);

  const empty = await setup(browser, {
    weekly: { ...base, medications: { ...base.medications, standalone: [] } },
  });
  t.after(() => empty.context.close());
  await empty.page.goto(origin + "/#weekly/2026-12-21");
  await empty.page.locator("#weekly-medications").waitFor();
  await empty.page.waitForFunction(() => !document.querySelector("#content").hasAttribute("aria-busy"));
  assert.equal(await empty.page.locator("#weekly-standalone").count(), 0);
  assert.equal((await empty.page.locator("#weekly-medications").innerText()).includes("Standalone intakes"), false);

  const sample = await setup(browser, { connected: false });
  t.after(() => sample.context.close());
  await sample.page.goto(origin + "/#weekly/2026-12-21");
  await sample.page.locator("#weekly-medications").waitFor();
  await sample.page.waitForFunction(() => document.querySelectorAll("[data-weekly-chart] svg").length === 4);
  assert.equal(await sample.page.locator("#weekly-standalone").count(), 0);
  const sampleText = await sample.page.locator("#weekly-medications").innerText();
  assert.equal(sampleText.includes("Standalone intakes"), false);
  assert.match(sampleText, /Sample daily supplement/);
  assert.match(sampleText, /Per-regimen breakdown/);
});
