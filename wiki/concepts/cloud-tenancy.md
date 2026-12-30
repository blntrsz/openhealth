# Cloud hosting and tenant isolation

**2026-12-27 deployed with EU storage and OpenHealth sign-in.** The [cloud Worker](../../openhealth/cloud/src/index.js) verifies OpenHealth sessions and OAuth credentials, resolves memberships from a D1 registry, and routes each authenticated request to one SQLite-backed Durable Object per tenant. [Blood Wasm](../../openhealth/packages/wasm/) performs the domain calculations and validation; the existing local [dashboard](../../openhealth/apps/web/main.blood), [stdio MCP](../../openhealth/apps/mcp/server.blood) and local SQLite workflow remain the default. See [implementation status](#implementation-status-2026-12-25), [evidence](../sources/cloud-tenancy.md) and the [cloud README](../../openhealth/cloud/README.md).

## BR-001: Remote MCP sign-in

Superseded by [BR-003](#br-003-first-party-authentication). Previously, [managed OAuth](../sources/cloud-tenancy.md#managed-oauth-2026-12-26) handles interactive client grants. The [Worker](../../openhealth/cloud/src/auth.js) must verify the signed Access identity and recheck D1 membership on every call. An opaque bearer alone grants no Worker access. Browser login and local stdio remain available. See [OpenCode setup](../../openhealth/cloud/README.md#opencode-sign-in) and [assertion tests](../../openhealth/cloud/test/oauth.test.mjs). Live owner sign-in and refresh remain unverified.

## BR-002: Invited browser accounts

[Owner decision](../sources/cloud-tenancy.md#invited-accounts-2026-12-26): [BR-003](#br-003-first-party-authentication) supersedes Access admission. OpenHealth verifies the invited address. A signed identity can load the registration page. Only an explicit same-origin registration creates a private workspace with one owner. Concurrent attempts and retries must leave one workspace. Existing memberships remain unchanged. After the last membership is removed, the retained registration marker blocks self-registration. No records or MCP tools are accessible without membership. The native Blood dashboard continues to use its local profile.

See [account routes](../../openhealth/cloud/src/index.js), [registry](../../openhealth/cloud/src/registry.js), [migration](../../openhealth/cloud/migrations/0002_registrations.sql), [tests](../../openhealth/cloud/test/account.test.mjs) and [invitation procedure](../../openhealth/cloud/README.md#invite-only-browser-registration).

## BR-003: First-party authentication

[Owner decision and protocol sources](../sources/cloud-tenancy.md#first-party-authentication-2026-12-26). [Cutover decision](../sources/cloud-tenancy.md#access-removal-2026-12-27): apply to main and trusted previews. In OpenHealth mode, D1 invitations replace the Access allow list. A browser-bound email code establishes a session; registration remains explicit. Browser cookies cannot authorize MCP. The OpenCode public client must obtain consent for the exact MCP resource with authorization code and S256 PKCE. Refresh tokens rotate; replay revokes the whole grant. Invitation withdrawal invalidates existing sessions and grants. Recheck membership for each profile request.

See [implementation and local demo](../../openhealth/cloud/README.md#openhealth-authentication-local-implementation), [browser sessions](../../openhealth/cloud/src/sessions.js), [OAuth](../../openhealth/cloud/src/oauth.js), [grant storage](../../openhealth/cloud/src/grants.js) and [tests](../../openhealth/cloud/test/first-party.test.mjs). Live interactive OpenCode sign-in and independent review remain outstanding.

## BR-004: Shared deployment storage

[Owner decision](../sources/cloud-tenancy.md#shared-deployments-2026-12-27): main and trusted PR previews share memberships and live workspace data. Resolve each signed identity against the same registry and use the same EU namespace. The [production issuer](../sources/cloud-tenancy.md#production-domain-2026-12-27) is https://useopenhealth.com. Each PR has its own HTTPS issuer and secret. Preview writes persist after closure. See [deployment and verification](../../openhealth/cloud/README.md#live-deployment). The local demo stays isolated.

## BR-005: User language

[Owner request](../sources/cloud-tenancy.md#language-preference-2026-12-28): prompt for a language during onboarding and use the user's choice for both the application and MCP. The supported languages are English and Hungarian. MCP defaults to English before selection. Store the cloud preference by verified account across profiles. Only an active member can read or change it via the dashboard. For example, two members viewing the same profile can choose different languages. Keep health data, identifiers and wire formats unchanged.

See [local configuration](../../README.md#language), [cloud storage](../../openhealth/cloud/migrations/0006_language.sql), [membership tests](../../openhealth/cloud/test/language.test.mjs), [OAuth and MCP tests](../../openhealth/cloud/test/first-party.test.mjs) and [browser tests](../../openhealth/cloud/test/browser/dashboard.mjs).

## Cloudflare design

- The Worker checks the session or OAuth grant and invitation, then resolves the email against D1 on each request. Owner and member grants both allow reads and writes for the assigned person.
- A tenant is a workspace. A person is a health record inside that workspace. Default to one workspace and person per user. Validate the selected tenant, person and requested operation on every call, including reads, revisions, searches, summaries and cursors. Reject missing or revoked permissions. Only the server chooses a storage identifier. Workout profile privacy follows [BR-005](workout.md#br-005-privacy-and-localcloud-parity).
- Route to one SQLite-backed Durable Object per tenant. A single namespace binding can reach every object. Keep it private to the trusted router, enforce person-level grants at the data boundary, and never rely on an unguessable object name. Separate object storage limits accidental database mixing; it cannot protect against a compromised router.
- Keep reusable Blood calculations in Wasm. A Worker adapter handles asynchronous calls and the object runs synchronous SQL and calculations inside `transactionSync`. Scope replay keys, unique constraints and revision checks to the authorized workspace and person. Preserve collection and eating timestamps as nanosecond decimal strings and medication dose `amount` JSON numbers as exact decimal strings across the JS boundary; schema validation accepts only safe JS integers for integer fields, and doses use `decimal.Decimal` (scale 0–28, about 28–29 significant digits). The Worker clock records write times at millisecond resolution. Weight IDs use the native numeric API.
- The [meal store](../../openhealth/packages/core/meal/sqlite.blood) reads the current catalog and computes a snapshot before inserting. A D1 port needs conditional writes that also check those input revisions. A batch that changes zero rows can still commit subsequent writes. Sessions provide sequential consistency, not a transaction around application code.

## Implementation status (2026-12-25)

- [openhealth/cloud](../../openhealth/cloud/) contains the Worker routes (/api/view, /mcp, static assets), RS256 Access JWT verification, D1 membership resolution, the transactional per-tenant Durable Object, and the SQL host adapter. All cloud MCP schemas omit personId; the server selects the authorized membership (or validates X-OpenHealth-Person against the caller's memberships).
- [openhealth/packages/wasm](../../openhealth/packages/wasm/) is a Blood package compiled to wasm32-unknown-unknown with one synchronous SQL import, `env.host_sql`, verified as the compiled module's only import. The [cloud README](../../openhealth/cloud/README.md) documents the build and buffer limits.
- **Verified locally with Miniflare** against isolated SQLite Durable Objects, D1 and signed test JWTs: access rejection, separate tenants with repeated IDs, weight lifecycle, lab exact decimals/filters/corrections/retraction, meal catalog/revisions/concurrent adjustments/retraction, dashboard views and MCP protocol. The [integration suite](../../openhealth/cloud/test/cloud.test.mjs) also checks archive and historical reads.
- **Not yet done:** automated off-account backups/restore drills, R2 attachments, in-app invitation management, service-token identity mapping (the Worker currently requires a non-empty email claim), production load/cost measurement, and migration of any personal data. The tracked Wrangler config is a template.

## Wasm and Durable Object bindings

**Implemented locally, 2026-12-25.** A standalone Wasm binary cannot serve as the Workers module entry point in the [tested runtimes](../sources/cloud-tenancy.md#wasm-bindings-probe). The Worker handles HTTP, asynchronous Access/D1 calls and tenant routing. Each Durable Object binds `env.host_sql` to its own SQLite storage. The authenticated person is supplied by the host. Client input cannot supply SQL or choose a namespace.

The [native and hosted SQL layers](../../openhealth/packages/core/sql.blood) run the same [weight](weight.md), [lab](lab.md), [meal](meal.md), [medication](medication.md) and [workout](workout.md) event operations. [Tool decoding](../../openhealth/packages/tools/) is shared with stdio. The [Wasm adapter](../../openhealth/packages/wasm/host.blood) executes inside one synchronous [host transaction](../../openhealth/cloud/src/tenant.js). A failed envelope, trap or oversized response rolls back the operation. Output-buffer retries are restricted to 14 allowlisted read-only exports on `-2`; `openhealth_dispatch` and unlisted exports run at most once. A trap or escaping host exception discards the retired Wasm instance without freeing buffers or re-entering it, and the next call creates a fresh instance. The [SQL import](../../openhealth/cloud/src/sql.js) is the only host import (`env.host_sql`), separates execution from result copying to avoid repeating writes and projects integer columns as text to preserve exact IDs and nanoseconds.

The original cloud prototype used a different meal replay encoding. A [compatibility reader](../../openhealth/packages/core/meal/replay.blood) compares old requests with typed commands before resolving any catalog references. [Storage tests](../../openhealth/cloud/test/storage.test.mjs) cover this path and high IDs; [runtime tests](../../openhealth/cloud/test/runtime.test.mjs) cover rollback and output buffers.

## Blood 0.0.28 integration (verified 2026-12-30)

The workspace pins `toolchain: "0.0.28"` in [workspace.blood](../../openhealth/workspace.blood), [package.lock](../../openhealth/package.lock) resolves the Blood dependencies (`bsqlite`, `decimal`, `http`/`html`, `schedule`, `tls`) to v0.0.28, and [the deploy workflow](../../.github/workflows/deploy.yml) installs the SHA-256-verified `blood-0.0.28-linux-x86_64.tar.gz` archive. Running `blood --version` from `openhealth/` reports 0.0.28.

- **Single host import:** the compiled module's only import is `env.host_sql`, declared by [the Wasm adapter](../../openhealth/packages/wasm/host.blood) and enforced at link time by [the build script](../../openhealth/cloud/scripts/build-wasm.sh), [the linker wrapper](../../openhealth/cloud/scripts/wasm-link.sh) and [the import allowlist](../../openhealth/cloud/scripts/wasm-imports.txt). [The runtime](../../openhealth/cloud/src/wasm.js) instantiates the module with that single binding.
- **Exact dose preservation and scale:** [JSON-RPC parsing](../../openhealth/cloud/src/parse-rpc.js) keeps raw JSON number tokens as exact decimal strings for meal and workout decimal fields and for medication dose `amount` in `medication_set_regimen` (`regimen.dose`), `medication_record_intake` (`dose` or `standalone.dose`) and `medication_correct_record` (`replacement.dose`). Quoted strings and positive exponent tokens are preserved; zero, negative or non-finite numbers stay numeric and fail schema validation, and numeric lab `amount` quantities stay numeric and are rejected because lab quantities require a string. Doses are stored as Blood `decimal.Decimal`: exact base-10 with scale 0–28 and about 28–29 significant digits, with half-even rounding of excess fractional digits and overflow above its range. Prefer decimal strings when exact digits matter. [Precision tests](../../openhealth/cloud/test/precision.test.mjs) cover all dose paths, quoted and exponent tokens, and unsafe-integer rejection.
- **Integer validation:** [schema validation](../../openhealth/cloud/src/schema-validation.js) requires `Number.isSafeInteger` for `integer` fields (absolute value ≤ 9,007,199,254,740,991), rejecting rounded large JSON integers before dispatch. The [precision tests](../../openhealth/cloud/test/precision.test.mjs) cover an out-of-safe-range `weight.adjust` ID.
- **Retry and trap behavior:** [wasm-retry.js](../../openhealth/cloud/src/wasm-retry.js) permits retries only for the 14 read-only exports in `RETRYABLE_EXPORTS` (the 13 pure functions plus `openhealth_schema`) and only when an export returns `-2`; `openhealth_dispatch` and unlisted or future exports run at most once, with dispatch using a fixed 4 MiB output buffer. [The Wasm runtime](../../openhealth/cloud/src/wasm.js) abandons an instance after a trap or escaping host exception without calling `blood_free` or re-entering it (Blood 0.0.27+ retires wasm32 instances), returns `Storage`, and recreates an instance on the next call. [Retry tests](../../openhealth/cloud/test/wasm-retry.test.mjs) and [trap tests](../../openhealth/cloud/test/wasm-trap.test.mjs) cover the allowlist, no cleanup after a trap, no further retries and fresh-instance reuse.

Verified locally on 2026-12-30: `node --test test/precision.test.mjs test/wasm-retry.test.mjs test/wasm-trap.test.mjs test/schema.test.mjs` from `openhealth/cloud` passed all 20 tests.

## Alternatives and costs

D1 per tenant is reasonable with a known, small set of bindings. There is no documented arbitrary database-ID lookup on a standard D1 binding. A separate User Worker per tenant can receive its own bindings at deployment. The REST API offers ID-based access with administrative credentials and rate limits. Avoid this in the request path.

Illustrative paid storage overage per month at 10 MB per tenant, decimal units, before compute, requests, queries, backups, registry and plan charges:

| Tenants | Total | D1 | SQLite Durable Objects |
|---:|---:|---:|---:|
| 10 | 0.1 GB | $0 | $0 |
| 1,000 | 10 GB | $3.75 | $1 |
| 10,000 | 100 GB | $71.25 | $19 |

Both include 5 GB of storage and allow 10 GB per paid database/object. D1 has a default 1 TB paid account storage limit (increase by request), 100,000 included databases and approximately 5,000 bindings per script. Measure growth from full event snapshots and indexes before estimating total cost.

PostgreSQL is the alternative for shared relational queries and SQL-enforced isolation. Use a non-owner runtime role without `BYPASSRLS`, forced row-level security, `USING` and `WITH CHECK`, and transaction-local authorized tenant and person IDs. Include scope in keys and references. A role able to set its own context still relies on trusted middleware. Use a vetted database transport; Blood 0.0.28's [pg documentation](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/pg/README.md) warns against production use of its TLS and SCRAM primitives.

## Gates before personal data

1. **Parity:** Local tests cover the implemented weight, lab and meal paths, replay, changed-payload conflicts, concurrent adjustments, retractions, rounding and local day grouping. Expand against the full local exhaustive suite and stress the 512 KiB/10 GB boundaries before migration.
2. **Authorization:** Local tests reject absent/invalid Access tokens, users without membership, cross-person headers and repeated IDs across tenant objects. Before production, test real Access JWKS fetch, revoked memberships, service-token mapping, mixed cursor attempts, MCP through an actual OAuth/access client, and a live hostile-tenant review.
3. **Provisioning and recovery:** Verify wrangler d1 migrations, the new_sqlite_classes Durable Object migration, jurisdiction selection, per-tenant backup/export/restore and deletion with synthetic data, and a second deployer without access to private state.
4. **Deployment decisions:** Verify live latency, billing, privacy requirements and Access protection on the exact hostname before choosing to migrate personal data. The live deployment has an owner membership. No health records were imported.

## Durable Objects limits and recovery (verified 2026-12-25)

- **Storage:** On Workers Paid each SQLite-backed Durable Object holds up to **10 GB**; account storage is unlimited. Free accounts have 5 GB account-wide storage (Cloudflare's FAQ also lists a 1 GB per-object cap). Counts include indexes and internal metadata. Each SQL table allows 100 columns, 8 MB per row/string/BLOB, 100 KB SQL statements and 100 bound parameters. Attachments in R2 do not count against this limit. Keep one tenant's full event history below the cap or archive old snapshots.
- **Runtime:** About 1,000 requests/second soft limit per object; overloads return an overloaded error. Default CPU time is 30 seconds per invocation (configurable up to 5 minutes active CPU). Six simultaneous outbound connections and a 100 MiB outbound fetch body per request. Number of objects per class is unlimited; classes are limited to 500 paid / 100 free per account.
- **Guarantees:** One active instance globally per object ID, single-threaded execution, strongly consistent attached storage and serialized input/output gates. `transactionSync` is atomic and rolls back on a thrown error; `sql.exec` cannot use SQL `BEGIN`/`SAVEPOINT`. Cursors crossing `await` do not guarantee snapshot isolation. Writes persist across hibernation/migration; in-memory state is lost. Runtime retries are possible for transport failures, so keep commands idempotent (`requestId` and revisions). Alarms are at-least-once; runtime does not run retried methods twice unless explicitly marked `retryable()`. No numeric durability percentage or off-object backup is promised by these docs.
- **Location:** A Durable Object stays in its creation location. Use a jurisdiction-restricted namespace supported for the account and region before creating objects for health data. Location hints are best effort. Object IDs may be logged outside the jurisdiction for billing and debugging.
- **Recovery:** SQLite-backed Durable Objects support Point-in-Time Recovery (PITR) for the past **30 days** using bookmarks. It restores the entire live object in place; it does not create an export or restore another object. The pre-recovery bookmark allows undo. PITR is unavailable in local development. The CLI `cf durable-objects export` downloads a single SQLite file for debugging; it is not a fleet backup and cannot be imported as a restore. Keep an independent backup/export pipeline (for example versioned event exports to R2) and test restores before storing personal health data.

[Wiki index](../index.md)
