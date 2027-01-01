# Weight

[Weight](../sources/weight.md) is a person's current body weight. A measurement records the value at the time of logging. A correction changes the effective value of an existing measurement.

The [SQLite implementation](../../openhealth/packages/core/weight/sqlite.blood) reconstructs each measurement from a log event and its last correction, if any. For example, logging 70 kg, then 71 kg, then correcting the first log to 69 kg leaves the current value at 71 kg.

## BR-001: Recording and correcting weight

**Confirmed scope:** The [owner's request](../sources/weight.md) requires logging, adjusting, reading the latest weight and listing 100 measurements per page with a cursor. SQLite holds the event history.

**Implementation choices pending confirmation** ([service](../../openhealth/packages/core/weight/weight.blood), [SQLite layer](../../openhealth/packages/core/weight/sqlite.blood), [MCP tools](../../openhealth/apps/mcp/server.blood)):

- Each call uses a case-sensitive, nonblank `personId` with no surrounding whitespace. Values are positive, finite kilograms. No clinical range is assumed.
- A log receives an integer ID and a timestamp in Unix milliseconds. A correction supplies an absolute replacement in kg and references the original log ID for the same person. Invalid targets fail. The most recent correction wins.
- Latest means the highest original log ID for that person. A correction preserves the log's ID, time and position. Empty history returns a null latest measurement and an empty list.
- Pages contain up to 100 effective measurements in descending log order. The cursor is the final returned log ID when older measurements remain. It must belong to this person and is excluded from the next page. Later logs stay above the cursor; corrections to older logs are visible on subsequent pages.
- Weight values are positive and finite in both the service and SQLite `CHECK (kg > 0 AND kg <= 1.7976931348623157e308)`; `Infinity` and `NaN` fail. Correction rows keep the original five `weight_events` columns/order, add `UNIQUE(person, id)` and a composite `FOREIGN KEY(person, target) REFERENCES weight_events(person, id)`, and an insert trigger requires the target to be an original log for the same person. Direct orphan, cross-person and correction-to-correction targets fail with a constraint; the service still checks ownership and reports a missing or other-person target as `NotFound`. Cursors must reference an original log; a correction ID fails `InvalidCursor`.
- `weight.log` and `weight.adjust` accept an optional person-scoped `requestId` (1–256 UTF-8 bytes, no surrounding whitespace or NUL). When supplied, the event and receipt are written atomically in a separate `weight_requests` table: identical retries return the original `Measurement` receipt without appending, including a delayed correction retry that must not supersede a newer correction. Reusing a `requestId` for a different command, target or kg returns `Conflict`. Omitting `requestId` preserves the append-only behavior and is not idempotent. A rejected target under a new `requestId` does not reserve that key.
- Each native [`Weight.Sqlite`](../../openhealth/packages/core/weight/sqlite.blood) call runs inside a session-serialized transaction (`BEGIN IMMEDIATE` for writes, `BEGIN` for reads). Failed commit or rollback cleanup poisons the session so later calls fail with `Storage`, while successful cleanup preserves the original domain error. Cursor listing uses separate indexed SQL for the first page and a strict `id < cursor` range so the `weight_stream` index supplies the order without an `OR` wrapper. `weight_time` is an additive version-2 index on `weight_events(person, occurred_ms, id)` for weekly range reads, recorded as `schema_meta` marker `weekly-index:weight_events = '1'`; existing version-2 stores create it without rebuilding the table, while fresh/version-1 upgrades stamp it during schema rebuild ([Database operations](database.md#db-006-migration-safety), [Weekly health review](weekly-health-review.md#additive-weekly-indexes-on-v2-stores)).

**Example:** For 101 logs, the first page returns 100 and a cursor. Correcting the oldest log and adding a new log before fetching the second page yields one corrected entry on that page.

**Verification:** [Domain tests](../../openhealth/packages/core/weight/weight_tests.blood) cover validation, pagination, correction cursors, finite/composite/original-target constraints, request replay and conflict, delayed corrections, storage errors and transaction poisoning; [weight tool tests](../../openhealth/packages/tools/weight_tests.blood) and [MCP tests](../../openhealth/apps/mcp/server_tests.blood) cover adapters; [cloud weight request tests](../../openhealth/cloud/test/weight-requests.test.mjs) cover hosted schema constraints, replay, conflicts and cross-person behavior.

Weekly review: [Weekly health review](weekly-health-review.md).

[Wiki index](../index.md)
