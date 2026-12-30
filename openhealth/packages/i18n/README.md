# i18n

Typed user-facing label providers shared by the OpenHealth dashboard and cloud
MCP server.

- `Labels` is the flat, typed catalog struct.
- `Text` is the provider service; `Text.En` and `Text.Hu` are layer
  implementations selected with `provide`.
- Every field has an English and a Hungarian translation. Fields prefixed with
  `web_` are dashboard-only; all other fields are for the cloud MCP server.

## Generating the JS label modules

`apps/labels` serializes the flat `Labels` struct without `@derive(std.Json)`
(which exceeds the compiler's derive plan depth at this catalog size).
`cloud/scripts/sync-labels.mjs` reads the field names from `labels.blood`,
generates `apps/labels/serializer.blood` (one shared serializer that accesses
each typed field and encodes it with `std.json.encode`, called under each
provider), builds a fresh
`openhealth.labels.main` executable in a temporary directory, and validates
that the emitted catalog keys match the struct field order.

Sync the generated modules from any working directory:

```sh
node cloud/scripts/sync-labels.mjs
node cloud/scripts/sync-labels.mjs --check
```

The script resolves the repository relative to itself, never reuses a stale
default executable, and writes:

- `apps/web/public/labels.js`: `web_*` fields only.
- `cloud/src/labels.js`: all non-`web_*` fields.

Both modules export `export const labels = {en:{...},hu:{...}}`; field names
and field order come from the Blood struct. Do not edit the generated serializer
or JS modules by hand. `--check` exits nonzero without writing when the
serializer or either module is stale.
