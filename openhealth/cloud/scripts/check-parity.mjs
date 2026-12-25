// Compare both transports using new, synthetic databases. Never use OPENHEALTH_DB.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCloud } from "../test/harness.mjs";

const binary = process.argv[2];
if (!binary) throw new Error("Usage: node scripts/check-parity.mjs /path/to/openhealth-mcp");
const personId = "synthetic";
const ingredient = {
  name: "Rice",
  nutrition: { kcal: "120.00", protein: "2.123456789012345678", carbs: "26", fat: "1" },
  source: { type: "product_label" },
};
const meal = {
  type: "lunch", eatenAt: "2026-03-01T12:15:00.000000001+01:00",
  items: [{ type: "ingredient", ingredientId: "1", quantity: { type: "grams", amount: "125.25" } }],
};
const report = {
  laboratory: "Synthetic", externalId: "A", collectedAt: "2026-03-01T08:00:00.000000001Z",
  observations: [{ id: "one", source: { label: "Example", value: "1.230" }, value: { type: "quantity", amount: "1.230" } }],
};
const calls = [
  ...Array.from({ length: 101 }, (_, i) => ["weight.log", { kg: 65 + i / 10 }]),
  ["weight.adjust", { id: 1, kg: 67.125 }],
  ["weight.list", {}], ["weight.list", { cursor: 2 }], ["weight.getLatest", {}],
  ["lab.log", { report }], ["lab.log", { report }], ["lab.get", { reportId: "1" }],
  ["ingredient.create", { requestId: "food", ingredient }],
  ["meal.preview", { meal }], ["meal.log", { requestId: "meal", meal }],
  ["ingredient.archive", { requestId: "archive", id: "1", revision: 1 }],
  ["meal.log", { requestId: "meal", meal }],
  ["meal.summary", { from: "2026-03-01", to: "2026-03-02", groupBy: "day" }],
];
const messages = [
  { id: 1, method: "initialize", params: {
    protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "parity", version: "1" },
  } },
  { method: "notifications/initialized" },
  ...calls.map(([name, args], i) => ({
    id: i + 2, method: "tools/call", params: { name, arguments: { ...args, personId } },
  })),
];
const dir = await mkdtemp(join(tmpdir(), "openhealth-parity-"));
let cloud;
try {
  const local = spawnSync(binary, [], {
    input: messages.map(m => JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n").join(""),
    encoding: "utf8", env: { ...process.env, OPENHEALTH_DB: join(dir, "test.sqlite3") },
  });
  assert.equal(local.status, 0, local.error?.message ?? local.stderr);
  const responses = local.stdout.trim().split("\n").map(line => JSON.parse(line)).slice(1);
  assert.equal(responses.length, calls.length);
  cloud = await createCloud();
  const email = "parity@example.test";
  await cloud.seed({ email, tenantId: "parity", personId });
  const token = cloud.auth.sign(email);
  // Wall times differ between processes. Compare everything else, including IDs.
  const normalize = value => JSON.parse(JSON.stringify(value, (k, v) => k === "loggedAtMs" ? undefined : v));
  for (const [i, [name, args]] of calls.entries()) {
    const expected = responses[i];
    assert.equal(expected.id, i + 2);
    assert.ok(expected.result?.structuredContent, JSON.stringify(expected));
    const actual = await cloud.mcpCall(token, name, args);
    assert.ok(actual.structuredContent, JSON.stringify(actual));
    assert.deepEqual(normalize(actual.structuredContent), normalize(expected.result.structuredContent), name);
  }
  console.log(`${calls.length} native and cloud tool results matched`);
} finally {
  await cloud?.dispose();
  await rm(dir, { recursive: true, force: true });
}
