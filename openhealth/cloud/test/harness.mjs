import { Miniflare } from "miniflare";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cloudDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmPath = resolve(cloudDir, "src/openhealth.wasm");

async function sourceModules(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await sourceModules(full)));
    else if (entry.name.endsWith(".js")) {
      const rel = relative(cloudDir, full).replaceAll("\\", "/");
      out.push({ type: "ESModule", path: rel, contents: await readFile(full, "utf8") });
    }
  }
  return out;
}

export function tokenSigner() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "test-key";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const team = "test.cloudflareaccess.com";
  const aud = "openhealth-test";
  return {
    team,
    aud,
    jwks: JSON.stringify({ keys: [jwk] }),
    sign(email, options = {}) {
      const now = Math.floor(Date.now() / 1000);
      const header = { alg: "RS256", typ: "JWT", kid: "test-key" };
      const payload = {
        iss: options.iss ?? "https://" + team,
        aud: options.aud ?? aud,
        email,
        sub: email,
        iat: now,
        exp: options.exp ?? now + 3600,
        ...(options.payload ?? {}),
      };
      const data =
        Buffer.from(JSON.stringify(header)).toString("base64url") +
        "." +
        Buffer.from(JSON.stringify(payload)).toString("base64url");
      const sig = sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url");
      return data + "." + sig;
    },
  };
}

export async function createCloud({ owned = false, origin = "https://health.example.test", preview } = {}) {
  const inbox = [];
  if (!existsSync(wasmPath)) throw new Error("Missing cloud/src/openhealth.wasm. Run npm run build:wasm.");
  const auth = tokenSigner();
  const collected = await sourceModules(resolve(cloudDir, "src"));
  collected.sort((a, b) => (a.path === "src/index.js" ? -1 : b.path === "src/index.js" ? 1 : a.path.localeCompare(b.path)));
  const modules = collected;
  // Local workerd lacks jurisdiction support. Verify the requested region
  // before returning the isolated Miniflare namespace.
  modules.unshift({
    type: "ESModule",
    path: "local.mjs",
    contents: `import worker from "./src/index.js";
      export { TenantStore } from "./src/index.js";
      export default {
        async fetch(request, env, ctx) {
          const TENANT = { jurisdiction(region) {
            if (region !== "eu") throw new Error("Expected EU storage");
            return env.TENANT;
          }};
          const EMAIL = { send: message => env.MAILBOX.fetch("https://mail.test/", {
            method: "POST", body: JSON.stringify(message)
          }) };
          const jobs = [];
          const response = await worker.fetch(request, { ...env, TENANT, EMAIL }, {
            waitUntil(job) { jobs.push(job); }
          });
          if (${Boolean(preview)}) jobs.forEach(job => ctx.waitUntil(job));
          else await Promise.all(jobs);
          return response;
        }
      };`,
  });
  modules.push({ type: "CompiledWasm", path: "src/openhealth.wasm", contents: await readFile(wasmPath) });
  const mf = new Miniflare({
    ...(preview?.port ? { host: "127.0.0.1", port: preview.port, https: true, liveReload: false } : {}),
    workers: [
      {
        name: "openhealth",
        modules,
        modulesRoot: cloudDir,
        compatibilityDate: "2026-07-01",
        durableObjects: { TENANT: { className: "TenantStore", useSQLite: true } },
        d1Databases: ["REGISTRY"],
        bindings: {
          ...(owned ? { AUTH_MODE: "openhealth", AUTH_ORIGIN: origin,
            AUTH_FROM: preview?.from ?? "login@example.test", AUTH_SECRET: crypto.randomUUID() } : {}),
          ACCESS_TEAM_DOMAIN: auth.team,
          ACCESS_AUD: auth.aud,
          ACCESS_JWKS: auth.jwks,
        },
        serviceBindings: { ASSETS: preview ? async request => {
          const path = new URL(request.url).pathname;
          const file = { "/": "index.html", "/app.js": "app.js", "/labels.js": "labels.js", "/app.css": "app.css" }[path];
          if (!file) return new Response(null, { status: 404 });
          const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
          return new Response(await readFile(resolve(cloudDir, "../apps/web/public", file)),
            { headers: { "Content-Type": type + "; charset=utf-8" } });
        } : "assets", MAILBOX: async request => {
          const message = await request.json();
          if (preview) await preview.deliver(message);
          else inbox.push(message);
          return new Response(null, { status: 204 });
        } },
      },
      {
        name: "assets",
        modules: [
          {
            type: "ESModule",
            path: "assets.mjs",
            contents: `export default {
              async fetch(request) {
                const url = new URL(request.url);
                const contentType = url.pathname.endsWith(".js")
                  ? "text/javascript; charset=utf-8"
                  : url.pathname.endsWith(".css")
                    ? "text/css; charset=utf-8"
                    : "text/html; charset=utf-8";
                const body = url.pathname.endsWith(".js")
                  ? "export {};"
                  : url.pathname.endsWith(".css")
                    ? "body {}"
                    : "<!doctype html><title>OpenHealth</title>";
                return new Response(request.method === "HEAD" ? null : body, {
                  headers: {
                    "Content-Type": contentType,
                    "Cache-Control": "public, max-age=3600",
                  },
                });
              },
            };`,
          },
        ],
        compatibilityDate: "2026-07-01",
      },
    ],
  });
  let d1;
  try {
    d1 = await mf.getD1Database("REGISTRY");
    const migrations = resolve(cloudDir, "migrations");
    for (const name of (await readdir(migrations)).filter(name => name.endsWith(".sql")).sort()) {
      const sql = await readFile(join(migrations, name), "utf8");
      // Split only at top-level statement boundaries, preserving trigger bodies.
      for (const statement of sql.split(/;\s*(?=(?:CREATE|INSERT|-- )|$)/).filter(s => s.trim())) {
        await d1.prepare(statement).run();
      }
    }
  } catch (error) {
    await mf.dispose();
    throw error;
  }
  return {
    mf,
    auth, inbox, origin, d1,
    async seed({ email, tenantId, personId, role = "owner" }) {
      const now = Date.now();
      await d1
        .prepare("INSERT OR IGNORE INTO tenants(id,name,created_at) VALUES (?,?,?)")
        .bind(tenantId, tenantId, now)
        .run();
      await d1
        .prepare("INSERT OR IGNORE INTO persons(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
        .bind(personId, tenantId, personId, now)
        .run();
      await d1
        .prepare("INSERT INTO memberships(email,tenant_id,person_id,role) VALUES (?,?,?,?)")
        .bind(email.toLowerCase(), tenantId, personId, role)
        .run();
    },
    async request(path, { method = "GET", token, body, headers = {} } = {}) {
      const requestHeaders = new Headers(headers);
      if (token) requestHeaders.set("Authorization", "Bearer " + token);
      if (body !== undefined) requestHeaders.set("Content-Type", "application/json");
      const response = await mf.dispatchFetch("http://localhost" + path, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch {}
      return { status: response.status, headers: response.headers, text, json };
    },
    async mcp(token, message) {
      return this.request("/mcp", { method: "POST", token, body: message });
    },
    async mcpCall(token, name, args = {}) {
      const response = await this.mcp(token, {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      });
      if (response.status !== 200 || !response.json) throw new Error("MCP HTTP " + response.status + " " + response.text);
      if (response.json.error) throw new Error("MCP error: " + JSON.stringify(response.json.error));
      return response.json.result;
    },
    async dispose() {
      await mf.dispose();
    },
  };
}
