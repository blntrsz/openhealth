import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { RETRYABLE_EXPORTS, shouldRetryExport } from "../src/wasm-retry.js";

const wasmPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/openhealth.wasm",
);

test("Wasm output retries are limited to the explicit pure-export allowlist", () => {
  assert.deepEqual([...RETRYABLE_EXPORTS].sort(), [
    "openhealth_lab_validate",
    "openhealth_meal_add_totals",
    "openhealth_meal_display_details",
    "openhealth_meal_display_record",
    "openhealth_meal_display_total",
    "openhealth_meal_ingredient_line",
    "openhealth_meal_recipe_line",
    "openhealth_meal_sum_lines",
    "openhealth_meal_validate_entry",
    "openhealth_meal_validate_ingredient",
    "openhealth_meal_validate_recipe",
    "openhealth_meal_validate_window",
    "openhealth_schema",
    "openhealth_weight_validate",
  ]);

  for (const name of RETRYABLE_EXPORTS) {
    assert.equal(shouldRetryExport(name, -2), true, name + " retries on -2");
    for (const written of [-1, 0, 1, 100]) {
      assert.equal(shouldRetryExport(name, written), false, name + " result " + written);
    }
  }

  for (const name of [
    "openhealth_dispatch",
    "openhealth_future_validate",
    "openhealth_future_write",
    "missing_export",
  ]) {
    assert.equal(shouldRetryExport(name, -2), false, name + " must not retry");
  }
});

test("retryable allowlist matches the compiled Wasm module exports", {
  skip: existsSync(wasmPath) ? false : "openhealth.wasm must be rebuilt before this test",
}, async () => {
  const module = await WebAssembly.compile(await readFile(wasmPath));
  const exportNames = WebAssembly.Module.exports(module).map((entry) => entry.name);
  const openhealthExports = exportNames.filter((name) => name.startsWith("openhealth_")).sort();
  assert.ok(openhealthExports.includes("openhealth_dispatch"));
  assert.deepEqual(
    openhealthExports.filter((name) => name !== "openhealth_dispatch"),
    [...RETRYABLE_EXPORTS].sort(),
  );
});
