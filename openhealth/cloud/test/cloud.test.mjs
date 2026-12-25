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
      assert.equal(list.json.result.tools.length, 30);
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
