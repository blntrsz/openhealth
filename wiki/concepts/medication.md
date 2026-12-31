# Medications

The [owner's request](../sources/medication.md) covers ongoing medicine and vitamin habits and time-limited prescriptions. A **regimen** describes a plan. An **intake** records what a person reports taking. A **scheduled dose** is one expected occurrence of a regimen. A **course** is a regimen with a defined end.

The following implementation rules come from the requested plan. They describe tracking only. OpenHealth does not choose a dose or infer prescription instructions.

## BR-001: Expected doses

Use the regimen's local calendar and time zone. Include the start and end dates. An omitted end leaves the regimen open. Each listed time on each matching day produces one occurrence. A supplement may be prescribed and a medicine may be self-directed. Category and source do not determine duration.

Example: a synthetic course at 08:00 and 20:00 on January 1–7 has 14 occurrences and none on January 8. A Monday, Wednesday and Friday vitamin habit has no Saturday expectation.

## BR-002: Outcomes

Each scheduled occurrence has at most one current outcome: taken or explicitly skipped. An elapsed occurrence with no report is unlogged. Silence gives no evidence about consumption. Keep the actual time and quantity of an intake, including when they differ from the plan. A person may record a standalone intake without creating a schedule.

## BR-003: History and retries

Preserve past expectations when a schedule changes or ends. Corrections and retractions retain the original record. Retrying an identical write with the same request ID returns its receipt. Reject conflicting reuse and stale edits. Keep records private to the selected person; [cloud tenancy](cloud-tenancy.md) governs remote identity.

## BR-004: Recorded adherence

For a period, count elapsed scheduled occurrences recorded as taken and divide by all elapsed scheduled occurrences. Show skipped and unlogged counts separately. Exclude future occurrences and standalone intakes. With no elapsed expectations there is no percentage to report.

Example: four elapsed doses with two taken, one skipped and one unlogged give 50% recorded adherence. A separate unscheduled intake leaves that ratio unchanged.

## Implementation and limits

The domain rules above are BR-001 through BR-004. The caps below are operational safeguards, not clinical or domain rules.

**Calendar and date bounds.** The [calendar rules](../../openhealth/packages/core/medication/timezone.blood) use a bounded set of zones and modern rules for 2007–2099. They do not reproduce all historical changes. A repeated local time uses its first occurrence; a nonexistent time shifts forward by the gap. See [calendar tests](../../openhealth/packages/core/medication/timezone_tests.blood). Local dates are bounded to 2007-01-01 through 2099-12-31. Date ranges are limited to 366 inclusive days for schedule and history and 3,660 inclusive days for adherence and course definitions. Streaks cover the requested period only.

**Occurrence budget (verified 2026-12-30).** The [schedule implementation](../../openhealth/packages/core/medication/schedule.blood) caps generated and merged occurrence sets at 2,000. Exactly 2,000 is valid; 2,001 or more fails `TooLarge`. Budgets are shared across selected regimens or timelines, not granted per regimen:

- `medication_schedule` enforces one 2,000-occurrence budget over the requested inclusive window and its merged outcomes. A `regimenId` filter narrows the timeline but keeps the same cap.
- `medication_adherence` uses two independent caps: 2,000 occurrences across the requested `from`–`to` window, and a separate 2,000 shared across the aggregate ended-course views in `courses`, which cover each selected course's full earliest start through end. A 2,000-occurrence adherence window with a 2,000-occurrence ended course is therefore accepted (the same occurrences count in both totals), while a second regimen that pushes the window over 2,000, or selected courses whose full histories total over 2,000, fail `TooLarge`.
- `medication_regimens` shares one 2,000-occurrence budget across course progress for the returned regimens, including ended courses and open-ended courses up to today in the regimen's time zone.
- Direct `generate_occurrences`, `course_progress` and `course_view` calls apply a single 2,000 cap. Empty timelines, schedules without slots, and snapshots wholly outside the requested range return empty without scanning.

**Exact doses.** A [dose](../../openhealth/packages/core/medication/model.blood) is a positive `decimal.Decimal` amount with a trimmed key unit capped at 64 bytes; zero or negative amounts fail `InvalidDose`. The reported amount is preserved on scheduled intakes, overrides, standalone intakes and corrections. Unknown fields are rejected; standalone intake decoding uses the core `StandaloneIntake` type with strict unknown-field rejection in the [shared tool handler](../../openhealth/packages/tools/medication.blood).

Cloud input handling preserves the original JSON number token as an exact decimal string for `medication_set_regimen` (`regimen.dose`), `medication_record_intake` (`dose` and `standalone.dose`) and `medication_correct_record` (`replacement.dose`) in [JSON-RPC parsing](../../openhealth/cloud/src/parse-rpc.js). Quoted decimal strings and positive exponent tokens are preserved; zero, negative or non-finite numbers stay numeric and fail validation. [Schema validation](../../openhealth/cloud/src/schema-validation.js) requires safe JavaScript integers (absolute value at most 9,007,199,254,740,991) for integer fields. Blood's `decimal.Decimal` is exact base-10 with scale 0–28 and about 28–29 significant digits; excess fractional digits round half-even and larger magnitudes overflow, so decimal strings are preferred when exact digits matter. Lab numeric `amount` values stay numeric and are rejected because lab quantities require strings; see [precision tests](../../openhealth/cloud/test/precision.test.mjs).

**Native serialization and cleanup.** Each [Medication.Events](../../openhealth/packages/core/medication/sqlite.blood) operation runs multiple SQL statements (replay and revision checks, ID allocation, event append). A host providing this layer must serialize calls per database or person and wrap each operation in one transaction; the hosted adapter relies on its outer Cloud Durable Object `transactionSync`. Native `Medication.Sqlite` holds its session mutex for the whole transaction, uses `BEGIN IMMEDIATE` for writes and `BEGIN` for reads, and takes the inner connection lock only for one statement in [NativeSql](../../openhealth/packages/core/sql.blood). If cleanup succeeds, the original domain error is preserved. If commit/rollback cleanup fails, the session is poisoned so later calls return `Storage`; a successful result whose commit or rollback cleanup fails also returns `Storage`. [Transaction tests](../../openhealth/packages/core/medication/medication_tests.blood) cover these paths.

**Affected paths and errors.** The budget and overflow work touches [schedule rules](../../openhealth/packages/core/medication/rules.blood) (`format_percent` uses wide arithmetic and rejects `taken > expected`), [schedule generation and aggregates](../../openhealth/packages/core/medication/schedule.blood), the [SQLite events layer](../../openhealth/packages/core/medication/sqlite.blood), the [service](../../openhealth/packages/core/medication/service.blood) (schedule and adherence `regimenId` defaults to omitted), [shared medication tools](../../openhealth/packages/tools/medication.blood) and [MCP schemas](../../openhealth/apps/mcp/medication_schema.blood). Oversized results return `TooLarge`; invalid dates, ranges, identities, doses, schedules, occurrences, cursors, conflicts and storage failures retain their existing error variants. [Schedule tests](../../openhealth/packages/core/medication/schedule_tests.blood) cover the 2,000 boundary, separate adherence/course budgets, grouped timelines and empty-range skipping; [medication tests](../../openhealth/packages/core/medication/medication_tests.blood) cover oversized open-ended and long courses, filter defaults and poisoned sessions.

Weekly review: [Weekly health review](weekly-health-review.md).
