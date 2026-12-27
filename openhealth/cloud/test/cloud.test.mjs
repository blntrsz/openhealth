import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

async function mint(c, tenantId, personId, email, role = "owner") {
  await c.seed({ email, tenantId, personId, role });
  return { email, personId, token: c.auth.sign(email) };
}

async function ok(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, undefined, `${name}: ${JSON.stringify(result)}`);
  return result.structuredContent;
}

async function err(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, true, `${name} should fail: ${JSON.stringify(result)}`);
  return result.content?.[0]?.text ?? "";
}

function ingredient(name, nutrition, extra = {}) {
  return { name, nutrition: { protein: 0, carbs: 0, fat: 0, ...nutrition }, source: { type: "product_label" }, ...extra };
}

test("OpenHealth cloud: auth, tenant isolation, weight, lab, meal and MCP", async (t) => {
  const c = await createCloud();
  try {
    await t.test("health is public and auth rejects missing or invalid tokens", async () => {
      assert.equal((await c.request("/health")).status, 200);
      assert.equal((await c.request("/api/view", { method: "POST", body: { view: "weight" } })).status, 401);
      assert.equal((await c.request("/api/view", { method: "POST", token: "not-a-jwt", body: { view: "weight" } })).status, 401);
      const signer = c.auth;
      const bad = [
        signer.sign("nobody@example.test", { aud: "wrong" }),
        signer.sign("nobody@example.test", { iss: "https://wrong.cloudflareaccess.com" }),
        signer.sign("nobody@example.test", { exp: Math.floor(Date.now() / 1000) - 10 }),
      ];
      for (const token of bad) {
        const r = await c.request("/api/view", { method: "POST", token, body: { view: "weight" } });
        assert.equal(r.status, 401, r.text);
      }
      const noMembership = signer.sign("stranger@example.test");
      const denied = await c.request("/api/view", { method: "POST", token: noMembership, body: { view: "weight" } });
      assert.equal(denied.status, 403, denied.text);
    });

    await t.test("weight lifecycle, validation, and tenant/person isolation", async () => {
      const alice = await mint(c, "tenant-weight-a", "person-weight-a", "algebra@example.test");
      const bob = await mint(c, "tenant-weight-b", "person-weight-b", "bob@example.test");
      const a1 = await ok(c, alice.token, "weight.log", { kg: 70.5 });
      assert.equal(typeof a1.id, "number");
      assert.equal(a1.kg, 70.5);
      const adjusted = await ok(c, alice.token, "weight.adjust", { id: a1.id, kg: 71.5 });
      assert.equal(adjusted.kg, 71.5);
      assert.equal(adjusted.loggedAtMs, a1.loggedAtMs);
      const latest = await ok(c, alice.token, "weight.getLatest");
      assert.equal(latest.measurement.kg, 71.5);
      const second = await ok(c, alice.token, "weight.log", { kg: 72 });
      const page = await ok(c, alice.token, "weight.list");
      assert.deepEqual(page.items.map((x) => x.id), [second.id, a1.id]);
      assert.equal(page.items[1].kg, 71.5);
      assert.equal(page.nextCursor, null);
      await err(c, alice.token, "weight.log", { kg: 0 });
      await err(c, alice.token, "weight.adjust", { id: 999, kg: 70 });
      const b1 = await ok(c, bob.token, "weight.log", { kg: 80 });
      assert.equal(b1.id, 1, "IDs may repeat across separate tenant objects");
      assert.equal((await ok(c, bob.token, "weight.list")).items[0].kg, 80);
      assert.equal((await ok(c, alice.token, "weight.list")).items.length, 2);
      const wrongPerson = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        headers: { "X-OpenHealth-Person": bob.personId },
        body: { view: "weight" },
      });
      assert.equal(wrongPerson.status, 403);
      const view = await c.request("/api/view", { method: "POST", token: alice.token, body: { view: "weight" } });
      assert.equal(view.status, 200);
      assert.equal(view.json.items[0].id, second.id);
    });

    await t.test("lab lifecycle preserves exact decimals, filters, revisions and retries", async () => {
      const lab = await mint(c, "tenant-lab", "person-lab", "lab@example.test");
      const report = {
        laboratory: "Example Lab",
        externalId: "sample-1",
        collectedAt: "2025-01-02T03:04:05Z",
        notes: "synthetic panel",
        observations: [
          {
            id: "a",
            biomarker: "marker",
            source: { label: "Test Marker", value: ">1,230", unit: "u", page: 1 },
            value: { type: "quantity", amount: "1.230", comparator: ">", unit: "mg/L" },
            referenceRanges: [{ kind: "reference", high: "1.00" }],
            interpretation: "high",
          },
          {
            id: "b",
            source: { label: "Screen", value: "Negative" },
            value: { type: "coded", code: "negative" },
            interpretation: "normal",
          },
          {
            id: "c",
            biomarker: "other",
            source: { label: "Free text", value: "see note" },
            value: { type: "text", text: "free text" },
          },
        ],
      };
      const first = await ok(c, lab.token, "lab.log", { report });
      assert.deepEqual(first, { reportId: "1", revision: 1 });
      assert.deepEqual(await ok(c, lab.token, "lab.log", { report: { ...report, notes: "synthetic panel" } }), first);
      await err(c, lab.token, "lab.log", { report: { ...report, notes: "changed" } });

      const got = await ok(c, lab.token, "lab.get", { reportId: "1" });
      assert.equal(got.revision, 1);
      assert.equal(got.report.observations[0].source.value, ">1,230");
      assert.equal(got.report.observations[0].value.amount, "1.230");
      assert.equal(got.report.observations[0].value.unit, "mg/L");
      assert.equal(got.report.observations[1].value.code, "negative");

      const history = await ok(c, lab.token, "lab.history", { biomarker: "marker" });
      assert.equal(history.items.length, 1);
      assert.equal(history.items[0].count, 3);
      assert.deepEqual(history.items[0].observations.map((o) => o.id), ["a"]);
      assert.equal((await ok(c, lab.token, "lab.flagged")).items.length, 1);
      assert.equal((await ok(c, lab.token, "lab.flagged")).items[0].observations.length, 1);
      assert.equal((await ok(c, lab.token, "lab.search", { query: "screen" })).items[0].observations[0].id, "b");
      const latest = await ok(c, lab.token, "lab.getLatest", { biomarker: "marker" });
      assert.equal(latest.item.reportId, "1");

      await err(c, lab.token, "lab.adjust", { reportId: "1", revision: 9, reason: "stale", observation: { ...report.observations[0], interpretation: "normal" } });
      const correction = await ok(c, lab.token, "lab.adjust", {
        reportId: "1",
        revision: 1,
        reason: "reviewed",
        observation: { ...report.observations[0], interpretation: "normal" },
      });
      assert.deepEqual(correction, { reportId: "1", revision: 2 });
      assert.equal((await ok(c, lab.token, "lab.get", { reportId: "1" })).revision, 2);
      assert.equal((await ok(c, lab.token, "lab.flagged")).items.length, 0);
      await err(c, lab.token, "lab.adjust", { reportId: "1", revision: 1, reason: "stale again", observation: report.observations[0] });

      const retracted = await ok(c, lab.token, "lab.retract", { reportId: "1", revision: 2, reason: "wrong sample" });
      assert.deepEqual(retracted, { reportId: "1", revision: 3 });
      assert.deepEqual((await ok(c, lab.token, "lab.list")).items, []);
      assert.deepEqual((await ok(c, lab.token, "lab.flagged")).items, []);
      await err(c, lab.token, "lab.get", { reportId: "1" });
      await err(c, lab.token, "lab.retract", { reportId: "1", revision: 2, reason: "stale retry" });

      await err(c, lab.token, "lab.log", {
        report: { ...report, externalId: "bad-decimal", observations: [{ ...report.observations[0], value: { type: "quantity", amount: "1,23" } }] },
      });
      await err(c, lab.token, "lab.log", {
        report: { ...report, externalId: "bad-link", observations: [{ ...report.observations[0], links: [{ kind: "derived_from", target: "missing" }] }] },
      });
    });

    await t.test("large lab responses cross the Wasm boundary; nanosecond cursors stay exact", async () => {
      const { token } = await mint(c, "large", "large", "large@example.test");
      const report = {
        laboratory: "Synthetic", externalId: "later", collectedAt: "2026-02-01T10:00:00.000000002Z",
        notes: "x".repeat(300_000),
        observations: [{ id: "a", source: { label: "Test", value: "1" }, value: { type: "quantity", amount: "1" } }],
      };
      const later = await ok(c, token, "lab.log", { report });
      assert.deepEqual(await ok(c, token, "lab.log", { report }), later);
      const earlier = await ok(c, token, "lab.log", {
        report: { ...report, externalId: "earlier", collectedAt: "2026-02-01T10:00:00.000000001Z" },
      });
      const first = await ok(c, token, "lab.list", { limit: 1 });
      assert.equal(first.items[0].reportId, later.reportId);
      assert.ok(first.nextCursor);
      const second = await ok(c, token, "lab.list", { limit: 1, cursor: first.nextCursor });
      assert.equal(second.items[0].reportId, earlier.reportId);
      assert.equal(second.nextCursor, null);
      assert.equal((await ok(c, token, "lab.get", { reportId: later.reportId })).report.notes.length, 300_000);
      await err(c, token, "lab.log", { report: { ...report, externalId: "large", notes: "x".repeat(524_288) } });
      assert.equal((await ok(c, token, "lab.list")).items.length, 2);
    });

    await t.test("meal catalog, calculations, replay, revisions, summary and concurrency", async () => {
      const meal = await mint(c, "tenant-meal", "person-meal", "meal@example.test");
      const ingredients = [
        ingredient("Egg", { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, { portions: [{ id: "large", name: "Large egg", grams: 50 }] }),
        ingredient("Flour", { kcal: 364, protein: 10, carbs: 76, fat: 1 }),
        ingredient("Milk", { kcal: 61, protein: 3.2, carbs: 4.8, fat: 3.3 }, { densityGPerMl: 1.03, densityEstimated: true }),
        { name: "Sugar", nutrition: { kcal: 400, protein: 0, carbs: 100, fat: 0 }, source: { type: "llm_estimate" }, portions: [{ id: "spoon", name: "Tablespoon", grams: 12, estimated: true }] },
      ];
      const ids = [];
      for (let i = 0; i < ingredients.length; i += 1) {
        const record = await ok(c, meal.token, "ingredient.create", { requestId: `ingredient-${i}`, ingredient: ingredients[i] });
        assert.equal(record.revision, 1);
        ids.push(record.id);
      }
      assert.equal((await ok(c, meal.token, "ingredient.search", { query: "sugar" })).items.length, 1);
      await err(c, meal.token, "ingredient.create", { requestId: "bad-food", ingredient: { ...ingredients[0], nutrition: { kcal: -1, protein: 0, carbs: 0, fat: 0 } } });

      const recipe = await ok(c, meal.token, "recipe.create", {
        requestId: "recipe-1",
        recipe: {
          name: "Pancakes",
          ingredients: [
            { ingredientId: ids[0], quantity: { type: "portion", portionId: "large", count: 2 } },
            { ingredientId: ids[1], quantity: { type: "grams", amount: 100 } },
            { ingredientId: ids[2], quantity: { type: "milliliters", amount: 250 } },
          ],
          yield: { grams: 360, portions: [{ id: "piece", name: "Pancake", count: 6 }] },
        },
      });
      assert.equal(recipe.type, "recipe");
      assert.equal(recipe.revision, 1);
      assert.equal(recipe.recipe.ingredients[0].revision, 1);

      const entry = {
        type: "breakfast",
        eatenAt: "2026-03-01T08:30:00+01:00",
        items: [
          { type: "recipe", recipeId: recipe.id, quantity: { type: "portion", portionId: "piece", count: 2 } },
          { type: "ingredient", ingredientId: ids[3], quantity: { type: "portion", portionId: "spoon", count: 1 } },
        ],
      };
      const preview = await ok(c, meal.token, "meal.preview", { meal: entry });
      assert.equal(preview.total.nutrition.kcal, "269.36");
      assert.equal(preview.total.nutrition.protein, "10.28");
      assert.equal(preview.total.nutrition.carbs, "41.69");
      assert.equal(preview.total.nutrition.fat, "6.33");
      assert.equal(preview.total.estimated, true);
      assert.equal(preview.lines.length, 2);

      const logged = await ok(c, meal.token, "meal.log", { requestId: "breakfast-1", meal: entry });
      assert.equal(logged.type, "logged");
      assert.equal(logged.revision, 1);
      assert.equal(logged.total.nutrition.kcal, "269.36");
      assert.deepEqual(logged, await ok(c, meal.token, "meal.log", { requestId: "breakfast-1", meal: entry }));
      await err(c, meal.token, "meal.log", {
        requestId: "breakfast-1",
        meal: { ...entry, eatenAt: "2026-03-01T09:30:00+01:00" },
      });

      const updatedIngredient = await ok(c, meal.token, "ingredient.update", {
        requestId: "sugar-v2",
        id: ids[3],
        revision: 1,
        ingredient: { ...ingredients[3], portions: [{ id: "spoon", name: "Tablespoon", grams: 15, estimated: true }] },
      });
      assert.equal(updatedIngredient.revision, 2);
      assert.equal((await ok(c, meal.token, "ingredient.get", { id: ids[3], revision: 1 })).ingredient.portions[0].grams, "12");
      const afterEdit = await ok(c, meal.token, "meal.preview", { meal: entry });
      assert.equal(afterEdit.total.nutrition.kcal, "281.36");
      assert.equal((await ok(c, meal.token, "meal.get", { id: logged.id })).total.nutrition.kcal, "269.36");
      assert.deepEqual(await ok(c, meal.token, "meal.log", { requestId: "breakfast-1", meal: entry }), logged);

      const recipe2 = await ok(c, meal.token, "recipe.update", {
        requestId: "recipe-v2",
        id: recipe.id,
        revision: 1,
        recipe: {
          ...recipe.recipe,
          yield: { grams: 300, portions: [{ id: "piece", name: "Pancake", count: 6 }] },
        },
      });
      assert.equal(recipe2.revision, 2);
      assert.equal(recipe2.recipe.yield.grams, "300");
      assert.deepEqual(recipe2.recipe.ingredients.map((x) => x.revision), [1, 1, 1]);
      assert.equal((await ok(c, meal.token, "recipe.get", { id: recipe.id, revision: 1 })).recipe.yield.grams, "360");
      assert.equal((await ok(c, meal.token, "recipe.get", { id: recipe.id })).recipe.yield.grams, "300");

      const summary = await ok(c, meal.token, "meal.summary", { from: "2026-03-01", to: "2026-03-02", groupBy: "mealType" });
      assert.equal(summary.mealCount, 1);
      assert.equal(summary.total.nutrition.kcal, "269.36");
      assert.equal(summary.groups[0].key, "breakfast");
      const mealView = await c.request("/api/view", { method: "POST", token: meal.token, body: { view: "meals", start: "2026-03-01", end: "2026-03-02" } });
      assert.equal(mealView.status, 200);
      assert.equal(mealView.json.items.length, 1);
      assert.equal(mealView.json.items[0].total.nutrition.kcal, "269.36");
      const summaryView = await c.request("/api/view", { method: "POST", token: meal.token, body: { view: "summary", start: "2026-03-01", end: "2026-03-02" } });
      assert.equal(summaryView.json.mealCount, 1);
      assert.equal((await ok(c, meal.token, "meal.list", { from: "2026-03-01", to: "2026-03-02", type: "breakfast" })).items.length, 1);
      assert.equal((await ok(c, meal.token, "meal.list", { from: "2026-03-02", to: "2026-03-03" })).items.length, 0);

      const attempts = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          c.mcpCall(meal.token, "meal.adjust", {
            requestId: `adjust-${i}`,
            id: logged.id,
            revision: 1,
            meal: { ...entry, eatenAt: `2026-03-01T09:0${i}:00+01:00` },
          }),
        ),
      );
      assert.equal(attempts.filter((r) => !r.isError).length, 1);
      assert.equal(attempts.filter((r) => r.isError).length, 7);
      const current = await ok(c, meal.token, "meal.get", { id: logged.id });
      assert.equal(current.revision, 2);

      const retracted = await ok(c, meal.token, "meal.retract", { requestId: "retract-1", id: logged.id, revision: 2 });
      assert.equal(retracted.type, "removed");
      assert.equal(retracted.revision, 3);
      assert.equal((await ok(c, meal.token, "meal.list", { from: "2026-03-01", to: "2026-03-02" })).items.length, 0);
      const empty = await ok(c, meal.token, "meal.summary", { from: "2026-03-01", to: "2026-03-02", groupBy: "day" });
      assert.equal(empty.mealCount, 0);
      assert.equal(empty.total, null);
      assert.deepEqual(empty.groups, []);
      await err(c, meal.token, "meal.get", { id: logged.id });
      assert.deepEqual(await ok(c, meal.token, "meal.log", { requestId: "breakfast-1", meal: entry }), logged);
      assert.equal((await ok(c, meal.token, "meal.get", { id: logged.id, revision: 1 })).revision, 1);
      assert.equal((await ok(c, meal.token, "recipe.search", { query: "pancake" })).items.length, 1);
      for (const [kind, id, query] of [["recipe", recipe.id, "pancake"], ["ingredient", ids[3], "sugar"]]) {
        const archive = { requestId: `archive-${kind}`, id, revision: 2 };
        const removed = await ok(c, meal.token, `${kind}.archive`, archive);
        assert.equal(removed.type, "removed");
        assert.deepEqual(await ok(c, meal.token, `${kind}.archive`, archive), removed);
        assert.deepEqual((await ok(c, meal.token, `${kind}.search`, { query })).items, []);
        assert.equal((await ok(c, meal.token, `${kind}.get`, { id, revision: 2 })).revision, 2);
      }
      assert.deepEqual(await ok(c, meal.token, "meal.log", { requestId: "breakfast-1", meal: entry }), logged);
    });

    await t.test("meal numeric tokens retain native decimal precision and replay as strings", async () => {
      const { token } = await mint(c, "decimal", "decimal", "decimal@example.test");
      const food = ingredient("Exact", { kcal: "1.2300", protein: "0.123456789012345678" });
      const args = { requestId: "exact", ingredient: food };
      const body = JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "ingredient.create", arguments: args },
      }).replace('"1.2300"', "1.2300").replace('"0.123456789012345678"', "0.123456789012345678");
      const response = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body,
      });
      const result = (await response.json()).result.structuredContent;
      assert.equal(result.ingredient.nutrition.kcal, "1.2300");
      assert.equal(result.ingredient.nutrition.protein, "0.123456789012345678");
      assert.deepEqual(await ok(c, token, "ingredient.create", args), result);
      assert.deepEqual(await ok(c, token, "ingredient.create", {
        ...args, ingredient: { ...food, aliases: [], portions: [] },
      }), result);
      await err(c, token, "ingredient.create", {
        ...args, ingredient: { ...food, nutrition: { ...food.nutrition, protein: "0.123456789012345679" } },
      });
    });
    await t.test("MCP protocol, web views and dispatch validation", async () => {
      const api = await mint(c, "tenant-api", "person-api", "api@example.test");
      const init = await c.mcp(api.token, {
        jsonrpc: "2.0",
        id: "init-1",
        method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } },
      });
      assert.equal(init.status, 200);
      assert.equal(init.json.id, "init-1");
      assert.equal(init.json.result.protocolVersion, "2025-11-25");
      const list = await c.mcp(api.token, { jsonrpc: "2.0", id: 2, method: "tools/list" });
      assert.equal(list.json.result.tools.length, 39);
      for (const tool of list.json.result.tools) {
        assert.equal(tool.inputSchema.properties.personId, undefined, tool.name);
        assert.ok(!(tool.inputSchema.required ?? []).includes("personId"), tool.name);
      }
      const notification = await c.mcp(api.token, { jsonrpc: "2.0", method: "notifications/initialized" });
      assert.equal(notification.status, 202);
      assert.equal(notification.text, "");
      const batch = await c.mcp(api.token, [
        { jsonrpc: "2.0", id: 3, method: "ping" },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 4, method: "ping" },
      ]);
      assert.equal(batch.status, 200);
      assert.deepEqual(batch.json.map((r) => r.id), [3, 4]);
      for (const invalid of [{ jsonrpc: "1.0", id: 1 }, { jsonrpc: "2.0", id: {} }]) {
        const response = await c.mcp(api.token, {
          ...invalid, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } },
        });
        assert.equal(response.json.error.code, -32600);
      }
      assert.equal((await ok(c, api.token, "weight.getLatest")).measurement, null);
      const unknown = await c.mcp(api.token, { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "missing.tool", arguments: {} } });
      assert.equal(unknown.json.error.code, -32602);
      const parseError = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer " + api.token, "Content-Type": "application/json" },
        body: "{bad",
      });
      assert.equal((await parseError.json()).error.code, -32700);
      const badView = await c.request("/api/view", { method: "POST", token: api.token, body: { view: "nope" } });
      assert.equal(badView.status, 400);
      const extra = await c.request("/api/view", { method: "POST", token: api.token, body: { view: "weight", personId: "x" } });
      assert.equal(extra.status, 400);
      assert.deepEqual((await c.request("/api/view", { method: "POST", token: api.token, body: { view: "settings" } })).json, { connected: true });
    });
  } finally {
    await c.dispose();
  }
});

test("OpenHealth cloud: medication tracking, Wasm dispatch, isolation, concurrency and read-only views", async (t) => {
  const c = await createCloud();
  try {
    const med = await mint(c, "tenant-med", "person-med", "med@example.test");
    const baseRegimen = {
      name: "Synthetic Med A",
      category: "medicine",
      strength: "10 mg",
      source: "prescribed",
      dose: { amount: "1.5", unit: "tablet" },
      schedule: { type: "daily", times: ["08:00", "20:00"] },
      startsOn: "2026-01-01",
      endsOn: "2026-01-07",
      timeZone: "Europe/Berlin",
    };
    let firstRecord;
    let overrideRecord;
    let skipRecord;
    let standaloneRecord;

    await t.test("regimen schedule, validation messages, intake lifecycle and adherence", async () => {
      const created = await ok(c, med.token, "medication_set_regimen", {
        requestId: "regimen-1",
        regimen: baseRegimen,
      });
      assert.deepEqual(created, { id: "1", revision: 1, ...baseRegimen });
      assert.deepEqual(
        await ok(c, med.token, "medication_set_regimen", { requestId: "regimen-1", regimen: baseRegimen }),
        created,
      );

      const schedule = await ok(c, med.token, "medication_schedule", {
        from: "2026-01-01",
        to: "2026-01-08",
      });
      assert.equal(schedule.items.length, 14);
      assert.deepEqual(schedule.items.slice(0, 4).map((item) => item.scheduledAt), [
        "2026-01-01T08:00:00+01:00",
        "2026-01-01T20:00:00+01:00",
        "2026-01-02T08:00:00+01:00",
        "2026-01-02T20:00:00+01:00",
      ]);
      assert.equal(schedule.items.at(-1).occurrenceId, "1:2026-01-07:20:00");
      assert.equal(schedule.items.at(-1).scheduledAt, "2026-01-07T20:00:00+01:00");
      assert.ok(schedule.items.every((item) => item.localDate <= "2026-01-07"));
      assert.equal(schedule.items.some((item) => item.localDate === "2026-01-08"), false);
      assert.ok(schedule.items.every((item) => item.state === "unlogged" && item.dose.amount === "1.5"));

      assert.match(
        await err(c, med.token, "medication_set_regimen", {
          requestId: "bad-schedule",
          regimen: { ...baseRegimen, schedule: { type: "daily", times: ["25:00"] } },
        }),
        /schedule|HH:MM/i,
      );
      assert.match(
        await err(c, med.token, "medication_set_regimen", {
          requestId: "bad-zone",
          regimen: { ...baseRegimen, timeZone: "Mars/Olympus" },
        }),
        /time zone/i,
      );
      assert.match(
        await err(c, med.token, "medication_set_regimen", {
          requestId: "bad-dose",
          regimen: { ...baseRegimen, dose: { amount: "0", unit: "tablet" } },
        }),
        /positive dose/i,
      );
      assert.match(
        await err(c, med.token, "medication_set_regimen", {
          requestId: "bad-date",
          regimen: { ...baseRegimen, startsOn: "2026-02-30" },
        }),
        /Invalid input/i,
      );
      assert.match(
        await err(c, med.token, "medication_set_regimen", {
          requestId: "id-only",
          id: "1",
          regimen: { ...baseRegimen, name: "Should not apply" },
        }),
        /Invalid input/i,
      );

      firstRecord = await ok(c, med.token, "medication_record_intake", {
        requestId: "record-1",
        occurrenceId: "1:2026-01-01:08:00",
        occurredAt: "2026-01-01T08:05:00+01:00",
      });
      assert.equal(firstRecord.id, "2");
      assert.equal(firstRecord.revision, 1);
      assert.equal(firstRecord.state, "taken");
      assert.equal(firstRecord.dose.amount, "1.5");
      assert.equal(firstRecord.occurrenceId, "1:2026-01-01:08:00");
      assert.equal(firstRecord.regimenId, "1");
      assert.equal(firstRecord.scheduledAt, "2026-01-01T08:00:00+01:00");
      assert.equal(firstRecord.occurredAt, "2026-01-01T08:05:00+01:00");
      assert.equal(firstRecord.localDate, "2026-01-01");
      assert.equal(firstRecord.retracted, false);

      assert.deepEqual(
        await ok(c, med.token, "medication_record_intake", {
          requestId: "record-1",
          occurrenceId: "1:2026-01-01:08:00",
          occurredAt: "2026-01-01T08:05:00+01:00",
        }),
        firstRecord,
      );
      assert.match(
        await err(c, med.token, "medication_record_intake", {
          requestId: "record-1",
          occurrenceId: "1:2026-01-01:08:00",
          occurredAt: "2026-01-01T08:06:00+01:00",
        }),
        /Conflicting/i,
      );
      assert.match(
        await err(c, med.token, "medication_record_intake", {
          requestId: "record-duplicate-outcome",
          occurrenceId: "1:2026-01-01:08:00",
          occurredAt: "2026-01-01T08:07:00+01:00",
        }),
        /Conflicting/i,
      );

      overrideRecord = await ok(c, med.token, "medication_record_intake", {
        requestId: "record-override",
        occurrenceId: "1:2026-01-01:20:00",
        dose: { amount: "2", unit: "tablet" },
        occurredAt: "2026-01-01T20:05:00+01:00",
      });
      assert.equal(overrideRecord.id, "3");
      assert.equal(overrideRecord.dose.amount, "2");

      standaloneRecord = await ok(c, med.token, "medication_record_intake", {
        requestId: "standalone-1",
        occurredAt: "2026-01-02T10:00:00+01:00",
        standalone: {
          name: "Synthetic Vitamin D",
          category: "supplement",
          source: "self_directed",
          dose: { amount: "1", unit: "drop" },
        },
      });
      assert.equal(standaloneRecord.id, "4");
      assert.equal(standaloneRecord.occurrenceId, undefined);
      assert.equal(standaloneRecord.regimenId, undefined);
      assert.equal(standaloneRecord.scheduledAt, undefined);
      assert.equal(standaloneRecord.localDate, "2026-01-02");
      assert.equal(standaloneRecord.dose.unit, "drop");

      assert.match(
        await err(c, med.token, "medication_record_intake", {
          requestId: "standalone-with-dose",
          occurredAt: "2026-01-02T10:05:00+01:00",
          standalone: {
            name: "Synthetic Vitamin D",
            category: "supplement",
            source: "self_directed",
            dose: { amount: "1", unit: "drop" },
          },
          dose: { amount: "2", unit: "tablet" },
        }),
        /Invalid input/i,
      );

      skipRecord = await ok(c, med.token, "medication_skip_dose", {
        requestId: "skip-1",
        occurrenceId: "1:2026-01-03:08:00",
      });
      assert.equal(skipRecord.id, "5");
      assert.equal(skipRecord.state, "skipped");
      assert.equal(skipRecord.occurredAt, undefined);
      assert.equal(skipRecord.dose.amount, "1.5");
      assert.equal(skipRecord.scheduledAt, "2026-01-03T08:00:00+01:00");

      const correctedSkipped = await ok(c, med.token, "medication_correct_record", {
        requestId: "correct-skip",
        recordId: overrideRecord.id,
        revision: 1,
        reason: "synthetic correction",
        replacement: { state: "skipped" },
      });
      assert.equal(correctedSkipped.revision, 2);
      assert.equal(correctedSkipped.state, "skipped");
      assert.equal(correctedSkipped.occurredAt, undefined);
      assert.equal(correctedSkipped.dose.amount, "1.5");

      const correctedTaken = await ok(c, med.token, "medication_correct_record", {
        requestId: "correct-taken",
        recordId: overrideRecord.id,
        revision: 2,
        replacement: { state: "taken", occurredAt: "2026-01-01T20:10:00+01:00" },
      });
      assert.equal(correctedTaken.revision, 3);
      assert.equal(correctedTaken.state, "taken");
      assert.equal(correctedTaken.occurredAt, "2026-01-01T20:10:00+01:00");
      assert.equal(correctedTaken.dose.amount, "1.5");
      assert.match(
        await err(c, med.token, "medication_correct_record", {
          requestId: "correct-stale",
          recordId: overrideRecord.id,
          revision: 2,
          replacement: { state: "skipped" },
        }),
        /Conflicting|stale/i,
      );

      const retracted = await ok(c, med.token, "medication_correct_record", {
        requestId: "retract-1",
        recordId: overrideRecord.id,
        revision: 3,
        reason: "synthetic retraction",
      });
      assert.equal(retracted.revision, 4);
      assert.equal(retracted.retracted, true);
      assert.equal(retracted.reason, "synthetic retraction");
      assert.match(
        await err(c, med.token, "medication_correct_record", {
          requestId: "retract-again",
          recordId: overrideRecord.id,
          revision: 4,
        }),
        /No matching/i,
      );

      const activeHistory = await ok(c, med.token, "medication_history", {});
      assert.deepEqual(activeHistory.items.map((item) => item.id), ["5", "4", "2"]);
      assert.equal(activeHistory.nextCursor, null);
      assert.ok(activeHistory.items.every((item) => item.retracted === false));
      const fullHistory = await ok(c, med.token, "medication_history", { includeRetracted: true, limit: 100 });
      assert.equal(fullHistory.items.length, 4);
      const tombstone = fullHistory.items.find((item) => item.id === overrideRecord.id);
      assert.equal(tombstone.retracted, true);
      assert.equal(tombstone.revision, 4);
      assert.equal(tombstone.reason, "synthetic retraction");
      const regimenHistory = await ok(c, med.token, "medication_history", { regimenId: "1" });
      assert.deepEqual(regimenHistory.items.map((item) => item.id), ["5", "2"]);

      const afterRetract = await ok(c, med.token, "medication_schedule", {
        from: "2026-01-01",
        to: "2026-01-03",
      });
      const jan1Evening = afterRetract.items.find((item) => item.occurrenceId === "1:2026-01-01:20:00");
      assert.equal(jan1Evening.state, "unlogged");
      assert.equal(jan1Evening.recordId, undefined);
      const jan1Morning = afterRetract.items.find((item) => item.occurrenceId === "1:2026-01-01:08:00");
      assert.equal(jan1Morning.state, "taken");
      assert.equal(jan1Morning.recordId, "2");
      assert.equal(jan1Morning.actualDose.amount, "1.5");
      const jan3Morning = afterRetract.items.find((item) => item.occurrenceId === "1:2026-01-03:08:00");
      assert.equal(jan3Morning.state, "skipped");
      assert.equal(jan3Morning.recordId, "5");

      const adherence = await ok(c, med.token, "medication_adherence", {
        from: "2026-01-01",
        to: "2026-01-07",
      });
      assert.equal(adherence.expected, 14);
      assert.equal(adherence.taken, 1);
      assert.equal(adherence.skipped, 1);
      assert.equal(adherence.unlogged, 12);
      assert.equal(adherence.recordedAdherencePercent, "7.14");
      assert.equal(adherence.currentStreak, 0);
      assert.equal(adherence.longestStreak, 0);
      assert.deepEqual(adherence.lastIntake, {
        recordId: "4",
        name: "Synthetic Vitamin D",
        dose: { amount: "1", unit: "drop" },
        occurredAt: "2026-01-02T10:00:00+01:00",
      });
      assert.deepEqual(adherence.courses, [{
        regimenId: "1",
        name: "Synthetic Med A",
        startsOn: "2026-01-01",
        endsOn: "2026-01-07",
        totalExpected: 14,
        elapsedExpected: 14,
        taken: 1,
        skipped: 1,
        unlogged: 12,
        remaining: 0,
        recordedAdherencePercent: "7.14",
      }]);
      const scoped = await ok(c, med.token, "medication_adherence", {
        from: "2026-01-01",
        to: "2026-01-07",
        regimenId: "1",
      });
      assert.equal(scoped.lastIntake.recordId, "2");
      assert.equal(scoped.lastIntake.regimenId, "1");
      assert.equal(scoped.lastIntake.occurrenceId, "1:2026-01-01:08:00");
      assert.equal(scoped.expected, 14);

      const all = await ok(c, med.token, "medication_regimens", {});
      assert.equal(all.items.length, 1);
      assert.equal(all.items[0].id, "1");
      assert.equal(all.items[0].revision, 1);
      assert.equal(all.items[0].status, "ended");
      assert.equal(all.items[0].progress.totalExpected, 14);
      assert.equal(all.items[0].progress.taken, 1);
      assert.equal(all.items[0].progress.recordedAdherencePercent, "7.14");
      assert.deepEqual((await ok(c, med.token, "medication_regimens", { status: "active" })).items, []);
      assert.equal((await ok(c, med.token, "medication_regimens", { status: "ended" })).items.length, 1);
      assert.match(
        await err(c, med.token, "medication_regimens", { status: "unknown" }),
        /Invalid input/i,
      );
    });

    await t.test("medication schedule shifts UTC offsets across the Berlin DST transition", async () => {
      const dst = await mint(c, "tenant-med-dst", "person-med-dst", "med-dst@example.test");
      const regimen = await ok(c, dst.token, "medication_set_regimen", {
        requestId: "dst-regimen",
        regimen: {
          name: "Synthetic DST",
          category: "medicine",
          source: "prescribed",
          dose: { amount: "1", unit: "tablet" },
          schedule: { type: "daily", times: ["08:00"] },
          startsOn: "2026-03-28",
          endsOn: "2026-03-30",
          timeZone: "Europe/Berlin",
        },
      });
      assert.equal(regimen.id, "1");
      const schedule = await ok(c, dst.token, "medication_schedule", {
        from: "2026-03-28",
        to: "2026-03-30",
      });
      assert.deepEqual(schedule.items.map((item) => item.scheduledAt), [
        "2026-03-28T08:00:00+01:00",
        "2026-03-29T08:00:00+02:00",
        "2026-03-30T08:00:00+02:00",
      ]);
      assert.ok(schedule.items.every((item) => item.localTime === "08:00"));
      assert.equal(
        Date.parse(schedule.items[1].scheduledAt) - Date.parse(schedule.items[0].scheduledAt),
        23 * 3600 * 1000,
      );
      assert.equal(
        Date.parse(schedule.items[2].scheduledAt) - Date.parse(schedule.items[1].scheduledAt),
        24 * 3600 * 1000,
      );
    });

    await t.test("weekday regimens schedule only chosen weekdays", async () => {
      const weekly = await mint(c, "tenant-med-weekday", "person-med-weekday", "med-weekday@example.test");
      const regimen = await ok(c, weekly.token, "medication_set_regimen", {
        requestId: "weekday-regimen",
        regimen: {
          name: "Synthetic Weekday supplement",
          category: "supplement",
          source: "self_directed",
          dose: { amount: "1", unit: "capsule" },
          schedule: { type: "weekdays", weekdays: ["mon", "wed", "fri"], times: ["09:00"] },
          startsOn: "2026-01-01",
          endsOn: "2026-01-11",
          timeZone: "UTC",
        },
      });
      assert.equal(regimen.id, "1");
      const schedule = await ok(c, weekly.token, "medication_schedule", {
        from: "2026-01-01",
        to: "2026-01-11",
      });
      assert.deepEqual(schedule.items.map((item) => item.localDate), [
        "2026-01-02", "2026-01-05", "2026-01-07", "2026-01-09",
      ]);
      assert.ok(schedule.items.every((item) => item.localTime === "09:00"));
    });

    await t.test("regimen revisions preserve past expectations and ending rejects stale revisions", async () => {
      const edit = await mint(c, "tenant-med-edit", "person-med-edit", "med-edit@example.test");
      const addDays = (value, days) => {
        const date = new Date(value + "T00:00:00Z");
        date.setUTCDate(date.getUTCDate() + days);
        return date.toISOString().slice(0, 10);
      };
      const today = new Date().toISOString().slice(0, 10);
      const startsOn = addDays(today, -3);
      const endsOn = addDays(today, 3);
      const yesterday = addDays(today, -1);
      const original = {
        name: "Synthetic Edit",
        category: "medicine",
        source: "self_directed",
        dose: { amount: "1", unit: "tablet" },
        schedule: { type: "daily", times: ["08:00"] },
        startsOn,
        endsOn,
        timeZone: "UTC",
      };
      const created = await ok(c, edit.token, "medication_set_regimen", {
        requestId: "edit-create",
        regimen: original,
      });
      assert.equal(created.id, "1");
      assert.equal(created.revision, 1);
      const edited = await ok(c, edit.token, "medication_set_regimen", {
        requestId: "edit-update",
        id: "1",
        revision: 1,
        regimen: {
          ...original,
          name: "Synthetic Edit v2",
          dose: { amount: "2", unit: "tablet" },
          schedule: { type: "daily", times: ["09:00", "21:00"] },
        },
      });
      assert.equal(edited.revision, 2);
      assert.equal(edited.name, "Synthetic Edit v2");
      assert.deepEqual(edited.schedule.times, ["09:00", "21:00"]);
      assert.match(
        await err(c, edit.token, "medication_set_regimen", {
          requestId: "edit-stale",
          id: "1",
          revision: 1,
          regimen: { ...original, name: "Synthetic Edit stale" },
        }),
        /Conflicting|stale/i,
      );

      const schedule = await ok(c, edit.token, "medication_schedule", {
        from: startsOn,
        to: endsOn,
        regimenId: "1",
      });
      const past = schedule.items.filter((item) => item.localDate < today);
      const current = schedule.items.filter((item) => item.localDate >= today);
      assert.equal(past.length, 3);
      assert.ok(past.every((item) => item.localTime === "08:00" && item.regimenRevision === 1 && item.name === "Synthetic Edit"));
      assert.equal(current.length, 8);
      assert.ok(current.every((item) => item.regimenRevision === 2 && item.name === "Synthetic Edit v2"));
      assert.deepEqual(current.slice(0, 2).map((item) => item.localTime), ["09:00", "21:00"]);

      const ended = await ok(c, edit.token, "medication_end_regimen", {
        requestId: "edit-end",
        id: "1",
        revision: 2,
        endsOn: yesterday,
      });
      assert.equal(ended.revision, 3);
      assert.equal(ended.endsOn, yesterday);
      assert.equal(ended.name, "Synthetic Edit v2");
      assert.match(
        await err(c, edit.token, "medication_end_regimen", {
          requestId: "end-stale",
          id: "1",
          revision: 2,
          endsOn: yesterday,
        }),
        /Conflicting|stale/i,
      );
      const afterEnd = await ok(c, edit.token, "medication_schedule", {
        from: startsOn,
        to: endsOn,
        regimenId: "1",
      });
      assert.equal(afterEnd.items.length, 3);
      assert.ok(afterEnd.items.every((item) => item.localDate < today && item.localTime === "08:00"));
      const views = await ok(c, edit.token, "medication_regimens", { status: "ended" });
      assert.equal(views.items.length, 1);
      assert.equal(views.items[0].revision, 3);
      assert.equal(views.items[0].endsOn, yesterday);
      assert.equal(views.items[0].status, "ended");
    });

    await t.test("medication records are isolated between people and repeated IDs are safe across tenant objects", async () => {
      const alice = await mint(c, "tenant-med-iso", "person-med-iso-a", "med-iso-a@example.test");
      const bob = await mint(c, "tenant-med-iso", "person-med-iso-b", "med-iso-b@example.test");
      const regimen = {
        name: "Synthetic Iso",
        category: "medicine",
        source: "prescribed",
        dose: { amount: "1", unit: "tablet" },
        schedule: { type: "daily", times: ["08:00"] },
        startsOn: "2026-01-01",
        endsOn: "2026-01-02",
        timeZone: "UTC",
      };
      const created = await ok(c, alice.token, "medication_set_regimen", { requestId: "regimen-1", regimen });
      assert.equal(created.id, "1");
      const record = await ok(c, alice.token, "medication_record_intake", {
        requestId: "iso-record",
        occurrenceId: "1:2026-01-01:08:00",
        occurredAt: "2026-01-01T08:05:00Z",
      });
      assert.equal(record.id, "2");

      assert.deepEqual((await ok(c, bob.token, "medication_regimens", {})).items, []);
      assert.deepEqual((await ok(c, bob.token, "medication_schedule", { from: "2026-01-01", to: "2026-01-02" })).items, []);
      assert.deepEqual((await ok(c, bob.token, "medication_history", { includeRetracted: true })).items, []);
      const bobAdherence = await ok(c, bob.token, "medication_adherence", { from: "2026-01-01", to: "2026-01-02" });
      assert.equal(bobAdherence.expected, 0);
      assert.equal(bobAdherence.lastIntake, null);
      assert.match(
        await err(c, bob.token, "medication_end_regimen", { requestId: "bob-end", id: "1", revision: 1 }),
        /No matching/i,
      );
      assert.match(
        await err(c, bob.token, "medication_correct_record", { requestId: "bob-correct", recordId: "2", revision: 1 }),
        /No matching/i,
      );
      assert.match(
        await err(c, bob.token, "medication_skip_dose", {
          requestId: "bob-skip",
          occurrenceId: "1:2026-01-02:08:00",
        }),
        /No matching/i,
      );
      const bobRegimen = await ok(c, bob.token, "medication_set_regimen", { requestId: "regimen-1", regimen });
      assert.notEqual(bobRegimen.id, created.id);
      assert.equal(bobRegimen.revision, 1);
      const aliceSchedule = await ok(c, alice.token, "medication_schedule", { from: "2026-01-01", to: "2026-01-02" });
      assert.equal(aliceSchedule.items.find((item) => item.occurrenceId === "1:2026-01-01:08:00").state, "taken");
      assert.deepEqual((await ok(c, bob.token, "medication_history", {})).items, []);

      const carol = await mint(c, "tenant-med-other", "person-med-other", "med-other@example.test");
      const carolRegimen = await ok(c, carol.token, "medication_set_regimen", { requestId: "regimen-1", regimen });
      assert.equal(carolRegimen.id, "1");
      assert.equal(carolRegimen.revision, 1);
      const carolSchedule = await ok(c, carol.token, "medication_schedule", { from: "2026-01-01", to: "2026-01-02" });
      assert.equal(carolSchedule.items.length, 2);
      assert.ok(carolSchedule.items.every((item) => item.state === "unlogged"));
      assert.deepEqual((await ok(c, carol.token, "medication_history", {})).items, []);
      assert.equal(
        (await ok(c, alice.token, "medication_schedule", { from: "2026-01-01", to: "2026-01-02" }))
          .items.find((item) => item.occurrenceId === "1:2026-01-01:08:00").state,
        "taken",
      );
    });

    await t.test("concurrent medication intakes on one occurrence allow exactly one success", async () => {
      const race = await mint(c, "tenant-med-race", "person-med-race", "med-race@example.test");
      const created = await ok(c, race.token, "medication_set_regimen", {
        requestId: "race-regimen",
        regimen: {
          name: "Synthetic Race",
          category: "medicine",
          source: "prescribed",
          dose: { amount: "1", unit: "tablet" },
          schedule: { type: "daily", times: ["08:00"] },
          startsOn: "2026-01-01",
          endsOn: "2026-01-01",
          timeZone: "UTC",
        },
      });
      assert.equal(created.id, "1");
      const attempts = await Promise.all(
        Array.from({ length: 8 }, (_, i) => c.mcpCall(race.token, "medication_record_intake", {
          requestId: `race-${i}`,
          occurrenceId: "1:2026-01-01:08:00",
          occurredAt: "2026-01-01T08:05:00Z",
        })),
      );
      assert.equal(attempts.filter((result) => !result.isError).length, 1);
      const failures = attempts.filter((result) => result.isError);
      assert.equal(failures.length, 7);
      for (const failure of failures) {
        assert.match(failure.content[0].text, /Conflicting|active outcome/i);
      }
      const success = attempts.find((result) => !result.isError).structuredContent;
      assert.equal(success.state, "taken");
      const history = await ok(c, race.token, "medication_history", {});
      assert.equal(history.items.length, 1);
      assert.equal(history.items[0].id, success.id);
    });

    await t.test("configured medication views return data and reject invalid dates, tenants and persons", async () => {
      const medications = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medications" },
      });
      assert.equal(medications.status, 200, medications.text);
      assert.equal(medications.json.items.length, 1);
      assert.equal(medications.json.items[0].id, "1");
      assert.equal(medications.json.items[0].status, "ended");
      assert.equal(medications.json.items[0].progress.recordedAdherencePercent, "7.14");

      const schedule = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medicationSchedule", start: "2026-01-01", end: "2026-01-03" },
      });
      assert.equal(schedule.status, 200, schedule.text);
      assert.equal(schedule.json.items.length, 6);
      assert.equal(
        schedule.json.items.find((item) => item.occurrenceId === "1:2026-01-01:08:00").state,
        "taken",
      );
      assert.equal(
        schedule.json.items.find((item) => item.occurrenceId === "1:2026-01-01:20:00").state,
        "unlogged",
      );
      assert.equal(
        schedule.json.items.find((item) => item.occurrenceId === "1:2026-01-03:08:00").state,
        "skipped",
      );

      const history = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medicationHistory", start: "2026-01-01", end: "2026-01-03" },
      });
      assert.equal(history.status, 200, history.text);
      assert.deepEqual(history.json.items.map((item) => item.id), ["5", "4", "2"]);
      assert.equal(history.json.nextCursor, null);

      const adherence = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medicationAdherence", start: "2026-01-01", end: "2026-01-07" },
      });
      assert.equal(adherence.status, 200, adherence.text);
      assert.equal(adherence.json.expected, 14);
      assert.equal(adherence.json.taken, 1);
      assert.equal(adherence.json.skipped, 1);
      assert.equal(adherence.json.unlogged, 12);
      assert.equal(adherence.json.recordedAdherencePercent, "7.14");
      assert.equal(adherence.json.lastIntake.recordId, "4");

      for (const body of [
        { view: "medicationSchedule", start: "2026-02-30", end: "2026-03-01" },
        { view: "medicationSchedule", start: "2026-01-03", end: "2026-01-01" },
        { view: "medicationHistory", start: "2026-01-03", end: "2026-01-01" },
        { view: "medicationAdherence", start: "2026-02-30", end: "2026-03-01" },
      ]) {
        const bad = await c.request("/api/view", { method: "POST", token: med.token, body });
        assert.equal(bad.status, 400, JSON.stringify(body) + " " + bad.text);
        assert.equal(bad.json.error, "InvalidDate");
      }
      const missingDates = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medicationSchedule" },
      });
      assert.equal(missingDates.status, 400);
      assert.equal(missingDates.json.error, "InvalidInput");

      const wrongPerson = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        headers: { "X-OpenHealth-Person": "person-med-other" },
        body: { view: "medications" },
      });
      assert.equal(wrongPerson.status, 403);
      const personInBody = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medications", personId: "person-med-other" },
      });
      assert.equal(personInBody.status, 400);
      const tenantInBody = await c.request("/api/view", {
        method: "POST",
        token: med.token,
        body: { view: "medicationHistory", tenantId: "other" },
      });
      assert.equal(tenantInBody.status, 400);
      assert.equal(medications.headers.get("cache-control"), "no-store");
      assert.equal(medications.headers.get("x-content-type-options"), "nosniff");
    });
  } finally {
    await c.dispose();
  }
});
