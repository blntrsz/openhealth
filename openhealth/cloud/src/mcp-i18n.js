import { labels } from "./labels.js";

const DEFAULT_LANGUAGE = "en";
const SUPPORTED_LANGUAGES = new Set(["en", "hu"]);
const WORKOUT_TOOLS = new Set([
  "record_workout", "correct_workout", "retract_workout", "list_workouts", "workout_history",
]);
const MEAL_TOOL_PREFIXES = ["meal.", "ingredient.", "recipe."];
const TOOL_ERROR_FIELDS = {
  InvalidPerson: "weight_invalid_person",
  InvalidWeight: "weight_invalid_weight",
  InvalidInput: "cloud_tool_error_invalid_input",
  InvalidTime: "cloud_tool_error_invalid_time",
  InvalidDecimal: "lab_invalid_decimal",
  InvalidRange: "lab_invalid_range",
  InvalidObservation: "lab_invalid_observation",
  InvalidLink: "lab_invalid_link",
  InvalidNutrition: "meal_invalid_nutrition",
  InvalidQuantity: "meal_invalid_quantity",
  MissingDensity: "meal_missing_density",
  MissingYield: "meal_missing_yield",
  UnknownPortion: "meal_unknown_portion",
  Overflow: "meal_overflow",
  TooLarge: "cloud_tool_error_too_large",
  NotFound: "cloud_tool_error_not_found",
  Conflict: "cloud_tool_error_conflict",
  InvalidCursor: "cloud_tool_error_invalid_cursor",
  Storage: "cloud_tool_error_storage",
  InvalidDate: "cloud_tool_error_invalid_date",
  InvalidTimeZone: "medication_invalid_time_zone",
  InvalidDose: "medication_invalid_dose",
  InvalidSchedule: "cloud_tool_error_invalid_schedule",
  InvalidOccurrence: "medication_invalid_occurrence",
};
const WORKOUT_ERROR_FIELDS = {
  InvalidInput: "workout_invalid_input",
  InvalidDay: "workout_invalid_day",
  InvalidTime: "workout_invalid_time",
  InvalidMeasurement: "workout_invalid_measurement",
  InvalidEffort: "workout_invalid_effort",
  InvalidLoad: "workout_invalid_load",
  InvalidCursor: "workout_invalid_cursor",
  TooLarge: "workout_too_large",
  NotFound: "workout_not_found",
  Conflict: "workout_conflict",
  Storage: "workout_storage_error",
};
const WEIGHT_ERROR_FIELDS = {
  InvalidPerson: "weight_invalid_person",
  InvalidWeight: "weight_invalid_weight",
  NotFound: "weight_not_found",
  InvalidCursor: "weight_invalid_cursor",
  Storage: "weight_storage_error",
};
const MEAL_ERROR_FIELDS = {
  InvalidTime: "meal_invalid_time",
  InvalidNutrition: "meal_invalid_nutrition",
  InvalidQuantity: "meal_invalid_quantity",
  MissingDensity: "meal_missing_density",
  MissingYield: "meal_missing_yield",
  UnknownPortion: "meal_unknown_portion",
  Overflow: "meal_overflow",
  NotFound: "meal_not_found",
  Conflict: "meal_conflict",
  InvalidCursor: "meal_invalid_cursor",
  Storage: "meal_storage_error",
};
const LAB_ERROR_FIELDS = {
  InvalidTime: "lab_invalid_time",
  InvalidDecimal: "lab_invalid_decimal",
  InvalidRange: "lab_invalid_range",
  InvalidObservation: "lab_invalid_observation",
  InvalidLink: "lab_invalid_link",
  InvalidCursor: "lab_invalid_cursor",
  TooLarge: "lab_too_large",
  NotFound: "lab_not_found",
  Conflict: "lab_conflict",
  Storage: "lab_storage_error",
};
const MEDICATION_ERROR_FIELDS = {
  InvalidTime: "medication_invalid_time",
  InvalidDate: "medication_invalid_date",
  InvalidTimeZone: "medication_invalid_time_zone",
  InvalidDose: "medication_invalid_dose",
  InvalidSchedule: "medication_invalid_schedule",
  InvalidOccurrence: "medication_invalid_occurrence",
  InvalidCursor: "medication_invalid_cursor",
  TooLarge: "medication_too_large",
  NotFound: "medication_not_found",
  Conflict: "medication_conflict",
  Storage: "medication_storage_error",
};

export function normalizeLanguage(language) {
  return typeof language === "string" && SUPPORTED_LANGUAGES.has(language)
    ? language
    : DEFAULT_LANGUAGE;
}

function labelFor(language, key) {
  const catalog = labels[language] ?? labels[DEFAULT_LANGUAGE];
  return Object.prototype.hasOwnProperty.call(catalog, key) ? catalog[key] : undefined;
}

function snakeCase(value) {
  return value.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase()).replace(/^_/, "");
}

// Generated native catalog entries are keyed by typed fields. Match schema
// descriptions by their English source text while ignoring ambiguous values.
const DESCRIPTION_HU = (() => {
  const descriptions = new Map();
  const conflicts = new Set();
  for (const [key, en] of Object.entries(labels.en ?? {})) {
    const hu = labels.hu?.[key];
    if (typeof en !== "string" || typeof hu !== "string") continue;
    if (descriptions.has(en) && descriptions.get(en) !== hu) {
      conflicts.add(en);
      continue;
    }
    descriptions.set(en, hu);
  }
  for (const text of conflicts) descriptions.delete(text);
  return descriptions;
})();

const WEEKLY_TOOL = "weekly_review";
const WEEKLY_ERROR_FIELDS = {
  InvalidInput: "weekly_invalid_arguments",
  InvalidDate: "weekly_invalid_date",
  InvalidComparison: "weekly_invalid_comparison",
  InvalidTimeZone: "weekly_invalid_time_zone",
  InvalidPerson: "weekly_invalid_person",
  Storage: "weekly_storage_error",
};

export function translateDescription(text, language = DEFAULT_LANGUAGE) {
  if (normalizeLanguage(language) !== "hu" || typeof text !== "string") return text;
  return DESCRIPTION_HU.get(text) ?? text;
}

export function localizeToolSchemas(toolSchemas, language = DEFAULT_LANGUAGE) {
  if (normalizeLanguage(language) !== "hu") return toolSchemas;

  const localize = (value) => {
    if (Array.isArray(value)) return value.map(localize);
    if (value === null || typeof value !== "object") return value;
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] =
        key === "description" && typeof child === "string"
          ? translateDescription(child, "hu")
          : localize(child);
    }
    return result;
  };

  return localize(toolSchemas);
}

function domainErrorFields(toolName) {
  if (typeof toolName !== "string") return null;
  if (toolName === WEEKLY_TOOL) return WEEKLY_ERROR_FIELDS;
  if (WORKOUT_TOOLS.has(toolName)) return WORKOUT_ERROR_FIELDS;
  if (toolName.startsWith("weight.")) return WEIGHT_ERROR_FIELDS;
  if (toolName.startsWith("medication_")) return MEDICATION_ERROR_FIELDS;
  if (MEAL_TOOL_PREFIXES.some((prefix) => toolName.startsWith(prefix))) return MEAL_ERROR_FIELDS;
  if (toolName.startsWith("lab.")) return LAB_ERROR_FIELDS;
  return null;
}

export function toolErrorMessage(code, language = DEFAULT_LANGUAGE, toolName) {
  const lang = normalizeLanguage(language);
  if (typeof code === "string") {
    const fields = domainErrorFields(toolName);
    if (fields && Object.prototype.hasOwnProperty.call(fields, code)) {
      return labelFor(lang, fields[code]);
    }
    if (Object.prototype.hasOwnProperty.call(TOOL_ERROR_FIELDS, code)) {
      return labelFor(lang, TOOL_ERROR_FIELDS[code]);
    }
  }
  return labelFor(lang, "cloud_error_fallback").replaceAll("{code}", String(code));
}

export function rpcErrorMessage(key, language = DEFAULT_LANGUAGE) {
  const lang = normalizeLanguage(language);
  if (typeof key !== "string") return key;
  const field = "cloud_rpc_" + snakeCase(key);
  return labelFor(lang, field) ?? labelFor(DEFAULT_LANGUAGE, field) ?? key;
}
