# Wiki change log

Append dated entries in chronological order.

## 2026-12-24

Created the [index](index.md), [source collection](../raw/), domain guide and business rule guide. No domain decisions have been recorded.

Added [weight requirements](../raw/weight.md), [Weight](concepts/weight.md) and [BR-001](concepts/weight.md#br-001-recording-and-correcting-weight). Recorded assumptions about units, identity, corrections and pagination for review.

## [2026-12-24] reorganize | Topic pages and sources

Combined the weight definition and BR-001 on [Weight](concepts/weight.md). Linked the [source summary](sources/weight.md) to the [original request](../raw/weight.md). Moved page conventions into the [wiki workflow](../AGENTS.md#wiki-workflow).

## [2026-12-24] implementation | Laboratory reports

Documented [report ingestion and revision rules](concepts/lab.md) with [synthetic examples](../README.md#lab-tools). Personal medical documents stay outside the wiki.

## [2026-12-24] decision | Local lab workflow

The project owner accepted the [current limits on PDF extraction, terminology, encryption and access control](concepts/lab.md#accepted-limitations).

## [2026-12-24] implementation | Meals

Recorded [meal diary rules](concepts/meal.md), [sources](sources/meal.md) and [MCP examples](../README.md#meal-tools).

## [2026-12-25] investigation | Cloud tenancy

Recorded [synthetic test results](sources/cloud-tenancy.md) and a [proposed isolation model](concepts/cloud-tenancy.md). Deployment remains local.

## [2026-12-25] implementation | Cloud Durable Objects prototype

Implemented the Access-authenticated, per-tenant Durable Objects Worker with a Blood Wasm package and 30-tool MCP endpoint. Verified synthetic flows locally with Miniflare; no live deployment or personal-data migration. Updated [cloud tenancy](concepts/cloud-tenancy.md) and [implementation evidence](sources/cloud-tenancy.md).

## [2026-12-25] review | Cloud isolation and replay

Reviewed the [Worker and tenant store](concepts/cloud-tenancy.md) against the native services. Added checks for membership consistency, transaction rollback, request limits and exact [meal](concepts/meal.md) decimals. See [verification](sources/cloud-tenancy.md).

## [2026-12-25] research | Wasm bindings

Recorded the [entry point and SQL import experiment](sources/cloud-tenancy.md#wasm-bindings-probe) and [shared storage proposal](concepts/cloud-tenancy.md#wasm-and-durable-object-bindings). No application or deployment changes.

## [2026-12-25] refactor | Shared Blood event stores

Replaced the JavaScript event implementations and per-tool mappings with shared Blood operations. Recorded the [SQL import boundary](concepts/cloud-tenancy.md#wasm-and-durable-object-bindings), [verification](sources/cloud-tenancy.md#shared-event-stores-2026-12-25) and compatibility with prior meal replay keys.

## [2026-12-26] deploy | Cloud MCP OAuth

Recorded [Access sign-in and EU storage](concepts/cloud-tenancy.md), [discovery evidence](sources/cloud-tenancy.md#managed-oauth-2026-12-26) and the remaining authenticated checks.

## [2026-12-26] implement | Invite-only browser registration

Recorded [BR-002](concepts/cloud-tenancy.md#br-002-invited-browser-accounts), the registration marker, access revocation and [browser test evidence](sources/cloud-tenancy.md#invited-accounts-2026-12-26).

## [2026-12-26] implement | OpenHealth-owned sign-in and OAuth

Recorded [BR-003](concepts/cloud-tenancy.md#br-003-first-party-authentication) and [test evidence](sources/cloud-tenancy.md#first-party-authentication-2026-12-26). Live Access and email DNS were left unchanged.

## [2026-12-27] decision | Shared production and PR storage

Recorded [BR-004](concepts/cloud-tenancy.md#br-004-shared-deployment-storage) and the impact of preview writes.

## [2026-12-27] decision | OpenHealth sign-in for main and previews

[BR-003](concepts/cloud-tenancy.md#br-003-first-party-authentication) replaces Cloudflare Access and managed OAuth.

## [2026-12-27] deployment | Production domain

Updated [cloud tenancy](concepts/cloud-tenancy.md#br-004-shared-deployment-storage) for the apex HTTPS origin and MCP issuer.

## [2026-12-27] design | Medication tracking

Recorded the [owner request](sources/medication.md) and [rules for regimens, dose outcomes and recorded adherence](concepts/medication.md).

## [2026-12-28] implementation | Medication calendar

Documented [calendar limits and DST handling](concepts/medication.md#implementation-and-limits).

## [2026-12-28] implementation | Language onboarding

Recorded [BR-005](concepts/cloud-tenancy.md#br-005-user-language) for dashboard and MCP language preferences. The owner selected English and Hungarian. Cloud rollout requires the D1 migration.

## [2026-12-29] design | Workout diary

Documented the approved scope summary, implementation choices, code links and recorded verification in [workout rules](concepts/workout.md), [source summary](sources/workout.md) and [README examples](../README.md#workout-tools).

## [2026-12-30] upgrade | Blood 0.0.28 medication and domain audit

Updated [Medications](concepts/medication.md) for the Blood 0.0.28 upgrade: documented the operational 2,000-occurrence budget per requested window and the separate aggregate course budget, affected paths and `TooLarge` errors, exact dose handling through Cloud JSON-RPC and decimal/integer limits, native transaction serialization and poisoned-cleanup behavior, and the distinction between domain rules and operational caps. Targeted core medication tests passed; final check, lint and build gates are not yet recorded.

Audited changes on existing [Lab](concepts/lab.md), [Meal](concepts/meal.md), [Weight](concepts/weight.md) and [Cloud tenancy](concepts/cloud-tenancy.md) pages: lab validation boundaries, compatibility replay, transaction poisoning and the pending blank-value policy; meal recipe validation, the Wasm validation export and transaction poisoning; weight foreign-key enforcement, cursor validation and transaction poisoning; and cloud Blood 0.0.28 pinning, the sole `env.host_sql` import, exact decimal token preservation, safe-integer validation, the read-only retry allowlist and trap retirement without cleanup calls. No final gates are claimed.

## [2026-12-30] decision | Non-expiring MCP authorizations

Recorded [BR-006](concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations): new MCP authorizations never expire, including idle periods, with no grant or refresh TTL. Access-token lifetime, rotation, replay protection, revocation, membership invalidation and the separate dashboard session stay unchanged; prior grants keep the original 24-hour cap and require one reauthorization after release. Added the [owner decision](../raw/mcp-authorization.md), [source evidence](sources/cloud-tenancy.md#non-expiring-mcp-authorization-2026-12-30) and updated the [cloud README](../openhealth/cloud/README.md#opencode-client-for-the-first-party-issuer) and root README. Documented cleanup during code issuance and redemption and linked the [lifetime tests](../openhealth/cloud/test/mcp-lifetime.test.mjs).

## [2026-12-30] implementation | Biomarker trends

Documented the completed **Biomarker trends** implementation in [Laboratory reports](concepts/lab.md#biomarker-trends) and [README lab tools](../README.md#lab-tools): the SQLite `lab_observations` projection and lazy legacy rebuild, `lab.biomarkers` and `lab.trend` pagination and summaries, exact decimal arithmetic with two-decimal half-away-from-zero display, anchored comparability by key/unit/specimen/method, percentage-point and nonpositive-baseline suppression, latest-anchored chart ranges, and profile-scoped `lab_favorites` persistence with the strict `POST /api/lab-favorite` endpoint. Linked core, MCP, Wasm, cloud and dashboard implementation files plus domain, adapter, cloud and browser tests. Kept BR-004 explicitly **proposed** pending owner confirmation, distinct from confirmed [accepted limitations](concepts/lab.md#accepted-limitations), [BR-002](concepts/lab.md#br-002-import-a-reviewed-report) and [BR-003](concepts/lab.md#br-003-preserve-revisions-and-collection-order); removed stale implementation placeholders.

## [2026-12-30] research | Weekly health review

Synthesized the weekly-review research into [Weekly health review](concepts/weekly-health-review.md): feasibility and main gaps, trusted calculations versus proposed rules PBR-001–PBR-011, owner decisions, synthetic example, MCP/architecture wiring, phased delivery gates, tests and conflicts. Verified latest main `aed59111ff6fa46d306794457b72184d5eedefc0` against origin. Linked the [source summary](sources/weekly-health-review.md) and minimal backlinks from [Weight](concepts/weight.md), [Meals](concepts/meal.md), [Workout diary](concepts/workout.md), [Medications](concepts/medication.md), [Laboratory reports](concepts/lab.md) and [Cloud tenancy](concepts/cloud-tenancy.md). No product code, branch or PR changes; all weekly rules remain proposals needing owner approval.

## [2026-12-31] refinement | Biomarker trends cache and cursor details

Aligned [Laboratory reports](concepts/lab.md#biomarker-trends) and [README lab tools](../README.md#lab-tools) with the updated materialized `lab_summary_cache`, on-demand batched initial projection/summary scans, same-transaction invalidation for old and new keys, favorite overlay on each read, compact 256-byte sparkline metadata stripping, and durable `lab_projection_keys`/`lab_projection_edges` cursor validation across retractions and key moves. Corrected page byte-cap wording to a 524,288-byte soft budget over encoded `items` entries only (excluding trend summary/wrappers, always returning at least one entry), with updated projection test coverage and no unsupported whole-response size guarantee.

## [2026-12-31] implementation | Weekly health review in progress

Updated [Weekly health review](concepts/weekly-health-review.md) to record the uncommitted implementation on branch `weekly-health-review`: shared `core.Weekly` slice and domain range reads, `weekly_review` wire contract and fields, actual code/test links, proposal defaults still requiring owner approval, and open discrepancies (including lower-bound trend gap points, highlight evidence shape, missing cloud schema/web sync and unregenerated dashboard export). Updated the [source summary](sources/weekly-health-review.md), [index](index.md), [root README](../README.md), [cloud README](../openhealth/cloud/README.md) and backlinks; preserved [raw request](../raw/weekly-health-review.txt) verbatim. Reviewed implementation fields against docs: `weekly_review` takes local `personId` only in native MCP plus optional `date`, `timeZone`, `comparison`, `comparisonDate` strings; comparison enum is `previous_week`, `previous_four_weeks`, `selected_week`; no `trendWeeks` input. Checks actually run: Markdown relative link/anchor check across README, cloud README and wiki; `git diff --check`; raw file unchanged; branch confirmed. Targeted `blood test` attempt produced only the Blood cache warning and timed out after 90 seconds without test results, so no Blood test pass is claimed. No commit or push.

## [2026-12-31] documentation | Weekly health review reconciliation

Reconciled [Weekly health review](concepts/weekly-health-review.md), [root README](../README.md), [cloud README](../openhealth/cloud/README.md), [source summary](sources/weekly-health-review.md) and [index](index.md) with the implemented weekly report: report `calendar` states and `domains` availability, bounded highlight `sourceRefs`/`metricPointer` evidence, selected-week comparison alignment, fixed eight-week weight trend with `partial` flag and intentional empty gaps before 2007, payload limits and lab prior-biomarker filtering, plus local and cloud browser tests. Removed stale in-progress narration and preliminary sync gaps while preserving the 2026-12-30 research baseline, owner-approval proposals PBR-001–PBR-011 and raw source provenance. Existing 2026-12-31 in-progress log entry retained as history. Checks actually run: Markdown relative link/anchor check; `git diff --check`; raw file unchanged; branch confirmed. No Blood, browser or cloud test results claimed. No commit or push.

## [2026-12-31] documentation | Weekly trend history fields

Updated weekly documentation for the extended trend history: each `trend[]` point carries nullable `averageKcal`, `averageProtein`, `sessions`, `nutritionDays` and `workoutDays` alongside `averageKg`, weight `days`/`count` and `partial`. Documented that historical trend points use full completed weeks, while the currently selected in-progress point uses elapsed days and is marked `partial: true`; gaps before 2007 remain empty. Updated [Weekly health review](concepts/weekly-health-review.md), [root README](../README.md) and [cloud README](../openhealth/cloud/README.md). Checks actually run: Markdown relative link/anchor check and `git diff --check`; raw file unchanged; branch confirmed `weekly-health-review`. No Blood, browser or cloud tests claimed. No commit or push.


## [2026-12-31] documentation | Combined biomarker trends and weekly review

Resolved rebase documentation conflicts by preserving both main's biomarker trends section in [Laboratory reports](concepts/lab.md#biomarker-trends) and weekly review links, and merged the dated biomarker-trends and weekly-review log entries in chronological order. Reconciled root and cloud READMEs, [wiki index](index.md) and [Weekly health review](concepts/weekly-health-review.md) for the combined 47 MCP tools (adding `lab.biomarkers`, `lab.trend` and `weekly_review`), and documented available weekly laboratory links to original reports (`#labs/<id>`) and biomarker trends (`#labs/trends/<key>`). Checks actually run: Markdown relative link/anchor check; conflict-marker check in edited docs; raw file unchanged; branch/HEAD/rebase state confirmed. No Blood, browser or cloud tests claimed. No staging, rebase, commit, push or deploy performed.

## [2027-01-01] documentation | Weekly review biomarker-trend integration and standalone intakes

Updated [Weekly health review](concepts/weekly-health-review.md), [root README](../README.md) and the [source summary](sources/weekly-health-review.md) for the weekly review's integration with main's biomarker trends and medication intake reporting: comparable changes now match main's proposed laboratory trend rules (same biomarker key, exact unit, nonblank matching specimen and method, exact decimal quantity with comparator absent or `=`); a same-key prior report with incompatible or missing context makes the change unavailable and stops the nearest-prior search; every observation with a biomarker key links to `#labs/trends/<key>`, not only flagged rows. Documented standalone unscheduled medication and supplement intakes as reported in the separate `standalone` weekly medications array (`date`, `name`, `id`, `revision`, `category`, `dose`, sorted by date/ID) outside scheduled counts, per-regimen rows and recorded adherence, with recorded medication calendar days and `/medications/standalone/<i>` refs. Corrected stale working-tree and uncommitted-branch wording to the implementation on published branch `weekly-health-review` (PR #13). Distinguished the MCP/cloud wire schema (`format: date` on `date`/`comparisonDate`, enum on `comparison`) rejecting empty strings from the shared adapter's empty-string defaults, with empty `timeZone` still schema-valid and defaulting to `UTC`. Clarified that unconfigured sample preview weekly data and calculations are illustrative JavaScript fixtures in `sample.js`, while configured/cloud paths use the shared Blood service. Kept PBR-001–PBR-011 and main's proposed laboratory BR-004 clearly proposed, separate from confirmed domain rules. Checks actually run: Markdown relative link/anchor check across README and wiki; `git diff --check`; raw file unchanged; workspace confirmed for published branch `weekly-health-review` (PR #13) documentation. No Blood, browser or cloud tests claimed. No staging, commit, push or deploy performed.

## [2027-01-01] documentation | Weekly adherence labels, partial medication days, baseline coverage and trend errors

Removed ephemeral local branch names from permanent wiki text in favor of published branch `weekly-health-review` (PR #13). Updated [Weekly health review](concepts/weekly-health-review.md), [root README](../README.md) and [source summary](sources/weekly-health-review.md) for current edited code: overall recorded adherence over all elapsed scheduled doses is distinguished from the common-regimen comparison adherence metric, including single-regimen common sets; mixed medication days with unlogged plus taken/skipped outcomes are `partial` while all-unlogged days remain `unlogged`; each metric exposes `baselineCoverage` and `baselineSampleSize` as totals summed across comparable contributing baseline weeks (zero with no contributing weeks); and `trendErrors` separately lists deduplicated historical trend read errors for weight, meals and workouts without failing the report. Recorded the same baseline failure can appear in both `errors` and `trendErrors` when it affects both comparison and trend. Kept proposed PBR rules and laboratory BR-004 separate from confirmed domain rules. Documented paged medication SQL (32-row keyset pages, `medication_snapshot_range` and `medication_record_range` indexes, bounded scheduled and standalone record reads, dedicated weekly SQL tests) and the dashboard updates present in edited code: explicit overall-vs-common-regimen adherence labels in glance/overview and highlights even with one common regimen, summed baseline totals in four-week rows/highlights, separate `trendErrors` notices, standalone-intake UI, trend links for every keyed observation, and mixed-outcome `partial` medication calendar states. Pending at check time: the medications section hero still uses the generic `Recorded adherence` label instead of an explicit overall label and keeps the common-regimen box visible with zero common regimens; the unconfigured sample preview fixture in `sample.js` does not yet include standalone intakes, `baselineCoverage`/`baselineSampleSize`, `trendErrors`, or standalone calendar/domain handling. Checks actually run: Markdown relative link/anchor check across README, cloud README and wiki; `git diff --check`; raw file unchanged; branch context confirmed. No Blood, browser or cloud tests claimed. No staging, commit, push or deploy performed.

## [2027-01-01] audit | Database operations and limits

Created [Database operations](concepts/database.md) for cross-cutting native SQLite and hosted D1/DO limits: trust boundaries, five-connection non-atomic cross-domain reads, contention and lack of a synchronous SQL interruption guarantee, transaction rollback and delivery side effects, backup/PITR limits, versioned native/DO and immutable D1 migration safety, bounded retry/idempotency rules, and incremental remaining checks with repo evidence links. Linked domain pages and [Cloud tenancy](concepts/cloud-tenancy.md) without duplicating domain rules; recorded that deployed D1/DO behavior, remote migration state and off-account restore drills remain unverified. Verified wiki links; no commits or live calls.

## [2027-01-01] documentation | Weekly additive index migration and database audit reconciliation

Documented the version-2 additive weekly index migration on existing stores in [Weekly health review](concepts/weekly-health-review.md#additive-weekly-indexes-on-v2-stores), [Database operations](concepts/database.md#db-006-migration-safety), [Medications](concepts/medication.md), [Weight](concepts/weight.md), [root README](../README.md) and [cloud README](../openhealth/cloud/README.md). Only `weight_time` on `weight_events` and `medication_snapshot_range` on `medication_events` are additive weekly indexes; `schema_meta` markers `weekly-index:weight_events = '1'` and `weekly-index:medication_events = '1'` record completion. Fresh/version-1 upgrades create the indexes during schema rebuild and stamp markers in the same transaction; existing version-2 stores create only the missing index without rebuilding event tables (native `BEGIN IMMEDIATE` per table, hosted Durable Object `transactionSync`), unknown markers fail closed, failed backfill rolls back index and marker, and stamped markers suppress later DDL (dropped indexes are not repaired). Documented removal of `medication_record_range`: weekly scheduled/standalone record pagination uses main `medication_history_date` ordered/keyset by `(local_date, sort_ns, seq)`; regimen snapshots use `medication_snapshot_range` ordered by `(effective_from, entity, revision)`. Reconciled the 2027-01-01 database audit and READMEs: corrected the cloud README claim that existing local databases keep their schema, updated DB-003/DB-006/DB-008 lock, marker, no-DDL-exception and failure-scope wording, added weekly cross links in database/weight/medication/index/source pages, and recorded the added backfill timing check. Evidence from edited code: `openhealth/packages/core/internal/migration.blood`, `openhealth/cloud/src/wasm.js`, `openhealth/packages/core/medication/sqlite.blood`, native `migration_tests.blood`, hosted `migration.test.mjs` and `weekly_sql_tests.blood`. Checks actually run: Markdown relative link/anchor check across README, cloud README and wiki; `git diff --check`; conflict-marker check; raw request unchanged; branch context confirmed. No Blood, browser or cloud tests claimed. No commits or staging performed.

## [2027-01-01] decision | Indefinite browser and MCP sign-in

Recorded [BR-007](concepts/cloud-tenancy.md#br-007-non-expiring-browser-sessions) for the owner request that browser and MCP sign-in last indefinitely, including idle periods, with explicit sign-out, revocation and existing security preserved. New `auth_sessions` rows use `expires_at = -1`; the secure persistent 400-day cookie is renewed during authenticated dashboard use via `/api/account`; browser retention/deletion limits, legacy finite deadlines, invite revocation and membership checks remain unchanged; no migration is required. Linked [BR-006](concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations) for already non-expiring new MCP grants with refresh rotation and independent revocation. Added the relayed [owner request](../raw/browser-sessions.md) and source section, updated [Cloud tenancy](concepts/cloud-tenancy.md), [source evidence](sources/cloud-tenancy.md), [index](index.md), [root README](../README.md) and [cloud README](../openhealth/cloud/README.md), and linked [session lifetime tests](../openhealth/cloud/test/session-lifetime.test.mjs) and [MCP lifetime tests](../openhealth/cloud/test/mcp-lifetime.test.mjs). Checks actually run: Markdown relative link/anchor check; `git diff --check`; branch/HEAD confirmed. No commit or deploy performed.
