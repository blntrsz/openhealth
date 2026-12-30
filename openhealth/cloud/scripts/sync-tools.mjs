import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";

const binary = process.argv[2];
if (!binary) throw new Error("Usage: node scripts/sync-tools.mjs /path/to/openhealth-mcp");
const messages = [
  { id: 1, method: "initialize", params: {
    protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "schema-sync", version: "1" },
  } },
  { method: "notifications/initialized" },
  { id: 2, method: "tools/list" },
];
const dir = await mkdtemp(join(tmpdir(), "openhealth-schemas-"));
const result = spawnSync(binary, [], {
  input: messages.map(message => JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n").join(""),
  encoding: "utf8",
  env: {
    ...process.env,
    OPENHEALTH_DB: join(dir, "schema.sqlite3"),
    OPENHEALTH_CONFIG_DIR: join(dir, "config"),
  },
});
await rm(dir, { recursive: true, force: true });
if (result.error || result.status !== 0) throw result.error ?? new Error(result.stderr);
const response = result.stdout.trim().split("\n").map(line => JSON.parse(line)).find(r => r.id === 2);
if (!response?.result?.tools?.length || response.result.nextCursor) throw new Error("Incomplete tools/list");
const tools = response.result.tools;
for (const { inputSchema } of tools) {
  delete inputSchema.properties.personId;
  inputSchema.required = inputSchema.required.filter(key => key !== "personId");
  if (!inputSchema.required.length) delete inputSchema.required;
}
const source = "// Generated from the local OpenHealth MCP tools/list. personId is resolved from auth.\n" +
  `export const toolSchemas = ${JSON.stringify(tools, null, 2)};\n`;
await writeFile(new URL("../src/tool-schemas.js", import.meta.url), source);
