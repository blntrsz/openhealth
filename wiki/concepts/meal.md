# Meals

A meal records one eating occasion for a person. See the [requirements and sources](../sources/meal.md), [MCP examples](../../README.md#meal-tools) and the [Blood service](../../openhealth/packages/core/meal/service.blood). The following rules distinguish the requested food model from implementation choices.

## BR-004: Ingredients and portions

The user requested metric measurements, nutrition per 100 g and ingredient-specific named portions in grams. Search before creating a food. Keep raw and cooked foods separate. The agent supplies energy (kcal), protein, carbohydrate and fat (g) and marks estimates as `llm_estimate`. Label, database and user values use `product_label`, `food_database` or `user_provided`. Preserve the source in a note when useful. OpenHealth does not verify estimates or fetch food data.

The [model](../../openhealth/packages/core/meal/model.blood) also accepts fiber, sugar, saturated fat and salt in grams. If any contributing food lacks an optional nutrient, omit that nutrient from the sum. Zero is a known value. Energy is supplied independently because label conventions differ. Use consistent carbohydrate definitions across the catalog.

For each ingredient, multiply its nutrients by edible grams / 100. A named portion scales by its own gram weight. For example, 1.5 spoons at 12 g each is 18 g. Liters and milliliters require the ingredient's `densityGPerMl`; never use a universal volume conversion. Mark estimated conversions via `densityEstimated` and portion `estimated`.

## BR-005: Recipes and consumption

A recipe references ingredient quantities. This version supports one level of composition. The batch total sums the inputs, assuming all nutrients are retained. For discarded liquid, drippings or other losses, use quantities representing the edible result. Weight change alone does not change the batch total.

Use `yield.grams` for finished edible mass and `yield.portions` for equal pieces. For a batch of six pancakes weighing 360 g, two pancakes, 120 g and a batch fraction of `1/3` have the same macros. The original ingredients might weigh 457.5 g. When finished weight is missing, use equal pieces or a fraction. With `yield: {}` only a batch fraction is available. The [calculation functions](../../openhealth/packages/core/meal/nutrition.blood) use decimals; round displayed totals to two decimal places after summing.

Implementation: [recipe validation](../../openhealth/packages/core/meal/rules.blood) checks each recipe component's quantity before catalog resolution. Grams, kilograms, milliliters and liters must be positive; a portion needs a valid keyed `portionId` and a positive count; `batch` is rejected with `InvalidQuantity`. Recipe consumption lines also accept batch fractions, grams, kilograms and portions, while volume quantities fail `InvalidQuantity`. The Wasm `openhealth_meal_validate_recipe` export calls the same validator; [Wasm tests](../../openhealth/packages/wasm/api_tests.blood) and [Wasm contract tests](../../openhealth/cloud/test/wasm-contract.test.mjs) cover negative quantities, batch components and blank names.

## BR-006: Diary history and retries

Meal types are breakfast, lunch, dinner and snack. Multiple meals of one type are allowed. Use the actual eating time with an RFC 3339 offset. The [queries](../../openhealth/packages/core/meal/query.blood) order by instant, breaking ties by event sequence. Date filters use the day printed in each timestamp, including `from` and excluding `to`. For example, `2026-03-01T00:15:00+01:00` belongs to March 1. An empty summary has count zero, null total and no groups.

Implementation choices: catalogs are personal. The [event store](../../openhealth/packages/core/meal/sqlite.blood) pins ingredient revisions in recipes and pins recipe and ingredient revisions in meals. It saves unrounded calculations with each event. Editing an ingredient leaves existing recipes unchanged. Update the recipe without the component revision to pick up the latest ingredient. To keep a preview reproducible, log its resolved `entry` with revisions intact. Each native [`Meal.Sqlite`](../../openhealth/packages/core/meal/query.blood) call runs inside a session-serialized transaction (`BEGIN IMMEDIATE` for writes, `BEGIN` for reads). Failed commit or rollback cleanup poisons the session so later calls return `Storage`; when cleanup succeeds, the original domain error is preserved.

Reuse a `requestId` only for an identical retry by the same person. A retry returns the original record even after later changes. To update, send the complete replacement and expected revision. Archive or retract to hide an item from current views. Explicit revision reads still access retained history. `personId` scopes queries; anyone with access to the local server can supply any ID. See [storage limitations](../../README.md#run).

[Domain tests](../../openhealth/packages/core/meal/meal_tests.blood), [rule tests](../../openhealth/packages/core/meal/rules_tests.blood) and [nutrition tests](../../openhealth/packages/core/meal/nutrition_tests.blood) cover catalog replay, transaction poisoning, legacy Worker command replay, validation and calculations. [Food tool tests](../../openhealth/packages/tools/food_tests.blood), [Wasm tests](../../openhealth/packages/wasm/api_tests.blood), [Wasm contract tests](../../openhealth/cloud/test/wasm-contract.test.mjs) and [MCP tests](../../openhealth/apps/mcp/server_tests.blood) cover adapters. Weekly review: [Weekly health review](weekly-health-review.md). · [Index](../index.md)
