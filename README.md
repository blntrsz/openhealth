# OpenHealth

The Blood workspace contains a local stdio MCP server for [weight](wiki/concepts/weight.md), [laboratory reports](wiki/concepts/lab.md) and [meals](wiki/concepts/meal.md). Each domain keeps its interface, SQLite implementation and tests under [core](openhealth/packages/core/).

## Run

With Blood 0.0.22 and Clang 16+ installed:

```sh
cd openhealth
blood pkg fetch
blood test
blood build openhealth.mcp.main
./mcp
```

Configure your MCP client to launch the built executable by absolute path. It reads newline-delimited JSON-RPC on stdin and writes responses on stdout. Set `OPENHEALTH_DB` to an absolute SQLite file path in an existing private directory for consistent storage across launches. The default is `openhealth.sqlite3` in the process working directory.

Use synthetic data for testing. The database is unencrypted and retains every correction. Anyone with access to the server can supply any person ID. The ID selects a history; the server does not authenticate callers or enforce access permissions.

## Weight tools

| Tool | Example arguments | Result |
|---|---|---|
| `weight.log` | `{"personId":"demo","kg":72.5}` | `id`, `kg`, `loggedAtMs` |
| `weight.adjust` | `{"personId":"demo","id":1,"kg":72.3}` | Corrected measurement with original ID and timestamp |
| `weight.getLatest` | `{"personId":"demo"}` | `measurement` or `{"measurement":null}` |
| `weight.list` | `{"personId":"demo"}` | `items` (up to 100, newest first) and `nextCursor` |

Use the ID returned by `weight.log` for adjustments. For another page, pass the previous `nextCursor` as `cursor` with the same `personId`. Stop when `nextCursor` is null. See [BR-001](wiki/concepts/weight.md#br-001-recording-and-correcting-weight) for examples and ordering rules.

## Lab tools

Review the original before calling `lab.log`. Provide structured results; PDF extraction and document storage stay outside the server. Use a pseudonymous person ID. The optional `documentRef` is an opaque reference.

Synthetic `lab.log` example:

```json
{
  "personId": "demo",
  "report": {
    "laboratory": "Example Lab",
    "externalId": "sample-001",
    "collectedAt": "2025-01-02T03:04:05Z",
    "observations": [
      {
        "id": "a",
        "biomarker": "example_serum",
        "specimen": "serum",
        "source": {"label": "Example", "value": ">1,230", "unit": "mg/l", "page": 1},
        "value": {"type": "quantity", "amount": "1.230", "comparator": ">", "unit": "mg/L"},
        "referenceRanges": [{"kind": "reference", "high": "1.00"}],
        "interpretation": "high"
      },
      {
        "id": "b",
        "source": {"label": "Screen", "value": "Negative"},
        "value": {"type": "coded", "code": "negative"}
      }
    ]
  }
}
```

Every tool takes `personId`. Treat report IDs and cursors as opaque strings. Use the current revision from `lab.get` for edits.

| Tool | Additional arguments | Result |
|---|---|---|
| `lab.log` | `report` | Original `reportId` and `revision`, including on identical retry |
| `lab.get` | `reportId` | Current report and revision |
| `lab.adjust` | `reportId`, `revision`, complete replacement `observation` with existing ID, `reason` | New revision |
| `lab.retract` | `reportId`, `revision`, `reason` | Final revision; retained in storage, hidden from active reads |
| `lab.list` | — | Active report summaries |
| `lab.history` | `biomarker` | Matching observations grouped by report |
| `lab.getLatest` | `biomarker` | Newest matching report entry as `item`, or null |
| `lab.search` | `query` | Matches on recorded labels, biomarker keys or LOINC codes |
| `lab.flagged` | — | Observations explicitly marked high, low, abnormal or critical |

List, history, search and flagged accept `limit` (1–100 reports) and `cursor`. Follow `nextCursor` until null. An entry's `count` is the report's total observation count. Only the matching observations appear in filtered reads. A page may end early to bound the response size.

See [lab rules](wiki/concepts/lab.md) for identity, corrections, ranges and limits. Run `blood test packages/core/lab/` and `blood test apps/mcp/` from `openhealth/` for targeted tests.

## Meal tools

Search the person's catalog before creating an ingredient or recipe. Use `source.type: "llm_estimate"` for estimated nutrition. Supply decimals as numbers or decimal strings; responses use strings. The server calculates totals. See [meal rules](wiki/concepts/meal.md) for missing nutrients, cooked yield, revisions and dates.

| Tools | Arguments in addition to `personId` |
|---|---|
| `ingredient.create`, `recipe.create`, `meal.log` | `requestId` and the corresponding `ingredient`, `recipe` or `meal` |
| `ingredient.update`, `recipe.update`, `meal.adjust` | Same as creation plus `id` and current `revision`; replace the whole definition |
| `ingredient.archive`, `recipe.archive`, `meal.retract` | `requestId`, `id`, `revision` |
| `ingredient.get`, `recipe.get`, `meal.get` | `id`, optionally a historical `revision` |
| `ingredient.search`, `recipe.search` | `query` (empty for all), optional `cursor`, `limit` |
| `meal.preview` | `meal`; no write |
| `meal.list` | Optional `from`, `to`, `type`, `cursor`, `limit` |
| `meal.summary` | `from`, `to`, optional `groupBy` (`day` or `mealType`) |

Use a fresh request ID for each write and reuse it for retries. Pass `nextCursor` as `cursor` with the same filters until null. Limits are 1–100. Dates are local calendar days in `[from, to)`.

Synthetic `ingredient.create` arguments:

```json
{
  "personId": "demo",
  "requestId": "demo-sugar",
  "ingredient": {
    "name": "White sugar",
    "nutrition": {"kcal": 400, "protein": 0, "carbs": 100, "fat": 0},
    "source": {"type": "llm_estimate"},
    "portions": [{"id": "spoon", "name": "Tablespoon", "grams": 12, "estimated": true}]
  }
}
```

For `meal.log`, substitute the returned ingredient ID. Omit `requestId` for `meal.preview`.

```json
{
  "personId": "demo",
  "requestId": "demo-breakfast",
  "meal": {
    "type": "breakfast",
    "eatenAt": "2026-03-01T08:30:00+01:00",
    "items": [
      {"type": "ingredient", "ingredientId": "1", "quantity": {"type": "portion", "portionId": "spoon", "count": 1.5}}
    ]
  }
}
```

A recipe takes `name`, `ingredients` (each with `ingredientId`, optional `revision` and `quantity`) and `yield`, for example `{"grams":360,"portions":[{"id":"piece","name":"Pancake","count":6}]}`. Consume it with `{"type":"recipe","recipeId":"2","quantity":{"type":"batch","fraction":"1/3"}}` in the meal's `items`. Ingredient quantities support grams, kilograms, milliliters, liters and named portions. Recipe quantities support mass, named servings and batch fractions.
