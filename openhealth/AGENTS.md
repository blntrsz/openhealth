# Blood workspace

Run commands from this directory. Use `blood guide packages` for manifest and capability rules.

- Organize `packages/core/<domain>/` as vertical slices. Keep the public Blood service, data types, implementation and tests together. See [weight](packages/core/weight/weight.blood) and its [SQLite layer](packages/core/weight/sqlite.blood). Keep business validation in the slice and filesystem access in the implementation.
- `apps/mcp/` wires layers and owns tool schemas, JSON decoding, responses and stdio transport. Its package name is `openhealth.mcp` because the external library owns `mcp`. Keep MCP dependencies out of core.
- Read [the weight rules](../wiki/concepts/weight.md#br-001-recording-and-correcting-weight) before changing weight behavior. Preserve the append-only event history. Use isolated synthetic data in tests.
- Read [the meal rules](../wiki/concepts/meal.md) before changing catalog, recipe or diary behavior. Keep examples synthetic.
- Read [the lab rules](../wiki/concepts/lab.md) before changing lab behavior. Keep the public `core.Lab` service and `Lab.Sqlite` layer in `packages/core/lab/`. Use synthetic reports only in tests and documentation.
- Put executable entry points under `apps/*` and reusable domain or infrastructure libraries under `packages/*`. Add members as needed. Each has a `package.blood`, a public API and tests.
- Declare local dependencies by name, e.g. `Dep { name: "core" }`. Call their public functions through the package namespace. Use `caps: []` for pure libraries and keep host services in adapters.
- Run `blood test` or target a member with `blood test packages/core/`. Finish with `blood check`, `blood lint` and `blood build openhealth.mcp.main`. Launch with `blood run openhealth.mcp.main`.
- Keep dependencies pinned in the workspace `package.lock`. Reserve stdout for MCP frames.
