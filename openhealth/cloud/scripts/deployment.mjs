// Run from cloud/. This targets the existing installation only. Never replay
// the template's new_sqlite_classes migration against the live namespace.
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";

const target = process.argv[2];
const preview = target !== "main";
if (preview && !/^[1-9]\d*$/.test(target)) throw new Error("Expected main or a PR number");
const { REGISTRY_ID, GITHUB_OUTPUT } = process.env;
if (!/^[a-f0-9-]{36}$/.test(REGISTRY_ID)) {
  throw new Error("Missing D1 registry ID");
}
const production = "openhealth-cloud";
const name = preview ? `${target}-openhealth-pr` : production;
// The production custom domain is attached in Cloudflare outside CI.
const origin = preview ? `https://${name}.orosz-balint-97.workers.dev` : "https://useopenhealth.com";
const sender = "codes@login.useopenhealth.com";
const config = {
  name,
  main: preview ? "../src/preview.js" : "../src/index.js",
  compatibility_date: "2026-07-01",
  workers_dev: preview,
  preview_urls: false,
  rules: [{ type: "CompiledWasm", globs: ["**/*.wasm"], fallthrough: false }],
  assets: { directory: "../public", binding: "ASSETS", run_worker_first: true },
  vars: { AUTH_MODE: "openhealth", AUTH_ORIGIN: origin, AUTH_FROM: sender },
  send_email: [{ name: "EMAIL", allowed_sender_addresses: [sender] }],
  d1_databases: [{ binding: "REGISTRY", database_name: "openhealth-registry", database_id: REGISTRY_ID }],
  ...(preview ? {} : { exports: { TenantStore: { type: "durable-object", storage: "sqlite" } } }),
  durable_objects: {
    bindings: [{
      name: "TENANT",
      class_name: "TenantStore",
      ...(preview ? { script_name: production } : {}),
    }],
  },
};
mkdirSync(".wrangler", { recursive: true });
writeFileSync(".wrangler/deploy.json", JSON.stringify(config, null, 2));
if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `url=${origin}\n`);
