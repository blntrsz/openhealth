import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { chromium } from "../../../cloud/node_modules/playwright-core/index.mjs";

const origin = "https://dashboard.example.test";
const asset = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const launchOptions = process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {};

async function openDashboard(browser, { language = "en", viewport = { width: 375, height: 760 }, delaySample = null } = {}) {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport, timezoneId: "UTC" });
  context.setDefaultTimeout(10000);
  const calls = [];
  await context.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/language") return route.fulfill({ json: { language } });
    if (url.pathname === "/api/account") return route.fulfill({ json: { status: "local" } });
    if (url.pathname === "/api/view") {
      const query = req.postDataJSON();
      calls.push(query);
      if (query.view === "settings") return route.fulfill({ json: { connected: false } });
      return route.fulfill({ status: 404, json: { error: "InvalidView" } });
    }
    if (url.pathname === "/") {
      return route.fulfill({ path: asset("index.html"), contentType: "text/html; charset=utf-8" });
    }
    if (url.pathname === "/app.js") {
      const body =
        (await readFile(asset("app.js"), "utf8")) +
        "\nwindow.__workoutTest = { workoutDiaryCard, normalizeWorkoutDiary, dashboardSkeleton, t, setLanguage };\n";
      return route.fulfill({ body, contentType: "text/javascript; charset=utf-8" });
    }
    if (url.pathname === "/labels.js") {
      return route.fulfill({ path: asset("labels.js"), contentType: "text/javascript; charset=utf-8" });
    }
    if (url.pathname === "/app.css") {
      return route.fulfill({ path: asset("app.css"), contentType: "text/css; charset=utf-8" });
    }
    if (url.pathname === "/sample.js") {
      if (delaySample) await delaySample.promise;
      return route.fulfill({ path: asset("sample.js"), contentType: "text/javascript; charset=utf-8" });
    }
    return route.abort();
  });
  const page = await context.newPage();
  return { context, page, calls };
}

function connectedDashboard(browser, hooks) {
  return browser.newContext({ reducedMotion: "reduce", viewport: { width: 375, height: 760 }, timezoneId: "UTC" }).then(async (context) => {
    context.setDefaultTimeout(10000);
    const calls = [];
    await context.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/api/language") return route.fulfill({ json: { language: hooks.language || "en" } });
      if (url.pathname === "/api/account") {
        return route.fulfill({ json: { auth: "openhealth", status: "active", email: "workout@example.test" } });
      }
      if (url.pathname === "/api/view") {
        const query = req.postDataJSON();
        calls.push(query);
        if (query.view === "settings") return route.fulfill({ json: { connected: true } });
        if (query.view === "summary") return route.fulfill({ json: { total: null } });
        if (query.view === "medicationSchedule") return route.fulfill({ json: { items: [] } });
        if (query.view === "workouts") {
          await hooks.beforeWorkouts?.(query);
          if (hooks.failWorkouts) return route.fulfill({ status: 500, json: { error: "Storage" } });
          const response = await hooks.workouts(query);
          return route.fulfill({ json: response });
        }
        return route.fulfill({ json: { items: [], nextCursor: null } });
      }
      if (url.pathname === "/") {
        return route.fulfill({ path: asset("index.html"), contentType: "text/html; charset=utf-8" });
      }
      if (url.pathname === "/app.js") {
        return route.fulfill({ path: asset("app.js"), contentType: "text/javascript; charset=utf-8" });
      }
      if (url.pathname === "/labels.js") {
        return route.fulfill({ path: asset("labels.js"), contentType: "text/javascript; charset=utf-8" });
      }
      if (url.pathname === "/app.css") {
        return route.fulfill({ path: asset("app.css"), contentType: "text/css; charset=utf-8" });
      }
      return route.abort();
    });
    return { context, calls };
  });
}

test("workout diary renders sample entries, ordered efforts and distinct loads in EN and HU", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  const mobile = await openDashboard(browser, { language: "en", viewport: { width: 375, height: 760 } });
  t.after(() => mobile.context.close());
  await mobile.page.goto(origin + "/#overview");
  const heading = mobile.page.getByRole("heading", { name: "Workout diary", exact: true });
  await heading.waitFor();
  const card = mobile.page.locator("#content section.card").filter({ has: heading });
  const text = await card.innerText();
  assert.match(text, /2 completed/);
  assert.match(text, /Strength workout/);
  assert.match(text, /Mixed workout/);
  assert.match(text, /07:40/);
  assert.match(text, /42 min · 320 kcal/);
  assert.match(text, /19:10/);
  assert.match(text, /20 min · 2500 m · 128 bpm · 210 kcal/);
  assert.match(text, /Sample back squat/);
  assert.match(text, /Sample pull-up/);
  assert.match(text, /Sample bench press/);
  assert.match(text, /Sample row machine/);
  assert.match(text, /Sample plank/);
  assert.match(text, /Sample stretch/);
  assert.match(text, /10 min · 2000 m/);
  assert.match(text, /Synthetic sample notes\./);
  assert.deepEqual(
    await card.locator(".effortRow .effortMain > b").allTextContents(),
    [
      "Sample back squat",
      "Sample pull-up",
      "Sample bench press",
      "Sample row machine",
      "Sample plank",
      "Sample stretch",
    ],
  );
  assert.deepEqual(
    await card.locator(".setRow .loadTag").allTextContents(),
    [
      "External load · 80 kg",
      "External load · 82.5 kg",
      "External load · 85 kg",
      "Bodyweight",
      "Added load · 10 kg",
      "Assisted · 15 kg",
      "External load · 55 kg",
      "Bodyweight",
    ],
  );
  assert.deepEqual(
    await card.locator(".setRow .setMetrics").allTextContents(),
    ["5 reps", "5 reps", "3 reps", "8 reps", "6 reps", "5 reps", "6 reps", "45 s"],
  );
  assert.equal(await card.locator(".setRow").count(), 8);
  assert.equal(await card.locator(".loadTag.load-external").count(), 4);
  assert.equal(await card.locator(".loadTag.load-bodyweight").count(), 2);
  assert.equal(await card.locator(".loadTag.load-added").count(), 1);
  assert.equal(await card.locator(".loadTag.load-assisted").count(), 1);
  assert.equal(await card.locator("button, input, textarea, select, form").count(), 0);
  assert.equal(await card.locator("ol.workoutEfforts").count(), 2);
  assert.equal(
    await card.locator("ol.workoutEfforts").first().getAttribute("aria-label"),
    "Efforts",
  );
  assert.equal(
    await card.locator("ol.setList").first().getAttribute("aria-label"),
    "Sets",
  );
  const fits = await mobile.page.evaluate(() => {
    const cardEl = document.querySelector(".workoutDiaryCard");
    const box = cardEl.getBoundingClientRect();
    const rows = [...document.querySelectorAll(".workoutDiaryCard .effortRow, .workoutDiaryCard .setRow")];
    return (
      document.documentElement.scrollWidth <= window.innerWidth &&
      box.left >= 0 &&
      box.right <= window.innerWidth &&
      rows.every((row) => {
        const rect = row.getBoundingClientRect();
        return rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5;
      })
    );
  });
  assert.equal(fits, true);

  const desktop = await openDashboard(browser, { language: "en", viewport: { width: 1280, height: 900 } });
  t.after(() => desktop.context.close());
  await desktop.page.goto(origin + "/#overview");
  const desktopHeading = desktop.page.getByRole("heading", { name: "Workout diary", exact: true });
  await desktopHeading.waitFor();
  const desktopCard = desktop.page.locator("#content section.card").filter({ has: desktopHeading });
  assert.equal(await desktopCard.isVisible(), true);
  const desktopLayout = await desktopCard.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return {
      width: box.width,
      fits: [...el.querySelectorAll(".effortRow, .setRow")].every(
        (item) => item.getBoundingClientRect().right <= box.right + 0.5,
      ),
    };
  });
  assert.equal(desktopLayout.fits, true);
  assert.ok(desktopLayout.width > 400);

  const hungarian = await openDashboard(browser, { language: "hu", viewport: { width: 375, height: 760 } });
  t.after(() => hungarian.context.close());
  await hungarian.page.goto(origin + "/#overview");
  const huHeading = hungarian.page.getByRole("heading", { name: "Edzésnapló", exact: true });
  await huHeading.waitFor();
  const huCard = hungarian.page.locator("#content section.card").filter({ has: huHeading });
  const huText = await huCard.innerText();
  assert.match(huText, /2 befejezve/);
  assert.match(huText, /Erőedzés/);
  assert.match(huText, /Vegyes edzés/);
  assert.match(huText, /42 perc · 320 kcal/);
  assert.match(huText, /20 perc · 2500 m · 128 ütés\/perc · 210 kcal/);
  assert.match(huText, /Külső terhelés · 80 kg/);
  assert.match(huText, /Külső terhelés · 82,5 kg/);
  assert.match(huText, /Saját testsúly/);
  assert.match(huText, /Hozzáadott terhelés · 10 kg/);
  assert.match(huText, /Támogatott · 15 kg/);
  assert.match(huText, /5 ismétlés/);
  assert.match(huText, /45 mp/);
  assert.match(huText, /10 perc · 2000 m/);
  assert.match(huText, /Befejezve/);
  assert.doesNotMatch(huText, /Workout diary|Strength workout|Mixed workout|External load|Completed|reps/);
  assert.deepEqual(
    await huCard.locator(".effortRow .effortMain > b").allTextContents(),
    [
      "Guggolás rúddal (minta)",
      "Húzódzkodás (minta)",
      "Fekvenyomás (minta)",
      "Evezőgép (minta)",
      "Deszka (minta)",
      "Nyújtás (minta)",
    ],
  );
  assert.equal(await huCard.locator("button, input, textarea, select, form").count(), 0);
});

test("workout diary distinguishes loading, empty and error states with localized labels", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());

  for (const language of ["en", "hu"]) {
    const opened = await openDashboard(browser, { language, viewport: { width: 375, height: 760 } });
    t.after(() => opened.context.close());
    await opened.page.goto(origin + "/#overview");
    const h1 = language === "hu" ? "Áttekintés" : "Overview";
    await opened.page.getByRole("heading", { name: h1, exact: true }).waitFor();
    await opened.page.waitForFunction(() => Boolean(window.__workoutTest));
    const states = await opened.page.evaluate(() => {
      const parse = (html) => {
        const host = document.createElement("div");
        host.innerHTML = html;
        return host;
      };
      const loading = parse(window.__workoutTest.workoutDiaryCard({ status: "loading", items: [] }));
      const empty = parse(window.__workoutTest.workoutDiaryCard({ status: "ready", items: [] }));
      const error = parse(window.__workoutTest.workoutDiaryCard({ status: "error", items: [] }));
      const skeleton = parse(window.__workoutTest.dashboardSkeleton("overview"));
      return {
        loadingSkeleton: loading.querySelectorAll(".skeleton").length,
        loadingRole: loading.firstElementChild.getAttribute("role"),
        loadingLabel: loading.firstElementChild.getAttribute("aria-label"),
        loadingText: loading.textContent,
        loadingButtons: loading.querySelectorAll("button").length,
        emptyText: empty.textContent,
        emptySkeleton: empty.querySelectorAll(".skeleton").length,
        emptyButtons: empty.querySelectorAll("button").length,
        errorText: error.textContent,
        errorRole: error.querySelector("[role=alert]")?.getAttribute("role"),
        errorButton: error.querySelector("button")?.textContent,
        errorRetry: error.querySelector("button")?.hasAttribute("data-workout-retry"),
        skeletonHasWorkout: Boolean(skeleton.querySelector(".workoutDiaryCard.skeleton")),
      };
    });
    if (language === "en") {
      assert.equal(states.loadingRole, "status");
      assert.equal(states.loadingLabel, "Loading workouts");
      assert.ok(states.loadingSkeleton > 0);
      assert.doesNotMatch(states.loadingText, /No completed workouts|Could not load workouts/);
      assert.equal(states.loadingButtons, 0);
      assert.match(states.emptyText, /No completed workouts on this day\./);
      assert.match(states.emptyText, /0 completed/);
      assert.equal(states.emptySkeleton, 0);
      assert.equal(states.emptyButtons, 0);
      assert.match(states.errorText, /Could not load workouts\./);
      assert.equal(states.errorRole, "alert");
      assert.equal(states.errorButton, "Try again");
      assert.equal(states.errorRetry, true);
      assert.doesNotMatch(states.errorText, /No completed workouts/);
      assert.equal(states.skeletonHasWorkout, true);
    } else {
      assert.equal(states.loadingLabel, "Edzések betöltése");
      assert.ok(states.loadingSkeleton > 0);
      assert.doesNotMatch(states.loadingText, /Nincs befejezett edzés|Nem sikerült betölteni/);
      assert.equal(states.loadingButtons, 0);
      assert.match(states.emptyText, /Ezen a napon nincs befejezett edzés\./);
      assert.match(states.emptyText, /0 befejezve/);
      assert.equal(states.emptySkeleton, 0);
      assert.equal(states.emptyButtons, 0);
      assert.match(states.errorText, /Nem sikerült betölteni az edzéseket\./);
      assert.equal(states.errorRole, "alert");
      assert.equal(states.errorButton, "Próbáld újra");
      assert.equal(states.errorRetry, true);
      assert.equal(states.skeletonHasWorkout, true);
    }
  }
});

test("workout diary preserves core record order, effort details, loads and escaping", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const fixture = {
    status: "ready",
    items: [
      {
        id: "w<1>",
        revision: 3,
        retracted: false,
        workout: {
          day: "2026-12-27",
          time: "09:05",
          kind: "mixed",
          notes: 'Synthetic <notes> & "quoted"',
          measurements: {
            durationSeconds: 3661,
            distanceM: "1234.50",
            avgHeartRateBpm: 142,
            caloriesKcal: "320.50",
          },
          efforts: [
            {
              type: "strength",
              name: "First effort",
              sets: [
                { reps: 5, load: { type: "bodyweight" } },
                { reps: 5, durationSeconds: 30, distanceM: "12.50", load: { type: "added", kg: "7.50" } },
                { reps: 3, load: { type: "assisted", kg: "12.50" } },
                { load: { type: "external", kg: "80" } },
              ],
            },
            {
              type: "cardio",
              name: "Second effort",
              measurements: { durationSeconds: 90, distanceM: "400" },
            },
            { type: "simple", name: "Third effort" },
            { type: "strength", name: "Fourth effort", sets: [{ load: { type: "external", kg: "55" } }] },
          ],
        },
      },
      { id: "retracted", revision: 2, retracted: true, reason: "Synthetic retraction" },
      { id: "missing", revision: 1, retracted: false },
    ],
  };
  for (const language of ["en", "hu"]) {
    const opened = await openDashboard(browser, { language, viewport: { width: 375, height: 760 } });
    t.after(() => opened.context.close());
    await opened.page.goto(origin + "/#overview");
    await opened.page.waitForFunction(() => Boolean(window.__workoutTest));
    const result = await opened.page.evaluate((fixture) => {
      const host = document.createElement("div");
      host.innerHTML = window.__workoutTest.workoutDiaryCard(fixture);
      return {
        html: host.innerHTML,
        text: host.textContent,
        names: [...host.querySelectorAll(".effortRow .effortMain > b")].map((el) => el.textContent),
        setLoads: [...host.querySelectorAll(".setRow .loadTag")].map((el) => el.textContent),
        setMetrics: [...host.querySelectorAll(".setRow .setMetrics")].map((el) => el.textContent),
        cardioText: host.querySelector(".effortMeasurements")?.textContent,
        entries: host.querySelectorAll(".workoutEntry").length,
        buttons: host.querySelectorAll("button").length,
      };
    }, fixture);
    assert.equal(result.entries, 1);
    assert.equal(result.buttons, 0);
    assert.match(result.text, /09:05/);
    assert.match(result.text, /Synthetic <notes> & "quoted"/);
    assert.doesNotMatch(result.html, /<notes>/);
    assert.match(result.html, /data-workout="w&lt;1&gt;"/);
    assert.equal(result.text.includes("retracted"), false);
    assert.equal(result.text.includes("missing"), false);
    assert.deepEqual(result.names, [
      "First effort",
      "Second effort",
      "Third effort",
      "Fourth effort",
    ]);
    assert.deepEqual(result.setLoads.length, 5);
    if (language === "en") {
      assert.match(result.text, /1 completed/);
      assert.match(result.text, /Mixed workout/);
      assert.deepEqual(result.setMetrics, ["5 reps", "5 reps · 30 s · 12.50 m", "3 reps"]);
      assert.match(result.text, /1 h 1 min 1 s · 1234\.50 m · 142 bpm · 320\.50 kcal/);
      assert.deepEqual(result.setLoads, [
        "Bodyweight",
        "Added load · 7.50 kg",
        "Assisted · 12.50 kg",
        "External load · 80 kg",
        "External load · 55 kg",
      ]);
      assert.equal(result.cardioText, "1 min 30 s · 400 m");
    } else {
      assert.match(result.text, /1 befejezve/);
      assert.match(result.text, /Vegyes edzés/);
      assert.deepEqual(result.setMetrics, ["5 ismétlés", "5 ismétlés · 30 mp · 12,50 m", "3 ismétlés"]);
      assert.match(result.text, /1 ó 1 perc 1 mp · 1234,50 m · 142 ütés\/perc · 320,50 kcal/);
      assert.deepEqual(result.setLoads, [
        "Saját testsúly",
        "Hozzáadott terhelés · 7,50 kg",
        "Támogatott · 12,50 kg",
        "Külső terhelés · 80 kg",
        "Külső terhelés · 55 kg",
      ]);
      assert.equal(result.cardioText, "1 perc 30 mp · 400 m");
    }
  }
});

test("overview shows the workout skeleton before sample data resolves", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const gate = Promise.withResolvers();
  const opened = await openDashboard(browser, { language: "en", delaySample: gate });
  t.after(() => opened.context.close());
  await opened.page.goto(origin + "/#overview");
  await opened.page.locator("#content .workoutDiaryCard.skeleton").waitFor();
  assert.equal(
    await opened.page.locator("#content .workoutDiaryCard.skeleton").getAttribute("aria-hidden"),
    "true",
  );
  assert.equal(await opened.page.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await opened.page.getByText("Could not load workouts.").count(), 0);
  gate.resolve();
  await opened.page.getByRole("heading", { name: "Workout diary", exact: true }).waitFor();
  await opened.page.getByText("Sample back squat").waitFor();
});

test("repeated workout cursor fails visibly instead of rendering partial results", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const record = (id, name) => ({
    id,
    revision: 1,
    retracted: false,
    workout: {
      day: "2026-12-27",
      kind: "strength",
      efforts: [{ type: "strength", name, sets: [{ reps: 5, load: { type: "bodyweight" } }] }],
    },
  });
  const opened = await connectedDashboard(browser, {
    language: "en",
    workouts: (query) =>
      query.cursor === "repeat-cursor"
        ? { items: [record("w2", "Synthetic partial second page")], nextCursor: "repeat-cursor" }
        : { items: [record("w1", "Synthetic partial first page")], nextCursor: "repeat-cursor" },
  });
  t.after(() => opened.context.close());
  const page = await opened.context.newPage();
  await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await page.goto(origin + "/#overview");
  const heading = page.getByRole("heading", { name: "Workout diary", exact: true });
  await heading.waitFor();
  const card = page.locator("#content section.card").filter({ has: heading });
  await card.getByText("Could not load workouts.").waitFor();
  assert.equal(await card.getByText("Synthetic partial first page").count(), 0);
  assert.equal(await card.getByText("Synthetic partial second page").count(), 0);
  assert.equal(await card.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await card.locator(".skeleton").count(), 0);
  assert.equal(await card.locator(".workoutEntry").count(), 0);
  const retry = card.getByRole("button", { name: "Try again" });
  assert.equal(await retry.isVisible(), true);
  assert.equal(await retry.getAttribute("data-workout-retry"), "");
  assert.deepEqual(
    opened.calls.filter((query) => query.view === "workouts"),
    [
      { view: "workouts", start: "2026-12-27" },
      { view: "workouts", start: "2026-12-27", cursor: "repeat-cursor" },
    ],
  );
  assert.equal(await page.getByRole("heading", { name: "Body weight", exact: true }).isVisible(), true);
});

test("connected workout diary paginates by day and separates empty, loading and failure states", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const record = (id, kind, name) => ({
    id,
    revision: 1,
    retracted: false,
    workout: {
      day: "2026-12-27",
      time: "07:00",
      kind,
      efforts:
        kind === "strength"
          ? [{ type: "strength", name, sets: [{ reps: 5, load: { type: "external", kg: "60" } }] }]
          : [{ type: "cardio", name, measurements: { durationSeconds: 600 } }],
    },
  });
  const hooks = {
    language: "en",
    failWorkouts: false,
    gate: null,
    workouts: (query) => {
      if (query.start === "2026-12-26") return { items: [], nextCursor: null };
      if (query.start !== "2026-12-27") return { items: [], nextCursor: null };
      if (!query.cursor) {
        return { items: [record("w1", "strength", "Synthetic first page")], nextCursor: "cursor-2" };
      }
      if (query.cursor === "cursor-2") {
        return { items: [record("w2", "cardio", "Synthetic second page")], nextCursor: null };
      }
      return { items: [], nextCursor: null };
    },
    beforeWorkouts: async () => {
      if (hooks.gate) await hooks.gate.promise;
    },
  };
  const opened = await connectedDashboard(browser, hooks);
  t.after(() => opened.context.close());
  const page = await opened.context.newPage();
  await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  const gate = Promise.withResolvers();
  hooks.gate = gate;
  await page.goto(origin + "/#overview");
  await page.locator("#content .workoutDiaryCard.skeleton").waitFor();
  assert.equal(await page.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await page.getByText("Could not load workouts.").count(), 0);
  hooks.gate = null;
  gate.resolve();
  const heading = page.getByRole("heading", { name: "Workout diary", exact: true });
  await heading.waitFor();
  const card = page.locator("#content section.card").filter({ has: heading });
  await card.getByText("Synthetic first page").waitFor();
  await card.getByText("Synthetic second page").waitFor();
  assert.deepEqual(
    await card.locator(".effortRow .effortMain > b").allTextContents(),
    ["Synthetic first page", "Synthetic second page"],
  );
  assert.match(await card.innerText(), /2 completed/);
  assert.deepEqual(
    opened.calls.filter((query) => query.view === "workouts"),
    [
      { view: "workouts", start: "2026-12-27" },
      { view: "workouts", start: "2026-12-27", cursor: "cursor-2" },
    ],
  );
  assert.equal(opened.calls.some((query) => "personId" in query), false);

  await page.click("#prev");
  await card.getByText("No completed workouts on this day.").waitFor();
  assert.equal(await card.locator(".skeleton").count(), 0);
  assert.equal(await card.getByText("Could not load workouts.").count(), 0);
  assert.deepEqual(
    opened.calls.filter((query) => query.view === "workouts").at(-1),
    { view: "workouts", start: "2026-12-26" },
  );

  await page.click("#next");
  await card.getByText("Synthetic first page").waitFor();
  hooks.failWorkouts = true;
  await page.click("#refresh");
  await card.getByText("Could not load workouts.").waitFor();
  assert.equal(await card.getByText("No completed workouts on this day.").count(), 0);
  assert.equal(await card.locator(".skeleton").count(), 0);
  assert.equal(await page.locator("[data-retry]").count(), 0);
  assert.equal(await page.getByRole("heading", { name: "Body weight", exact: true }).isVisible(), true);
  const retry = card.getByRole("button", { name: "Try again" });
  assert.equal(await retry.getAttribute("data-workout-retry"), "");
  hooks.failWorkouts = false;
  await retry.click();
  await card.getByText("Synthetic first page").waitFor();
  await card.getByText("Synthetic second page").waitFor();
  assert.equal(await card.getByText("Could not load workouts.").count(), 0);
});

test("dashboard builds Hungarian lookups from generated labels and localizes onboarding", async (t) => {
  const browser = await chromium.launch(launchOptions);
  t.after(() => browser.close());
  const { labels } = await import(pathToFileURL(asset("labels.js")).href);

  const opened = await openDashboard(browser, { language: "hu" });
  t.after(() => opened.context.close());
  await opened.page.goto(origin + "/#overview");
  await opened.page.waitForFunction(() => Boolean(window.__workoutTest?.t));
  const result = await opened.page.evaluate((labels) => {
    window.__workoutTest.setLanguage("hu");
    const mismatches = [];
    let checked = 0;
    for (const [field, english] of Object.entries(labels.en)) {
      if (!field.startsWith("web_")) continue;
      checked++;
      const got = window.__workoutTest.t(english);
      const expected = labels.hu[field].replace(/\{(\w+)\}/g, "");
      if (got !== expected) mismatches.push([field, english, got, expected]);
    }
    return {
      checked,
      mismatches,
      placeholder: window.__workoutTest.t("{count} reps", { count: 3 }),
      unknown: window.__workoutTest.t("Synthetic unknown key"),
    };
  }, labels);
  assert.equal(result.checked > 200, true);
  assert.deepEqual(result.mismatches, []);
  assert.equal(result.placeholder, labels.hu.web_reps_count.replace("{count}", "3"));
  assert.equal(result.unknown, "Synthetic unknown key");

  const onboarding = await openDashboard(browser, { language: "" });
  t.after(() => onboarding.context.close());
  await onboarding.page.goto(origin + "/#overview");
  await onboarding.page.locator("#auth .authcard h1").waitFor();
  const onboardingSpans = await onboarding.page
    .locator("#auth .authcard h1 span, #auth .authcard p.authText span")
    .evaluateAll((els) => els.map((el) => [el.lang, el.textContent]));
  assert.deepEqual(onboardingSpans, [
    ["en", labels.en.web_choose_language],
    ["hu", labels.hu.web_choose_language],
    ["en", labels.en.web_language_picker_help],
    ["hu", labels.hu.web_language_picker_help],
  ]);
});
