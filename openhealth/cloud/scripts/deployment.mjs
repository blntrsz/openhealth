// Run from cloud/. This targets the existing installation only. Never replay
// the template's new_sqlite_classes migration against the live namespace.
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";

const target = process.argv[2];
const preview = target !== "main";
if (preview && !/^[1-9]\d*$/.test(target)) throw new Error("Expected main or a PR number");
const { ACCESS_AUD, REGISTRY_ID, GITHUB_OUTPUT } = process.env;
if (!/^[a-f0-9]{64}$/.test(ACCESS_AUD) || !/^[a-f0-9-]{36}$/.test(REGISTRY_ID)) {
  throw new Error("Missing Access audience or D1 registry ID");
}
const production = "openhealth-cloud";
const name = preview ? `${target}-openhealth-pr` : production;
const config = {
  name,
  main: preview ? "../src/preview.js" : "../src/index.js",
  compatibility_date: "2026-07-01",
  workers_dev: true,
  preview_urls: false,
  rules: [{ type: "CompiledWasm", globs: ["**/*.wasm"], fallthrough: false }],
  assets: { directory: "../public", binding: "ASSETS", run_worker_first: true },
  vars: { AUTH_MODE: "access", ACCESS_TEAM_DOMAIN: "orosz-balint-97.cloudflareaccess.com", ACCESS_AUD },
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
if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `url=https://${name}.orosz-balint-97.workers.dev\n`);
