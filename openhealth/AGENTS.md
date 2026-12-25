# Blood workspace

Run commands from this directory. Use `blood guide packages` for manifest and capability rules.

- Organize `packages/core/<domain>/` as vertical slices. Keep the public Blood service, data types, implementation and tests together. See [weight](packages/core/weight/weight.blood) and its [SQLite layer](packages/core/weight/sqlite.blood). Keep business validation in the slice and filesystem access in the implementation.
- `apps/web/` serves the read-only dashboard. Keep profile selection on the server, listen only on loopback and use synthetic records in tests. Run `blood test apps/web/` and `blood build openhealth.web.main` when changing the web app.
- `cloud/` is the Cloudflare Worker + D1 registry + per-tenant SQLite Durable Object implementation. It imports the generated Wasm module from `packages/wasm`; do not add auth bypasses, permissive CORS, or credentials. Keep `infra/` (local Tunnel provisioning) and `cloud/` as siblings of `.gitignore`. Build Wasm with `sh cloud/scripts/build-wasm.sh` (set `BLOOD_WASM_LD` when `wasm-ld` is not on PATH), sync dashboard assets with `node cloud/scripts/sync-web.mjs`, and run `cd cloud && npm test`. Cloud MCP resolves `personId` from the authenticated D1 membership; never trust a client-supplied tenant or database id.
- `packages/wasm/` is the Blood package compiled to `wasm32-unknown-unknown` for Cloudflare. Keep its JSON envelope ABI (`{ok:true,value}` / `{ok:false,error}`) stable for `cloud/src/wasm.js` and add tests when exports change. Only `env.host_sql` is imported; bind it to the current object. Never retry a write to resize a buffer.
- `packages/tools/` shares tool argument decoding and execution across native and Wasm adapters. Keep event SQL and schemas in the domain slices through `core.Sql`.
- `apps/mcp/` wires layers and owns tool schemas, responses and stdio transport. Its package name is `openhealth.mcp` because the external library owns `mcp`. Keep MCP dependencies out of core.
- Read [the weight rules](../wiki/concepts/weight.md#br-001-recording-and-correcting-weight) before changing weight behavior. Preserve the append-only event history. Use isolated synthetic data in tests.
- Read [the meal rules](../wiki/concepts/meal.md) before changing catalog, recipe or diary behavior. Keep examples synthetic.
- Read [the lab rules](../wiki/concepts/lab.md) before changing lab behavior. Keep the public `core.Lab` service and `Lab.Sqlite` layer in `packages/core/lab/`. Use synthetic reports only in tests and documentation.
- Put executable entry points under `apps/*` and reusable domain or infrastructure libraries under `packages/*`. Add members as needed. Each has a `package.blood`, a public API and tests.
- Declare local dependencies by name, e.g. `Dep { name: "core" }`. Call their public functions through the package namespace. Use `caps: []` for pure libraries and keep host services in adapters.
- Run `blood test` or target a member with `blood test packages/core/`. Finish with `blood check`, `blood lint` and `blood build openhealth.mcp.main`. Launch with `blood run openhealth.mcp.main`.
- Keep dependencies pinned in the workspace `package.lock`. Reserve stdout for MCP frames.
