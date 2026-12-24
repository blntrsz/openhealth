# OpenHealth

The Blood workspace contains a local stdio MCP server and a [weight domain](wiki/concepts/weight.md). The [service](openhealth/packages/core/weight/weight.blood) and [SQLite implementation](openhealth/packages/core/weight/sqlite.blood) live together under `openhealth/packages/core/weight/`.

## Run

With Blood 0.0.22 and Clang 16+ installed:

```sh
cd openhealth
blood pkg fetch
blood test
blood build openhealth.mcp.main
./mcp
```

Configure your MCP client to launch the built executable by absolute path. It reads newline-delimited JSON-RPC on stdin and writes responses on stdout. Set `OPENHEALTH_DB` to an absolute SQLite file path in an existing private directory for consistent storage across launches. The default is `openhealth.sqlite3` in the process working directory.

Use synthetic data for testing. The database is unencrypted and retains every correction. Anyone with access to the server can supply any person ID. The ID selects a history; the server does not authenticate callers or enforce access permissions.

## Tools

| Tool | Example arguments | Result |
|---|---|---|
| `weight.log` | `{"personId":"demo","kg":72.5}` | `id`, `kg`, `loggedAtMs` |
| `weight.adjust` | `{"personId":"demo","id":1,"kg":72.3}` | Corrected measurement with original ID and timestamp |
| `weight.getLatest` | `{"personId":"demo"}` | `measurement` or `{"measurement":null}` |
| `weight.list` | `{"personId":"demo"}` | `items` (up to 100, newest first) and `nextCursor` |

Use the ID returned by `weight.log` for adjustments. For another page, pass the previous `nextCursor` as `cursor` with the same `personId`. Stop when `nextCursor` is null. See [BR-001](wiki/concepts/weight.md#br-001-recording-and-correcting-weight) for examples and ordering rules.
