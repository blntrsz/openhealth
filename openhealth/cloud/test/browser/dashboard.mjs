import assert from "node:assert/strict";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "playwright-core";

test("dashboard skeletons, query reuse, invalidation and cross-tab logout", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 375, height: 760 } });
  context.setDefaultTimeout(7500);
  const calls = [];
  const count = (view) => calls.filter((query) => query.view === view).length;
  const account = Promise.withResolvers();
  const meals = Promise.withResolvers();
  let active = true;
  let status = 200;
  const origin = "https://dashboard.example.test";
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language: "en" } });
    if (url.pathname === "/api/account") {
      await account.promise;
      return route.fulfill({
        json: { auth: "openhealth", status: active ? "active" : "signed_out", email: "test@example.test" },
      });
    }
    if (url.pathname === "/auth/logout") {
      active = false;
      return route.fulfill({ status: 204 });
    }
    if (url.pathname === "/api/view") {
      const query = req.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: true } });
      if (query.view === "summary") return route.fulfill({ json: { total: null } });
      if (query.view === "meals") {
        await meals.promise;
        if (status !== 200) return route.fulfill({ status, json: { error: "Unavailable" } });
      }
      return route.fulfill({ json: { items: [], nextCursor: null } });
    }
    if (!["/", "/app.js", "/labels.js", "/app.css"].includes(url.pathname)) return route.abort();
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
  });

  const page = await context.newPage();
  await page.clock.install();
  const openTab = (hash) => page.evaluate((hash) => { location.hash = hash; }, hash);
  const ready = () => page.getByText("No meals on this day.").waitFor();
  const labs = async () => {
    await openTab("#labs");
    await page.getByText("No lab reports yet.").waitFor();
  };
  await page.goto(origin + "/#meals");
  await page.locator("#auth .skeleton").waitFor();
  account.resolve();
  await page.locator("#content .skeleton").first().waitFor();
  assert.equal(await page.locator(".sk").first().evaluate((el) => getComputedStyle(el).animationName), "none");
  await labs();
  await openTab("#meals");
  await page.locator("#content .skeleton").first().waitFor();
  meals.resolve();
  await ready();
  await labs();
  await openTab("#meals");
  await ready();
  assert.deepEqual(calls.map((q) => q.view).sort(), ["labs", "meals", "settings", "summary"]);

  await page.click("#prev");
  await page.waitForSelector("#next:enabled");
  await page.waitForSelector("#content:not([aria-busy])");
  const days = calls.filter((query) => query.view === "meals").map((query) => query.start);
  assert.equal(new Set(days).size, 2);
  await page.click("#next");
  await ready();
  assert.equal(count("meals"), 2);
  await page.clock.fastForward(60_000);
  await labs();
  status = 500;
  await openTab("#meals");
  await page.waitForSelector("[data-retry]");
  status = 200;
  await page.click("[data-retry]");
  await ready();
  assert.equal(count("meals"), 4);
  await page.click("#refresh");
  await page.waitForFunction(() => !document.querySelector("#content").hasAttribute("aria-busy"));
  assert.equal(count("meals"), 5);

  const other = await context.newPage();
  await other.goto(origin + "/#labs");
  await other.getByText("No lab reports yet.").waitFor();
  await other.click("#profile");
  await other.click('[data-auth="logout"]');
  for (const tab of [other, page]) {
    await tab.waitForSelector("#auth-email");
    assert.equal(await tab.locator("#content").innerHTML(), "");
  }
});

test("dashboard medications tab renders read-only synthetic sections and reports", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 760 },
    timezoneId: "UTC",
  });
  context.setDefaultTimeout(7500);
  const calls = [];
  const origin = "https://dashboard.example.test";
  const regimen = {
    id: "1",
    revision: 1,
    name: "Synthetic Med A",
    category: "medicine",
    strength: "10 mg",
    source: "prescribed",
    dose: { amount: "1.5", unit: "tablet" },
    schedule: { type: "daily", times: ["08:00", "20:00"] },
    startsOn: "2026-12-01",
    endsOn: "2026-12-31",
    timeZone: "Europe/Berlin",
    status: "active",
    progress: {
      totalExpected: 62,
      elapsedExpected: 54,
      taken: 40,
      skipped: 2,
      unlogged: 12,
      remaining: 8,
      recordedAdherencePercent: "74.07",
    },
  };
  const occurrence = {
    occurrenceId: "1:2026-12-27:08:00",
    regimenId: "1",
    regimenRevision: 1,
    name: "Synthetic Med A",
    category: "medicine",
    strength: "10 mg",
    source: "prescribed",
    dose: { amount: "1.5", unit: "tablet" },
    localDate: "2026-12-27",
    localTime: "08:00",
    timeZone: "Europe/Berlin",
    scheduledAt: "2026-12-27T08:00:00+01:00",
    state: "taken",
    recordId: "10",
    recordRevision: 1,
    occurredAt: "2026-12-27T08:05:00+01:00",
    actualDose: { amount: "1.5", unit: "tablet" },
  };
  const adherence = {
    from: "2026-11-28",
    to: "2026-12-27",
    expected: 54,
    taken: 40,
    skipped: 2,
    unlogged: 12,
    recordedAdherencePercent: "74.07",
    currentStreak: 5,
    longestStreak: 9,
    lastIntake: {
      recordId: "10",
      name: "Synthetic Med A",
      dose: { amount: "1.5", unit: "tablet" },
      occurredAt: "2026-12-27T08:05:00+01:00",
      occurrenceId: "1:2026-12-27:08:00",
      regimenId: "1",
    },
    courses: [{
      regimenId: "1",
      name: "Synthetic Med A",
      startsOn: "2026-12-01",
      endsOn: "2026-12-31",
      totalExpected: 62,
      elapsedExpected: 54,
      taken: 40,
      skipped: 2,
      unlogged: 12,
      remaining: 8,
      recordedAdherencePercent: "74.07",
    }],
  };
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language: "en" } });
    if (url.pathname === "/api/account") {
      return route.fulfill({
        json: { auth: "openhealth", status: "active", email: "med-test@example.test" },
      });
    }
    if (url.pathname === "/api/view") {
      const query = req.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: true } });
      if (query.view === "medications") return route.fulfill({ json: { items: [regimen] } });
      if (query.view === "medicationSchedule") return route.fulfill({ json: { items: [occurrence] } });
      if (query.view === "medicationHistory") {
        return route.fulfill({
          json: {
            items: [
              { id: "10", revision: 1, state: "taken", localDate: "2026-12-27", retracted: false },
              { id: "11", revision: 1, state: "skipped", localDate: "2026-12-26", retracted: false },
            ],
            nextCursor: null,
          },
        });
      }
      if (query.view === "medicationAdherence") return route.fulfill({ json: adherence });
      return route.fulfill({ status: 404, json: { error: "InvalidView" } });
    }
    if (!["/", "/app.js", "/labels.js", "/app.css"].includes(url.pathname)) return route.abort();
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
  });

  const page = await context.newPage();
  await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await page.goto(origin + "/#medications");
  await page.getByRole("heading", { name: "Today checklist", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Active regimens", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Course progress", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Adherence & streaks", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Intake calendar", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const content = document.querySelector("#content");
    return content && !content.hasAttribute("aria-busy");
  });

  const content = page.locator("#content");
  const text = await content.innerText();
  assert.match(text, /Today checklist/);
  assert.match(text, /Active regimens/);
  assert.match(text, /Course progress/);
  assert.match(text, /Adherence & streaks/);
  assert.match(text, /Intake calendar/);
  assert.match(text, /Synthetic Med A/);
  assert.match(text, /1\.5 tablet/);
  assert.match(text, /Taken/);
  assert.match(text, /40 of 62 doses taken/);
  assert.match(text, /74\.07/);
  assert.match(text, /Current streak\s*5\s*days/);
  assert.match(text, /Longest streak\s*9\s*days/);
  assert.match(text, /Last intake/);
  assert.equal(
    await content.locator('[role="progressbar"][aria-label="Synthetic Med A course progress"]').getAttribute("aria-valuenow"),
    "40",
  );
  const selectedCell = content.locator('td[aria-current="date"]');
  assert.equal(await selectedCell.getAttribute("aria-label"), "Dec 27, 2026: 1 taken, 0 skipped");
  assert.equal(
    await content.locator('td[aria-label="Dec 26, 2026: 0 taken, 1 skipped"]').count(),
    1,
  );
  assert.equal(await content.locator("button").count(), 0);
  assert.equal(await content.locator("input, textarea, select, form").count(), 0);

  assert.deepEqual(calls.map((query) => query.view).sort(), [
    "medicationAdherence",
    "medicationHistory",
    "medicationSchedule",
    "medications",
    "settings",
  ]);
  assert.deepEqual(calls.find((query) => query.view === "medicationSchedule"), {
    view: "medicationSchedule",
    start: "2026-12-27",
    end: "2026-12-27",
  });
  assert.deepEqual(calls.find((query) => query.view === "medicationHistory"), {
    view: "medicationHistory",
    start: "2026-12-01",
    end: "2026-12-31",
  });
  assert.deepEqual(calls.find((query) => query.view === "medicationAdherence"), {
    view: "medicationAdherence",
    start: "2026-11-28",
    end: "2026-12-27",
  });
});

test("language onboarding gates records, survives reload and can be changed from the profile", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 760 } });
  page.setDefaultTimeout(5000);
  let language = "";
  let reads = 0;
  let fail = true;
  await page.route("https://dashboard.example.test/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/account") return route.fulfill({ json: { status: "local" } });
    if (path === "/api/language") {
      if (req.method() === "POST") {
        assert.equal(req.headers()["x-openhealth"], "write");
        if (fail) return route.fulfill({ status: 503 });
        language = req.postDataJSON().language;
      }
      return route.fulfill({ json: { language } });
    }
    if (path === "/api/view") {
      reads++;
      return route.fulfill({ json: { connected: false } });
    }
    const asset = path === "/" ? "/index.html" : path;
    return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${asset}`, import.meta.url)) });
  });
  await page.goto("https://dashboard.example.test/");
  await page.locator(".languageChoices").waitFor();
  assert.deepEqual(await page.locator(".languageChoices button").allTextContents(), ["English", "Magyar"]);
  await page.getByText("Magyar").click();
  await page.getByRole("alert").waitFor();
  assert.equal(reads, 0);
  fail = false;
  await page.getByText("Magyar").click();
  await page.getByRole("heading", { name: "Testsúly", exact: true }).waitFor();
  assert.equal(await page.locator(".value strong").innerText(), "72,4");
  assert.equal(language, "hu");
  await page.reload();
  await page.getByText("Étkezési napló").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "hu");
  await page.getByRole("button", { name: "Előző nap" }).click();
  await page.locator("[data-meal]").first().click();
  await page.getByText("Tápanyagok").waitFor();
  await page.getByRole("button", { name: "Bezárás" }).click();
  const openTab = (hash) => page.evaluate((hash) => { location.hash = hash; }, hash);
  await openTab("#medications");
  await page.getByRole("heading", { name: "Bevételi naptár" }).waitFor();
  assert.equal(await page.locator(".calendar th").first().innerText().then((text) => text.toLowerCase()), "h");
  await openTab("#overview");
  await page.getByText("Étkezési napló").waitFor();
  await page.click("#profile");
  await page.getByText("English").click();
  await page.getByText("Body weight").waitFor();
  assert.equal(language, "en");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
});

test("mobile hides section navigation while desktop keeps it", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const origin = "https://dashboard.example.test";
  const setup = async (viewport) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport });
    context.setDefaultTimeout(7500);
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/language") return route.fulfill({ json: { language: "en" } });
      if (url.pathname === "/api/account") {
        return route.fulfill({
          json: { auth: "openhealth", status: "active", email: "nav@example.test" },
        });
      }
      if (url.pathname === "/api/view") {
        const query = req.postDataJSON();
        return route.fulfill({ json: query.view === "settings" ? { connected: false } : { items: [], nextCursor: null } });
      }
      if (!["/", "/app.js", "/labels.js", "/app.css", "/sample.js"].includes(url.pathname)) return route.abort();
      const file = url.pathname === "/" ? "/index.html" : url.pathname;
      return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
    });
    return context;
  };

  const mobile = await setup({ width: 375, height: 760 });
  t.after(() => mobile.close());
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(origin + "/");
  await mobilePage.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  assert.equal(await mobilePage.locator("nav").isVisible(), false);
  assert.equal(await mobilePage.locator("#refresh").isVisible(), true);
  assert.equal(await mobilePage.locator("#profile").isVisible(), true);
  assert.ok((await mobilePage.locator("header").boundingBox()).height <= 72);
  await mobilePage.evaluate(() => { location.hash = "#medications"; });
  await mobilePage.getByRole("heading", { name: "Medications", exact: true }).waitFor();
  assert.equal(await mobilePage.locator("nav").isVisible(), false);

  const desktop = await setup({ width: 1280, height: 800 });
  t.after(() => desktop.close());
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(origin + "/");
  await desktopPage.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  assert.equal(await desktopPage.locator("nav").isVisible(), true);
  assert.deepEqual(
    await desktopPage.locator("nav a").evaluateAll((links) =>
      links.map((link) => [link.getAttribute("href"), link.textContent.trim()]),
    ),
    [
      ["#overview", "Overview"],
      ["#weekly", "Weekly review"],
      ["#weight", "Weight"],
      ["#meals", "Meals"],
      ["#labs", "Lab results"],
      ["#medications", "Medications"],
    ],
  );
  await desktopPage.click('nav a[href="#medications"]');
  await desktopPage.getByRole("heading", { name: "Medications", exact: true }).waitFor();
  assert.equal(await desktopPage.locator('nav a[href="#medications"]').getAttribute("aria-current"), "page");
  assert.equal(await desktopPage.locator("#refresh").isVisible(), true);
  assert.equal(await desktopPage.locator("#profile").isVisible(), true);
});

test("lab results open as full pages with filtering and history", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const origin = "https://dashboard.example.test";
  const observations = [
    {
      id: "o1",
      source: { label: "Hemoglobin", value: "14.2", unit: "g/dL", section: "Complete blood count" },
      value: { type: "quantity", amount: "14.2", unit: "g/dL" },
      interpretation: "normal",
      referenceRanges: [{ kind: "reference", low: "12", high: "16" }],
    },
    {
      id: "o2",
      source: { label: "LDL cholesterol", value: "132", unit: "mg/dL", section: "Lipid panel" },
      value: { type: "quantity", amount: "132", unit: "mg/dL" },
      interpretation: "high",
      referenceRanges: [{ kind: "reference", high: "130", highInclusive: false, label: "Optimal", sourceText: "< 130" }],
      notes: "Synthetic note",
    },
  ];
  const summary = {
    reportId: "r-1",
    revision: 1,
    laboratory: "Synthetic Lab",
    collectedAt: "2026-12-20T09:30:00+00:00",
    count: observations.length,
    observations,
  };
  const reportResponse = {
    revision: 1,
    report: {
      laboratory: "Synthetic Lab",
      externalId: "ext-1",
      collectedAt: "2026-12-20T09:30:00+00:00",
      observations,
    },
  };
  const setup = async (viewport) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport });
    context.setDefaultTimeout(7500);
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/language") return route.fulfill({ json: { language: "en" } });
      if (url.pathname === "/api/account") {
        return route.fulfill({
          json: { auth: "openhealth", status: "active", email: "labs@example.test" },
        });
      }
      if (url.pathname === "/api/view") {
        const query = req.postDataJSON();
        if (query.view === "settings") return route.fulfill({ json: { connected: true } });
        if (query.view === "labs" || query.view === "flagged") {
          return route.fulfill({ json: { items: [summary], nextCursor: null } });
        }
        if (query.view === "report") {
          assert.equal(query.report, "r-1");
          return route.fulfill({ json: reportResponse });
        }
        if (query.view === "summary") return route.fulfill({ json: { total: null } });
        return route.fulfill({ json: { items: [], nextCursor: null } });
      }
      if (!["/", "/app.js", "/labels.js", "/app.css", "/sample.js"].includes(url.pathname)) return route.abort();
      const file = url.pathname === "/" ? "/index.html" : url.pathname;
      return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
    });
    return context;
  };

  const mobile = await setup({ width: 375, height: 760 });
  t.after(() => mobile.close());
  const page = await mobile.newPage();
  await page.goto(origin + "/");
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  const overviewReport = page.locator("#content button[data-report]").first();
  await overviewReport.waitFor();
  await overviewReport.click();
  await page.getByRole("heading", { name: "Synthetic Lab", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs/r-1");
  assert.equal(await page.locator("dialog").evaluate((el) => el.open), false);
  assert.equal(await page.locator("nav").isVisible(), false);
  assert.match(await page.locator("#subtitle").innerText(), /Dec 20, 2026 · 2 results · 1 flagged/);
  assert.equal(await page.locator("#content #results").isVisible(), true);
  assert.equal(await page.locator("#results .row").count(), 2);
  const reportText = await page.locator("#content").innerText();
  assert.match(reportText, /Hemoglobin/);
  assert.match(reportText, /Complete blood count/);
  assert.match(reportText, /14\.2 g\/dL/);
  assert.match(reportText, /LDL cholesterol/);
  assert.match(reportText, /132 mg\/dL/);
  assert.match(reportText, /Optimal/);
  assert.match(reportText, /Synthetic note/);

  const filter = page.locator("#reportFilter");
  await filter.fill("LDL");
  assert.equal(await page.locator("#results .row").count(), 1);
  assert.match(await page.locator("#results").innerText(), /LDL cholesterol/);
  await filter.fill("does-not-exist");
  await page.getByText("No matching results.").waitFor();
  assert.equal(await page.locator("#results .row").count(), 0);
  await filter.fill("");
  assert.equal(await page.locator("#results .row").count(), 2);

  await page.getByRole("link", { name: "Back to lab results" }).click();
  await page.getByRole("heading", { name: "Lab results", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs");
  const listReport = page.locator("#content button[data-report]").first();
  await listReport.waitFor();
  await listReport.click();
  await page.getByRole("heading", { name: "Synthetic Lab", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs/r-1");
  await page.goBack();
  await page.getByRole("heading", { name: "Lab results", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs");
  await page.goForward();
  await page.getByRole("heading", { name: "Synthetic Lab", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#labs/r-1");

  const deep = await mobile.newPage();
  await deep.goto(origin + "/#labs/r-1");
  await deep.getByRole("heading", { name: "Synthetic Lab", exact: true }).waitFor();
  assert.equal(await deep.locator("dialog").evaluate((el) => el.open), false);
  assert.equal(await deep.locator("#results .row").count(), 2);

  const desktop = await setup({ width: 1280, height: 800 });
  t.after(() => desktop.close());
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(origin + "/#labs/r-1");
  await desktopPage.getByRole("heading", { name: "Synthetic Lab", exact: true }).waitFor();
  assert.equal(await desktopPage.locator("nav").isVisible(), true);
  assert.equal(await desktopPage.locator("dialog").evaluate((el) => el.open), false);
  assert.equal(await desktopPage.locator("#results .row").count(), 2);
});

test("dashboard overview shows the selected day's medications with a stable View all link", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const origin = "https://dashboard.example.test";
  const occurrences = {
    "2026-12-27": {
      occurrenceId: "1:2026-12-27:08:00",
      regimenId: "1",
      regimenRevision: 1,
      name: "Synthetic daily supplement",
      category: "supplement",
      strength: "500 mg",
      source: "self_directed",
      dose: { amount: "1", unit: "tablet" },
      localDate: "2026-12-27",
      localTime: "08:00",
      timeZone: "UTC",
      scheduledAt: "2026-12-27T08:00:00+00:00",
      state: "taken",
      actualDose: { amount: "1", unit: "tablet" },
    },
    "2026-12-26": {
      occurrenceId: "1:2026-12-26:20:00",
      regimenId: "1",
      regimenRevision: 1,
      name: "Synthetic evening tablet",
      category: "medicine",
      strength: "10 mg",
      source: "prescribed",
      dose: { amount: "1.5", unit: "tablet" },
      localDate: "2026-12-26",
      localTime: "20:00",
      timeZone: "UTC",
      scheduledAt: "2026-12-26T20:00:00+00:00",
      state: "skipped",
    },
  };
  const setup = async (viewport, language, state) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: "UTC" });
    context.setDefaultTimeout(7500);
    const calls = [];
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
      if (url.pathname === "/api/account") {
        return route.fulfill({
          json: { auth: "openhealth", status: "active", email: "overview-meds@example.test" },
        });
      }
      if (url.pathname === "/api/view") {
        const query = req.postDataJSON();
        calls.push(query);
        if (query.view === "settings") return route.fulfill({ json: { connected: true } });
        if (query.view === "summary") return route.fulfill({ json: { total: null } });
        if (query.view === "medicationSchedule") {
          const occurrence = state.empty ? undefined : occurrences[query.start];
          return route.fulfill({ json: { items: occurrence ? [occurrence] : [] } });
        }
        if (query.view === "medications") return route.fulfill({ json: { items: [] } });
        if (query.view === "medicationHistory") {
          return route.fulfill({ json: { items: [], nextCursor: null } });
        }
        if (query.view === "medicationAdherence") {
          return route.fulfill({
            json: {
              from: "2026-11-28",
              to: "2026-12-27",
              expected: 0,
              taken: 0,
              skipped: 0,
              unlogged: 0,
              recordedAdherencePercent: null,
              currentStreak: 0,
              longestStreak: 0,
              lastIntake: null,
              courses: [],
            },
          });
        }
        return route.fulfill({ json: { items: [], nextCursor: null } });
      }
      if (!["/", "/app.js", "/labels.js", "/app.css", "/sample.js"].includes(url.pathname)) return route.abort();
      const file = url.pathname === "/" ? "/index.html" : url.pathname;
      return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
    });
    return { context, calls, state };
  };

  const mobileState = { empty: false };
  const mobile = await setup({ width: 375, height: 760 }, "en", mobileState);
  t.after(() => mobile.context.close());
  const page = await mobile.context.newPage();
  await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await page.goto(origin + "/#overview");
  await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  const heading = page.getByRole("heading", { name: "Medications", exact: true });
  await heading.waitFor();
  const card = page.locator("#content section.card").filter({ has: heading });
  const text = await card.innerText();
  assert.match(text, /Synthetic daily supplement/);
  assert.match(text, /08:00/);
  assert.match(text, /1 tablet/);
  assert.match(text, /Taken/);
  const viewAll = card.getByRole("link", { name: "View all" });
  assert.equal(await viewAll.isVisible(), true);
  assert.equal(await viewAll.getAttribute("href"), "#medications");
  assert.equal(await page.locator("nav").isVisible(), false);
  assert.deepEqual(
    mobile.calls.filter((query) => query.view === "medicationSchedule").at(-1),
    { view: "medicationSchedule", start: "2026-12-27", end: "2026-12-27" },
  );
  assert.equal(mobile.calls.some((query) => "personId" in query), false);

  await viewAll.click();
  await page.getByRole("heading", { name: "Medications", exact: true }).waitFor();
  assert.equal(new URL(page.url()).hash, "#medications");
  assert.equal(await page.locator("nav").isVisible(), false);
  await page.evaluate(() => { location.hash = "#overview"; });
  await heading.waitFor();

  await page.click("#prev");
  await card.getByText("Synthetic evening tablet").waitFor();
  const previousText = await card.innerText();
  assert.match(previousText, /Synthetic evening tablet/);
  assert.match(previousText, /20:00/);
  assert.match(previousText, /Skipped/);
  assert.deepEqual(
    mobile.calls.filter((query) => query.view === "medicationSchedule").at(-1),
    { view: "medicationSchedule", start: "2026-12-26", end: "2026-12-26" },
  );

  mobileState.empty = true;
  await page.click("#refresh");
  await card.getByText("No doses scheduled for this day.").waitFor();
  assert.equal(await card.getByRole("link", { name: "View all" }).isVisible(), true);
  assert.equal(await card.getByRole("link", { name: "View all" }).getAttribute("href"), "#medications");

  const desktop = await setup({ width: 1280, height: 800 }, "en", { empty: false });
  t.after(() => desktop.context.close());
  const desktopPage = await desktop.context.newPage();
  await desktopPage.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await desktopPage.goto(origin + "/#overview");
  await desktopPage.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  const desktopCard = desktopPage
    .locator("#content section.card")
    .filter({ has: desktopPage.getByRole("heading", { name: "Medications", exact: true }) });
  await desktopCard.getByText("Synthetic daily supplement").waitFor();
  assert.equal(await desktopCard.isVisible(), true);
  assert.equal(await desktopPage.locator("nav").isVisible(), true);

  const hungarian = await setup({ width: 375, height: 760 }, "hu", { empty: false });
  t.after(() => hungarian.context.close());
  const hungarianPage = await hungarian.context.newPage();
  await hungarianPage.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await hungarianPage.goto(origin + "/#overview");
  await hungarianPage.getByRole("heading", { name: "Áttekintés", exact: true }).waitFor();
  const hungarianCard = hungarianPage
    .locator("#content section.card")
    .filter({ has: hungarianPage.getByRole("heading", { name: "Gyógyszerek", exact: true }) });
  const hungarianText = await hungarianCard.innerText();
  assert.match(hungarianText, /Synthetic daily supplement/);
  assert.match(hungarianText, /Bevéve/);
  const hungarianViewAll = hungarianCard.getByRole("link", { name: "Összes megtekintése" });
  assert.equal(await hungarianViewAll.isVisible(), true);
  assert.equal(await hungarianViewAll.getAttribute("href"), "#medications");
});

test("cloud dashboard daily workout diary covers EN/HU, narrow/wide, empty and failure states", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const origin = "https://dashboard.example.test";
  const strengthRecord = {
    id: "w1",
    revision: 1,
    retracted: false,
    workout: {
      day: "2026-12-27",
      time: "07:30",
      kind: "strength",
      notes: "Synthetic leg day",
      measurements: { durationSeconds: 2700, caloriesKcal: "280" },
      efforts: [
        {
          type: "strength",
          name: "Synthetic back squat",
          sets: [
            { reps: 5, load: { type: "external", kg: "62.5" } },
            { reps: 5, load: { type: "bodyweight" } },
          ],
        },
      ],
    },
  };
  const cardioRecord = {
    id: "w2",
    revision: 2,
    retracted: false,
    workout: {
      day: "2026-12-27",
      time: "18:15",
      kind: "cardio",
      efforts: [
        {
          type: "cardio",
          name: "Synthetic row",
          measurements: {
            durationSeconds: 600,
            distanceM: "2000",
            avgHeartRateBpm: 132,
            caloriesKcal: "140",
          },
        },
      ],
    },
  };
  const setup = async (viewport, language) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: "UTC" });
    context.setDefaultTimeout(10000);
    const calls = [];
    const hooks = { failWorkouts: false, gate: null };
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
      if (url.pathname === "/api/account") {
        return route.fulfill({
          json: { auth: "openhealth", status: "active", email: "workouts@example.test" },
        });
      }
      if (url.pathname === "/api/view") {
        const query = req.postDataJSON();
        calls.push(query);
        if (query.view === "settings") return route.fulfill({ json: { connected: true } });
        if (query.view === "summary") return route.fulfill({ json: { total: null } });
        if (query.view === "medicationSchedule") return route.fulfill({ json: { items: [] } });
        if (query.view === "workouts") {
          if (hooks.gate) await hooks.gate.promise;
          if (hooks.failWorkouts) return route.fulfill({ status: 500, json: { error: "Storage" } });
          if (query.start !== "2026-12-27") {
            return route.fulfill({ json: { items: [], nextCursor: null } });
          }
          if (!query.cursor) {
            return route.fulfill({ json: { items: [strengthRecord], nextCursor: "workout-cursor-2" } });
          }
          if (query.cursor === "workout-cursor-2") {
            return route.fulfill({ json: { items: [cardioRecord], nextCursor: null } });
          }
          return route.fulfill({ status: 400, json: { error: "InvalidCursor" } });
        }
        return route.fulfill({ json: { items: [], nextCursor: null } });
      }
      if (!["/", "/app.js", "/labels.js", "/app.css", "/sample.js"].includes(url.pathname)) return route.abort();
      const file = url.pathname === "/" ? "/index.html" : url.pathname;
      return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
    return { context, page, calls, hooks };
  };

  const narrow = await setup({ width: 375, height: 760 }, "en");
  t.after(() => narrow.context.close());
  const gate = Promise.withResolvers();
  narrow.hooks.gate = gate;
  await narrow.page.goto(origin + "/#overview");
  await narrow.page.locator("#content .workoutDiaryCard.skeleton").waitFor();
  assert.equal(await narrow.page.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await narrow.page.getByText("Could not load workouts.").count(), 0);
  narrow.hooks.gate = null;
  gate.resolve();
  const narrowHeading = narrow.page.getByRole("heading", { name: "Workout diary", exact: true });
  await narrowHeading.waitFor();
  const narrowCard = narrow.page.locator("#content section.card").filter({ has: narrowHeading });
  await narrowCard.getByText("Synthetic back squat").waitFor();
  await narrowCard.getByText("Synthetic row").waitFor();
  const narrowText = await narrowCard.innerText();
  assert.match(narrowText, /2 completed/);
  assert.match(narrowText, /Strength workout/);
  assert.match(narrowText, /07:30/);
  assert.match(narrowText, /45 min · 280 kcal/);
  assert.match(narrowText, /External load · 62\.5 kg/);
  assert.match(narrowText, /Bodyweight/);
  assert.match(narrowText, /5 reps/);
  assert.match(narrowText, /Synthetic leg day/);
  assert.match(narrowText, /Cardio workout/);
  assert.match(narrowText, /18:15/);
  assert.match(narrowText, /10 min · 2000 m · 132 bpm · 140 kcal/);
  assert.match(narrowText, /Completed/);
  assert.deepEqual(
    await narrowCard.locator(".workoutEntry").evaluateAll((els) => els.map((el) => el.dataset.workout)),
    ["w1", "w2"],
  );
  assert.equal(await narrowCard.locator("button, input, textarea, select, form").count(), 0);
  assert.equal(await narrow.page.locator("nav").isVisible(), false);
  assert.deepEqual(
    narrow.calls.filter((query) => query.view === "workouts"),
    [
      { view: "workouts", start: "2026-12-27" },
      { view: "workouts", start: "2026-12-27", cursor: "workout-cursor-2" },
    ],
  );
  assert.equal(narrow.calls.some((query) => "personId" in query || "tenantId" in query), false);
  assert.equal(
    await narrow.page.evaluate(() => {
      const card = document.querySelector(".workoutDiaryCard");
      const box = card.getBoundingClientRect();
      return (
        document.documentElement.scrollWidth <= window.innerWidth &&
        box.left >= 0 &&
        box.right <= window.innerWidth &&
        [...card.querySelectorAll(".effortRow, .setRow")].every((row) => {
          const rect = row.getBoundingClientRect();
          return rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5;
        })
      );
    }),
    true,
  );

  await narrow.page.click("#prev");
  await narrowCard.getByText("No completed workouts on this day.").waitFor();
  assert.equal(await narrowCard.getByText("Could not load workouts.").count(), 0);
  assert.equal(await narrowCard.locator(".skeleton").count(), 0);
  assert.deepEqual(narrow.calls.filter((query) => query.view === "workouts").at(-1), {
    view: "workouts",
    start: "2026-12-26",
  });
  await narrow.page.waitForSelector("#next:enabled");
  await narrow.page.click("#next");
  await narrowCard.getByText("Synthetic back squat").waitFor();
  narrow.hooks.failWorkouts = true;
  await narrow.page.click("#refresh");
  await narrowCard.getByText("Could not load workouts.").waitFor();
  assert.equal(await narrowCard.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await narrowCard.locator(".skeleton").count(), 0);
  assert.equal(await narrow.page.locator("[data-retry]").count(), 0);
  const retry = narrowCard.getByRole("button", { name: "Try again" });
  assert.equal(await retry.isVisible(), true);
  narrow.hooks.failWorkouts = false;
  await retry.click();
  await narrowCard.getByText("Synthetic back squat").waitFor();
  await narrowCard.getByText("Synthetic row").waitFor();
  assert.equal(await narrowCard.getByText("Could not load workouts.").count(), 0);

  const hungarian = await setup({ width: 375, height: 760 }, "hu");
  t.after(() => hungarian.context.close());
  await hungarian.page.goto(origin + "/#overview");
  const huHeading = hungarian.page.getByRole("heading", { name: "Edzésnapló", exact: true });
  await huHeading.waitFor();
  const huCard = hungarian.page.locator("#content section.card").filter({ has: huHeading });
  await huCard.getByText("Synthetic back squat").waitFor();
  await huCard.getByText("Synthetic row").waitFor();
  const huText = await huCard.innerText();
  assert.match(huText, /2 befejezve/);
  assert.match(huText, /Erőedzés/);
  assert.match(huText, /Kardióedzés/);
  assert.match(huText, /45 perc · 280 kcal/);
  assert.match(huText, /Külső terhelés · 62,5 kg/);
  assert.match(huText, /Saját testsúly/);
  assert.match(huText, /5 ismétlés/);
  assert.match(huText, /10 perc · 2000 m · 132 ütés\/perc · 140 kcal/);
  assert.match(huText, /Befejezve/);
  assert.doesNotMatch(
    huText,
    /Workout diary|Strength workout|Cardio workout|External load|Bodyweight|reps|Completed/,
  );
  assert.equal(await huCard.locator("button, input, textarea, select, form").count(), 0);
  await hungarian.page.click("#prev");
  await huCard.getByText("Ezen a napon nincs befejezett edzés.").waitFor();
  assert.equal(await huCard.getByText("No completed workouts on this day.").count(), 0);
  await hungarian.page.waitForSelector("#next:enabled");
  await hungarian.page.click("#next");
  await huCard.getByText("Synthetic back squat").waitFor();
  hungarian.hooks.failWorkouts = true;
  await hungarian.page.click("#refresh");
  await huCard.getByText("Nem sikerült betölteni az edzéseket.").waitFor();
  assert.equal(await huCard.getByText("Ezen a napon nincs befejezett edzés.").count(), 0);
  assert.equal(await huCard.getByRole("button", { name: "Próbáld újra" }).isVisible(), true);

  const wide = await setup({ width: 1280, height: 900 }, "en");
  t.after(() => wide.context.close());
  await wide.page.goto(origin + "/#overview");
  const wideHeading = wide.page.getByRole("heading", { name: "Workout diary", exact: true });
  await wideHeading.waitFor();
  const wideCard = wide.page.locator("#content section.card").filter({ has: wideHeading });
  await wideCard.getByText("Synthetic row").waitFor();
  assert.equal(await wide.page.locator("nav").isVisible(), true);
  const wideLayout = await wideCard.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return {
      width: box.width,
      fits: [...el.querySelectorAll(".effortRow, .setRow")].every(
        (row) => row.getBoundingClientRect().right <= box.right + 0.5,
      ),
    };
  });
  assert.equal(wideLayout.fits, true);
  assert.ok(wideLayout.width > 400);
  assert.equal(
    await wide.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );

  const wideHungarian = await setup({ width: 1280, height: 900 }, "hu");
  t.after(() => wideHungarian.context.close());
  await wideHungarian.page.goto(origin + "/#overview");
  const wideHuHeading = wideHungarian.page.getByRole("heading", { name: "Edzésnapló", exact: true });
  await wideHuHeading.waitFor();
  const wideHuCard = wideHungarian.page.locator("#content section.card").filter({ has: wideHuHeading });
  await wideHuCard.getByText("Synthetic row").waitFor();
  assert.match(await wideHuCard.innerText(), /Erőedzés[\s\S]*Kardióedzés/);
  assert.match(await wideHuCard.innerText(), /Befejezve/);
  assert.equal(await wideHungarian.page.locator("nav").isVisible(), true);
  const wideHuLayout = await wideHuCard.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return {
      width: box.width,
      fits: [...el.querySelectorAll(".effortRow, .setRow")].every(
        (row) => row.getBoundingClientRect().right <= box.right + 0.5,
      ),
    };
  });
  assert.equal(wideHuLayout.fits, true);
  assert.ok(wideHuLayout.width > 400);
});

test("cloud dashboard weekly review uses authenticated weekly API states, navigation and Hungarian copy", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const { sampleWeekly } = await import(new URL("../../../apps/web/public/sample.js", import.meta.url).href);
  const fixedShift = (days, now = false) => {
    const base = now ? "2026-12-30" : "2026-12-21";
    const date = new Date(base + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const build = (query) => {
    const report = sampleWeekly(query.date || "", fixedShift, (key) => key, {
      timeZone: query.timeZone || "UTC",
      comparison: query.comparison || "previous_week",
      comparisonDate: query.comparisonDate || "",
    });
    return report;
  };
  const calls = [];
  let mode = "ok";
  let language = "en";
  const origin = "https://dashboard.example.test";
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 760 },
    timezoneId: "Europe/Budapest",
  });
  t.after(() => context.close());
  context.setDefaultTimeout(10000);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") {
      return route.fulfill({
        json: { auth: "openhealth", status: "active", email: "weekly-cloud@example.test" },
      });
    }
    if (url.pathname === "/api/view") {
      const query = request.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: true } });
      if (query.view === "weekly") {
        if (mode === "invalid") return route.fulfill({ status: 400, json: { error: "InvalidDate" } });
        if (mode === "failed") return route.fulfill({ status: 500, json: { error: "Storage" } });
        const report = build(query);
        if (mode === "partial") {
          const partial = {
            ...report,
            nutrition: null,
            errors: ["meal.TooLarge"],
            domains: report.domains.map((item) =>
              item.domain === "nutrition" ? { domain: "nutrition", status: "unavailable", reason: "TooLarge" } : item,
            ),
            calendar: report.calendar.map((day) => ({ ...day, nutrition: "unavailable" })),
          };
          return route.fulfill({ json: partial });
        }
        return route.fulfill({ json: report });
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
    const allowed = {
      "/": "index.html",
      "/app.js": "app.js",
      "/labels.js": "labels.js",
      "/app.css": "app.css",
      "/sample.js": "sample.js",
    };
    const file = allowed[url.pathname];
    if (!file) return route.abort();
    const extension = file.split(".").pop();
    const contentType =
      extension === "js"
        ? "text/javascript; charset=utf-8"
        : extension === "css"
          ? "text/css; charset=utf-8"
          : "text/html; charset=utf-8";
    return route.fulfill({
      path: fileURLToPath(new URL(`../../../apps/web/public/${file}`, import.meta.url)),
      contentType,
    });
  });
  const page = await context.newPage();
  await page.clock.install({ time: new Date("2026-12-30T12:00:00Z") });
  await page.goto(origin + "/#overview");
  const summary = page.locator("#weekly-summary");
  await summary.waitFor();
  assert.match(await summary.innerText(), /Dec 28, 2026 – Jan 3, 2027/);
  assert.match(await summary.innerText(), /In progress/);
  assert.equal(
    await summary.getByRole("link", { name: /Open weekly review/ }).getAttribute("href"),
    "#weekly",
  );
  assert.equal(
    calls.some(
      (query) =>
        query.view === "weekly" &&
        query.timeZone === "Europe/Budapest" &&
        query.comparison === "previous_week" &&
        !("date" in query),
    ),
    true,
  );

  await summary.getByRole("link", { name: /Open weekly review/ }).click();
  await page.locator("#weekly-weight").waitFor();
  assert.match(await page.locator("#weeklyTitle").innerText(), /Dec 28, 2026 – Jan 3, 2027/);
  assert.equal(await page.locator("#weekly-labs.compact").count(), 1);

  await page.locator("[data-weekly-prev]").click();
  await page.waitForURL(/#weekly\/2026-12-21$/);
  await page.waitForFunction(() => document.querySelector("#weeklyTitle")?.textContent.includes("Dec 21"));
  assert.equal(await page.locator(".weeklyMasthead .badge").first().innerText(), "Completed");
  assert.match(await page.locator("#weekly-labs").innerText(), /Sample laboratory/);
  assert.equal(await page.locator('#weekly-weight [data-weekly-chart="weight-daily"] svg').count(), 1);
  assert.equal(
    calls.some(
      (query) =>
        query.view === "weekly" &&
        query.date === "2026-12-21" &&
        query.timeZone === "Europe/Budapest" &&
        query.comparison === "previous_week",
    ),
    true,
  );

  await page.locator('[data-weekly-comparison="previous_four_weeks"]').click();
  await page.waitForURL(/#weekly\/2026-12-21\?comparison=previous_four_weeks$/);
  await page.waitForFunction(() => document.querySelectorAll(".comparisonPeriod").length === 4);
  assert.equal(
    calls.some((query) => query.view === "weekly" && query.comparison === "previous_four_weeks"),
    true,
  );

  await page.locator('[data-weekly-comparison="selected_week"]').click();
  await page.waitForURL(/#weekly\/2026-12-21\?comparison=selected_week&comparisonDate=2026-12-14$/);
  await page.locator("[data-comparison-date]").waitFor();
  assert.equal(
    calls.some(
      (query) =>
        query.view === "weekly" &&
        query.comparison === "selected_week" &&
        query.comparisonDate === "2026-12-14",
    ),
    true,
  );

  mode = "invalid";
  await page.locator("#refresh").click();
  const errorCard = page.locator(".weeklyErrorCard");
  await errorCard.waitFor();
  assert.equal(await errorCard.getAttribute("role"), "alert");
  assert.match(await errorCard.innerText(), /This week or comparison selection is outside the supported range/);
  mode = "failed";
  await errorCard.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Unable to load the weekly review. Check the connection and try again.").waitFor();
  mode = "partial";
  await errorCard.getByRole("button", { name: "Try again" }).click();
  await page.locator("#weekly-weight").waitFor();
  assert.match(
    await page.locator("#weekly-nutrition").innerText(),
    /Nutrition summary is unavailable for this week: Too large to summarize/,
  );
  assert.equal(await page.locator("#weekly-workouts").count(), 1);
  assert.equal(await page.locator("#weekly-calendar").count(), 1);

  const hun = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 760 },
    timezoneId: "UTC",
  });
  t.after(() => hun.close());
  hun.setDefaultTimeout(10000);
  language = "hu";
  await hun.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language: "hu" } });
    if (url.pathname === "/api/account") {
      return route.fulfill({ json: { auth: "openhealth", status: "active", email: "weekly-hu@example.test" } });
    }
    if (url.pathname === "/api/view") {
      const query = request.postDataJSON();
      if (query.view === "settings") return route.fulfill({ json: { connected: true } });
      if (query.view === "weekly") return route.fulfill({ json: build(query) });
      if (query.view === "summary") return route.fulfill({ json: { total: null } });
      return route.fulfill({ json: { items: [], nextCursor: null } });
    }
    const allowed = {
      "/": "index.html",
      "/app.js": "app.js",
      "/labels.js": "labels.js",
      "/app.css": "app.css",
      "/sample.js": "sample.js",
    };
    const file = allowed[url.pathname];
    if (!file) return route.abort();
    const extension = file.split(".").pop();
    const contentType =
      extension === "js"
        ? "text/javascript; charset=utf-8"
        : extension === "css"
          ? "text/css; charset=utf-8"
          : "text/html; charset=utf-8";
    return route.fulfill({
      path: fileURLToPath(new URL(`../../../apps/web/public/${file}`, import.meta.url)),
      contentType,
    });
  });
  const huPage = await hun.newPage();
  await huPage.clock.install({ time: new Date("2026-12-30T12:00:00Z") });
  await huPage.goto(origin + "/#weekly/2026-12-21");
  await huPage.locator("#weekly-weight").waitFor();
  const huText = await huPage.locator("#content").textContent();
  assert.match(huText, /Heti áttekintés/);
  assert.match(huText, /Kiemelések/);
  assert.match(huText, /Egy pillantásra/);
  assert.match(huText, /Heti aktivitási naptár/);
  assert.match(huText, /Történeti összehasonlítás és trend/);
  assert.match(huText, /Befejezve/);
  assert.equal(huText.includes("Historical comparison and trend"), false);
  assert.equal(huText.includes("Open weekly review"), false);
});
