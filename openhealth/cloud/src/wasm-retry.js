// Only these read-only exports may be repeated with a larger output buffer.
// openhealth_dispatch and any future unlisted export must run at most once.
export const RETRYABLE_EXPORTS = new Set([
  "openhealth_weight_validate",
  "openhealth_lab_validate",
  "openhealth_meal_validate_ingredient",
  "openhealth_meal_validate_recipe",
  "openhealth_meal_validate_entry",
  "openhealth_meal_validate_window",
  "openhealth_meal_ingredient_line",
  "openhealth_meal_recipe_line",
  "openhealth_meal_add_totals",
  "openhealth_meal_sum_lines",
  "openhealth_meal_display_total",
  "openhealth_meal_display_record",
  "openhealth_meal_display_details",
  "openhealth_schema",
]);

export function shouldRetryExport(name, written) {
  return written === -2 && RETRYABLE_EXPORTS.has(name);
}
