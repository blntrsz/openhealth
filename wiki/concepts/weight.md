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
- Correction rows declare `target REFERENCES weight_events(id)`; the shared [database opener](../../openhealth/packages/core/internal/database.blood) enables `PRAGMA foreign_keys = ON`. Direct orphan inserts fail with a constraint, while the service checks person ownership and reports a missing or other-person target as `NotFound`. Cursors must reference an original log; a correction ID fails `InvalidCursor`.
- Each native [`Weight.Sqlite`](../../openhealth/packages/core/weight/sqlite.blood) call runs inside a session-serialized transaction (`BEGIN IMMEDIATE` for writes, `BEGIN` for reads). Failed commit or rollback cleanup poisons the session so later calls fail with `Storage`, while successful cleanup preserves the original domain error.

**Example:** For 101 logs, the first page returns 100 and a cursor. Correcting the oldest log and adding a new log before fetching the second page yields one corrected entry on that page.

**Verification:** [Domain tests](../../openhealth/packages/core/weight/weight_tests.blood) cover validation, pagination, correction cursors, foreign keys, storage errors and transaction poisoning; [weight tool tests](../../openhealth/packages/tools/weight_tests.blood) and [MCP tests](../../openhealth/apps/mcp/server_tests.blood) cover adapters.

Weekly review: [Weekly health review](weekly-health-review.md).

[Wiki index](../index.md)
