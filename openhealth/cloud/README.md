# Cloud Worker with Durable Objects

`openhealth/cloud` is the multi-tenant Cloudflare deployment of OpenHealth. It is **implemented and verified locally with Miniflare**, not yet deployed with live Cloudflare credentials or personal data. The existing local Blood applications remain unchanged.

## Architecture

```text
openhealth/
├── apps/
│   ├── web/              native Blood dashboard + static assets
│   └── mcp/              local stdio MCP server
├── packages/
│   ├── core/             Blood domain services, validation and SQLite layers
│   └── wasm/             Blood WASM package (validations + nutrition calculations)
├── cloud/
│   ├── src/
│   │   ├── index.js      Worker routes: /health, /api/view, /mcp, static assets
│   │   ├── auth.js       Cloudflare Access JWT verification (RS256, WebCrypto)
│   │   ├── registry.js   D1 user -> tenant/person membership lookup
│   │   ├── tenant.js     Durable Object per tenant, SQLite transactions
│   │   ├── storage/      weight.js, lab.js, meal.js event stores
│   │   ├── mcp.js        Streamable HTTP JSON-RPC 2.0 MCP endpoint
│   │   ├── handlers.js   mappings for the 30 MCP tools
│   │   ├── wasm.js       synchronous host ABI for Blood WASM exports
│   │   └── openhealth.wasm (generated, ignored)
│   ├── migrations/       D1 registry schema
│   ├── scripts/          build-wasm.sh, sync-web.mjs
│   └── test/             Miniflare integration suite
├── infra/                local Tunnel provisioning (Thermite) + docs
└── .gitignore            workspace binaries/cache (infra and cloud are siblings)
```

- **Tenant isolation:** each tenant gets one SQLite-backed Durable Object via `env.TENANT.getByName(tenantId)`. The Worker authenticates the request, looks up the membership in D1, and selects the tenant/person on the server. The client cannot select a tenant or database. An optional `X-OpenHealth-Person` header must match one of the authenticated user's memberships.
- **Blood owns calculations and validation:** `openhealth/packages/wasm` exports 13 JSON-in/JSON-out functions compiled to `wasm32-unknown-unknown` with **zero host imports**. The Worker/DO calls them synchronously inside a Durable Object transaction for weight/lab validation, meal catalog validation, portion/recipe calculations, sums, and display rounding.
- **Persistence:** Durable Object SQLite event tables (`weight_events`, `lab_events`, `meal_events`) follow the same revision, replay, retraction, cursor, and ordering semantics as the local Blood SQLite slices.
- **MCP:** `POST /mcp` accepts Streamable HTTP JSON-RPC requests (`initialize`, `ping`, `tools/list`, `tools/call`, notifications, batches). The 30 cloud tool schemas are derived from the local MCP server with `personId` removed; the authenticated membership supplies it.

## Local build and test

Use Node.js 24 LTS and npm. The Wasm build needs Clang with `wasm32` support and `wasm-ld` (usually `lld`). If `wasm-ld` is not on `PATH`, set `BLOOD_WASM_LD=/absolute/path/to/wasm-ld`.

```sh
# From the repository root
cd openhealth
sh cloud/scripts/build-wasm.sh       # writes cloud/src/openhealth.wasm (ignored)
cd cloud
npm ci
npm test                             # Miniflare: D1 + DO + wasm + Access JWT
```

To refresh the cloud schemas after changing native MCP tools, run `blood build openhealth.mcp.main` from `openhealth/`, then `cd cloud && node scripts/sync-tools.mjs ../mcp`. The script starts the native server with a temporary database and removes `personId` from the generated schemas.

The test harness uses the Miniflare 4 API. Its transitive `sharp`, `undici` and `ws` versions are pinned to patched releases. Wrangler uses its own Miniflare version.

`npm run sync:web` copies `../apps/web/public` into the ignored `cloud/public` directory for Workers Static Assets. `npm run build:wasm` runs the same Wasm build script. Wrangler is pinned to the exact compatible version in `package.json` and `package-lock.json`.

The Miniflare tests cover:

- missing, malformed, expired, wrong-audience and wrong-issuer Access tokens;
- authenticated users without D1 membership and cross-person header attempts;
- separate tenants with repeated record IDs and isolated data;
- weight logging/correction/cursor;
- lab exact decimal values, qualifiers, filters/search, revisions and retractions;
- meals: ingredient catalog, density/portions, full batch yield, macros (synthetic pancakes = `269.36` kcal), replay/conflict, updates, concurrent adjustments, summaries and retraction;
- all 30 MCP tools and protocol edge cases;
- `/api/view` responses consumed by the existing dashboard.

## Deploy to Cloudflare

Do these only after replacing placeholders and reviewing the security settings. No credentials belong in Git.

1. Create a Cloudflare Zero Trust Access application for your Worker hostname and an identity provider. Record `ACCESS_TEAM_DOMAIN` (for example `team.cloudflareaccess.com`), the application Audience Tag, and the owner's email. Add a custom domain route (for example `routes = [{ pattern = "health.example.org", custom_domain = true }]`) to `wrangler.toml` or configure one in the Workers dashboard. Keep Access in front of the Worker; the Worker verifies the `Cf-Access-Jwt-Assertion` header using the team's JWKS.
2. Create the registry database and copy its ID into `wrangler.toml`. D1 jurisdiction (`eu` or `fedramp` in the pinned CLI) can only be chosen at creation time; pick the one required for the membership data:

   ```sh
   npm exec -- wrangler d1 create openhealth-registry --jurisdiction=eu
   # edit wrangler.toml: database_id = "<returned id>"
   npm exec -- wrangler d1 migrations apply openhealth-registry --remote
   ```

3. Create tenants, persons and memberships. Use opaque random IDs, not names. Edit a local (ignored/private) copy of `seed.example.sql` to `seed.sql` with the owner's Access email (lowercase) and initial tenant/person IDs, then run:

   ```sh
   npm exec -- wrangler d1 execute openhealth-registry --remote --file=./seed.sql
   ```

   `seed.sql` is ignored by Git and must stay private. `memberships` is the authorization source. A user with multiple rows can choose one with `X-OpenHealth-Person`; otherwise the first owner-or-member row in deterministic order is used. Only rows matching the authenticated email are returned.

4. Set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.toml` (or as Worker environment bindings) and confirm the Access application protects the route. **Before storing personal health data, restrict Durable Objects to a jurisdiction** supported by your account. Durable Object jurisdiction is not a `wrangler.toml` setting; it is selected in Worker code with a jurisdiction-restricted namespace (for example, `const ns = env.TENANT.jurisdiction("eu"); const stub = env.TENANT.get(ns.idFromName(tenantId));`). Cloudflare does not relocate existing objects or add a jurisdiction later. The current Worker calls `env.TENANT.getByName(tenantId)` without a jurisdiction, so it is unrestricted and must be changed before storing personal data. D1 jurisdiction is likewise fixed at database creation (step 2).
5. Build the Wasm module, copy the dashboard assets, validate the bundle, and deploy using the pinned local Wrangler:

   ```sh
   cd openhealth/cloud
   npm run build:wasm
   npm run sync:web
   npm exec -- wrangler deploy --dry-run
   npm run deploy
   ```

   The first deployment applies the `new_sqlite_classes = ["TenantStore"]` migration. `wrangler.toml` expects `src/openhealth.wasm` and `public/` to exist before deploy. It sets `workers_dev = false` and `preview_urls = false`, so the Worker has no public `workers.dev` or preview URL; add the Access-protected custom domain route from step 1 before expecting traffic.

6. Verify with two Access identities: unauthenticated/other-identity requests must be denied at Access, the owner must see `POST /api/view {"view":"settings"}` return `{"connected":true}`, and `https://<hostname>/mcp` must list 30 tools without any `personId` requirement. Do not expose `/health` as proof of data access; it intentionally contains no health data.

## Security and limits

- The Worker is the only component with the `TENANT` namespace binding; keep it that way. The binding can reach every tenant object, so the JWT + D1 membership check is the authorization boundary. There are no test-auth headers or bypasses in the Worker.
- Cloudflare Access service tokens may not include an `email` claim. This implementation currently requires an authenticated identity with a non-empty `email` JWT claim; use an Access identity/OIDC flow that supplies it, or add an explicit service-token identity mapping before relying on service tokens for remote MCP.
- Each tenant Durable Object stores up to **10 GB** (Workers Paid); attachments/documents should use private R2 (not implemented here). D1 registry access is outside the tenant object.
- Cloudflare offers 30 days of point-in-time recovery for deployed SQLite Durable Objects and CLI exports are for debugging; neither is a complete off-account backup. Add encrypted event exports to R2/off-site storage and test restores before storing personal data.
- The local `apps/web` dashboard host and stdio MCP remain separate. The cloud dashboard reuses the same static assets served by the Worker; its HTTP API is authenticated by Access and always scoped to the server-selected membership.
- No live deployment or migration of personal data was performed. See [cloud tenancy](../../wiki/concepts/cloud-tenancy.md) and [evidence](../../wiki/sources/cloud-tenancy.md) for the investigation, limits, and remaining gates.
