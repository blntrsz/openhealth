# Cloud tenancy evidence

2026-12-25 · OpenHealth technical investigation · [Architecture and status](../concepts/cloud-tenancy.md)

## Local experiments

Synthetic fixtures only, using the workspace at `604bd98` plus the uncommitted dashboard. The following results are feasibility checks, separate from the application test suite.

- Blood 0.0.22, wasm-ld 18: the native web entry point failed to link for `wasm32-unknown-unknown` on `fstat` and `close`. A temporary exported wrapper over [ingredient_line](../../openhealth/packages/core/meal/nutrition.blood) built a 147,374-byte Wasm module with zero host imports. At 400 kcal per 100 g, all 10,000 integer gram inputs from 1 to 10,000 returned four times the input, without growing Wasm linear memory. Zero was rejected. This covered one ingredient fixture.
- Miniflare 4.20260730.0: the Worker called that module in a SQLite Durable Object transaction (12 g → 48 kcal). A thrown error left zero rows. Sixteen writes with the same expected revision gave one winner and 15 stale results. A repeated key returned replay; a second object was empty. Routing was synthetic, without user authentication.
- Local D1: `BEGIN IMMEDIATE` failed, a duplicate constraint rolled back the batch, and 16 concurrent conditional inserts produced one winner. A batch with a stale conditional insert and an independent insert returned changes `[0,1]`. Reading `1798150362760123456` into a JS number lost precision; SQL `CAST(... AS TEXT)` preserved it.
- PostgreSQL 17 in a disposable, network-isolated container: three seeded rows across two tenants and two persons. The restricted role saw zero rows without context and one scoped row with transaction-local settings. Foreign tenant and person inserts failed, an authorized insert succeeded, and the same session saw zero rows after commit and rollback. No remote driver or TLS tested.

## Implementation verification (2026-12-25)

Implemented the [cloud Worker and Durable Object](../../openhealth/cloud/src/index.js), [Blood Wasm package](../../openhealth/packages/wasm/) and D1 registry migration with synthetic fixtures. Locally, the Miniflare suite runs the actual Worker, per-tenant SQLite Durable Objects, a local D1 database and the compiled 13-export Blood Wasm module (zero imports); it signs test JWTs with a locally generated RSA key and verifies them through the Worker's WebCrypto path. The integration tests cover access denial and tenant isolation, weight, lab revision/precision/filter/retraction behavior, meal calculations (synthetic pancake breakfast 269.36 kcal), concurrent meal adjustments (one accepted, seven conflicts), dashboard API views and all 30 MCP tool schemas/handlers.

The Worker requires a non-empty email claim and has no bypass; local tests do not exercise live Cloudflare Access JWKS fetching, real D1/DO deployments, backup/restore, jurisdiction constraints or service-token identity. No live resources were provisioned and no personal data was used. The native local SQLite apps remain unchanged.

## Primary references

- [Blood Wasm target](https://github.com/anomalyco/blood/blob/v0.0.22/docs/guide/ffi.md), [bsqlite snapshot limitations](https://github.com/anomalyco/blood/blob/v0.0.22/pkg/bsqlite/README.md), [pg security warning](https://github.com/anomalyco/blood/blob/v0.0.22/pkg/pg/README.md).
- [D1 transactions and sessions](https://developers.cloudflare.com/d1/worker-api/d1-database/), [limits](https://developers.cloudflare.com/d1/platform/limits/), [pricing](https://developers.cloudflare.com/d1/platform/pricing/), [jurisdictions](https://developers.cloudflare.com/d1/configuration/data-location/), [administrative REST](https://developers.cloudflare.com/d1/tutorials/build-an-api-to-access-d1/), [User Worker bindings](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/).
- [Durable Object SQL transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), [limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [class migrations](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/), [Thermite plugin schema](https://github.com/anomalyco/thermite/blob/v0.0.7/plugins/cloudflare/types.json).
- [PostgreSQL row security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [transaction-local settings](https://www.postgresql.org/docs/17/sql-set.html), [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization).
