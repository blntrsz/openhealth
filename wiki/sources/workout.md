# Workout diary requirements

[Approved scope summary](../../raw/workout.md) · Project owner via implementation plan · 2026-12-29

The [approved scope summary](../../raw/workout.md) is a non-verbatim relay of the requested scope for a personal, completed-workout diary covering simple, strength, cardio and mixed sessions. Users record, review, correct and retract sessions through MCP and review a read-only daily dashboard. It requires preserving dates, times, order and measurements without invention; keeping bodyweight, external, added and assisted loads distinct; per-profile privacy; preserved revisions and correct day moves; idempotent retries and concurrent duplicates; unchanged history on invalid or conflicting writes; local/cloud parity for pagination, history and errors; and a responsive English/Hungarian dashboard with separate empty, loading and failure states. Routines, progression and devices are deferred.

The summary does not specify tool names, entry schemas, validation limits, ordering and pagination details, error identifiers, storage design or dashboard layout. [Workout diary](../concepts/workout.md) separates the approved acceptance goals from the current OpenHealth implementation choices. The five MCP tools and [README examples](../../README.md#workout-tools) are implementation choices, not owner-approved source material.

## Implementation and verification

The delivered implementation is in the [core workout slice](../../openhealth/packages/core/workout/), [shared tool handlers](../../openhealth/packages/tools/workout.blood), [MCP schemas and handlers](../../openhealth/apps/mcp/workout_schema.blood), [Wasm adapter](../../openhealth/packages/wasm/host.blood), [cloud Worker](../../openhealth/cloud/src/index.js) and [dashboard assets](../../openhealth/apps/web/public/app.js). Tests and checks include [domain tests](../../openhealth/packages/core/workout/workout_tests.blood), [MCP tests](../../openhealth/apps/mcp/server_tests.blood), [cloud authenticated view tests](../../openhealth/cloud/test/workout-view.test.mjs), [dashboard browser tests](../../openhealth/cloud/test/browser/dashboard.mjs) and the [native concurrency script](../../openhealth/scripts/check-workout-concurrency.mjs). See [workout rules](../concepts/workout.md#implementation-and-verification) for the recorded passing checks, what each covers, and known nuances. Only the checks on that page are recorded as passing.

[Wiki index](../index.md)
