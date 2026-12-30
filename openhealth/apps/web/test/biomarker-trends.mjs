import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "../../../cloud/node_modules/playwright-core/index.mjs";

const origin = "https://dashboard.example.test";
const asset = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const launchOptions = process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {};
const fixedNow = new Date("2026-12-27T12:00:00Z");

async function openDashboard(
  browser,
  { language = "en", viewport = { width: 375, height: 760 }, touch = false, delayAssets = null } = {},
) {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport,
    timezoneId: "UTC",
    hasTouch: touch,
  });
  context.setDefaultTimeout(10000);
  const calls = [];
  const writes = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") return route.fulfill({ json: { status: "local" } });
    if (url.pathname === "/api/lab-favorite") {
      writes.push({ body: req.postDataJSON(), headers: req.headers() });
      return route.fulfill({ status: 403, json: { error: "Forbidden" } });
    }
    if (url.pathname === "/api/view") {
      const query = req.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: false } });
      return route.fulfill({ status: 404, json: { error: "InvalidView" } });
    }
    if (!["/", "/app.js", "/labels.js", "/app.css", "/sample.js"].includes(url.pathname)) {
      return route.abort();
    }
    if (url.pathname === "/sample.js" && delayAssets) await delayAssets.promise;
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    return route.fulfill({ path: asset(file) });
  });
  const page = await context.newPage();
  await page.clock.install({ time: fixedNow });
  return { context, page, calls, writes };
}

const rowKeys = async (locator) =>
  locator.locator("tr.biomarker-row").evaluateAll((rows) => rows.map((row) => row.dataset.biomarker));
const allTrendKeys = (page) =>
  page.locator("#trendsOverview tr.biomarker-row").evaluateAll((rows) => rows.map((row) => row.dataset.biomarker));
const waitRows = (page, count) =>
  page.waitForFunction(
    (expected) => document.querySelectorAll("#trendsOverview tr.biomarker-row").length === expected,
    count,
  );

test("preview trends overview supports favorites, search aliases, filters, sorting and state restoration", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const { context, page, writes } = await openDashboard(browser, { language: "en" });
  t.after(() => context.close());
  await page.goto(origin + "/#labs/trends");
  await page.locator("#trendsOverview").waitFor();
  await page.locator("#trendAll tr.biomarker-row").first().waitFor();

  assert.equal(await page.locator(".labTabs").isVisible(), true);
  assert.equal(await page.locator('.labTabs a[data-lab-view="trends"]').getAttribute("aria-current"), "page");
  assert.equal(await page.locator('.labTabs a[data-lab-view="reports"]').getAttribute("href"), "#labs");
  assert.equal((await allTrendKeys(page)).length, 15);
  assert.equal(await rowKeys(page.locator("#trendAll")).then((keys) => keys.length), 13);
  assert.deepEqual(await rowKeys(page.locator("#trendFavorites")), ["hemoglobin", "ldl_cholesterol"]);

  const hemoRow = page.locator('#trendFavorites tr.biomarker-row[data-biomarker="hemoglobin"]');
  const hemoText = await hemoRow.innerText();
  assert.match(hemoText, /Hemoglobin/);
  assert.match(hemoText, /14\.2/);
  assert.match(hemoText, /g\/dL/);
  assert.match(hemoText, /Dec 25, 2026/);
  assert.match(hemoText, /12/);
  assert.equal(await hemoRow.locator("svg.sparkline").count(), 1);
  assert.equal(await hemoRow.locator("button.favorite-toggle").getAttribute("aria-pressed"), "true");
  assert.equal(await hemoRow.locator("a.biomarker-link").getAttribute("href"), "#labs/trends/hemoglobin");
  const ldlText = await page.locator('#trendFavorites tr.biomarker-row[data-biomarker="ldl_cholesterol"]').innerText();
  assert.match(ldlText, /132/);
  assert.match(ldlText, /high/i);
  const crpRow = page.locator('#trendAll tr.biomarker-row[data-biomarker="crp"]');
  assert.match(await crpRow.locator("td.col-change").innerText(), /-0\.40/);
  assert.match(await crpRow.locator("td.col-change").innerText(), /-26\.67%/);

  await page.locator("#trendSearch").fill("Hgb");
  await page.waitForFunction(() => document.querySelectorAll("#trendsOverview tr.biomarker-row").length === 1);
  assert.deepEqual(await allTrendKeys(page), ["hemoglobin"]);
  assert.equal(await page.locator("#trendAll .empty").count(), 1);
  await page.locator("#trendSearch").fill("LDL-C");
  await page.waitForFunction(() => document.querySelectorAll("#trendsOverview tr.biomarker-row").length === 1);
  assert.deepEqual(await allTrendKeys(page), ["ldl_cholesterol"]);
  await page.locator("#trendSearch").fill("not-a-biomarker");
  await page.waitForFunction(() => document.querySelectorAll("#trendsOverview tr.biomarker-row").length === 0);
  assert.equal(await page.getByText("No matching biomarkers.").count(), 2);
  await page.locator("#trendSearch").fill("");
  await waitRows(page, 15);

  await page.locator("#trendFlag").selectOption("high");
  await waitRows(page, 2);
  assert.deepEqual((await allTrendKeys(page)).sort(), ["hba1c", "ldl_cholesterol"]);
  await page.locator("#trendFlag").selectOption("low");
  await waitRows(page, 1);
  assert.deepEqual(await allTrendKeys(page), ["tsh"]);
  await page.locator("#trendFlag").selectOption("all");
  await waitRows(page, 15);

  await page.locator("#trendMulti").check();
  await waitRows(page, 14);
  assert.equal(await page.locator('#trendsOverview tr.biomarker-row[data-biomarker="vitamin_d"]').count(), 0);
  await page.locator("#trendMulti").uncheck();
  await waitRows(page, 15);

  await page.locator("#trendSort").selectOption("change");
  await page.waitForFunction(() => document.querySelector("#trendAll tr.biomarker-row")?.dataset.biomarker === "ferritin");
  await page.locator("#trendSort").selectOption("name");
  const sortedNames = await page.locator("#trendAll tr.biomarker-row").evaluateAll((rows) =>
    rows.map((row) => row.querySelector("a.biomarker-link b")?.textContent.trim().toLowerCase()),
  );
  assert.deepEqual(sortedNames, [...sortedNames].sort((a, b) => a.localeCompare(b)));
  await page.locator("#trendSort").selectOption("latest");

  await page.locator('#trendAll button.favorite-toggle[data-biomarker="glucose"]').click();
  await page.waitForFunction(
    () => document.querySelector('#trendFavorites tr.biomarker-row[data-biomarker="glucose"]'),
  );
  assert.deepEqual((await rowKeys(page.locator("#trendFavorites"))).sort(), ["glucose", "hemoglobin", "ldl_cholesterol"]);
  assert.equal(
    await page.locator('#trendFavorites button.favorite-toggle[data-biomarker="glucose"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(writes.length, 0);
  await page.locator('#trendFavorites button.favorite-toggle[data-biomarker="glucose"]').click();
  await page.waitForFunction(
    () => !document.querySelector('#trendFavorites tr.biomarker-row[data-biomarker="glucose"]'),
  );
  assert.equal(
    await page.locator('#trendAll button.favorite-toggle[data-biomarker="glucose"]').getAttribute("aria-pressed"),
    "false",
  );

  await page.locator("#trendSearch").fill("hemo");
  await page.locator("#trendSort").selectOption("name");
  await page.locator('#trendFavorites a.biomarker-link[data-biomarker="hemoglobin"]').click();
  await page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  await page.locator('a.back[data-back="trends"]').click();
  await page.locator("#trendsOverview").waitFor();
  assert.equal(await page.locator("#trendSearch").inputValue(), "hemo");
  assert.equal(await page.locator("#trendSort").inputValue(), "name");
  assert.deepEqual(await allTrendKeys(page), ["hemoglobin"]);
  await page.locator("#trendSearch").fill("");
  await waitRows(page, 15);

  assert.equal(await page.locator('nav[aria-label="Health sections"]').isVisible(), false);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
});

test("preview detail chart ranges, pointer/keyboard inspection, table, history and report links", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const { context, page } = await openDashboard(browser, { language: "en", touch: true });
  t.after(() => context.close());
  await page.goto(origin + "/#labs/trends/hemoglobin");
  await page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();

  const stat = (name) => page.locator(`#trendDetail [data-stat="${name}"]`);
  assert.match(await stat("latest").innerText(), /14\.2/);
  assert.match(await stat("latest").innerText(), /g\/dL/);
  assert.match(await stat("previous").innerText(), /14\.0/);
  assert.match(await stat("change").innerText(), /\+0\.20/);
  assert.match(await stat("percent").innerText(), /\+1\.43%/);
  assert.match(await stat("min").innerText(), /13\.6/);
  assert.match(await stat("max").innerText(), /14\.2/);
  assert.match(await stat("count").innerText(), /12/);
  assert.equal(await page.locator('a.back[data-back="trends"]').getAttribute("href"), "#labs/trends");

  const chart = page.locator("svg.trend-chart[data-trend-chart]");
  await chart.waitFor();
  assert.equal(await chart.getAttribute("role"), "img");
  assert.equal(await chart.getAttribute("tabindex"), "0");
  assert.match(await chart.getAttribute("aria-label"), /Hemoglobin/);
  await page.locator('.rangeControls button[data-range="all"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".chart-point").length === 12);
  assert.equal(await page.locator(".chart-band").count() > 0, true);
  const pointXs = await page.locator(".chart-point").evaluateAll((nodes) =>
    nodes.map((node) => {
      const cx = node.getAttribute("cx");
      if (cx != null) return Number(cx);
      const box = node.getBoundingClientRect();
      return box.x + box.width / 2;
    }),
  );
  assert.deepEqual(pointXs, [...pointXs].sort((a, b) => a - b));
  const gapPrev = pointXs[10] - pointXs[9];
  const gapLast = pointXs[11] - pointXs[10];
  const ratio = gapPrev / gapLast;
  assert.ok(ratio > 1.8 && ratio < 2.4, `expected proportional date spacing, got ratio ${ratio}`);

  for (const [range, expected] of [["6m", 4], ["1y", 6], ["3y", 10], ["all", 12]]) {
    await page.locator(`.rangeControls button[data-range="${range}"]`).click();
    assert.equal(await page.locator(`.rangeControls button[data-range="${range}"]`).getAttribute("aria-pressed"), "true");
    await page.waitForFunction((count) => document.querySelectorAll(".chart-point").length === count, expected);
  }

  await page.locator('.rangeControls button[data-range="custom"]').click();
  await page.locator("#customFrom").fill("2026-12-20");
  await page.locator("#customTo").fill("2026-01-01");
  await page.locator("button[data-apply-custom]").click();
  await page.locator("[data-range-error]").waitFor();
  assert.match(await page.locator("[data-range-error]").innerText(), /Enter a valid date range\./);
  await page.locator("#customFrom").fill("2026-01-01");
  await page.locator("#customTo").fill("2026-12-31");
  await page.locator("button[data-apply-custom]").click();
  await page.waitForFunction(() => document.querySelectorAll(".chart-point").length === 6);

  await page.locator('.rangeControls button[data-range="all"]').click();
  await page.waitForFunction(() => document.querySelectorAll(".chart-point").length === 12);
  await chart.focus();
  await page.locator(".chart-point.active").waitFor();
  const firstActive = await page.locator(".chart-point.active").getAttribute("data-point-index");
  assert.equal(firstActive, "11");
  assert.match(await page.locator("[data-chart-live]").innerText(), /Sample Central Laboratory/);
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(
    (previous) => document.querySelector(".chart-point.active")?.dataset.pointIndex !== previous,
    firstActive,
  );
  assert.equal(await page.locator(".chart-point.active").getAttribute("data-point-index"), "10");
  const tooltip = page.locator("[data-chart-tooltip]");
  assert.equal(await tooltip.isVisible(), true);
  for (const selector of [".tooltip-value", ".tooltip-date", ".tooltip-lab", ".tooltip-range", ".tooltip-flag"]) {
    assert.equal(await tooltip.locator(selector).isVisible(), true, selector);
  }
  assert.match(await tooltip.locator(".tooltip-date").innerText(), /202[23456]/);

  const tapPoint = page.locator('.chart-point[data-point-index="8"]');
  await tapPoint.tap();
  await page.waitForFunction(() => document.querySelector(".chart-point.active")?.dataset.pointIndex === "8");
  assert.match(await tooltip.locator(".tooltip-lab").innerText(), /Sample/);

  await page.locator("details.chartDetails summary").click();
  const tableRows = page.locator("details.chartDetails table tr").count();
  assert.ok((await tableRows) >= 13, "chart table includes header plus all points");

  const history = page.locator("#trendHistory");
  assert.equal(await history.locator("tr.history-row").count(), 12);
  assert.equal(await history.locator("tr.history-row").first().getAttribute("data-report-id"), "sample-report-1");
  await page.locator("#historyOrder").selectOption("asc");
  await page.waitForFunction(
    () => document.querySelector("#trendHistory tr.history-row")?.dataset.reportId === "sample-report-14",
  );
  assert.equal(
    await history.locator('tr.history-row[data-report-id="sample-report-1"] a.report-link').getAttribute("href"),
    "#labs/sample-report-1",
  );
  await history.locator('tr.history-row[data-report-id="sample-report-1"] a.report-link').click();
  await page.getByRole("heading", { name: "Sample Central Laboratory", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs/sample-report-1");
  const reportText = await page.locator("#content").innerText();
  assert.match(reportText, /Hemoglobin/);
  assert.match(reportText, /14\.2/);
  assert.match(reportText, /Glucose/);

  const reportTrend = page.locator('#results a.obsTrendLink[data-biomarker="hemoglobin"]');
  assert.equal(await reportTrend.count(), 1);
  await reportTrend.click();
  await page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  assert.match(new URL(page.url()).hash, /^#labs\/trends\/hemoglobin\?from=sample-report-1$/);
  assert.equal(await page.locator('a.back[data-back="report"]').getAttribute("href"), "#labs/sample-report-1");
  await page.locator('a.back[data-back="report"]').click();
  await page.getByRole("heading", { name: "Sample Central Laboratory", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs/sample-report-1");

  const desktop = await openDashboard(browser, { language: "en", viewport: { width: 1280, height: 900 } });
  t.after(() => desktop.context.close());
  await desktop.page.goto(origin + "/#labs/trends/hemoglobin");
  await desktop.page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  assert.equal(await desktop.page.locator('nav[aria-label="Health sections"]').isVisible(), true);
  await desktop.page.locator(".chart-point").nth(3).hover();
  await desktop.page.locator(".chart-point.active").waitFor();
  assert.equal(await desktop.page.locator("[data-chart-tooltip]").isVisible(), true);

  await page.goto(origin + "/#labs/trends/hemoglobin");
  await page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  await page.locator('.rangeControls button[data-range="1y"]').click();
  await page.locator("#historyOrder").selectOption("asc");
  await page.locator('a.back[data-back="trends"]').click();
  await page.locator("#trendsOverview").waitFor();
  await page.locator('#trendFavorites a.biomarker-link[data-biomarker="hemoglobin"]').click();
  await page.locator('#trendDetail[data-biomarker="hemoglobin"]').waitFor();
  assert.equal(await page.locator('.rangeControls button[data-range="1y"]').getAttribute("aria-pressed"), "true");
  await page.waitForFunction(() => document.querySelectorAll(".chart-point").length === 6);
  assert.equal(await page.locator("#historyOrder").inputValue(), "asc");
});

test("preview detail handles incompatible units, censored results, percentages, qualitative and single measurements", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const { context, page } = await openDashboard(browser, { language: "en" });
  t.after(() => context.close());

  await page.goto(origin + "/#labs/trends/glucose");
  await page.locator('#trendDetail[data-biomarker="glucose"]').waitFor();
  await page.locator('.trend-note[data-note="incompatible"]').waitFor();
  assert.match(await page.locator('.trend-note[data-note="incompatible"]').innerText(), /could not be compared/);
  assert.equal(await page.locator(".chart-point").count(), 8);
  assert.equal(await page.locator("#trendHistory tr.history-row").count(), 9);
  assert.match(await page.locator("#trendHistory").innerText(), /4\.9/);
  assert.match(await page.locator("#trendHistory").innerText(), /mmol\/L/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /88/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /mg\/dL/);
  assert.match(await page.locator('#trendDetail [data-stat="previous"]').innerText(), /90/);
  assert.match(await page.locator('#trendDetail [data-stat="change"]').innerText(), /-2\.00/);
  assert.match(await page.locator('#trendDetail [data-stat="percent"]').innerText(), /-2\.22%/);
  assert.match(await page.locator('#trendDetail [data-stat="min"]').innerText(), /88/);
  assert.match(await page.locator('#trendDetail [data-stat="max"]').innerText(), /95/);
  assert.match(await page.locator('#trendDetail [data-stat="count"]').innerText(), /9/);

  await page.goto(origin + "/#labs/trends/tsh");
  await page.locator('#trendDetail[data-biomarker="tsh"]').waitFor();
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /<0\.01/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /mIU\/L/);
  assert.match(await page.locator('#trendDetail [data-stat="previous"]').innerText(), /1\.7/);
  assert.match(await page.locator('#trendDetail [data-stat="change"]').innerText(), /Not available/);
  assert.match(await page.locator('#trendDetail [data-stat="percent"]').innerText(), /Not available/);
  await page.locator('.trend-note[data-note="censored"]').waitFor();
  assert.equal(await page.locator(".chart-point").count(), 3);
  assert.equal(await page.locator("#trendHistory tr.history-row").count(), 4);
  assert.match(await page.locator("#trendHistory").innerText(), /<0\.01/);

  await page.goto(origin + "/#labs/trends/hba1c");
  await page.locator('#trendDetail[data-biomarker="hba1c"]').waitFor();
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /5\.9/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /%/);
  assert.match(await page.locator('#trendDetail [data-stat="change"]').innerText(), /\+0\.20/);
  assert.match(await page.locator('#trendDetail [data-stat="percent"]').innerText(), /\+0\.20 pp/);

  await page.goto(origin + "/#labs/trends/urine_protein");
  await page.locator('#trendDetail[data-biomarker="urine_protein"]').waitFor();
  await page.locator('.trend-note[data-note="qualitative"]').waitFor();
  assert.equal(await page.locator("svg.trend-chart").count(), 0);
  assert.equal(await page.locator("#trendHistory tr.history-row").count(), 4);
  const urineText = await page.locator("#trendHistory").innerText();
  assert.match(urineText, /Negative/);
  assert.match(urineText, /Trace/);
  assert.match(urineText, /Positive/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /Negative/);

  await page.goto(origin + "/#labs/trends/vitamin_d");
  await page.locator('#trendDetail[data-biomarker="vitamin_d"]').waitFor();
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /28/);
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /ng\/mL/);
  assert.match(await page.locator('#trendDetail [data-stat="min"]').innerText(), /28/);
  assert.match(await page.locator('#trendDetail [data-stat="max"]').innerText(), /28/);
  assert.match(await page.locator('#trendDetail [data-stat="count"]').innerText(), /1/);
  assert.equal(await page.locator("#trendHistory tr.history-row").count(), 1);
  assert.match(await page.locator('#trendDetail [data-stat="previous"]').innerText(), /No previous comparable measurement/);
  await page.locator('.rangeControls button[data-range="custom"]').click();
  await page.locator("#customFrom").fill("2030-01-01");
  await page.locator("#customTo").fill("2030-12-31");
  await page.locator("button[data-apply-custom]").click();
  await page.locator(".chart-empty").waitFor();
  assert.match(await page.locator(".chart-empty").innerText(), /No measurements in this range/);

  await page.goto(origin + "/#labs/trends/ferritin");
  await page.locator('#trendDetail[data-biomarker="ferritin"]').waitFor();
  assert.match(await page.locator('#trendDetail [data-stat="latest"]').innerText(), /86/);
  assert.equal(await page.locator("#trendHistory tr.history-row").count(), 5);
  await page.locator('#trendHistory tr.history-row[data-report-id="sample-report-2"] a.report-link').click();
  await page.getByRole("heading", { name: "Sample Riverside Laboratory", exact: true }).waitFor();
  assert.match(await page.locator("#results").innerText(), /Sample correction: result updated/);
  assert.match(await page.locator("#results").innerText(), /86/);

  await page.goto(origin + "/#labs");
  await page.getByRole("heading", { name: "Lab results", exact: true }).waitFor();
  await page.locator("#content button[data-report]").first().waitFor();
  const reportText = await page.locator("#content").innerText();
  assert.match(reportText, /Sample Central Laboratory/);
  assert.doesNotMatch(reportText, /retracted/i);
  assert.equal(await page.locator('a[href="#labs/sample-report-retracted"]').count(), 0);
});

test("preview trends EN/HU and desktop/mobile layouts", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  const desktop = await openDashboard(browser, { language: "en", viewport: { width: 1280, height: 900 } });
  t.after(() => desktop.context.close());
  await desktop.page.goto(origin + "/#labs/trends");
  await desktop.page.locator("#trendsOverview").waitFor();
  await desktop.page.locator("#trendAll tr.biomarker-row").first().waitFor();
  assert.equal(await desktop.page.locator('nav[aria-label="Health sections"]').isVisible(), true);
  assert.equal(
    await desktop.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  const desktopRowDisplay = await desktop.page
    .locator("#trendAll tr.biomarker-row")
    .first()
    .evaluate((row) => getComputedStyle(row).display);
  assert.equal(desktopRowDisplay, "table-row");

  const hu = await openDashboard(browser, { language: "hu" });
  t.after(() => hu.context.close());
  await hu.page.goto(origin + "/#labs/trends");
  await hu.page.locator("#trendsOverview").waitFor();
  await hu.page.getByText("Kedvencek").first().waitFor();
  await hu.page.getByText("Minden biomarker").first().waitFor();
  assert.equal(
    await hu.page.locator("#trendSearch").getAttribute("placeholder"),
    "Keresés név, kulcs vagy alias alapján",
  );
  assert.equal(
    (await hu.page.locator('.labTabs a[data-lab-view="trends"]').innerText()).trim(),
    "Trendek",
  );
  assert.equal(await hu.page.locator("#trendsOverview tr.biomarker-row").count(), 15);
  const huText = await hu.page.locator("#trendsOverview").innerText();
  assert.match(huText, /Kedvencek/);
  assert.match(huText, /Minden biomarker/);
  assert.doesNotMatch(huText, /Favorites|All biomarkers|Search by name/);
  assert.equal(
    await hu.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );

  await hu.page.locator('.labTabs a[data-lab-view="reports"]').click();
  await hu.page.locator("h1").filter({ hasText: "Laborleletek" }).waitFor();
  assert.equal(new URL(hu.page.url()).hash, "#labs");

  await hu.page.goto(origin + "/#labs/trends/tsh");
  await hu.page.locator('#trendDetail[data-biomarker="tsh"]').waitFor();
  const huDetail = await hu.page.locator("#trendDetail").innerText();
  assert.match(huDetail, /Legutóbbi eredmény/);
  assert.match(huDetail, /Előző összehasonlítható eredmény/);
  assert.match(huDetail, /Nem érhető el/);
  assert.match(await hu.page.locator(".rangeControls").innerText(), /6 hónap/);
  assert.equal(
    await hu.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
});

test("sample lab fixture covers multi-year history, mixed comparability, corrections and retraction", async () => {
  const source = await readFile(asset("sample.js"), "utf8");
  const mod = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
  const pad2 = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const shift = (days) => {
    const d = new Date("2026-12-27T12:00:00");
    d.setDate(d.getDate() + days);
    return fmt(d);
  };
  const t = (key) => key;
  const fixture = mod.sampleLabFixture("2026-12-27", shift, t);
  assert.equal(fixture.reports.length, 14);
  assert.equal(fixture.biomarkers.items.length, 15);
  assert.deepEqual(
    Object.keys(fixture.biomarkerTrends).sort(),
    fixture.biomarkers.items.map((summary) => summary.biomarker).sort(),
  );
  assert.ok(new Set(fixture.reports.map((report) => report.collectedAt.slice(0, 4))).size >= 4);
  assert.ok(new Set(fixture.reports.map((report) => report.laboratory)).size >= 3);
  assert.ok(fixture.reports.some((report) => report.revision === 2));
  assert.ok(
    fixture.reports.some((report) =>
      report.observations.some((observation) => /Sample correction/.test(observation.notes || "")),
    ),
  );
  assert.equal(fixture.retractedReports.length, 1);
  assert.equal(fixture.retractedReports[0].retracted, true);
  assert.equal(
    fixture.reports.some((report) => report.reportId === fixture.retractedReports[0].reportId),
    false,
  );
  const hemoRanges = fixture.biomarkerTrends.hemoglobin.items.map((measurement) =>
    JSON.stringify(measurement.observation.referenceRanges),
  );
  assert.ok(new Set(hemoRanges).size > 1);
  for (const summary of fixture.biomarkers.items) {
    assert.equal(typeof summary.latest.reportId, "string");
    assert.notEqual(summary.latest.reportId, "");
    assert.equal(typeof summary.latest.collectedAt, "string");
    assert.equal(typeof summary.latest.laboratory, "string");
    assert.ok(summary.latest.observation, `${summary.biomarker}: latest must be a Measurement`);
    if (summary.previous) {
      assert.ok(summary.previous.observation, `${summary.biomarker}: previous must be a Measurement`);
    }
    for (const extra of ["name", "unit", "latestUnit", "latestDate", "latestFlag", "comparable"]) {
      assert.equal(Object.hasOwn(summary, extra), false, `${summary.biomarker}: unexpected extra ${extra}`);
    }
  }
  const glucose = fixture.biomarkerTrends.glucose;
  assert.equal(new Set(glucose.items.map((m) => m.observation.value.unit)).size, 2);
  assert.ok(glucose.items.some((m) => m.observation.value.unit === "mmol/L"));
  assert.equal(glucose.summary.latest.observation.source.value, "88");
  assert.equal(glucose.summary.previous.observation.source.value, "90");
  assert.equal(glucose.summary.count, 9);
  assert.equal(glucose.summary.sparkline.length, 8);
  assert.equal(glucose.summary.minimum, "88");
  assert.equal(glucose.summary.maximum, "95");
  const tsh = fixture.biomarkerTrends.tsh;
  assert.equal(tsh.summary.latest.observation.source.value, "<0.01");
  assert.equal(tsh.summary.latest.observation.value.comparator, "<");
  assert.equal(tsh.summary.previous.observation.source.value, "1.7");
  assert.equal(tsh.summary.change, undefined);
  assert.equal(tsh.summary.percentChange, undefined);
  assert.equal(tsh.summary.sparkline.length, 3);
  assert.equal(tsh.items[0].observation.value.comparator, "<");
  const hba1c = fixture.biomarkerTrends.hba1c;
  assert.equal(hba1c.summary.latest.observation.value.unit, "%");
  assert.equal(hba1c.summary.percentChange, undefined);
  assert.equal(hba1c.summary.change, "0.20");
  const urine = fixture.biomarkerTrends.urine_protein;
  assert.equal(urine.summary.sparkline.length, 0);
  assert.equal(urine.summary.count, 4);
  assert.ok(urine.items.every((m) => m.observation.value.type === "coded"));
  const vitaminD = fixture.biomarkerTrends.vitamin_d;
  assert.equal(vitaminD.summary.count, 1);
  assert.equal(vitaminD.items.length, 1);
  assert.equal(vitaminD.items[0].observation.referenceRanges, undefined);
  assert.equal(vitaminD.summary.previous, undefined);
  const sameDayCrp = fixture.biomarkerTrends.crp.items.filter(
    (m) => m.collectedAt.slice(0, 10) === "2026-08-29",
  );
  assert.equal(sameDayCrp.length, 2);
  assert.equal(fixture.biomarkerTrends.crp.summary.latest.observation.source.value, "1.1");
  for (const trend of Object.values(fixture.biomarkerTrends)) {
    const times = trend.items.map((m) => Date.parse(m.collectedAt));
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
    assert.equal(trend.nextCursor, null);
  }
  assert.deepEqual(fixture.favoriteBiomarkers, ["hemoglobin", "ldl_cholesterol"]);
  const full = mod.sample("2026-12-27", shift, t);
  assert.equal(full.biomarkers.items.length, 15);
  assert.equal(Object.hasOwn(full, "labBiomarkers"), false);
  assert.equal(Object.hasOwn(full, "labTrends"), false);
  assert.equal(full.biomarkerTrends.crp.items.length, 8);
  assert.equal(full.biomarkerTrends.crp.summary.latest.observation.source.value, "1.1");
  assert.ok(Array.isArray(full.favoriteBiomarkers));
  assert.equal(mod.sampleBiomarkers("2026-12-27", shift, t).items.length, 15);
  assert.equal(
    mod.sampleBiomarkerTrend("hemoglobin", "2026-12-27", shift, t).summary.latest.observation.source.value,
    "14.2",
  );
  assert.equal(mod.sampleBiomarkerTrend("missing", "2026-12-27", shift, t), null);
});
