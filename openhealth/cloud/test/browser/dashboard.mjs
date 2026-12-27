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
