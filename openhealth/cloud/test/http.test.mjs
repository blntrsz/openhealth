import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const MAX_BODY_BYTES = 1024 * 1024;
const DASHBOARD_CSP =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";

async function mint(c, tenantId, personId, email) {
  await c.seed({ email, tenantId, personId });
  return { email, personId, token: c.auth.sign(email) };
}

function assertDashboardHeaders(response) {
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(response.headers.get("Cross-Origin-Resource-Policy"), "same-origin");
  assert.equal(response.headers.get("Content-Security-Policy"), DASHBOARD_CSP);
}

function streamingBody(totalBytes, chunkSize = 64 * 1024) {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      const size = Math.min(chunkSize, totalBytes - sent);
      controller.enqueue(new Uint8Array(size).fill(0x78));
      sent += size;
    },
  });
}

test("cloud HTTP: bounded bodies, MCP protocol and dashboard security headers", async (t) => {
  const c = await createCloud();
  try {
    const user = await mint(c, "tenant-http", "person-http", "http@example.test");

    await t.test("enforces one MiB body limit for /api/view and /mcp, including streams", async () => {
      const largeView = await c.request("/api/view", {
        method: "POST",
        token: user.token,
        body: { view: "settings", report: "x".repeat(MAX_BODY_BYTES) },
      });
      assert.equal(largeView.status, 413);
      assert.equal(largeView.json.error, "TooLarge");

      const largeMcp = await c.mcp(user.token, {
        jsonrpc: "2.0",
        id: 1,
        method: "ping",
        params: { padding: "x".repeat(MAX_BODY_BYTES) },
      });
      assert.equal(largeMcp.status, 413);
      assert.equal(largeMcp.json.error, "TooLarge");

      for (const path of ["/api/view", "/mcp"]) {
        const streamed = await c.mf.dispatchFetch("http://localhost" + path, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + user.token,
            "Content-Type": "application/json",
          },
          body: streamingBody(MAX_BODY_BYTES + 1),
          duplex: "half",
        });
        assert.equal(streamed.status, 413, path);
        assert.equal((await streamed.json()).error, "TooLarge", path);
      }

      const prefix = '{"view":"settings","report":"';
      const suffix = '"}';
      const exactBody = prefix + "x".repeat(MAX_BODY_BYTES - prefix.length - suffix.length) + suffix;
      assert.equal(new TextEncoder().encode(exactBody).byteLength, MAX_BODY_BYTES);
      const exact = await c.mf.dispatchFetch("http://localhost/api/view", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + user.token,
          "Content-Type": "application/json",
        },
        body: exactBody,
      });
      assert.equal(exact.status, 200);
      assert.deepEqual(await exact.json(), { connected: true });
    });

    await t.test("caps MCP batch length", async () => {
      const tooMany = Array.from({ length: 101 }, (_, i) => ({
        jsonrpc: "2.0",
        id: i,
        method: "ping",
      }));
      const rejected = await c.mcp(user.token, tooMany);
      assert.equal(rejected.status, 413);
      assert.equal(rejected.json.error, "TooLarge");

      const allowed = await c.mcp(
        user.token,
        Array.from({ length: 100 }, (_, i) => ({
          jsonrpc: "2.0",
          id: i,
          method: "ping",
        })),
      );
      assert.equal(allowed.status, 200);
      assert.equal(allowed.json.length, 100);
    });

    await t.test("routes all /mcp methods to the MCP handler with Allow: POST", async () => {
      for (const method of ["GET", "HEAD", "DELETE", "PUT", "OPTIONS"]) {
        const response = await c.request("/mcp", { method, token: user.token });
        assert.equal(response.status, 405, method);
        assert.equal(response.headers.get("Allow"), "POST", method);
        assert.equal(response.headers.get("Cache-Control"), "no-store", method);
      }
    });

    await t.test("enforces MCP transport headers and returns 400 for parse errors", async () => {
      const baseHeaders = {
        Authorization: "Bearer " + user.token,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      };
      const ping = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });

      const ok = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: baseHeaders,
        body: ping,
      });
      assert.equal(ok.status, 200);
      assert.equal((await ok.json()).result !== undefined, true);

      const charset = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
        body: ping,
      });
      assert.equal(charset.status, 200);

      const wrongType = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { ...baseHeaders, "Content-Type": "text/plain" },
        body: ping,
      });
      assert.equal(wrongType.status, 415);

      const missingType = await c.mf.dispatchFetch(
        "http://localhost/mcp",
        {
          method: "POST",
          headers: { Authorization: baseHeaders.Authorization },
          body: ping,
        },
      );
      assert.equal(missingType.status, 415);

      for (const accept of ["text/html", "application/json;q=0", "application/json;q=0, */*;q=0"]) {
        const response = await c.mf.dispatchFetch("http://localhost/mcp", {
          method: "POST",
          headers: { ...baseHeaders, Accept: accept },
          body: ping,
        });
        assert.equal(response.status, 406, accept);
      }

      for (const accept of ["application/json", "text/event-stream", "*/*", "application/*"]) {
        const response = await c.mf.dispatchFetch("http://localhost/mcp", {
          method: "POST",
          headers: { ...baseHeaders, Accept: accept },
          body: ping,
        });
        assert.equal(response.status, 200, accept);
      }

      const badOrigin = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { ...baseHeaders, Origin: "https://evil.example.test" },
        body: ping,
      });
      assert.equal(badOrigin.status, 403);

      const sameOrigin = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { ...baseHeaders, Origin: "http://localhost" },
        body: ping,
      });
      assert.equal(sameOrigin.status, 200);

      const badVersion = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: { ...baseHeaders, "MCP-Protocol-Version": "2099-01-01" },
        body: ping,
      });
      assert.equal(badVersion.status, 400);

      for (const version of ["2025-06-18", "2025-11-25"]) {
        const response = await c.mf.dispatchFetch("http://localhost/mcp", {
          method: "POST",
          headers: { ...baseHeaders, "MCP-Protocol-Version": version },
          body: ping,
        });
        assert.equal(response.status, 200, version);
      }

      const parseError = await c.mf.dispatchFetch("http://localhost/mcp", {
        method: "POST",
        headers: baseHeaders,
        body: "{bad",
      });
      assert.equal(parseError.status, 400);
      const parsePayload = await parseError.json();
      assert.equal(parsePayload.error.code, -32700);
    });

    await t.test("negotiates only supported initialize protocol versions", async () => {
      for (const requested of ["2025-06-18", "2025-11-25"]) {
        const response = await c.mcp(user.token, {
          jsonrpc: "2.0",
          id: "init-" + requested,
          method: "initialize",
          params: { protocolVersion: requested },
        });
        assert.equal(response.status, 200);
        assert.equal(response.json.result.protocolVersion, requested);
        assert.equal(response.json.result.capabilities.tools.listChanged, false);
      }

      const unsupported = await c.mcp(user.token, {
        jsonrpc: "2.0",
        id: "init-new",
        method: "initialize",
        params: { protocolVersion: "2099-01-01" },
      });
      assert.equal(unsupported.status, 200);
      assert.equal(unsupported.json.result.protocolVersion, "2025-11-25");

      const missing = await c.mcp(user.token, {
        jsonrpc: "2.0",
        id: "init-missing",
        method: "initialize",
        params: {},
      });
      assert.equal(missing.status, 200);
      assert.equal(missing.json.error.code, -32602);
    });

    await t.test("applies dashboard security headers to static assets", async () => {
      const index = await c.request("/", { token: user.token });
      assert.equal(index.status, 200);
      assert.match(index.text, /<!doctype html>/i);
      assert.match(index.headers.get("Content-Type") ?? "", /text\/html/);
      assertDashboardHeaders(index);

      const script = await c.request("/app.js", { token: user.token });
      assert.equal(script.status, 200);
      assert.match(script.headers.get("Content-Type") ?? "", /javascript/);
      assertDashboardHeaders(script);

      const labels = await c.request("/labels.js", { token: user.token });
      assert.equal(labels.status, 200);
      assert.match(labels.headers.get("Content-Type") ?? "", /javascript/);
      assertDashboardHeaders(labels);

      const head = await c.mf.dispatchFetch("http://localhost/app.css", {
        method: "HEAD",
        headers: { Authorization: "Bearer " + user.token },
      });
      assert.equal(head.status, 200);
      assertDashboardHeaders(head);
    });
  } finally {
    await c.dispose();
  }
});
