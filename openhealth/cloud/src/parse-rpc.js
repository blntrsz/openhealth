// The native meal schema accepts both JSON numbers and exact decimal strings.
// Preserve the original token before a JS number crosses the DO RPC boundary.
// Lab quantities also use "amount", but their schema requires a string.
const decimals = new Set([
  "kcal", "protein", "carbs", "fat", "fiber", "sugar", "saturatedFat", "salt",
  "densityGPerMl", "grams", "count", "distanceM", "caloriesKcal",
]);
const units = new Set(["grams", "kilograms", "milliliters", "liters"]);
const loadTypes = new Set(["external", "added", "assisted"]);

// Fail at startup on unsupported runtimes instead of silently rounding inputs.
if (JSON.parse("1.00", (_, __, context) => context?.source) !== "1.00") {
  throw new Error("OpenHealth requires JSON.parse source text access");
}

export function parseRpc(text) {
  return JSON.parse(text, function (key, value, context) {
    if (typeof value === "number" &&
        (decimals.has(key)
         || (key === "amount" && units.has(this.type))
         || (key === "kg" && loadTypes.has(this.type)))) {
      return context.source;
    }
    return value;
  });
}
