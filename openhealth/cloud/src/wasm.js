import wasmModule from "./openhealth.wasm";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const INITIAL_OUTPUT_BYTES = 262144;
const MAX_OUTPUT_ATTEMPTS = 5;
const INTERNAL_ERROR_CODES = new Set([
  "Internal",
  "WasmAllocationFailed",
  "MissingWasmExport",
  "OutputTooLarge",
]);

function storageError() {
  return { ok: false, error: "Storage" };
}

function instantiate() {
  const instance = new WebAssembly.Instance(wasmModule, {});
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();
  return wasm;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isEnvelope(value) {
  if (!isObject(value) || typeof value.ok !== "boolean") return false;
  if (value.ok) return Object.prototype.hasOwnProperty.call(value, "value");
  return typeof value.error === "string" && value.error.length > 0;
}

function normalizeError(code) {
  if (code === "MalformedInput") return "InvalidInput";
  if (INTERNAL_ERROR_CODES.has(code)) return "Storage";
  return code;
}

export function createWasmRuntime(createInstance) {
  let wasm;
  function call(name, input) {
    try {
      wasm ??= createInstance();
      const fn = wasm[name];
      if (typeof fn !== "function") return storageError();
      const bytes = encoder.encode(JSON.stringify(input));
      const inPtr = wasm.blood_alloc(bytes.length, 16) >>> 0;
      if (!inPtr) return storageError();
      new Uint8Array(wasm.memory.buffer, inPtr, bytes.length).set(bytes);

      let result = storageError();
      for (let attempt = 0; attempt < MAX_OUTPUT_ATTEMPTS; attempt++) {
        const size = INITIAL_OUTPUT_BYTES * 2 ** attempt;
        const outPtr = wasm.blood_alloc(size, 16) >>> 0;
        if (!outPtr) break;
        const written = fn(inPtr, bytes.length, outPtr, size);
        if (Number.isInteger(written) && written >= 0 && written <= size) {
          const raw = new Uint8Array(wasm.memory.buffer, outPtr, written);
          const parsed = JSON.parse(decoder.decode(raw));
          if (isEnvelope(parsed)) {
            result = parsed.ok ? parsed : { ok: false, error: normalizeError(parsed.error) };
          }
        }
        wasm.blood_free(outPtr, size);
        if (written !== -2) break;
      }
      wasm.blood_free(inPtr, bytes.length);
      return result;
    } catch {
      // A trap may leave the allocator inconsistent. Discard its entire
      // instance, including outstanding buffers, without calling it again.
      wasm = undefined;
      return storageError();
    }
  }

  const blood = {
    weightValidate(person, kg) {
      return call("openhealth_weight_validate", { person, kg });
    },
    labValidate(report) {
      return call("openhealth_lab_validate", report);
    },
    mealValidateIngredient(ingredient) {
      return call("openhealth_meal_validate_ingredient", ingredient);
    },
    mealValidateRecipe(recipe) {
      return call("openhealth_meal_validate_recipe", recipe);
    },
    mealValidateEntry(entry) {
      return call("openhealth_meal_validate_entry", entry);
    },
    mealValidateWindow(start, end) {
      return call("openhealth_meal_validate_window", { start: start ?? null, end: end ?? null });
    },
    mealIngredientLine(ingredient, quantity) {
      return call("openhealth_meal_ingredient_line", { ingredient, quantity });
    },
    mealRecipeLine(recipe, batch, quantity) {
      return call("openhealth_meal_recipe_line", { recipe, batch, quantity });
    },
    mealAddTotals(a, b) {
      return call("openhealth_meal_add_totals", { a, b });
    },
    mealSumLines(lines) {
      return call("openhealth_meal_sum_lines", { lines });
    },
    mealDisplayTotal(total) {
      return call("openhealth_meal_display_total", total);
    },
    mealDisplayRecord(record) {
      return call("openhealth_meal_display_record", record);
    },
    mealDisplayDetails(details) {
      return call("openhealth_meal_display_details", details);
    },
  };

  return { blood, call };
}

export const blood = createWasmRuntime(instantiate).blood;
