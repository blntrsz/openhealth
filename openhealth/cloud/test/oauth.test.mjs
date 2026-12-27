import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const LIST_TOOLS = { jsonrpc: "2.0", id: 1, method: "tools/list" };

function listTools(c, { assertion, bearer } = {}) {
  const headers = {};
  if (assertion !== undefined) headers["Cf-Access-Jwt-Assertion"] = assertion;
  if (bearer !== undefined) headers.Authorization = "Bearer " + bearer;
  return c.request("/mcp", { method: "POST", headers, body: LIST_TOOLS });
}

test("cloud OAuth Access: forwards signed assertion and opaque bearer to MCP", async (t) => {
  const c = await createCloud();
  try {
    const email = "oauth@example.test";
    await c.seed({ email, tenantId: "tenant-oauth", personId: "person-oauth" });
    const assertion = c.auth.sign(email);
    const opaqueBearer = "opaque-access-session-token";

    await t.test("valid signed assertion and opaque bearer list tools", async () => {
      const response = await listTools(c, { assertion, bearer: opaqueBearer });
      assert.equal(response.status, 200, response.text);
      assert.ok(response.json?.result?.tools?.length > 0, response.text);
      assert.ok(response.json.result.tools.some((tool) => tool.name === "weight.log"));
    });

    await t.test("bad assertion is rejected even with a valid bearer", async () => {
      const badAssertion = c.auth.sign(email, { aud: "wrong-audience" });
      for (const bearer of [assertion, opaqueBearer]) {
        const response = await listTools(c, { assertion: badAssertion, bearer });
        assert.equal(response.status, 401, response.text);
      }
    });

    await t.test("opaque bearer alone is rejected", async () => {
      const response = await listTools(c, { bearer: opaqueBearer });
      assert.equal(response.status, 401, response.text);
    });

    await t.test("unregistered signed assertion is forbidden", async () => {
      const response = await listTools(c, {
        assertion: c.auth.sign("unregistered@example.test"),
        bearer: opaqueBearer,
      });
      assert.equal(response.status, 403, response.text);
    });
  } finally {
    await c.dispose();
  }
});
