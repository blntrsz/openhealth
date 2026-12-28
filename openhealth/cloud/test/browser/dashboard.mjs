import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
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
    if (!["/", "/app.js", "/app.css"].includes(url.pathname)) return route.abort();
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    return route.fulfill({ path: fileURLToPath(new URL(`../../../apps/web/public${file}`, import.meta.url)) });
  });

  const page = await context.newPage();
  await page.clock.install();
  const ready = () => page.getByText("No meals on this day.").waitFor();
  const labs = async () => {
    await page.click('nav a[href="#labs"]');
    await page.getByText("No lab reports yet.").waitFor();
  };
  await page.goto(origin + "/#meals");
  await page.locator("#auth .skeleton").waitFor();
  account.resolve();
  await page.locator("#content .skeleton").first().waitFor();
  assert.equal(await page.locator(".sk").first().evaluate((el) => getComputedStyle(el).animationName), "none");
  await labs();
  await page.click('nav a[href="#meals"]');
  await page.locator("#content .skeleton").first().waitFor();
  meals.resolve();
  await ready();
  await labs();
  await page.click('nav a[href="#meals"]');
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
  await page.click('nav a[href="#meals"]');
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
    if (!["/", "/app.js", "/app.css"].includes(url.pathname)) return route.abort();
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
  await page.click('nav a[href="#medications"]');
  await page.getByRole("heading", { name: "Bevételi naptár" }).waitFor();
  assert.equal(await page.locator(".calendar th").first().innerText().then((text) => text.toLowerCase()), "h");
  await page.click('nav a[href="#overview"]');
  await page.getByText("Étkezési napló").waitFor();
  await page.click("#profile");
  await page.getByText("English").click();
  await page.getByText("Body weight").waitFor();
  assert.equal(language, "en");
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
});
