# OpenHealth

The Blood workspace contains a [web dashboard](#web-dashboard) and local stdio MCP server for [weight](wiki/concepts/weight.md), [laboratory reports](wiki/concepts/lab.md), [meals](wiki/concepts/meal.md) and [medications](wiki/concepts/medication.md). Each domain keeps its interface, SQLite implementation and tests under [core](openhealth/packages/core/).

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

## Web dashboard

From `openhealth/`, run `blood run openhealth.web.main` and open [127.0.0.1:8787](http://127.0.0.1:8787). With `OPENHEALTH_PERSON` unset, the dashboard shows labeled fictional data without opening a database.

For a personal dashboard, set the exact `personId` used by MCP and its existing database path before starting the app:

```sh
OPENHEALTH_DB=/absolute/path/to/openhealth.sqlite3 \
OPENHEALTH_PERSON=your-person-id \
blood run openhealth.web.main
```

The [Blood server](openhealth/apps/web/main.blood) renders the [dashboard shell](openhealth/apps/web/page.blood) with [Blood Web](https://github.com/anomalyco/blood-web). It serves CSS and JavaScript from `apps/web/public` (override the asset directory with `OPENHEALTH_PUBLIC`). After changing the shell, run `blood run openhealth.web.main -- --export-html` from `openhealth/` and include the generated `apps/web/public/index.html` for the cloud dashboard.

The local dashboard uses the same domain services and SQLite layers as MCP. The web API only reads the configured profile. The SQLite layers may initialize tables and indexes on startup. The dashboard reuses successful reads for 45 seconds within a tab, keeping at most 100 results in memory. Refresh clears them immediately, so use it after recording changes through MCP. Signing out clears the dashboard and cache in open tabs.

- Review 7-, 30- and 90-day weight trends using the browser's local dates.
- Select a day to see meal details and nutrient totals by the meal's recorded local date. The ring estimates relative energy from protein, carbohydrate and fat at 4/4/9 kcal per gram. The center shows reported energy.
- Browse lab reports independently of the selected day. Filter reports by lab flags and search within a report.
- On the Medications tab, review the selected day's dose checklist, active regimens, course progress, recorded adherence and streaks, last intake and a monthly intake calendar. This dashboard is read-only; record or change medication events through MCP.

Only use the loopback server on a trusted host. It has no login of its own. See [private local Cloudflare ingress](openhealth/infra/README.md) for the optional Thermite Tunnel stack, or [cloud Durable Objects deployment](openhealth/cloud/README.md) for the multi-tenant Worker + D1 + per-tenant SQLite Durable Object implementation.

### Language

Choose **English** or **Magyar** the first time you open the dashboard. Use the profile button → **Language** to change it later. Before sign-in the page uses your browser language when supported. MCP defaults to English until you choose. Tool names, JSON fields, enum values and your records stay unchanged.

- **Local:** the dashboard and stdio MCP share a `language` file (`en` or `hu`) in `$XDG_CONFIG_HOME/openhealth` or `~/.config/openhealth`. Set `OPENHEALTH_CONFIG_DIR` for both processes to override the directory. Restart stdio MCP after changing languages.
- **Cloud:** each verified account has its own preference across profiles. MCP uses it on the next request. Refresh your client's tool list if it caches descriptions. Apply [migration 0006](openhealth/cloud/migrations/0006_language.sql) before rolling out the Worker.

## Cloud deployment

For local testing of OpenHealth’s own email sign-in and OAuth server, see the [first-party demo](openhealth/cloud/README.md#openhealth-authentication-local-implementation).

The `openhealth/cloud` Worker uses OpenHealth email sign-in and OAuth, a D1 membership registry, one SQLite-backed Durable Object per tenant, and the Blood Wasm package (`openhealth/packages/wasm`) for shared event storage, validation and calculations. The native and cloud servers use the same [Blood tool handlers](openhealth/packages/tools/). The Worker serves the same dashboard assets and an authenticated Streamable HTTP MCP endpoint with 39 tools. See [openhealth/cloud/README.md](openhealth/cloud/README.md) for build, test, deploy and security steps. The live deployment uses [invitation-only email PIN sign-in](openhealth/cloud/README.md#invite-only-browser-registration) and EU storage. See [OpenCode sign-in](openhealth/cloud/README.md#opencode-sign-in) for remote MCP OAuth. No health records were imported.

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

See [lab rules](wiki/concepts/lab.md) for identity, corrections, ranges and limits. Run `blood test packages/core/lab/` and `blood test apps/mcp/` from `openhealth/` for targeted tests. Cloud tests run with `cd openhealth/cloud && npm test` after building `packages/wasm`.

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

## Medication tools

Medication tracking records plans and reported use only. OpenHealth does not choose a dose, give medical advice, send reminders or infer that an unlogged dose was taken. Use synthetic data with a pseudonymous person ID. Read the [medication rules](wiki/concepts/medication.md) for expected doses, revisions, outcomes and recorded adherence.

A regimen contains a name, category (`medicine` or `supplement`), optional strength, independent source (`prescribed`, `self_directed` or `unspecified`), exact dose (`amount` decimal and `unit`), a schedule with one or more local times, inclusive `startsOn`, optional inclusive `endsOn`, and an explicit supported `timeZone`. Schedules are either daily or on chosen weekdays. A 7-day course at 08:00 and 20:00 has 14 expected occurrences; a Monday/Wednesday/Friday habit has no weekend expectations. Time zones use bounded modern daylight-saving rules; unsupported identifiers and out-of-range dates are rejected rather than approximated.

| Tool | Arguments in addition to `personId` |
|---|---|
| `medication_set_regimen` | `requestId` and `regimen`; for an edit also `id` and current `revision` |
| `medication_end_regimen` | `requestId`, `id`, `revision`, optional inclusive `endsOn` (defaults to today in the regimen's time zone) |
| `medication_regimens` | Optional `status`: `active`, `ended`, `upcoming` or `all` |
| `medication_record_intake` | `requestId`, `occurredAt` (RFC 3339 with offset), and either `occurrenceId` (optionally with an overriding `dose`) or a `standalone` intake object |
| `medication_skip_dose` | `requestId` and `occurrenceId` |
| `medication_correct_record` | `requestId`, `recordId`, current `revision`; optional `reason` and `replacement` (`state`, optional `occurredAt` and `dose`); omit `replacement` to retract |
| `medication_schedule` | Inclusive local dates `from` and `to`, optional `regimenId` |
| `medication_history` | Optional `from`, `to`, `regimenId`, `includeRetracted`, `cursor`, `limit` |
| `medication_adherence` | Inclusive local dates `from` and `to`, optional `regimenId` |

Synthetic `medication_set_regimen` arguments for a twice-daily 7-day course:

```json
{
  "personId": "demo",
  "requestId": "demo-course-1",
  "regimen": {
    "name": "Synthetic course",
    "category": "medicine",
    "strength": "10 mg",
    "source": "prescribed",
    "dose": {"amount": "1", "unit": "tablet"},
    "schedule": {"type": "daily", "times": ["08:00", "20:00"]},
    "startsOn": "2026-01-01",
    "endsOn": "2026-01-07",
    "timeZone": "Europe/Berlin"
  }
}
```

Read expected occurrences with `medication_schedule`, then pass an occurrence ID to `medication_record_intake` or `medication_skip_dose`. An occurrence ID is stable in the form `<regimenId>:<YYYY-MM-DD>:<HH:MM>`. A taken scheduled dose defaults to the planned dose unless `dose` overrides it. A standalone intake uses `{"standalone":{"name":"Synthetic supplement","category":"supplement","source":"self_directed","dose":{"amount":"1","unit":"capsule"}}}` instead of `occurrenceId`; it appears in history and last intake but never in recorded adherence.

Each scheduled occurrence has at most one current outcome: taken, skipped or unlogged. An elapsed occurrence with no report stays unlogged and gives no evidence either way. Identical retries with the same `requestId` return the original record; a different payload under that ID conflicts. Edits require the current revision and preserve past expectations. Corrections and retractions append history rather than deleting the original event; a retracted record is hidden from active reads unless `includeRetracted` is true.

`medication_adherence` counts elapsed scheduled occurrences in the inclusive date range. It returns `expected`, `taken`, `skipped`, `unlogged` and `recordedAdherencePercent` (null when there are no elapsed expectations), plus `currentStreak`, `longestStreak`, `lastIntake` and per-course progress for regimens with an end date. Future occurrences and standalone intakes are excluded. Streaks are computed from elapsed scheduled doses within the requested date range. Days without expected doses do not break a streak; an elapsed skipped or unlogged dose does.

Supported time zones: UTC/Etc/UTC/GMT; Europe (London, Dublin, Lisbon, Berlin, Vienna, Zurich, Paris, Madrid, Rome, Amsterdam, Brussels, Stockholm, Oslo, Copenhagen, Warsaw, Prague, Budapest, Bratislava, Ljubljana, Zagreb, Belgrade, Helsinki, Athens, Bucharest, Sofia, Riga, Tallinn, Vilnius, Luxembourg); America (New_York, Toronto, Chicago, Denver, Los_Angeles, Vancouver, Phoenix, Anchorage); Pacific (Honolulu, Auckland); Australia (Sydney, Melbourne); Asia (Tokyo, Seoul, Shanghai, Hong_Kong, Singapore, Kolkata, Dubai); Africa/Johannesburg. Local dates on regimens and records are bounded to 2007-01-01 through 2099-12-31 (inclusive). When both date bounds are supplied, `medication_schedule` and `medication_history` are limited to 366 inclusive days; `medication_adherence` and course definitions are limited to 3660 inclusive days. Unsupported time zones fail with `InvalidTimeZone`.

Run `blood test packages/core/medication/` and `blood test apps/mcp/` from `openhealth/` for targeted tests. Cloud tests use the same tool handlers through Wasm and authenticated tenancy.
