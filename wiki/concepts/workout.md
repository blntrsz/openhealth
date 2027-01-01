# Workout diary

A **workout** is one completed exercise session recorded for a person. The [approved scope summary](../sources/workout.md) defines the approved acceptance goals and provenance. Tool names, schemas, validation limits, storage, ordering, pagination and UI details below are independent OpenHealth implementation choices, not owner-approved source material. [MCP examples](../../README.md#workout-tools) show synthetic arguments for those choices. The dashboard is read-only.

## BR-001: Workout entries and preserved facts

**Approved goals:** Record completed workouts only through MCP, review them and show a daily read-only view in the dashboard. Cover simple, strength, cardio and mixed workouts. Preserve the declared date, time, effort order and measurements; do not invent missing exercises, sets, repetitions, duration, distance, heart rate, energy, load or notes.

**Implementation choices:** The [model](../../openhealth/packages/core/workout/model.blood) and [validation rules](../../openhealth/packages/core/workout/rules.blood) require:

- Entry fields: `day` (`YYYY-MM-DD` local calendar date), `kind` (`simple`, `strength`, `cardio` or `mixed`) and `efforts` (1–100, in submitted order). Optional fields are `time` (24-hour `HH:MM` or `HH:MM:SS`, local time without offset), `notes` and `measurements`.
- Optional `measurements` fields: positive `durationSeconds` (integer, seconds), `distanceM` (decimal, metres), `avgHeartRateBpm` (integer) and `caloriesKcal` (decimal).
- Efforts are one of:
  - `simple`: `{type:"simple", name}`
  - `cardio`: `{type:"cardio", name, measurements?}`
  - `strength`: `{type:"strength", name, sets}` with 1–100 sets
- A set has optional positive `reps` (integer), `durationSeconds` (integer) and `distanceM` (decimal), plus an optional `load`. A set must contain at least one of these fields; an empty set fails validation.
- Kind alignment is enforced: `simple` requires exactly one `simple` effort; `strength` and `cardio` require all efforts to match their kind; `mixed` requires at least two distinct effort types.
- `kg`, `distanceM` and `caloriesKcal` use `decimal.Decimal` wherever they appear, including set `distanceM` and load `kg`. Inputs accept JSON numbers or decimal strings; receipts return decimal strings. Prefer decimal strings for precise input. Decimal precision is limited to about 28 significant digits (scale 0–28), not arbitrary precision. For example, sending `"distanceM":"1500.1"` as a decimal string returns `"distanceM":"1500.1"` in the receipt; use strings when exact decimal digits matter.
- Unknown fields are rejected. Positive quantities must be finite and bounded: `kg` ≤ 1,000,000; `distanceM` ≤ 1,000,000,000; `caloriesKcal` ≤ 1,000,000; integer fields ≤ 9,007,199,254,740,991.
- Strings: effort names are non-blank and capped at 256; `notes` and `reason` are non-blank and capped at 2,000; `personId` and `requestId` are trimmed keys capped at 256. An encoded entry or write change is capped at 262,144 bytes.

## BR-002: Distinct load kinds

**Approved goal:** Bodyweight, external, added and assisted loads are distinct and are never collapsed into one number.

**Implementation choices:** A set's optional `load` is `{type, kg?}` where `type` is `bodyweight`, `external`, `added` or `assisted` and `kg` is a `decimal.Decimal` when present. `kg` is required for external, added and assisted loads and forbidden for `bodyweight`. For example, an unweighted pull-up records `bodyweight` only, a barbell squat records `external` with kilograms, a weighted pull-up records `added` with kilograms and an assisted pull-up records `assisted` with kilograms. This implementation defines no conversion or effective-load calculation.

## BR-003: Writes, revisions, retraction and history

**Approved goals:** Workouts are recorded, corrected and retracted through MCP. Prior revisions are preserved. Changing a workout's day moves it to that day correctly.

**Implementation choices:** The implementation exposes five tools through [shared tool handlers](../../openhealth/packages/tools/workout.blood), [MCP schemas](../../openhealth/apps/mcp/workout_schema.blood) and [MCP handlers](../../openhealth/apps/mcp/workout.blood):

| Tool | Arguments in addition to `personId` (local) | Result |
|---|---|---|
| `record_workout` | `requestId`, `workout` | Receipt |
| `correct_workout` | `requestId`, `id`, current `revision`, full replacement `workout`, optional `reason` | Receipt |
| `retract_workout` | `requestId`, `id`, current `revision`, optional `reason` | Receipt |
| `list_workouts` | `day`, optional `cursor`, `limit` | `{items, nextCursor}` |
| `workout_history` | optional `id`, `includeRetracted` (default `true`), `cursor`, `limit` | `{items, nextCursor}` |

Cloud calls resolve the profile from authenticated membership and omit `personId`. Every write returns a receipt `{id, revision, retracted, workout?, reason?}`, with decimal fields serialized as decimal strings. A correction replaces the complete `workout` entry and appends a revision; earlier revisions remain in history. Retraction appends a tombstone revision (no `workout` body) that is hidden from active lists but remains in history. When a correction changes `day`, the active workout appears on the corrected day only, while the prior revision retains its earlier day in history.

The [SQLite event store](../../openhealth/packages/core/workout/sqlite.blood) keeps an append-only `workout_events` table with `UNIQUE(person, request)` and `UNIQUE(person, entity, revision)`. Each row stores the canonical change command, effective day, retraction flag and the serialized receipt body. New workouts receive numeric string IDs allocated within their profile; IDs may coincide for different profiles. Each profile keeps its own submission and history ordering; corrections and retractions append the next revision for the same entity. The schema preserves event column names and order for upgrades while enforcing canonical positive numeric-string IDs, valid calendar `YYYY-MM-DD` days, `retracted` values 0 or 1, active rows with a day and tombstones without one, nonblank keys, and JSON object command/body payloads consistent with the row's ID, revision, retraction flag and active day. Appends use targeted conflict handling for unique replay/revision conflicts only, so CHECK and other violations are not silently hidden. A stored generated numeric ID column with indexes supports ID allocation and ordered day review within the native SQLite engine, while original event columns and their order remain unchanged for upgrades and optional history and get predicates are appended only when supplied; ordering, limits and cursor semantics are unchanged. The same `Workout.Events` operations run over [native SQLite](../../openhealth/packages/core/workout/sqlite.blood) and [Cloudflare Durable Object storage through Wasm](../../openhealth/packages/wasm/host.blood). The core [service](../../openhealth/packages/core/workout/service.blood) also has `get(person, id, revision?)`, which is not exposed as an MCP tool.

`list_workouts` returns receipt objects for active workouts on one day in first-submitted order. `workout_history` returns receipt objects for revisions newest first within the profile's history, optionally filtered by `id`; tombstones are included by default. With `includeRetracted:false`, tombstone events are omitted but earlier non-retracted revisions of a retracted workout remain in history. List and history `limit` is 1–100 (default 25 in MCP). Pages can end early to bound response size at 524,288 bytes. Cursors are opaque strings scoped to the person and query (person/day for list; person/id/includeRetracted for history); reuse `nextCursor` with the same query until it is null. Invalid or cross-query cursors fail with `InvalidCursor`.

Corrections and retractions require the current revision; a stale revision fails with `Conflict`. Retracted IDs, or IDs with no record in the selected profile, fail with `NotFound`; malformed IDs fail validation. `workout_history` with a missing valid `id` also fails with `NotFound`.

## BR-004: Retries, concurrency and atomic errors

**Approved goals:** Retrying a write or submitting concurrent duplicates yields one workout. Invalid or conflicting submissions leave workout history unchanged.

**Implementation choices:** All writes carry `requestId` scoped to one person. The same person, request identifier and canonical change returns the original receipt, including after later revisions exist. Reusing that identifier for a different change fails with `Conflict`. Retries and concurrent duplicate writes have a single effect; competing corrections on the same revision allow one winner and reject the rest. Validation errors, conflicts, stale revisions and missing targets or IDs absent from the selected profile write nothing, including no partial revision. Native writes use a mutex and `BEGIN IMMEDIATE` transaction; cloud writes run in the Durable Object synchronous transaction. Core exposes error variants (`InvalidInput`, `InvalidDay`, `InvalidTime`, `InvalidMeasurement`, `InvalidEffort`, `InvalidLoad`, `InvalidCursor`, `TooLarge`, `NotFound`, `Conflict`, `Storage`); MCP returns localized messages and cloud/Wasm envelopes carry the error names.

## BR-005: Privacy and local/cloud parity

**Approved goals:** Workout data is private to each profile. Local and cloud behavior matches, including pagination, history and errors.

**Implementation choices:** Local MCP calls include `personId`. The [local web API](../../openhealth/apps/web/main.blood) reads only its configured profile and rejects client-supplied `personId`. Cloud MCP and [cloud views](../../openhealth/cloud/src/index.js) resolve the profile from authenticated membership and reject person or tenant overrides. Reads and writes are scoped to one profile. IDs are allocated within each profile and may coincide for different profiles; an ID only resolves within the selected profile, and an ID with no record there fails with `NotFound`. Local and cloud use the same shared [tool handlers](../../openhealth/packages/tools/workout.blood) and [event operations](../../openhealth/packages/core/workout/sqlite.blood), so entry validation, receipts, profile-local first-submitted list order, newest-first history, pagination limits and error outcomes match. The cloud generated tool schemas are in [tool-schemas.js](../../openhealth/cloud/src/tool-schemas.js). Local storage remains unauthenticated beyond profile selection as described in [storage limitations](../../README.md#run); remote identity and profile access follow the [cloud tenancy authorization design](cloud-tenancy.md#cloudflare-design).

## BR-006: Dashboard, responsiveness and language

**Approved goals:** The dashboard shows a read-only daily workout view. It is responsive and available in English and Hungarian, with distinct empty, loading and failure states.

**Implementation choices:** The local and cloud dashboard overviews show the selected day's active workouts, ordered efforts and load kinds in a read-only card. The dashboard view API pages active workouts at 100 per page and rejects a client `limit` field. Empty means no active workouts are recorded for the selected day; loading shows skeleton placeholders; failure reports an error with a retry action and is not rendered as an empty day. The selected day uses the workout's recorded day. Language selection follows the existing [user-language rule](cloud-tenancy.md#br-005-user-language) and translates interface text without changing stored records or tool schemas. Layout and exact copy are implementation choices.

## Implementation and verification

Core, tools and MCP:
- [Model](../../openhealth/packages/core/workout/model.blood), [validation rules](../../openhealth/packages/core/workout/rules.blood), [service](../../openhealth/packages/core/workout/service.blood), [SQLite persistence](../../openhealth/packages/core/workout/sqlite.blood), [domain tests](../../openhealth/packages/core/workout/workout_tests.blood) (including schema constraints and cross-profile rejection).
- [Shared tool handler](../../openhealth/packages/tools/workout.blood), [tool handler tests](../../openhealth/packages/tools/workout_tests.blood), [MCP schemas](../../openhealth/apps/mcp/workout_schema.blood), [MCP handlers](../../openhealth/apps/mcp/workout.blood), [MCP tests](../../openhealth/apps/mcp/server_tests.blood).
- [Wasm adapter](../../openhealth/packages/wasm/host.blood), [Wasm error mapping](../../openhealth/packages/wasm/api.blood).

Cloud and dashboard:
- [Cloud Worker routes](../../openhealth/cloud/src/index.js), [cloud MCP tests](../../openhealth/cloud/test/cloud.test.mjs), [cloud authenticated workout view tests](../../openhealth/cloud/test/workout-view.test.mjs).
- [Local web API tests](../../openhealth/apps/web/main_tests.blood), [local browser workout tests](../../openhealth/apps/web/test/workout-diary.mjs), [cloud dashboard browser tests](../../openhealth/cloud/test/browser/dashboard.mjs).

**Recorded passing checks:**
- The native [concurrency script](../../openhealth/scripts/check-workout-concurrency.mjs) passed. It covers concurrent identical records, conflicting writes under one request identifier, competing corrections on one revision, retries after corrections, and profile isolation against a temporary SQLite database.
- The cloud authenticated workout view tests ([workout-view.test.mjs](../../openhealth/cloud/test/workout-view.test.mjs)) passed. They cover authenticated daily pages in submitted order, profile isolation, rejection of person and tenant overrides, day moves after corrections, input validation and cursor pagination.
- The dashboard browser suite ([dashboard.mjs](../../openhealth/cloud/test/browser/dashboard.mjs)) passed, including workout diary checks for English and Hungarian rendering, narrow and wide layouts, loading, empty and failure states, and day pagination.

Only the checks above are recorded as passing; the other linked domain, tool, MCP and cloud test files are not claimed as passing by this page.

## Known nuances and remaining discrepancies

- `includeRetracted:false` filters tombstone revisions only; earlier non-retracted revisions of a retracted workout still appear in history.
- The dashboard view API uses a fixed 100-item page limit and rejects a `limit` field, while MCP list/history tools default to 25 and accept 1–100.
- The core `Workout.get` operation exists for internal/service use but has no MCP tool.
- Workout IDs are numeric strings allocated within each profile; IDs may coincide for different profiles, and lookups remain profile-scoped.

Weekly review: [Weekly health review](weekly-health-review.md).

[Wiki index](../index.md)
