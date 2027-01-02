# OpenHealth

The Blood workspace contains a [web dashboard](#web-dashboard) and local stdio MCP server for [weight](wiki/concepts/weight.md), [laboratory reports](wiki/concepts/lab.md), [meals](wiki/concepts/meal.md), [medications](wiki/concepts/medication.md), completed [workouts](wiki/concepts/workout.md) and a read-only [weekly review](wiki/concepts/weekly-health-review.md) that composes those records. Each domain keeps its interface, SQLite implementation and tests under [core](openhealth/packages/core/).

## Run

With Blood 0.0.28 and Clang 16+ installed (the workspace pins `toolchain: "0.0.28"`; Blood switches to that version automatically and downloads it if needed):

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

The local dashboard uses the same domain services and SQLite layers as MCP. The web API only reads the configured profile. The SQLite layers may initialize tables and add versioned indexes on startup, including additive weekly indexes on existing weight and medication stores without rebuilding existing event tables ([database operations](wiki/concepts/database.md#db-006-migration-safety)). The dashboard reuses successful reads for 45 seconds within a tab, keeping at most 100 results in memory. Refresh clears them immediately, so use it after recording changes through MCP. Signing out clears the dashboard and cache in open tabs.

- Review 7-, 30- and 90-day weight trends using the browser's local dates.
- Select a day to see meal details and nutrient totals by the meal's recorded local date. The ring estimates relative energy from protein, carbohydrate and fat at 4/4/9 kcal per gram. The center shows reported energy.
- Browse lab reports independently of the selected day. Filter reports by lab flags and search within a report. Switch between **Reports** and **Trends** (`#labs/trends`) in the Laboratory section, open a biomarker trend from an observation, and preserve the report or overview you return to. Trends searches and sorts recorded biomarkers, keeps per-profile favorites, and opens chart and history detail with 6-month, 1-year, 3-year, all-time and custom ranges. Incompatible or non-numeric results stay in the full history rather than being merged into the chart.
- On the Medications tab, review the selected day's dose checklist, active regimens, course progress, recorded adherence and streaks, last intake and a monthly intake calendar. This dashboard is read-only; record or change medication events through MCP.
- Review the selected day's completed workouts, ordered efforts and distinct load kinds. The Workout diary card is read-only and distinguishes loading, empty and failure states; record or change workouts through MCP.
- Open **Weekly review** (`#weekly/<monday>`) or the overview summary to read the composed week across domains with highlights and evidence, metrics, charts, an activity calendar and comparison/trend state. The script requests the browser time zone and falls back to UTC if the server rejects it. Day links open the existing diary with a return-to-week state. Configured profiles and cloud use the shared Blood weekly service; the unconfigured sample preview builds illustrative synthetic weekly data and calculations in JavaScript in [sample.js](openhealth/apps/web/public/sample.js). See [Weekly review](#weekly-review) for the contract and owner-approval proposals.

Only use the loopback server on a trusted host. It has no login of its own. See [private local Cloudflare ingress](openhealth/infra/README.md) for the optional Thermite Tunnel stack, or [cloud Durable Objects deployment](openhealth/cloud/README.md) for the multi-tenant Worker + D1 + per-tenant SQLite Durable Object implementation.

### Language

Choose **English** or **Magyar** the first time you open the dashboard. Use the profile button → **Language** to change it later. Before sign-in the page uses your browser language when supported. MCP defaults to English until you choose. Tool names, JSON fields, enum values and your records stay unchanged.

- **Local:** the dashboard and stdio MCP share a `language` file (`en` or `hu`) in `$XDG_CONFIG_HOME/openhealth` or `~/.config/openhealth`. Set `OPENHEALTH_CONFIG_DIR` for both processes to override the directory. Restart stdio MCP after changing languages.
- **Cloud:** each verified account has its own preference across profiles. MCP uses it on the next request. Refresh your client's tool list if it caches descriptions. Apply [migration 0006](openhealth/cloud/migrations/0006_language.sql) before rolling out the Worker.

## Cloud deployment

For local testing of OpenHealth’s own email sign-in and OAuth server, see the [first-party demo](openhealth/cloud/README.md#openhealth-authentication-local-implementation).

The `openhealth/cloud` Worker uses OpenHealth email sign-in and OAuth, a D1 membership registry, one SQLite-backed Durable Object per tenant, and the Blood Wasm package (`openhealth/packages/wasm`) for shared event storage, validation and calculations. The native and cloud servers use the same [Blood tool handlers](openhealth/packages/tools/). The Worker serves the same dashboard assets and an authenticated Streamable HTTP MCP endpoint. See [openhealth/cloud/README.md](openhealth/cloud/README.md) for build, test, deploy and security steps. The live deployment uses [invitation-only email PIN sign-in](openhealth/cloud/README.md#invite-only-browser-registration) and EU storage. See [OpenCode sign-in](openhealth/cloud/README.md#opencode-sign-in) for remote MCP OAuth. New browser and MCP sign-in lasts indefinitely, including during idle periods, with explicit sign-out, revocation and existing security preserved. New browser sessions use `auth_sessions.expires_at = -1` and a secure persistent 400-day cookie renewed during authenticated dashboard use via `/api/account`; legacy finite deadlines remain unchanged, are not renewed, and require no migration. New remote MCP authorizations never expire under [BR-006](wiki/concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations) with refresh rotation and independent revocation; grants issued before that change retain their original 24-hour cap and require one reauthorization after release. See [browser session lifetime](wiki/concepts/cloud-tenancy.md#br-007-non-expiring-browser-sessions) and [authorization lifetime](wiki/concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations). No health records were imported.

## Weekly review

The read-only `weekly_review` tool composes existing weight, meal, workout, medication and laboratory records. It stores no weekly snapshots: every call recalculates from current active records, so corrections and retractions affect historical weeks. The shared Blood service is [packages/core/weekly/service.blood](openhealth/packages/core/weekly/service.blood), [calendar.blood](openhealth/packages/core/weekly/calendar.blood), [comparison.blood](openhealth/packages/core/weekly/comparison.blood) and [activity.blood](openhealth/packages/core/weekly/activity.blood), backed by range reads in each owning domain slice ([weight](openhealth/packages/core/weight/sqlite.blood), [meal](openhealth/packages/core/meal/weekly.blood), [workout](openhealth/packages/core/workout/sqlite.blood), [medication](openhealth/packages/core/medication/weekly.blood) and [lab](openhealth/packages/core/lab/sqlite.blood)). Native MCP, Wasm/cloud and the configured dashboard view call the same service. The unconfigured sample preview in [sample.js](openhealth/apps/web/public/sample.js) is a synthetic JavaScript fixture with illustrative preview calculations, not the shared Blood reporting path.

**Proposal defaults:** Monday–Sunday weeks, UTC fallback, the same-day weight mean, equivalent partial-week comparisons, fixed eight-week trend and other PBR rules remain proposed defaults requiring owner approval; see [Weekly health review](wiki/concepts/weekly-health-review.md#implementation-2026-12-31) for the full rules, contract and owner-approval list.

Native stdio MCP requires `personId`. Cloud MCP omits `personId` from its schema and resolves the profile from authenticated membership.

| Tool | Arguments in addition to `personId` (local only) | Result |
|---|---|---|
| `weekly_review` | Optional `date`, `timeZone`, `comparison`, `comparisonDate` strings | Structured `Weekly.Report` |

- `date` is any `YYYY-MM-DD` local date in the reviewed week; it normalizes to Monday and defaults to today in the reporting zone. Supported Monday week starts are `2007-01-01` through `2099-12-21`; dates normalizing outside that range fail `InvalidDate`. Omit optional fields on the wire: the MCP schema declares `format: date` for `date`/`comparisonDate` and an enum for `comparison`, so cloud schema validation rejects empty strings in those fields before the shared adapter. The shared tool adapter itself treats empty optional strings as omitted, and an empty `timeZone` passes the schema and defaults to `UTC`.
- `timeZone` is a supported IANA zone from the bounded medication list; omitted or empty defaults to `UTC`.
- `comparison` is `previous_week` (default), `previous_four_weeks` or `selected_week`. `selected_week` requires `comparisonDate`, a local date normalizing to an earlier Monday-aligned week than the selected week; the comparison window preserves the selected elapsed portion. Unknown fields are rejected. There is no `trendWeeks` argument.
- Returned JSON has `period` (`weekStart`, `weekEndInclusive`, `weekEndExclusive`, `timeZone`, `status` = `completed`/`in_progress`/`future`, `elapsedDays`, `through`), `comparison`, `comparisonPeriods`, nullable `weight`, `nutrition`, `workouts`, `medications` and `labs`, `errors`, `trendErrors`, `metrics`, `highlights`, `trend`, `calendar` and `domains`. Failed domains are `null` with domain-prefixed errors (for example `medication.TooLarge`) while other domains still return. Historical trend read errors for weight, meals and workouts are reported separately in `trendErrors` without failing the report.
- `metrics` is an array of 22 keyed metrics with current, previous, change, relative percent where meaningful, contributing weeks (numeric 0–4; rendered `n/4`), `coverage`/`sampleSize` for the selected period, `baselineCoverage`/`baselineSampleSize` totals summed across comparable contributing baseline weeks (zero when no baseline contributes), common regimens and an optional reason.
- `highlights` has up to six deterministic structured codes with priority, neutral direction, `metricPointer`, bounded `sourceRefs` (at most 12), coverage, sample size and count/value facts; the dashboard localizes English/Hungarian sentences without recalculating.
- `trend` is fixed at eight Monday-aligned weekly points (seven prior weeks plus the selected week); it is not weight-only. Each point carries `weekStart`, `partial`, nullable `averageKg`, `averageKcal`, `averageProtein`, `sessions`, `nutritionDays` and `workoutDays` alongside the weight `days` and `count` fields. Historical points use full completed weeks; the currently selected in-progress week uses its elapsed portion and has `partial: true`. Weeks before `2007-01-01` or with no recorded data are intentional gaps (`null` metric averages, zero sessions/days/count, `partial: false`). Failed historical read domains also contribute absent values rather than calculated zeros, with the error disclosed in `trendErrors`.
- `trendErrors` lists deduplicated `weight.`, `meal.` and `workout.` errors from historical trend point reads and reused comparison baselines separately from selected-week `errors`; a historical baseline failure can appear in both when it also affects the selected comparison. Medication and laboratory errors are never added to `trendErrors`.
- `calendar` provides seven Monday–Sunday day cells with recorded/partial/none/scheduled/unlogged/future/unavailable states and bounded per-domain refs (at most 12 per day/domain). Medication days with both unlogged and known taken/skipped outcomes are `partial`; pure unlogged days stay `unlogged`. `domains` provides five availability entries (`future`, `available`, `empty`, `incomplete` for `TooLarge`, or `unavailable` with reason). A future week returns future calendar/domain states, empty metrics/highlights and no comparison periods.
- Overall recorded adherence (`medications.adherence`) counts all elapsed scheduled doses, while the compared `adherence` metric uses only common regimens with elapsed expectations in both periods and is always labelled as common-regimen comparison, including when only one regimen is common; the two rates must not be conflated.
- Payload and query bounds: lab, medication and workout weekly responses fail `TooLarge` above 524,288 bytes; weight and meal `refs` cap at 100 with `refsTruncated`; lab report bodies are read in 4-row chunks and prior biomarker search batches 50 keys with 4-row pages using stored-JSON biomarker prefilters before decoding matching reports. Medication weekly SQL reads in 32-row keyset pages: regimen snapshots use the additive `medication_snapshot_range` index ordered by `(effectiveFrom, entity, revision)` through the Sunday boundary, while scheduled and standalone record pages use the main `medication_history_date` index ordered by `(localDate, sortNs, seq)` across the week plus course-progress bounds; retracted and superseded records are excluded. `medication_record_range` is removed. Cloud dispatch output is 4 MiB, SQL replies 24 MiB, and local web request bodies stay under 2,048 bytes.
- Additive weekly indexes on existing version-2 stores: `weight_time` and `medication_snapshot_range` are created without rebuilding `weight_events` or `medication_events`, then recorded as `schema_meta` markers `weekly-index:weight_events = '1'` and `weekly-index:medication_events = '1'`. Fresh and version-1 upgrades create the indexes during schema rebuild and stamp the markers in the same transaction; existing version-2 stores backfill only the missing index and marker, unknown markers fail closed, failed backfill rolls back the index and marker, and once marked, later opens perform no index DDL (a manually dropped index is not auto-repaired).
- Weekly laboratory comparable changes follow the main biomarker-trend comparability and exact-value rules: same biomarker key, exact unit string, both sides with nonblank matching specimen and method (compacted into weekly observations as `specimen`/`method`), and an exact decimal quantity whose comparator is absent or `=`. Missing or blank specimen/method, different unit/specimen/method, censored or non-numeric values, and missing priors yield no comparable change; a same-key prior report with incompatible context resolves that biomarker as incomparable and stops the nearest-prior search.
- Standalone unscheduled medication and supplement intakes are returned in the medications payload's separate `standalone` array (`date`, `name`, `id`, `revision`, `category`, `dose`; active non-retracted standalone records ordered by date then ID) and shown separately in the medications section, outside scheduled-dose counts, per-regimen breakdown and recorded adherence; they are never classified as scheduled taken, skipped, unlogged or upcoming outcomes. Their days mark the medication calendar row `recorded` with `/medications/standalone/<i>` refs, and standalone-only periods are not an empty medications domain.
- Weekly laboratory activity links the original report detail (`#labs/<id>`) and, for every observation that has a biomarker key (not only flagged observations), the available biomarker trend detail (`#labs/trends/<key>`); unkeyed observations have no trend link.
- Dashboard presentation distinguishes overall recorded adherence from the compared common-regimen box in the medications section and labels both explicitly in glance/overview rows and highlights even when only one regimen is common; standalone intakes render in their own medications section. Four-week comparisons show `baselineCoverage`/`baselineSampleSize` totals, historical trend read failures render as separate `trendErrors` notices in the history section, and every keyed laboratory observation links to its biomarker trend.
- The dashboard route is `#weekly/<monday>?comparison=...&comparisonDate=...`. See the [wiki](wiki/concepts/weekly-health-review.md#implementation-2026-12-31) for the complete field list, payload bounds, prior biomarker filtering and owner-approval proposals.

Synthetic walkthrough: set `OPENHEALTH_DB` and record synthetic records, then call `weekly_review` with `{"personId":"demo","date":"2026-03-25","timeZone":"Europe/Budapest","comparison":"previous_week"}`. The report returns the exact 2026-03-23–2026-03-29 period and the domain sections; use `comparison` `previous_four_weeks` or `selected_week` with an earlier aligned `comparisonDate` for other baselines.

Tests and adapters: [shared weekly tool](openhealth/packages/tools/weekly.blood) and [tests](openhealth/packages/tools/weekly_tests.blood); [native MCP weekly handler](openhealth/apps/mcp/weekly.blood) and [server tests](openhealth/apps/mcp/server_tests.blood); [Wasm dispatch](openhealth/packages/wasm/host.blood), [error map](openhealth/packages/wasm/api.blood) and [tests](openhealth/packages/wasm/api_tests.blood); [core calendar tests](openhealth/packages/core/weekly/calendar_tests.blood), [comparison tests](openhealth/packages/core/weekly/comparison_tests.blood), [service tests](openhealth/packages/core/weekly/service_tests.blood), [integration tests](openhealth/packages/core/weekly/integration_tests.blood), [activity tests](openhealth/packages/core/weekly/activity_tests.blood), [meal weekly tests](openhealth/packages/core/meal/weekly_tests.blood), [medication weekly tests](openhealth/packages/core/medication/weekly_tests.blood), [medication weekly SQL tests](openhealth/packages/core/medication/weekly_sql_tests.blood) and [lab weekly tests](openhealth/packages/core/lab/weekly_tests.blood); additive weekly index migration coverage is in [native migration tests](openhealth/packages/core/internal/migration_tests.blood) and [hosted migration tests](openhealth/cloud/test/migration.test.mjs). Cloud coverage is in [weekly-view.test.mjs](openhealth/cloud/test/weekly-view.test.mjs), [check-parity.mjs](openhealth/cloud/scripts/check-parity.mjs) and the weekly browser case in [dashboard.mjs](openhealth/cloud/test/browser/dashboard.mjs); native web API tests are in [main_tests.blood](openhealth/apps/web/main_tests.blood) and the local browser suites are [weekly-review.mjs](openhealth/apps/web/test/weekly-review.mjs), [weekly-intakes.mjs](openhealth/apps/web/test/weekly-intakes.mjs) and [weekly-comparisons.mjs](openhealth/apps/web/test/weekly-comparisons.mjs).

Run `blood test` from `openhealth/` or target `packages/core/weekly/`, `packages/core/meal/`, `packages/core/medication/`, `packages/core/lab/`, `packages/tools/` and `apps/mcp/` for native checks. Browser suites are `node --test apps/web/test/weekly-review.mjs` and, from `openhealth/cloud`, `npm run test:dashboard`. Full gates are `blood check`, `blood lint`, `blood build openhealth.mcp.main`, `blood build openhealth.web.main`, cloud Wasm build, schema/web sync, `npm test` and `node scripts/check-parity.mjs ../mcp` as described in [openhealth/cloud/README.md](openhealth/cloud/README.md).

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
| `lab.biomarkers` | — | Alphabetical biomarker summaries with `nextCursor` |
| `lab.trend` | `biomarker` | Summary plus newest-first measurements and `nextCursor` |

List, history, search and flagged page reports. `lab.biomarkers` returns one summary per recorded biomarker key in ascending key order; `lab.trend` requires an exact key and returns its summary with measurements newest first. All accept `limit` (1–100, default 100) and `cursor`; follow `nextCursor` until null. Report entries keep the report's total observation count; a biomarker summary's `count` is all active measurements for the key. Only matching observations appear in filtered reads.

`lab.biomarkers` and `lab.trend` use a 524,288-byte soft page budget counted only over encoded `items` entries: encoded summaries for the overview and encoded measurements for a trend (the trend `summary` and response wrapper fields are excluded). At least one entry is always returned even when that single entry exceeds the budget; additional entries are added only while cumulative encoded item bytes stay within the budget, and `nextCursor` indicates more. Summary sparkline points are compacted to keep repeated observations small: source label/value/unit, specimen, LOINC and method are truncated to 256 bytes at UTF-8 boundaries, while section, notes, links and reference ranges are removed from sparkline points only. Summary `latest` and `previous` observations and trend history items remain complete. The favorite flag is overlaid from `lab_favorites` on every read and included when measuring the encoded summary, so toggling a favorite does not invalidate cached summaries.

Biomarker trends read a SQLite projection in `lab_observations`, maintained in the same transaction as imports, corrections and retractions. Initial projection work is on demand rather than at schema startup: the first write or read that needs synchronized metadata rebuilds from events in batches of 8 events, which also backfills legacy databases. A materialized summary cache in `lab_summary_cache` is filled on the first read of a key by scanning that key's projection rows in batches of 8 and is then reused. Writes invalidate cached summaries for both the report's old projected keys and its new keys in the same transaction, including key moves; a projection rebuild clears the profile's summary cache. Retracted reports are excluded; corrections appear after refresh. The summary is anchored to the latest active measurement for the key and includes fields `biomarker`, `latest`, `previous`, `count`, `aliases`, `favorite`, `change`, `percentChange`, `minimum`, `maximum` and `sparkline` (newest 12 comparable exact points, chronological, compacted). Measurements compare only when key, unit string, nonblank specimen and nonblank method match the anchor; incompatible series stay in history and are not combined. Exact decimal arithmetic uses two-decimal half-away-from-zero display: absolute `change` is latest minus previous; relative `percentChange` is omitted for a nonpositive previous baseline or a `%` unit, where the dashboard shows the absolute difference in percentage points (`pp`). Comparators other than `=`, non-numeric values and missing values are never treated as exact or zero. Minimum and maximum keep source precision, and reference ranges belong to individual observations.

Cursors validate against durable projection indexes instead of only active rows. `lab.biomarkers` checks its opaque key cursor against `lab_projection_keys`, and `lab.trend` validates its opaque `reportId:observationId` cursor against the base event and the exact `(profile, report, observation, biomarker)` association in `lab_projection_edges`; fabricated, cross-profile or cross-biomarker cursors fail. Those association tables are insert-only and are not cleared by corrections, retractions or projection rebuilds, so paging can resume past the last returned edge even if that report was subsequently retracted or its observation moved to another key. Returned results still come from the active projection. See [lab rules](wiki/concepts/lab.md#biomarker-trends) for requested behavior, proposed BR-004 and implementation details.

Favorites are stored per profile in the `lab_favorites(person_id, biomarker)` table through the dashboard's strict same-origin `POST /api/lab-favorite` endpoint (`{"biomarker","favorite"}`, `X-OpenHealth: write`). Preview mode keeps sample toggles in memory only and rejects writes; cloud uses the authenticated profile's tenant store. Favorites are not an advertised MCP tool.

Run `blood test packages/core/lab/`, `blood test packages/tools/`, `blood test apps/mcp/` and `blood test apps/web/` from `openhealth/` for targeted tests. Cloud tests run with `cd openhealth/cloud && npm test` after building `packages/wasm`. Domain tests in [projection_tests.blood](openhealth/packages/core/lab/projection_tests.blood) cover summary cache materialization, invalidation and favorite overlay, large-history cached pagination, compact sparkline bounds and durable cursor edges. Browser coverage is in [biomarker-trends.mjs](openhealth/apps/web/test/biomarker-trends.mjs) and [cloud dashboard browser tests](openhealth/cloud/test/browser/dashboard.mjs).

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

## Workout tools

A workout records one completed session for one profile. Record, review, correct and retract through MCP; the daily dashboard card is read-only. Dates, times, order and measurements stay as recorded, and missing details are never inferred. Bodyweight, external, added and assisted loads are distinct. Read the [workout rules](wiki/concepts/workout.md) for revision, retry, privacy and dashboard rules.

Local stdio tools take `personId` in every call. Cloud MCP resolves the profile from the authenticated membership; callers do not supply `personId` there. Use synthetic data with a pseudonymous profile.

| Tool | Arguments in addition to `personId` (local only) | Result |
|---|---|---|
| `record_workout` | `requestId`, `workout` | Receipt |
| `correct_workout` | `requestId`, `id`, current `revision`, `workout`, optional `reason` | Receipt |
| `retract_workout` | `requestId`, `id`, current `revision`, optional `reason` | Receipt |
| `list_workouts` | `day`, optional `cursor`, `limit` | Receipts for active workouts in first-submitted order as `items` and `nextCursor` |
| `workout_history` | optional `id`, `includeRetracted` (default `true`), `cursor`, `limit` | Revision receipts newest first, including tombstones by default, as `items` and `nextCursor` |

An entry requires `day` (`YYYY-MM-DD`), `kind` (`simple`, `strength`, `cardio` or `mixed`) and `efforts` (1–100). `time` (`HH:MM` or `HH:MM:SS`), `notes` and `measurements` are optional. Optional `measurements` hold positive `durationSeconds` (integer), `distanceM` (decimal), `avgHeartRateBpm` (integer) and `caloriesKcal` (decimal).

Each effort is one of `{type:"simple", name}`, `{type:"cardio", name, measurements?}` or `{type:"strength", name, sets}` with 1–100 `sets`. A set has optional positive `reps` (integer), `durationSeconds` (integer) and `distanceM` (decimal), plus optional `load: {type, kg?}` where `kg` is a decimal. Load `type` is `bodyweight`, `external`, `added` or `assisted`; `kg` is required for external, added and assisted loads and forbidden for bodyweight. A `mixed` workout requires at least two effort types.

Validation rejects unknown fields. A `simple` workout must contain exactly one `simple` effort; `strength` and `cardio` workouts require matching effort types; a strength set must include at least one field. `kg`, `distanceM` and `caloriesKcal` use `decimal.Decimal` wherever they appear, including set `distanceM` and load `kg`: inputs accept JSON numbers or decimal strings, receipts return decimal strings, and decimal strings are preferred for precise input. Decimal precision is limited to about 28 significant digits (scale 0–28), not arbitrary precision. For example, sending `"distanceM": "1500.1"` as a decimal string returns `"distanceM": "1500.1"` in the receipt; use strings when exact decimal digits matter. Positive values are finite and bounded: `kg` ≤ 1,000,000; `distanceM` ≤ 1,000,000,000; `caloriesKcal` ≤ 1,000,000; integer fields ≤ 9,007,199,254,740,991. Names are capped at 256 and notes/reasons at 2,000; an encoded request is capped at 262,144 bytes. `day` must be a valid calendar date and `time` must be 24-hour `HH:MM` or `HH:MM:SS`.

Writes return `{id, revision, retracted, workout?, reason?}`. The same person, `requestId` and change returns the original receipt; reusing the request ID for a different change conflicts. Retries and concurrent duplicates yield one workout. Corrections replace the full `workout` entry and require the current `revision`; retractions also require it. Stale revisions conflict, retracted IDs or IDs with no record in the selected profile return not found, and malformed IDs fail validation. IDs are allocated within each profile and may coincide for different profiles; an ID only resolves within the selected profile. Invalid or conflicting calls leave history unchanged. Retraction appends a tombstone revision, preserves earlier revisions and hides the workout from active lists.

Both list tools return receipt objects in `items` and a string `nextCursor`. `list_workouts` returns active workouts for one day in first-submitted order; `workout_history` returns revisions newest first, optionally filtered by `id`, with tombstones included unless `includeRetracted` is `false`. Setting `includeRetracted: false` omits tombstone revisions, while earlier non-retracted revisions of a retracted workout remain in history. Limits are 1–100 (default 25), and pages may end early to bound response size at 524,288 bytes. Cursors are scoped to the person and query; pass `nextCursor` as `cursor` with the same query until it is null. Invalid or cross-query cursors fail validation.

Synthetic `record_workout` arguments (decimal values are strings for precise input):

```json
{
  "personId": "demo",
  "requestId": "demo-workout-1",
  "workout": {
    "day": "2026-03-01",
    "time": "07:40",
    "kind": "mixed",
    "notes": "Synthetic session",
    "measurements": {"durationSeconds": 2700, "caloriesKcal": "420.5"},
    "efforts": [
      {
        "type": "strength",
        "name": "Synthetic back squat",
        "sets": [{"reps": 5, "load": {"type": "external", "kg": "80"}}]
      },
      {
        "type": "strength",
        "name": "Synthetic pull-up",
        "sets": [
          {"reps": 5, "load": {"type": "bodyweight"}},
          {"reps": 5, "load": {"type": "added", "kg": "10"}}
        ]
      },
      {
        "type": "cardio",
        "name": "Synthetic row",
        "measurements": {"durationSeconds": 600, "distanceM": "1500.1"}
      }
    ]
  }
}
```

The core model, validation and SQLite event store live in [packages/core/workout](openhealth/packages/core/workout/): [model.blood](openhealth/packages/core/workout/model.blood), [rules.blood](openhealth/packages/core/workout/rules.blood) and [sqlite.blood](openhealth/packages/core/workout/sqlite.blood). Shared handlers and MCP schemas are in [packages/tools/workout.blood](openhealth/packages/tools/workout.blood), [apps/mcp/workout_schema.blood](openhealth/apps/mcp/workout_schema.blood) and [apps/mcp/workout.blood](openhealth/apps/mcp/workout.blood).

Run `blood test packages/core/workout/`, `blood test packages/tools/` and `blood test apps/mcp/` from `openhealth/` for targeted native tests. After `blood build openhealth.mcp.main`, verify native concurrency with `node scripts/check-workout-concurrency.mjs ./mcp`. From `openhealth/cloud`, run the authenticated workout view suite with `node --test test/workout-view.test.mjs`, the broader MCP suite in [cloud.test.mjs](openhealth/cloud/test/cloud.test.mjs), and the browser [dashboard.mjs](openhealth/cloud/test/browser/dashboard.mjs) with `npm run test:dashboard`. Local browser checks are in [apps/web/test/workout-diary.mjs](openhealth/apps/web/test/workout-diary.mjs).
