# Blood workspace

Run commands from this directory. Use `blood guide packages` for manifest and capability rules.

- Put executable entry points under `apps/*` and reusable domain or infrastructure libraries under `packages/*`. Add members as needed. Each has a `package.blood`, a public API and tests.
- Declare local dependencies by name, e.g. `Dep { name: "server" }`. Call their public functions through the package namespace. Use `caps: []` for pure libraries and keep host services in adapters.
- Run `blood test` or target a member with `blood test packages/server/`. Finish with `blood check`, `blood lint` and `blood build openhealth.main`. Launch with `blood run openhealth.main`.
- Keep dependencies pinned in the workspace `package.lock`. Reserve stdout for MCP frames.
