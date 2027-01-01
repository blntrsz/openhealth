# Cloud Worker with Durable Objects

`openhealth/cloud` is the multi-tenant Cloudflare deployment of OpenHealth. The live Worker uses OpenHealth email codes and OAuth on useopenhealth.com. The checked-in Wrangler configuration is a template. The local Blood applications still use native SQLite.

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
- **Shared tools:** [packages/tools](../packages/tools/) decodes the same 47 operations for the stdio server and the Worker, including `lab.biomarkers`, `lab.trend` and `weekly_review`. Cloud schemas omit `personId`. The Worker checks arguments against those schemas and the Durable Object injects the authenticated `personId` last. The dashboard maps its read-only views to those operations.
- **Weekly view:** the read-only `weekly_review` tool and `/api/view` `view: "weekly"` both call the shared Blood `core.Weekly` service through Wasm. `VIEW_FIELDS` in [index.js](src/index.js) accepts only `date`, `timeZone`, `comparison` and `comparisonDate` as weekly query strings; `viewResult` copies those fields and dispatches with the membership-resolved server person, never a client `personId` or tenant. Cloud MCP omits `personId` from the generated [tool-schemas.js](src/tool-schemas.js) schema and validates `previous_week`, `previous_four_weeks` and `selected_week`; there is no `trendWeeks` field; the fixed eight-week trend includes `averageKg`, `averageKcal`, `averageProtein`, `sessions`, `nutritionDays` and `workoutDays` with full completed historical weeks and a `partial` flag on the selected in-progress week. Hungarian descriptions, labels and weekly errors live in [mcp-i18n.js](src/mcp-i18n.js) and [labels.js](src/labels.js). Weekly payload bounds mirror core: lab/medication/workout weekly responses fail `TooLarge` above 524,288 bytes, so the affected domain becomes `null`/`incomplete` while other domains render; weight/meal refs cap at 100 and calendar/highlight refs at 12; lab report chunks are 4 rows and prior biomarker search uses 50-key batches with 4-row pages; medication weekly reads use 32-row keyset pages over additive `medication_snapshot_range` and existing `medication_history_date` indexes. Existing version-2 Durable Object stores receive the additive weekly indexes via `schema_meta` markers `weekly-index:weight_events = '1'` and `weekly-index:medication_events = '1'` inside the constructor transaction without rebuilding event tables. Weekly proposal defaults still require owner approval; see [Weekly health review](../../wiki/concepts/weekly-health-review.md#implementation-2026-12-31).
- **Medication views:** The nine `medication_*` tools run through the same Wasm dispatch and transactional Durable Object storage as the other domains. Cloud schemas omit `personId`; the Worker injects the authenticated membership's person. The read-only dashboard maps `medications`, `medicationSchedule`, `medicationHistory` and `medicationAdherence` to those tools without trusting client tenant or person identifiers.
- **Shared event stores:** [core.Sql](../packages/core/sql.blood) separates event queries, validation, replay and nutrition calculations from database access. Local `NativeSql` uses `bsqlite`. Cloud `HostedSql` calls [the sole Wasm host import](src/sql.js), `env.host_sql`. The compiled module imports only that function; the [build wrapper](scripts/wasm-link.sh) and [import allowlist](scripts/wasm-imports.txt) reject any other unresolved symbol. The schema and queries come from Blood. The registry remains in D1.
- **Atomicity:** One [TenantStore](src/tenant.js) owns one Wasm instance at a time. A synchronous `transactionSync` covers the entire tool invocation. A failed or malformed result throws inside the transaction. Output-buffer retries are limited to an explicit [allowlist](src/wasm-retry.js) of 14 read-only exports (the 13 pure functions plus `openhealth_schema`), and only when an export returns `-2` (buffer too small), doubling from 256 KiB up to 4 MiB. `openhealth_dispatch` and any unlisted or future export run at most once; dispatch uses a fixed 4 MiB output buffer. After a trap or escaping host exception, [the runtime](src/wasm.js) discards the instance without calling `blood_free` or re-entering it (Blood 0.0.27+ retires wasm32 instances), returns `Storage`, and creates a fresh instance on the next call. See [retry](test/wasm-retry.test.mjs) and [trap](test/wasm-trap.test.mjs) tests.
- **Wire format:** The [Wasm adapter](../packages/wasm/host.blood) sends trusted SQL and typed parameters separately. The host executes once and returns the byte length; a second call copies the pending result into guest memory. Integer columns cross the JavaScript boundary as decimal strings. The dispatch operation output buffer is 4 MiB; SQL replies are limited to 24 MiB. An oversized result fails the operation. The original 13 pure Wasm functions remain available alongside `openhealth_schema` and `openhealth_dispatch`.
- **Input precision:** [JSON-RPC parsing](src/parse-rpc.js) preserves original JSON number tokens as exact decimal strings for meal and workout decimal fields and for medication dose `amount` at all three dose paths: `medication_set_regimen` `regimen.dose`, `medication_record_intake` `dose` and `standalone.dose`, and `medication_correct_record` `replacement.dose`. Quoted strings and positive exponent tokens are preserved; zero, negative or non-finite numbers stay numeric and fail schema validation, and numeric lab `amount` quantities stay numeric and are rejected because lab quantities require a string. [Schema validation](src/schema-validation.js) requires safe JS integers (`Number.isSafeInteger`, absolute value ≤ 9,007,199,254,740,991) for schema `integer` fields, rejecting rounded large JSON integers before dispatch. Doses and other decimals are stored as Blood `decimal.Decimal`, which is exact base-10 with scale 0–28 and about 28–29 significant digits; excess fractional digits round half-even and larger magnitudes overflow, so decimal strings are preferred when exact digits matter. See [precision tests](test/precision.test.mjs).
- **Compatibility:** Existing local databases upgrade through the versioned schema path: version-1 stores rebuild event tables with preserved rows, and existing version-2 weight and medication stores receive additive weekly indexes (`weight_time`, `medication_snapshot_range`) without rebuilding event tables. The [meal replay reader](../packages/core/meal/replay.blood) recognizes the earlier Worker's command encoding without modifying old events. See [database operations](../../wiki/concepts/database.md#db-006-migration-safety).

## Local build and test

Use Node.js 24 LTS and npm. The workspace pins Blood 0.0.28 in [workspace.blood](../workspace.blood); Blood switches to that toolchain automatically, [package.lock](../package.lock) locks the Blood dependencies to v0.0.28, and [the deploy workflow](../../.github/workflows/deploy.yml) installs the SHA-256-verified 0.0.28 archive. The Wasm build needs Clang with `wasm32` support and `wasm-ld` (usually `lld`). If `wasm-ld` is not on `PATH`, set `BLOOD_WASM_LD=/absolute/path/to/wasm-ld`.

```sh
# From the repository root
cd openhealth
sh cloud/scripts/build-wasm.sh       # writes cloud/src/openhealth.wasm (ignored)
cd cloud
npm ci
npm test                             # Miniflare: D1 + DO + wasm + Access JWT
npm run test:migrations              # real local Wrangler D1 migrations + FK/cascade/trigger smoke
npx playwright-core install chromium --only-shell  # once, or set CHROME_BIN
npm run test:dashboard               # synthetic browser tests, no live API
```

To refresh the cloud schemas after changing native MCP tools, run `blood build openhealth.mcp.main` from `openhealth/`, then `cd cloud && node scripts/sync-tools.mjs ../mcp`. The script starts the native server with a temporary database and removes `personId` from the generated schemas, including `weekly_review`.

To compare native and cloud tool results, build the native server as above and run `node scripts/check-parity.mjs ../mcp` from `openhealth/cloud`. It creates isolated synthetic stores and compares a synthetic operation suite (including the weekly review cases), cursor boundaries, workout day/history pagination, corrections, retractions, replay conflicts, adjustments, exact decimals, medication schedules, records, retractions and adherence, and retries after catalog changes. Only wall-clock measurement timestamps are excluded; tool error outcomes are compared too.

The test harness uses the Miniflare 4 API. Its transitive `sharp`, `undici` and `ws` versions are pinned to patched releases. Wrangler uses its own Miniflare version. `npm run test:migrations` uses the pinned Wrangler CLI's real local D1 migration runner in a temporary persistence directory, then checks applied names, idempotent reapply, `PRAGMA foreign_keys`, `PRAGMA foreign_key_check`, foreign-key rejection and cascades, membership/invite triggers, and the migration gate's pass/fail-closed behavior. It makes no remote Cloudflare calls and never writes repository state.

`npm run sync:web` copies `../apps/web/public` into the ignored `cloud/public` directory for Workers Static Assets. `npm run build:wasm` runs the same build script. Its linker wrapper permits only `host_sql` as an unresolved symbol, keeping Wasm-specific flags out of native builds. Wrangler is pinned to the exact compatible version in `package.json` and `package-lock.json`.

The Miniflare tests cover:

- missing, malformed, expired, wrong-audience and wrong-issuer Access tokens;
- authenticated users without D1 membership and cross-person header attempts;
- separate tenants with repeated record IDs and isolated data;
- weight logging, corrections, pagination and rollback after a host failure following an insert;
- lab exact decimal values, qualifiers, filters/search, revisions and retractions;
- biomarker trends: projection/cache, favorites, pagination, exact comparisons, CSRF validation and dashboard views ([lab-trends.test.mjs](test/lab-trends.test.mjs), [dashboard.mjs](test/browser/dashboard.mjs));
- meals: ingredient catalog, density/portions, full batch yield, macros (synthetic pancakes = `269.36` kcal), replay/conflict, updates, concurrent adjustments, summaries and retraction;
- medications: regimen revisions, daily/weekday schedules, DST resolution, standalone and scheduled intakes, skips, corrections/retractions, replay/conflicts, adherence/streaks and dashboard views;
- exact numeric and quoted medication dose token preservation (including positive exponent tokens) through JSON-RPC, schema validation and Wasm, plus unsafe-integer rejection (`test/precision.test.mjs`);
- Wasm output-retry allowlist and trap retirement without cleanup calls, re-entry or extra retries (`test/wasm-retry.test.mjs`, `test/wasm-trap.test.mjs`);
- workouts: recording, corrections/day moves, retractions, replay/conflicts, day and history pagination, exact decimal token playback, concurrent duplicate writes and private-profile isolation;
- all 47 MCP tools and protocol edge cases;
- weekly review across `/api/view` and MCP: exact period bounds, comparison modes, calendar/domain states, profile isolation, client `personId`/unknown-field rejection, invalid arguments and localized errors ([weekly-view.test.mjs](test/weekly-view.test.mjs), [schema.test.mjs](test/schema.test.mjs), [mcp-language.test.mjs](test/mcp-language.test.mjs));
- weekly dashboard states, navigation, comparison controls, partial/unavailable domains and Hungarian copy in the browser ([dashboard.mjs](test/browser/dashboard.mjs));
- `/api/view` responses consumed by the existing dashboard.

## OpenHealth authentication (local implementation)

Run `npm run dev:auth` here after building Wasm and installing dependencies. Open `https://127.0.0.1:8791/` on the same machine. Miniflare uses a local development certificate. Use **demo@example.test**; the terminal prints the path to the private simulated inbox. Enter the six-digit code from that file in the same browser and choose **Create workspace**. Only use synthetic data. Stopping the demo normally discards its temporary D1 registry, objects and inbox. The default command uses a simulated inbox and never accesses the production registry.

To test from another device, use `npm run dev:auth -- --host` (all IPv4 interfaces) or `npm run dev:auth -- --host 192.0.2.10` (replace with your server's IPv4 address). Use the exact HTTPS URL printed at startup. Bare `--host` picks the first non-loopback IPv4 address as the allowed origin. The network demo requires OpenSSL and generates a one-day self-signed certificate. Verify its SHA-256 fingerprint against the terminal before signing in. The inbox stays on the server. Use a trusted network, restrict TCP port 8791 to your device and stop the demo with Ctrl+C when finished.

For real delivery on a configured server, run `npm run dev:auth -- --host --cloudflare-email`. This replaces the synthetic invite with the single configured recipient. Codes are browser-bound. No local inbox is written. Restarting clears the demo database.

The demo sends from `codes@login.useopenhealth.com` through the verified `login.useopenhealth.com` sending domain. Keep the mail Worker's `SENDER` and allowed sender address set to that exact address. The demo forwards only the six-digit code; the mail Worker selects the sender and recipient. For first-party production authentication, use the same verified address for `AUTH_FROM`.

The separate `scripts/otp-mail-worker.js` Worker requires an Email Sending domain and an `EMAIL` send_email binding restricted to the configured sender and recipient. Set Worker secrets `SENDER`, `RECIPIENT` and `KEY_HASH` (standard Base64 SHA-256 digest of the token string). Store `endpoint` (HTTPS workers.dev URL ending in /code), optional `from` override, `email` and `token` (32 random bytes encoded as unpadded base64url) in `~/.local/state/openhealth/demo-mail.json` with mode 0600. Keep credentials outside the repo. Cloudflare's free plan requires verified recipients.

The OpenHealth Worker owns both browser login and MCP authorization in `AUTH_MODE = "openhealth"`. The [live site](#live-deployment) uses this mode. The native Blood loopback app remains separate. Switching identity providers is a deployment decision. The Worker never falls back to another provider when a credential fails.

| Caller | Contract |
| --- | --- |
| Browser | `GET /api/account` reports `signed_out`, `invited`, `active` or `revoked`. Only the shell and sign-in endpoints are available before login. |
| Email verification | Same-origin `POST /auth/email` with `{email}` then `POST /auth/verify` with `{email,code}`. Send JSON and `X-OpenHealth: auth`. The request returns a generic `202` for valid addresses. Codes expire in 10 minutes, allow five attempts and require the issuing browser's challenge cookie. A 60-second cooldown and 15-minute caps (5 requests per email, 20 per IP) limit sends. |
| Session | New `auth_sessions` rows use `expires_at = -1` and do not expire during inactivity ([BR-007](../../wiki/concepts/cloud-tenancy.md#br-007-non-expiring-browser-sessions)); legacy finite deadlines remain unchanged, are not renewed, and no migration is required. The secure HttpOnly host-only persistent cookie has a 400-day `Max-Age` and is renewed during authenticated dashboard use via `/api/account`. Browsers may cap, expire or delete cookies earlier, and clearing a cookie does not delete the server row. `POST /auth/logout` with the auth header deletes the current server session and clears the cookie; MCP grants are independent and are not revoked by browser logout. Invitation deletion still cascades sessions and grants; membership removal still leaves the session row while record requests require membership. `POST /api/register` needs the session, exact origin, `X-OpenHealth: register` and no body. |
| MCP | `POST /mcp` requires an opaque Bearer token. The `401` challenge points to RFC 9728 metadata. RFC 8414 discovery advertises authorization code with S256 PKCE, refresh and revocation. Sign-in and explicit consent happen in the browser. The sole scope `mcp` permits reading and changing records accessible to this identity. The registry still checks each requested profile. |

### OpenCode client for the first-party issuer

The public client `opencode` is pre-registered with the exact loopback callback below. No dynamic registration or client secret is needed. Example for a **trusted HTTPS** test issuer (substitute its origin).  The OpenCode process must trust the issuer's certificate.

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

The authorization request needs `state`, `response_type=code`, the callback, a PKCE challenge and `resource=<issuer>/mcp`. Supply the same resource on code exchange and refresh. Codes last 60 seconds. Access tokens last up to 15 minutes. New MCP authorizations never expire, including during idle periods; neither the grant nor its refresh token has a TTL. Consent states that the connection does not expire automatically and stays active until access is revoked. Each refresh rotates the refresh token. Reuse of a spent code with its verifier or a spent refresh token revokes the grant. `POST /oauth/revoke` accepts a form with `client_id=opencode` and `token` (access or refresh). Membership changes, invitation withdrawal and revocation still invalidate grants; browser sessions remain separate and follow [BR-007](../../wiki/concepts/cloud-tenancy.md#br-007-non-expiring-browser-sessions) (new sessions do not expire; legacy finite deadlines remain and are not renewed; no migration). D1 stores credential digests. Access-token and code expiration are enforced on use; opportunistic cleanup runs during authorization code issuance and redemption (exchange or refresh), removing expired access tokens and expired finite grants while retaining spent codes and refresh tokens for replay detection and dropping unexchanged code-only grants after code expiry. Do not log request bodies, authorization URLs, cookies or token responses.

### Before any rollout

1. Apply D1 migrations in order. Separate registries isolate installations; the owner-approved live previews share production data. Populate `auth_invites(email)` only with approved, normalized lowercase addresses, including existing owners. No accounts are automatically invited. Deleting a row invalidates browser sessions and OAuth grants; changing membership also revokes existing grants. The registration marker prevents automatic re-enrollment after membership revocation.
2. Configure `AUTH_MODE = "openhealth"`, `AUTH_ORIGIN` (exact HTTPS origin, no trailing slash), `AUTH_FROM` (verified sender), a `send_email` binding named `EMAIL`, and an independently generated high-entropy `AUTH_SECRET` (at least 32 random bytes) in the secret store. Keep `run_worker_first = true` and previews disabled. The demo uses temporary storage and defaults to simulated email. Check [Email Sending requirements](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/) and recipient eligibility first.
3. Validate real delivery, sender restrictions, invitation removal, abuse limits, session persistence and explicit logout, legacy finite session expiry, consent, non-expiring grants, legacy 24-hour caps, refresh and independent revocation with a trusted test origin. Verify OpenCode `/mcps` sign-in, `tools/list` and tenant isolation. Run `node scripts/check-oauth.mjs https://health.example.test/mcp https://health.example.test` with the test origin. Have the implementation independently reviewed before processing personal data.
4. A hostname covered by an Access application still presents the Access login screen. Remove it only after confirming first-party bindings. For rollback, restore Access protection and its prior Worker configuration and invalidate first-party grants and sessions. Never publish an unprotected Worker relying on the legacy Access assertion alone.

## Live deployment

[GitHub Actions](../../.github/workflows/deploy.yml) builds and tests pushes to main and owner-authored PRs from this repository. Production uses https://useopenhealth.com. Cloudflare manages the apex custom domain on the openhealth-cloud Worker and redirects HTTP to HTTPS. CI disables the production workers.dev endpoint. PR 42 would run at https://42-openhealth-pr.orosz-balint-97.workers.dev until closed. Both use OpenHealth with distinct origins and secrets. Browser sessions and MCP tokens are origin-bound. Only the latest email challenge per address is valid across deployments; delivery limits are shared. Forks are excluded.

**Opening a PR never deploys live.** PR events run verification only. Production deploys on pushes to main; a trusted preview deploys only when the repository owner explicitly adds the `deploy-preview` label (subsequent updates and reopen events keep the preview in sync while the label remains). Closing a PR removes only its Worker. Keep repository write access restricted to trusted administrators.

**Preview writes affect production.** The [deployment config](scripts/deployment.mjs) binds the existing D1 registry and uses the production Worker’s EU TenantStore namespace. PRs exercise their dashboard and HTTP code against main’s tenant implementation. Test changes to TenantStore and Wasm locally. Review and apply compatible database migrations separately; CI never initializes or migrates storage.

GitHub Actions uses OPENHEALTH_ACCOUNT and OPENHEALTH_REGISTRY variables, the OPENHEALTH_WORKERS_TOKEN secret (Workers Scripts Write) and the OPENHEALTH_AUTH_SECRET production secret. PR deployments generate a fresh secret each time. The read-only migration gate uses `OPENHEALTH_D1_READ_TOKEN` when configured, otherwise `OPENHEALTH_WORKERS_TOKEN`; the token must have D1 Read permission. The checked-in wrangler.toml is an alternative Access installation template.

### Database migrations, upgrades and staging

Migrations are ordered, immutable, four-digit SQL files in [migrations](migrations). Never edit a migration that may already be applied; add the next numbered file and review all pending SQL locally. CI never runs `wrangler d1 migrations apply --remote`.

Every deploy job (production and labeled preview) runs the read-only gate before the Worker deploy:

```sh
node scripts/check-migrations.mjs --config .wrangler/deploy.json --database REGISTRY --migrations migrations
```

The gate uses only `wrangler d1 execute REGISTRY --remote --json --command "SELECT name FROM d1_migrations ORDER BY id"` (plus local mode for tests). It never calls `wrangler d1 migrations list`, because that command creates `d1_migrations`. It fails closed when authentication/configuration/query fails, the migration table is absent, local files are missing or non-sequential, or remote applied migrations are pending, unexpected, duplicated or in a different order. It never applies migrations or prints credentials. Because main and previews share the production registry, both require the same exact applied state.

Low-write upgrade and staging guidance:

1. Keep migrations additive and idempotent where possible. Avoid index/constraint builds on populated tables during traffic; use batched backfills or an explicit low-write window. Do not rewrite applied files.
2. Run `npm test` and `npm run test:migrations` locally before review. The latter exercises the real local Wrangler migration runner and foreign-key/cascade/trigger smoke checks.
3. Before touching production, use an isolated staging installation when available: a separate D1 registry database, a separate EU Durable Object namespace and separate Worker/secrets. Never point staging at the production registry ID or `TENANT` namespace, and do not treat previews as staging because they share production storage. Apply migrations, run the gate and smoke-test with synthetic data on staging first.
4. Take a D1 backup/export or record the pre-migration Time Travel bookmark, announce a low-write window, and pause preview deployments and known write traffic. SQLite DDL still takes schema/write locks even without an index rebuild.
5. Apply reviewed migrations to the shared production registry separately from the Worker deploy, with operator credentials and approval, using the pinned local Wrangler from `openhealth/cloud`: `npm exec -- wrangler d1 migrations apply openhealth-registry --remote`. Check the applied list afterward before opening the deploy workflow. Wrangler rolls back a failing migration; for a committed change use a forward migration or the documented restore plan rather than editing an applied file. Never run this command from an unreviewed PR.
6. Confirm the read-only gate passes (the deploy workflow runs it again), then deploy the compatible Worker. If a preview is needed, add the `deploy-preview` label only after the shared registry is ready.

### Invite-only browser registration

Open the [dashboard](https://useopenhealth.com/) in a browser. Enter the invited email and the six-digit code in the same browser. Existing owners keep their workspace. New users choose **Create workspace**. Signing out ends the current OpenHealth session.

- **Invite:** Add the normalized address to `auth_invites` after confirming Cloudflare Email Sending eligibility. The free plan requires verified recipients.
- **Provision:** Apply the registry and registration migrations before deploying. The Worker verifies the session and derives the email on the server. Registration creates an independent tenant, person and owner membership in one D1 batch. It cannot join another user's workspace. The account must be active before MCP or dashboard record requests are authorized. For a new installation, manual seeding below is optional.
- **Revoke:** Delete the auth_invites row to revoke sessions and grants. Remove memberships separately for permanent revocation. The registration marker retains the normalized email after revocation to prevent automatic re-enrollment. Restore an authorized membership explicitly to reinstate access. Signing out ends only the current browser session; new sessions otherwise persist indefinitely until sign-out or invitation removal, and the server row has no automatic expiry cleanup. Review browser retention limits and retention requirements before deleting an account.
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
        "url": "https://useopenhealth.com/mcp",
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

Reauthorize clients after switching issuers. Grants issued before the non-expiring authorization release retain their original 24-hour cap from issuance and are not extended; reauthorize each client once after release to obtain a non-expiring authorization. Check discovery with `node scripts/check-oauth.mjs https://useopenhealth.com/mcp https://useopenhealth.com`.

## Deploy to Cloudflare using Access (alternative installation)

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

6. Verify with two Access identities: unauthenticated/other-identity requests must be denied at Access, the owner must see `POST /api/view {"view":"settings"}` return `{"connected":true}`, and `https://<hostname>/mcp` must list 47 tools without any `personId` requirement. Do not expose `/health` as proof of data access; it intentionally contains no health data.

## Security and limits

- The Worker is the only component with the `TENANT` namespace binding; keep it that way. The binding can reach every tenant object, so the session or OAuth credential plus D1 membership check is the authorization boundary. There are no test-auth headers or bypasses in the Worker.
- Cloudflare Access service tokens may not include an `email` claim. This implementation currently requires an authenticated identity with a non-empty `email` JWT claim; use an Access identity/OIDC flow that supplies it, or add an explicit service-token identity mapping before relying on service tokens for remote MCP.
- Each tenant Durable Object stores up to **10 GB** (Workers Paid); attachments/documents should use private R2 (not implemented here). D1 registry access is outside the tenant object.
- Cloudflare offers 30 days of point-in-time recovery for deployed SQLite Durable Objects and CLI exports are for debugging; neither is a complete off-account backup. Add encrypted event exports to R2/off-site storage and test restores before storing personal data.
- The local `apps/web` dashboard host and stdio MCP remain separate. The cloud dashboard reuses the same static assets served by the Worker; its HTTP API is authenticated by OpenHealth and always scoped to the server-selected membership.
- The initial deployment created one owner membership and imported no health records. See [cloud tenancy](../../wiki/concepts/cloud-tenancy.md) and [evidence](../../wiki/sources/cloud-tenancy.md) for the investigation, limits, and remaining gates.
