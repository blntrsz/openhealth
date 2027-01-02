# Cloud tenancy evidence

2026-12-25 · OpenHealth technical investigation · [Architecture and status](../concepts/cloud-tenancy.md)

## Local experiments

Synthetic fixtures only, using the workspace at `604bd98` plus the uncommitted dashboard. The following results are feasibility checks, separate from the application test suite.

- Blood 0.0.22, wasm-ld 18: the native web entry point failed to link for `wasm32-unknown-unknown` on `fstat` and `close`. A temporary exported wrapper over [ingredient_line](../../openhealth/packages/core/meal/nutrition.blood) built a 147,374-byte Wasm module with zero host imports. At 400 kcal per 100 g, all 10,000 integer gram inputs from 1 to 10,000 returned four times the input, without growing Wasm linear memory. Zero was rejected. This covered one ingredient fixture.
- Miniflare 4.20260730.0: the Worker called that module in a SQLite Durable Object transaction (12 g → 48 kcal). A thrown error left zero rows. Sixteen writes with the same expected revision gave one winner and 15 stale results. A repeated key returned replay; a second object was empty. Routing was synthetic, without user authentication.
- Local D1: `BEGIN IMMEDIATE` failed, a duplicate constraint rolled back the batch, and 16 concurrent conditional inserts produced one winner. A batch with a stale conditional insert and an independent insert returned changes `[0,1]`. Reading `1798150362760123456` into a JS number lost precision; SQL `CAST(... AS TEXT)` preserved it.
- PostgreSQL 17 in a disposable, network-isolated container: three seeded rows across two tenants and two persons. The restricted role saw zero rows without context and one scoped row with transaction-local settings. Foreign tenant and person inserts failed, an authorized insert succeeded, and the same session saw zero rows after commit and rollback. No remote driver or TLS tested.

## Implementation verification (2026-12-25)

Implemented the [cloud Worker and Durable Object](../../openhealth/cloud/src/index.js), [Blood Wasm package](../../openhealth/packages/wasm/) and D1 registry migration with synthetic fixtures. Locally, the Miniflare suite runs the actual Worker, per-tenant SQLite Durable Objects, a local D1 database and the initial 13-export Blood Wasm module (zero imports before the storage refactor); it signs test JWTs with a locally generated RSA key and verifies them through the Worker's WebCrypto path. The integration tests cover access denial and tenant isolation, weight, lab revision/precision/filter/retraction behavior, meal calculations (synthetic pancake breakfast 269.36 kcal), concurrent meal adjustments (one accepted, seven conflicts), dashboard API views and all 30 MCP tool schemas/handlers.

The Worker requires a non-empty email claim and has no bypass; local tests do not exercise live Cloudflare Access JWKS fetching, real D1/DO deployments, backup/restore, jurisdiction constraints or service-token identity. No live resources were provisioned and no personal data was used. The native apps continue to store records locally.

## Wasm bindings probe

2026-12-25 · Local synthetic experiment outside the application. Wrangler 4.177.0 dry runs rejected a raw Wasm entry with and without bundling. Both workerd 2026-07-30 (Miniflare) and 2026-12-17 (direct configuration) rejected a single compiled Wasm main module: `Main module must be an ES module.` Cloudflare documents [precompiled Wasm](https://developers.cloudflare.com/workers/runtime-apis/webassembly/) and the [generated JavaScript entry point for Rust](https://developers.cloudflare.com/workers/languages/rust/).

Blood 0.0.22, wasm-ld 18, target `wasm32-unknown-unknown`, cdylib with `--allow-undefined`: an exported operation used an `extern service` with one verified import, `env.host_sql`. A JavaScript Durable Object bound it to synchronous `ctx.storage.sql.exec`, decoding SQL from Wasm memory and binding one integer parameter. Blood issued INSERT and SUM and rejected totals over 100. The host converted rejection to a throw inside `transactionSync`. On both runtime versions, adding 40, 70, 2 returned 40, rollback, 42; a second object returned 2. This tests scalar calls and rollback only. See [design implications](../concepts/cloud-tenancy.md#wasm-and-durable-object-bindings).

## Shared event stores (2026-12-25)

The [production adapter source](../../openhealth/cloud/src/wasm.js) now instantiates the compiled module with a single import, `env.host_sql`. The [cloud suite](../../openhealth/cloud/test/) executes real Blood tool handlers against Miniflare SQLite objects. The [native suite](../../openhealth/packages/core/) exercises the same event operations via bsqlite. The [binding design](../concepts/cloud-tenancy.md#wasm-and-durable-object-bindings) supersedes the zero-import prototype. The [parity check](../../openhealth/cloud/scripts/check-parity.mjs) matched 114 synthetic tool results against the previous native executable, excluding wall-clock measurement timestamps. Live load and memory limits remain unverified.

## Primary references

- [Blood Wasm target](https://github.com/anomalyco/blood/blob/v0.0.22/docs/guide/ffi.md), [bsqlite snapshot limitations](https://github.com/anomalyco/blood/blob/v0.0.22/pkg/bsqlite/README.md), [pg security warning](https://github.com/anomalyco/blood/blob/v0.0.22/pkg/pg/README.md).
- [D1 transactions and sessions](https://developers.cloudflare.com/d1/worker-api/d1-database/), [limits](https://developers.cloudflare.com/d1/platform/limits/), [pricing](https://developers.cloudflare.com/d1/platform/pricing/), [jurisdictions](https://developers.cloudflare.com/d1/configuration/data-location/), [administrative REST](https://developers.cloudflare.com/d1/tutorials/build-an-api-to-access-d1/), [User Worker bindings](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/).
- [Durable Object SQL transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), [limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [class migrations](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/), [Thermite plugin schema](https://github.com/anomalyco/thermite/blob/v0.0.7/plugins/cloudflare/types.json).
- [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [transaction-local settings](https://www.postgresql.org/docs/17/sql-set.html), [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization).

## Managed OAuth (2026-12-26)

Owner-approved [remote sign-in](../concepts/cloud-tenancy.md#br-001-remote-mcp-sign-in) uses [Cloudflare Access managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/) and [OpenCode V2 MCP OAuth](https://opencode.ai/docs/mcp-servers). Live checks: unauthenticated MCP POST changed from a login redirect to a Bearer challenge; discovery returned the exact MCP URL and S256 support. Public client registration returned 201, and authorization redirected to Access login. No user grant or health record was used in those checks.

## Invited accounts (2026-12-26)

The owner selected invited email addresses and Cloudflare's emailed one-time PIN for [browser registration](../concepts/cloud-tenancy.md#br-002-invited-browser-accounts). The Access allow policy remains the invite list. Synthetic Miniflare and Chromium tests cover first registration, returning users, isolation, revocation and expiry. Live PIN delivery requires an invited user.

## First-party authentication (2026-12-26)

The owner requested [OpenHealth-owned authentication](../concepts/cloud-tenancy.md#br-003-first-party-authentication) with local implementation only. The [MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization), [OAuth security best practice](https://www.rfc-editor.org/rfc/rfc9700), [PKCE](https://www.rfc-editor.org/rfc/rfc7636) and [OpenCode client documentation](https://opencode.ai/docs/mcp-servers) inform the authorization-code flow and pre-registered public client. The callback was exercised locally in Chromium with a synthetic inbox and loopback listener. Miniflare covered token issuance, rotation, replay, revocation and listing tools. This evidence does not establish production readiness.

## Shared deployments 2026-12-27

The owner requested shared databases for main and PRs. [Cloudflare isolation rules](https://developers.cloudflare.com/workers/previews/resources/) create a separate namespace for local Durable Object classes. [BR-004](../concepts/cloud-tenancy.md#br-004-shared-deployment-storage) therefore uses an external production TenantStore binding for PR Workers.

## Access removal 2026-12-27

The owner requested removal of Cloudflare Access after encountering its login screen. [BR-003](../concepts/cloud-tenancy.md#br-003-first-party-authentication) replaces Access with invitation-only email verification and OAuth on production and PRs. The existing owner membership is retained.

## Production domain 2026-12-27

The owner selected useopenhealth.com for production. The [deployment config](../../openhealth/cloud/scripts/deployment.mjs) pins the HTTPS origin for sign-in and MCP discovery. [BR-004](../concepts/cloud-tenancy.md#br-004-shared-deployment-storage) continues to apply.

## Language preference 2026-12-28

The owner requested language selection during onboarding and a user preference shared by the application and MCP. [BR-005](../concepts/cloud-tenancy.md#br-005-user-language) records the scope and initial implementation choices. The owner subsequently specified English and Hungarian as the only supported languages.

## Non-expiring MCP authorization (2026-12-30)

The owner decided that new MCP authorizations never expire, including during idle periods, with no grant or refresh-token TTL. Access tokens still last up to 15 minutes; refresh-token rotation, replay protection, explicit revocation, membership invalidation and the separate browser dashboard session remain unchanged. Consent states that the connection does not expire automatically and stays active until access is revoked. Cleanup runs during authorization code issuance and redemption, retaining spent codes and refresh tokens for replay detection. Grants issued before the change keep their original 24-hour cap and are not extended; clients reauthorize once after release to obtain a non-expiring authorization. See the [owner decision](../../raw/mcp-authorization.md), [BR-006](../concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations), [lifetime tests](../../openhealth/cloud/test/mcp-lifetime.test.mjs) and [first-party tests](../../openhealth/cloud/test/first-party.test.mjs).

## Indefinite browser and MCP sign-in (2027-01-01)

On 2027-01-01 the owner requested indefinite browser and MCP sign-in, including during use and inactivity, while retaining explicit sign-out, revocation and existing security. The [owner request](../../raw/browser-sessions.md) is recorded as a relayed summary, not a verbatim quote or approval of implementation details; the browser cookie, legacy-deadline, migration and MCP details below are implementation evidence, not additional owner-requested specifics. New browser sessions store `expires_at = -1` in `auth_sessions` and use a secure persistent 400-day cookie renewed during authenticated dashboard use via `/api/account`. Legacy finite session deadlines remain unchanged, are not renewed, and no migration is required. Browser retention and deletion limits, invitation revocation and membership checks remain in force. MCP already follows [BR-006](../concepts/cloud-tenancy.md#br-006-non-expiring-mcp-authorizations) for new grants: non-expiring grants and refresh tokens, refresh rotation, 15-minute access tokens and independent explicit revocation. See the [owner request](../../raw/browser-sessions.md), [BR-007](../concepts/cloud-tenancy.md#br-007-non-expiring-browser-sessions), [session lifetime tests](../../openhealth/cloud/test/session-lifetime.test.mjs), [MCP lifetime tests](../../openhealth/cloud/test/mcp-lifetime.test.mjs) and [first-party tests](../../openhealth/cloud/test/first-party.test.mjs).
