// The native meal and workout schemas accept both JSON numbers and exact decimal
// strings. Preserve the original token before a JS number crosses the DO RPC
// boundary. Lab quantities also use "amount", but their schema requires a string.
const decimals = new Set([
  "kcal", "protein", "carbs", "fat", "fiber", "sugar", "saturatedFat", "salt",
  "densityGPerMl", "grams", "count", "distanceM", "caloriesKcal",
]);
const units = new Set(["grams", "kilograms", "milliliters", "liters"]);
const loadTypes = new Set(["external", "added", "assisted"]);
const medicationDosePaths = new Map([
  ["medication_set_regimen", [["regimen", "dose"]]],
  ["medication_record_intake", [["dose"], ["standalone", "dose"]]],
  ["medication_correct_record", [["replacement", "dose"]]],
]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function preserveMedicationDoseAmounts(parsed, rawNumbers) {
  const messages = Array.isArray(parsed) ? parsed : [parsed];
  for (const message of messages) {
    if (!isObject(message) || message.method !== "tools/call") continue;
    const params = message.params;
    if (!isObject(params) || typeof params.name !== "string" ||
        !isObject(params.arguments)) {
      continue;
    }
    const paths = medicationDosePaths.get(params.name);
    if (!paths) continue;
    for (const path of paths) {
      let dose = params.arguments;
      for (const segment of path) {
        if (!isObject(dose)) {
          dose = undefined;
          break;
        }
        dose = dose[segment];
      }
      if (!isObject(dose) || typeof dose.amount !== "number") continue;
      if (!Number.isFinite(dose.amount) || dose.amount <= 0) continue;
      const source = rawNumbers.get(dose)?.get("amount");
      if (source !== undefined) dose.amount = source;
    }
  }
}

// Fail at startup on unsupported runtimes instead of silently rounding inputs.
if (JSON.parse("1.00", (_, __, context) => context?.source) !== "1.00") {
  throw new Error("OpenHealth requires JSON.parse source text access");
}

export function parseRpc(text) {
  const rawNumbers = new WeakMap();
  const parsed = JSON.parse(text, function (key, value, context) {
    if (typeof value === "number") {
      if (key === "amount") {
        let entries = rawNumbers.get(this);
        if (!entries) {
          entries = new Map();
          rawNumbers.set(this, entries);
        }
        entries.set(key, context.source);
      }
      if (decimals.has(key)
          || (key === "amount" && units.has(this.type))
          || (key === "kg" && loadTypes.has(this.type))) {
        return context.source;
      }
    }
    return value;
  });
  preserveMedicationDoseAmounts(parsed, rawNumbers);
  return parsed;
}
