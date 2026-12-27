# Cloud Worker with Durable Objects

`openhealth/cloud` is the multi-tenant Cloudflare deployment of OpenHealth. The live Worker uses Cloudflare Access on its workers.dev hostname. The checked-in Wrangler configuration is a template. The local Blood applications still use native SQLite.

## Architecture

```text
openhealth/
├── apps/
│   ├── web/              native Blood dashboard + static assets
│   └── mcp/              local stdio MCP server
├── packages/
│   ├── core/             Blood domain services, validation and SQLite layers
│   ├── tools/            shared argument decoding and tool execution
│   └── wasm/             Blood Wasm entry points and SQL host adapter
├── cloud/
│   ├── src/
│   │   ├── index.js      Worker routes: /health, /api/view, /mcp, static assets
│   │   ├── auth.js       Cloudflare Access JWT verification (RS256, WebCrypto)
│   │   ├── registry.js   D1 user -> tenant/person membership lookup
│   │   ├── tenant.js     Durable Object per tenant, SQLite transactions
│   │   ├── sql.js        synchronous host import for Durable Object SQLite
│   │   ├── mcp.js        Streamable HTTP JSON-RPC 2.0 MCP endpoint
│   │   ├── handlers.js   schema check and authenticated dispatch
│   │   ├── wasm.js       synchronous host ABI for Blood WASM exports
│   │   └── openhealth.wasm (generated, ignored)
│   ├── migrations/       D1 registry schema
│   ├── scripts/          Wasm build, dashboard and schema sync, parity check
│   └── test/             Miniflare integration suite
├── infra/                local Tunnel provisioning (Thermite) + docs
└── .gitignore            workspace binaries/cache (infra and cloud are siblings)
```

- **Tenant isolation:** each tenant gets one SQLite-backed Durable Object via `env.TENANT.jurisdiction("eu").idFromName(tenantId)`. The Worker authenticates the request, looks up the membership in D1, and selects the tenant/person on the server. The client cannot select a tenant or database. An optional `X-OpenHealth-Person` header must match one of the authenticated user's memberships.
- **Shared tools:** [packages/tools](../packages/tools/) decodes the same 30 operations for the stdio server and the Worker. Cloud schemas omit `personId`. The Worker checks arguments against those schemas and the Durable Object injects the authenticated `personId` last. The dashboard maps its read-only views to those operations.
- **Shared event stores:** [core.Sql](../packages/core/sql.blood) separates event queries, validation, replay and nutrition calculations from database access. Local `NativeSql` uses `bsqlite`. Cloud `HostedSql` calls [one Wasm host import](src/sql.js), `env.host_sql`. The schema and queries come from Blood. The registry remains in D1.
- **Atomicity:** One [TenantStore](src/tenant.js) owns one Wasm instance at a time. A synchronous `transactionSync` covers the entire tool invocation. A failed or malformed result throws inside the transaction. Only pure calls can be retried for buffer growth. A trap discards the instance.
- **Wire format:** The [Wasm adapter](../packages/wasm/host.blood) sends trusted SQL and typed parameters separately. The host executes once and returns the byte length; a second call copies the pending result into guest memory. Integer columns cross the JavaScript boundary as decimal strings. The operation output buffer is 4 MiB; SQL replies are limited to 24 MiB. An oversized result fails the operation. The original 13 pure Wasm functions remain available alongside `openhealth_schema` and `openhealth_dispatch`.
- **Compatibility:** Existing local databases keep their schema. The [meal replay reader](../packages/core/meal/replay.blood) recognizes the earlier Worker's command encoding without modifying old events.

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

To compare native and cloud tool results, build the native server as above and run `node scripts/check-parity.mjs ../mcp` from `openhealth/cloud`. It creates isolated synthetic stores and compares 114 operations, including cursor boundaries, adjustments, exact decimals and retries after catalog changes. Only wall-clock measurement timestamps are excluded.

The test harness uses the Miniflare 4 API. Its transitive `sharp`, `undici` and `ws` versions are pinned to patched releases. Wrangler uses its own Miniflare version.

`npm run sync:web` copies `../apps/web/public` into the ignored `cloud/public` directory for Workers Static Assets. `npm run build:wasm` runs the same build script. Its linker wrapper permits only `host_sql` as an unresolved symbol, keeping Wasm-specific flags out of native builds. Wrangler is pinned to the exact compatible version in `package.json` and `package-lock.json`.

The Miniflare tests cover:

- missing, malformed, expired, wrong-audience and wrong-issuer Access tokens;
- authenticated users without D1 membership and cross-person header attempts;
- separate tenants with repeated record IDs and isolated data;
- weight logging, corrections, pagination and rollback after a host failure following an insert;
- lab exact decimal values, qualifiers, filters/search, revisions and retractions;
- meals: ingredient catalog, density/portions, full batch yield, macros (synthetic pancakes = `269.36` kcal), replay/conflict, updates, concurrent adjustments, summaries and retraction;
- all 30 MCP tools and protocol edge cases;
- `/api/view` responses consumed by the existing dashboard.

## OpenHealth authentication (local implementation)

Run `npm run dev:auth` here after building Wasm and installing dependencies. Open `https://127.0.0.1:8791/` on the same machine. Miniflare uses a local development certificate. Use **demo@example.test**; the terminal prints the path to the private simulated inbox. Enter the six-digit code from that file in the same browser and choose **Create workspace**. Only use synthetic data. Stopping the demo normally discards its temporary D1 registry, objects and inbox. The default command uses a simulated inbox and never accesses the production registry.

To test from another device, use `npm run dev:auth -- --host` (all IPv4 interfaces) or `npm run dev:auth -- --host 192.0.2.10` (replace with your server's IPv4 address). Use the exact HTTPS URL printed at startup. Bare `--host` picks the first non-loopback IPv4 address as the allowed origin. The network demo requires OpenSSL and generates a one-day self-signed certificate. Verify its SHA-256 fingerprint against the terminal before signing in. The inbox stays on the server. Use a trusted network, restrict TCP port 8791 to your device and stop the demo with Ctrl+C when finished.

For real delivery on a configured server, run `npm run dev:auth -- --host --cloudflare-email`. This replaces the synthetic invite with the single configured recipient. Codes are browser-bound. No local inbox is written. Restarting clears the demo database.

The demo sends from `codes@login.useopenhealth.com` through the verified `login.useopenhealth.com` sending domain. Keep the mail Worker's `SENDER` and allowed sender address set to that exact address. The demo forwards only the six-digit code; the mail Worker selects the sender and recipient. For first-party production authentication, use the same verified address for `AUTH_FROM`.

The separate `scripts/otp-mail-worker.js` Worker requires an Email Sending domain and an `EMAIL` send_email binding restricted to the configured sender and recipient. Set Worker secrets `SENDER`, `RECIPIENT` and `KEY_HASH` (standard Base64 SHA-256 digest of the token string). Store `endpoint` (HTTPS workers.dev URL ending in /code), optional `from` override, `email` and `token` (32 random bytes encoded as unpadded base64url) in `~/.local/state/openhealth/demo-mail.json` with mode 0600. Keep credentials outside the repo. Cloudflare's free plan requires verified recipients.

The OpenHealth Worker owns both browser login and MCP authorization in `AUTH_MODE = "openhealth"`. The live site still uses [Cloudflare Access](#live-deployment). The native Blood loopback app remains separate. Switching identity providers is a deployment decision. The Worker never falls back to another provider when a credential fails.

| Caller | Contract |
| --- | --- |
| Browser | `GET /api/account` reports `signed_out`, `invited`, `active` or `revoked`. Only the shell and sign-in endpoints are available before login. |
| Email verification | Same-origin `POST /auth/email` with `{email}` then `POST /auth/verify` with `{email,code}`. Send JSON and `X-OpenHealth: auth`. The request returns a generic `202` for valid addresses. Codes expire in 10 minutes, allow five attempts and require the issuing browser's challenge cookie. A 60-second cooldown and 15-minute caps (5 requests per email, 20 per IP) limit sends. |
| Session | A secure HttpOnly host-only cookie lasts up to 24 hours. `POST /auth/logout` with the auth header ends the browser session. MCP grants are independent. `POST /api/register` needs the session, exact origin, `X-OpenHealth: register` and no body. |
| MCP | `POST /mcp` requires an opaque Bearer token. The `401` challenge points to RFC 9728 metadata. RFC 8414 discovery advertises authorization code with S256 PKCE, refresh and revocation. Sign-in and explicit consent happen in the browser. The sole scope `mcp` permits reading and changing records accessible to this identity. The registry still checks each requested profile. |

### OpenCode client for the first-party issuer

The public client `opencode` is pre-registered with the exact loopback callback below. No dynamic registration or client secret is needed. Example for a **trusted HTTPS** test issuer (substitute its origin). Keep the live Access entry separate. The OpenCode process must trust the issuer's certificate.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "openhealth-test": {
        "type": "remote",
        "url": "https://health.example.test/mcp",
        "oauth": {
          "client_id": "opencode",
          "scope": "mcp",
          "callback_port": 19876,
          "redirect_uri": "http://127.0.0.1:19876/callback"
        }
      }
    }
  }
}
```

The authorization request needs `state`, `response_type=code`, the callback, a PKCE challenge and `resource=<issuer>/mcp`. Supply the same resource on code exchange and refresh. Codes last 60 seconds. Access tokens last up to 15 minutes. Each refresh rotates the refresh token within a fixed 24-hour grant. Reuse of a spent code with its verifier or a spent refresh token revokes the grant. `POST /oauth/revoke` accepts a form with `client_id=opencode` and `token` (access or refresh). D1 stores credential digests. Expiration is enforced on use; opportunistic cleanup runs during requests for a new code. Do not log request bodies, authorization URLs, cookies or token responses.

### Before any rollout

1. Use an isolated environment, the D1 migrations in order, and a dedicated registry per issuer. Populate `auth_invites(email)` only with approved, normalized lowercase addresses, including existing owners. No accounts are automatically invited. Deleting a row invalidates browser sessions and OAuth grants; changing membership also revokes existing grants. The registration marker prevents automatic re-enrollment after membership revocation.
2. Configure `AUTH_MODE = "openhealth"`, `AUTH_ORIGIN` (exact HTTPS origin, no trailing slash), `AUTH_FROM` (verified sender), a `send_email` binding named `EMAIL`, and an independently generated high-entropy `AUTH_SECRET` (at least 32 random bytes) in the secret store. Keep `run_worker_first = true` and previews disabled. The demo uses temporary storage and defaults to simulated email. Check [Email Sending requirements](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/) and recipient eligibility first.
3. Validate real delivery, sender restrictions, invitation removal, abuse limits, session expiration, consent, refresh and revocation with a trusted test origin. Verify OpenCode `/mcps` sign-in, `tools/list` and tenant isolation. Run `node scripts/check-oauth.mjs https://health.example.test/mcp https://health.example.test` with the test origin. Have the implementation independently reviewed before processing personal data.
4. A hostname covered by an Access application still presents the Access login screen. Keep the existing protection until a separate cutover is approved. For rollback, restore Access protection and its prior Worker configuration and invalidate first-party grants and sessions. Never publish an unprotected Worker relying on the legacy Access assertion alone.

## Live deployment

[GitHub Actions](../../.github/workflows/deploy.yml) builds and tests pushes to main and owner-authored PRs from this repository. Production stays at https://openhealth-cloud.orosz-balint-97.workers.dev. PR 42 would run at https://42-openhealth-pr.orosz-balint-97.workers.dev until closed. Both use Cloudflare Access with separate audiences and the owner policy. Forks are excluded.

**Preview writes affect production.** The [deployment config](scripts/deployment.mjs) binds the existing D1 registry and uses the production Worker’s EU TenantStore namespace. PRs exercise their dashboard and HTTP code against main’s tenant implementation. Test changes to TenantStore and Wasm locally. Review and apply compatible database migrations separately; CI never initializes storage. Closing a PR removes only its Worker. Keep repository write access restricted to trusted administrators.

GitHub Actions uses repository variables OPENHEALTH_ACCOUNT, OPENHEALTH_REGISTRY, OPENHEALTH_MAIN_AUD and OPENHEALTH_PR_AUD, plus the OPENHEALTH_WORKERS_TOKEN secret (Workers Scripts Write). The checked-in wrangler.toml is for fresh installations.

### Invite-only browser registration

Open the [dashboard](https://openhealth-cloud.orosz-balint-97.workers.dev/) in a browser. Enter the invited email at Cloudflare Access and use the one-time PIN delivered to that inbox. On first visit choose **Create workspace**. Existing users go directly to their dashboard. **My records → Sign out** uses Cloudflare Access logout, which can sign you out of other Access applications on the same team.

- **Invite:** In the OpenHealth Access application's allow policy, add an exact email address to the email include list, preserving existing entries. Send the dashboard link to that person. Access controls invitations: never add Everyone, a domain-wide rule or a bypass. No invitation mail is sent by OpenHealth. The PIN is sent when the invitee requests it.
- **Provision:** Apply the registry and registration migrations before deploying. The Worker verifies the Access assertion and derives the email on the server. Registration creates an independent tenant, person and owner membership in one D1 batch. It cannot join another user's workspace. The account must be active before MCP or dashboard record requests are authorized. For a new installation, manual seeding below is optional.
- **Revoke:** Remove the email from the Access policy, revoke its active sessions and grants, and remove its D1 memberships. The registration marker retains the normalized email after revocation to prevent automatic re-enrollment. Restore an authorized membership explicitly to reinstate access. Review retention requirements before deleting an account.
- **Local mode:** The native Blood server identifies itself via `GET /api/account` with status `local`. It stays loopback-only and serves the existing sample or server-selected profile. It cannot create cloud accounts.

### OpenCode sign-in

The remote server is `openhealth-cloud`. In OpenCode, open `/mcps`, select it and sign in with the owner's email PIN. The local `openhealth` server uses a separate SQLite store. Use `opencode mcp list` to confirm which server is connected. For another checkout, merge this into the project configuration:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "openhealth-cloud": {
        "type": "remote",
        "url": "https://openhealth-cloud.orosz-balint-97.workers.dev/mcp",
        "oauth": {
          "callback_port": 19876,
          "redirect_uri": "http://127.0.0.1:19876/callback"
        }
      }
    }
  }
}
```

The self-hosted Access application uses [managed OAuth (beta)](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/) with dynamic client registration restricted to that callback. Keep both “allow any” loopback options off. The OAuth settings apply to the entire hostname. Browser navigation still uses the Access login page. Non-browser requests receive a `401` Bearer challenge with protected resource metadata. [OpenCode](https://opencode.ai/docs/mcp-servers) uses authorization code with S256 PKCE. The access token lasts 15 minutes; the grant lasts 24 hours. Access resolves the opaque token to a signed `Cf-Access-Jwt-Assertion`. The Worker verifies the assertion and checks D1 membership before invoking Blood. Never put tokens or cookies in project configuration.

Check discovery with `node scripts/check-oauth.mjs https://openhealth-cloud.orosz-balint-97.workers.dev/mcp https://orosz-balint-97.cloudflareaccess.com`. After signing in, verify `tools/list` exposes the 30 tools and repeat after token expiry to check refresh. To roll back, disable managed OAuth on the OpenHealth Access application while retaining its owner policy. Remove only the `openhealth-cloud` config entry.

## Deploy to Cloudflare using Access

Do these only after replacing placeholders and reviewing the security settings. No credentials belong in Git.

1. Create a Cloudflare Zero Trust Access application for your Worker hostname and an identity provider. Record `ACCESS_TEAM_DOMAIN` (for example `team.cloudflareaccess.com`), the application Audience Tag, and the owner's email. Add a custom domain route (for example `routes = [{ pattern = "health.example.org", custom_domain = true }]`) to `wrangler.toml` or configure one in the Workers dashboard. Keep Access in front of the Worker; the Worker verifies the `Cf-Access-Jwt-Assertion` header using the team's JWKS.
2. Create the registry database and copy its ID into `wrangler.toml`. D1 jurisdiction (`eu` or `fedramp` in the pinned CLI) can only be chosen at creation time; pick the one required for the membership data:

   ```sh
   npm exec -- wrangler d1 create openhealth-registry --jurisdiction=eu
   # edit wrangler.toml: database_id = "<returned id>"
   npm exec -- wrangler d1 migrations apply openhealth-registry --remote
   ```

3. Optional: pre-provision tenants, persons and memberships. Use opaque random IDs, not names. Edit a local (ignored/private) copy of `seed.example.sql` to `seed.sql` with the owner's Access email (lowercase) and initial tenant/person IDs, then run:

   ```sh
   npm exec -- wrangler d1 execute openhealth-registry --remote --file=./seed.sql
   ```

   `seed.sql` is ignored by Git and must stay private. `memberships` is the authorization source. A user with multiple rows can choose one with `X-OpenHealth-Person`; otherwise the first owner-or-member row in deterministic order is used. Only rows matching the authenticated email are returned.

4. Set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.toml` (or as Worker environment bindings) and confirm the Access application protects the route. The Worker restricts tenant objects to the EU with `env.TENANT.jurisdiction("eu")`. Local workerd lacks jurisdiction support, so the test harness checks the region and supplies a local namespace. Existing objects are not moved by changing jurisdiction.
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
- The initial deployment created one owner membership and imported no health records. See [cloud tenancy](../../wiki/concepts/cloud-tenancy.md) and [evidence](../../wiki/sources/cloud-tenancy.md) for the investigation, limits, and remaining gates.
