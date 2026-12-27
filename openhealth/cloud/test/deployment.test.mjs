import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("PR deployments share production storage without taking ownership of it", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "openhealth-ci-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const script = fileURLToPath(new URL("../scripts/deployment.mjs", import.meta.url));
  function generate(target) {
    return spawnSync(process.execPath, [script, target], {
      cwd,
      env: { REGISTRY_ID: "00000000-0000-4000-8000-000000000001" },
    });
  }
  function config(target) {
    const result = generate(target);
    assert.equal(result.status, 0, result.stderr.toString());
    return JSON.parse(readFileSync(join(cwd, ".wrangler/deploy.json")));
  }
  const main = config("main");
  const pr = config("42");
  assert.equal(pr.name, "42-openhealth-pr");
  assert.deepEqual(pr.d1_databases, main.d1_databases);
  assert.deepEqual(pr.durable_objects.bindings, [
    { ...main.durable_objects.bindings[0], script_name: main.name },
  ]);
  assert.equal(pr.migrations, undefined);
  assert.equal(main.vars.AUTH_ORIGIN, "https://useopenhealth.com");
  assert.equal(main.workers_dev, false);
  assert.equal(pr.vars.AUTH_ORIGIN, "https://42-openhealth-pr.orosz-balint-97.workers.dev");
  assert.equal(pr.workers_dev, true);
  for (const deployment of [main, pr]) {
    assert.equal(deployment.vars.AUTH_MODE, "openhealth");
    assert.equal(deployment.vars.AUTH_SECRET, undefined);
    assert.deepEqual(deployment.send_email, [
      { name: "EMAIL", allowed_sender_addresses: ["codes@login.useopenhealth.com"] },
    ]);
  }
  assert.equal(pr.preview_urls, false);
  for (const bad of ["", "0", "main/1", "openhealth-cloud"]) assert.notEqual(generate(bad).status, 0);
});
