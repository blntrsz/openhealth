import test from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "../src/mcp.js";
import { labels } from "../src/labels.js";
import { toolSchemas } from "../src/tool-schemas.js";
import { validateToolInput } from "../src/schema-validation.js";
import {
  localizeToolSchemas,
  normalizeLanguage,
  rpcErrorMessage,
  toolErrorMessage,
  translateDescription,
} from "../src/mcp-i18n.js";

const headers = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

function request(body, extraHeaders = {}) {
  return new Request("http://localhost/mcp", {
    method: "POST",
    headers: { ...headers, ...extraHeaders },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function stubWith(handler = async () => ({ ok: true, value: { id: 1 } })) {
  return {
    tool: async (person, name, args) => handler(person, name, args),
  };
}

async function call(body, { language, stub = stubWith(), person = "synthetic-person" } = {}) {
  const response = await handleMcp(request(body), { stub, person }, language);
  return { response, json: await response.json() };
}

function descriptions(value, output = []) {
  if (Array.isArray(value)) {
    for (const item of value) descriptions(item, output);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "description" && typeof child === "string") output.push(child);
      descriptions(child, output);
    }
  }
  return output;
}

function withoutDescriptions(value) {
  if (Array.isArray(value)) return value.map(withoutDescriptions);
  if (value === null || typeof value !== "object") return value;
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "description") continue;
    result[key] = withoutDescriptions(child);
  }
  return result;
}

test("MCP language defaults to English and accepts only supported codes", () => {
  assert.equal(normalizeLanguage(undefined), "en");
  assert.equal(normalizeLanguage(null), "en");
  assert.equal(normalizeLanguage(""), "en");
  assert.equal(normalizeLanguage("es"), "en");
  assert.equal(normalizeLanguage("fr"), "en");
  assert.equal(normalizeLanguage("en"), "en");
  assert.equal(normalizeLanguage("hu"), "hu");
  assert.equal(toolErrorMessage("InvalidWeight"), "kg must be positive and finite.");
  assert.equal(toolErrorMessage("InvalidWeight", "hu"), "A kg értékének pozitív, véges számnak kell lennie.");
  assert.equal(toolErrorMessage("UnknownCode", "hu"), "Az eszköz futtatása sikertelen: UnknownCode");
  assert.equal(rpcErrorMessage("parseError"), "Parse error");
  assert.equal(rpcErrorMessage("parseError", "hu"), "Értelmezési hiba");
});

test("generated catalog supplies tool, workout and RPC messages", () => {
  const toolFields = {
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
  const workoutFields = {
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
  const weightFields = {
    InvalidPerson: "weight_invalid_person",
    InvalidWeight: "weight_invalid_weight",
    NotFound: "weight_not_found",
    InvalidCursor: "weight_invalid_cursor",
    Storage: "weight_storage_error",
  };
  const mealFields = {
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
  const labFields = {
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
  const medicationFields = {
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
  const rpcCodes = [
    "parseError", "invalidRequest", "invalidParams", "methodNotFound", "toolExecutionFailed",
  ];
  const snake = (value) =>
    value.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase()).replace(/^_/, "");
  for (const language of ["en", "hu"]) {
    for (const [code, field] of Object.entries(toolFields)) {
      assert.equal(toolErrorMessage(code, language), labels[language][field], code);
      assert.equal(toolErrorMessage(code, language, "unknown_tool"), labels[language][field], code);
    }
    for (const [toolName, fields] of [
      ["record_workout", workoutFields],
      ["weight.log", weightFields],
      ["meal.log", mealFields],
      ["ingredient.archive", mealFields],
      ["recipe.create", mealFields],
      ["lab.log", labFields],
      ["medication_set_regimen", medicationFields],
    ]) {
      for (const [code, field] of Object.entries(fields)) {
        assert.equal(
          toolErrorMessage(code, language, toolName),
          labels[language][field],
          toolName + ":" + code,
        );
      }
    }
    for (const code of rpcCodes) {
      assert.equal(rpcErrorMessage(code, language), labels[language][`cloud_rpc_${snake(code)}`]);
    }
    assert.equal(
      toolErrorMessage("NotACode", language),
      labels[language].cloud_error_fallback.replace("{code}", "NotACode"),
    );
    assert.equal(
      toolErrorMessage(undefined, language),
      labels[language].cloud_error_fallback.replace("{code}", "undefined"),
    );
  }
  assert.equal(rpcErrorMessage("Missing", "hu"), "Missing");
  assert.equal(toolErrorMessage("InvalidWeight", "fr"), labels.en.weight_invalid_weight);
});

test("tools/list localizes descriptions in Hungarian without changing protocol data", async () => {
  const english = await call({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const hungarian = await call({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { language: "hu" });
  const unsupported = await call(
    { jsonrpc: "2.0", id: 3, method: "tools/list" },
    { language: "fr" },
  );

  assert.deepEqual(english.json.result.tools, toolSchemas);
  assert.deepEqual(unsupported.json.result.tools, toolSchemas);

  const englishTools = english.json.result.tools;
  const hungarianTools = hungarian.json.result.tools;
  assert.equal(hungarianTools.length, 45);
  assert.deepEqual(withoutDescriptions(hungarianTools), withoutDescriptions(englishTools));

  const englishDescriptions = descriptions(englishTools);
  const hungarianDescriptions = descriptions(hungarianTools);
  const localizedDescriptions = descriptions(localizeToolSchemas(toolSchemas, "hu"));
  assert.equal(englishDescriptions.length, 348);
  assert.equal(hungarianDescriptions.length, englishDescriptions.length);
  const englishLabels = new Set(Object.values(labels.en));
  const hungarianLabels = new Set(Object.values(labels.hu));
  for (let i = 0; i < englishDescriptions.length; i += 1) {
    assert.ok(englishLabels.has(englishDescriptions[i]), englishDescriptions[i]);
    assert.ok(hungarianLabels.has(hungarianDescriptions[i]), hungarianDescriptions[i]);
    assert.doesNotMatch(englishDescriptions[i], /__[A-Z][A-Z0-9_]*__/);
    assert.doesNotMatch(hungarianDescriptions[i], /__[A-Z][A-Z0-9_]*__/);
    assert.notEqual(hungarianDescriptions[i], englishDescriptions[i]);
    assert.equal(hungarianDescriptions[i], localizedDescriptions[i]);
  }
  const weeklyTool = englishTools.find((tool) => tool.name === "weekly_review");
  assert.ok(weeklyTool, "weekly_review is listed");
  const hungarianWeekly = hungarianTools.find((tool) => tool.name === "weekly_review");
  assert.equal(
    hungarianWeekly.description,
    "Egy személy heti egészségügyi áttekintésének olvasása opcionális dátummal, jelentési időzónával, összehasonlítási móddal és összehasonlítási dátummal. Strukturált jelentést ad vissza újraszámolás nélkül.",
  );
  assert.equal(
    hungarianWeekly.inputSchema.properties.comparison.description,
    "Összehasonlítási mód: previous_week, previous_four_weeks vagy selected_week. Alapérték: previous_week.",
  );
  assert.equal(
    hungarianWeekly.inputSchema.properties.comparisonDate.description,
    labels.hu.weekly_comparison_date,
  );
  assert.equal(
    hungarianWeekly.inputSchema.properties.comparisonDate.description,
    "Bármely helyi dátum YYYY-MM-DD formátumban az összehasonlított héten. A selected_week módhoz kötelező.",
  );
  assert.equal(
    hungarianTools.find((tool) => tool.name === "weight.log").description,
    "Rögzíti az aktuális testsúlyt kilogrammban. A visszaadott mezők: id, kg és loggedAtMs (Unix-idő ezredmásodpercben).",
  );
  assert.equal(toolSchemas[0].description, englishDescriptions[0], "source schemas stay unchanged");
  assert.equal(validateToolInput("meal.log", {}), false);
  assert.equal(validateToolInput("weight.log", { kg: 70 }), true);
});

test("weekly review errors and descriptions use typed labels", () => {
  const fields = {
    InvalidInput: "weekly_invalid_arguments",
    InvalidDate: "weekly_invalid_date",
    InvalidComparison: "weekly_invalid_comparison",
    InvalidTimeZone: "weekly_invalid_time_zone",
    InvalidPerson: "weekly_invalid_person",
    Storage: "weekly_storage_error",
  };
  for (const language of ["en", "hu"]) {
    for (const [code, field] of Object.entries(fields)) {
      assert.equal(typeof labels[language][field], "string", language + "." + field);
      assert.equal(toolErrorMessage(code, language, "weekly_review"), labels[language][field], code);
    }
  }
  const descriptions = {
    weekly_review: "description",
    weekly_person_id: "personId",
    weekly_date: "date",
    weekly_time_zone: "timeZone",
    weekly_comparison: "comparison",
    weekly_comparison_date: "comparisonDate",
  };
  for (const [field, schemaKey] of Object.entries(descriptions)) {
    assert.equal(typeof labels.en[field], "string", "en." + field);
    assert.equal(typeof labels.hu[field], "string", "hu." + field);
    assert.equal(translateDescription(labels.en[field], "hu"), labels.hu[field], field);
    const schema = {
      name: "weekly_review",
      description: field === "weekly_review" ? labels.en[field] : "Synthetic tool",
      inputSchema: {
        type: "object",
        properties: {
          [schemaKey]: {
            type: "string",
            ...(field === "weekly_review" ? {} : { description: labels.en[field] }),
          },
        },
      },
    };
    const localized = localizeToolSchemas([schema], "hu")[0];
    const description = field === "weekly_review"
      ? localized.description
      : localized.inputSchema.properties[schemaKey].description;
    assert.equal(description, labels.hu[field], field);
  }
});

test("Hungarian tool calls translate errors but preserve structured content and JSON text", async () => {
  const value = {
    id: 1,
    description: "Log current body weight in kilograms. Returns id, kg and loggedAtMs (Unix milliseconds).",
    title: "Synthetic",
  };
  const success = await call(
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } } },
    { language: "hu", stub: stubWith(async () => ({ ok: true, value })) },
  );
  assert.equal(success.json.result.isError, undefined);
  assert.deepEqual(success.json.result.structuredContent, value);
  assert.equal(success.json.result.content[0].text, JSON.stringify(value));

  const invalid = await call(
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "weight.log", arguments: {} } },
    { language: "hu" },
  );
  assert.equal(invalid.json.result.isError, true);
  assert.equal(invalid.json.result.structuredContent, undefined);
  assert.equal(
    invalid.json.result.content[0].text,
    labels.hu.cloud_tool_error_invalid_input,
  );

  const weightError = await call(
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } } },
    { language: "hu", stub: stubWith(async () => ({ ok: false, error: "InvalidWeight" })) },
  );
  assert.equal(weightError.json.result.isError, true);
  assert.equal(weightError.json.result.content[0].text, "A kg értékének pozitív, véges számnak kell lennie.");

  const unknownError = await call(
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } } },
    { language: "hu", stub: stubWith(async () => ({ ok: false, error: "Synthetic" })) },
  );
  assert.equal(unknownError.json.result.content[0].text, "Az eszköz futtatása sikertelen: Synthetic");

  const thrown = await call(
    { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } } },
    {
      language: "hu",
      stub: stubWith(async () => {
        throw new Error("synthetic");
      }),
    },
  );
  assert.equal(thrown.json.result.isError, true);
  assert.equal(thrown.json.result.content[0].text, labels.hu.weight_storage_error);
  assert.equal(rpcErrorMessage("toolExecutionFailed", "hu"), "Az eszköz végrehajtása sikertelen.");

  const englishError = await call(
    { jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "weight.log", arguments: { kg: 70 } } },
    { stub: stubWith(async () => ({ ok: false, error: "InvalidWeight" })) },
  );
  assert.equal(englishError.json.result.content[0].text, "kg must be positive and finite.");
});

test("Hungarian JSON-RPC protocol messages translate while codes and negotiation stay stable", async () => {
  const parse = await handleMcp(request("{bad"), { stub: stubWith(), person: "p" }, "hu");
  assert.equal(parse.status, 400);
  const parseJson = await parse.json();
  assert.equal(parseJson.error.code, -32700);
  assert.equal(parseJson.error.message, "Értelmezési hiba");

  const defaultParse = await handleMcp(request("{bad"), { stub: stubWith(), person: "p" });
  assert.equal(defaultParse.status, 400);
  assert.equal((await defaultParse.json()).error.message, "Parse error");

  const invalidRequest = await call({ jsonrpc: "1.0", id: 1, method: "ping" }, { language: "hu" });
  assert.equal(invalidRequest.json.error.code, -32600);
  assert.equal(invalidRequest.json.error.message, "Érvénytelen kérés");

  const invalidParams = await call({ jsonrpc: "2.0", id: 1, method: "tools/call" }, { language: "hu" });
  assert.equal(invalidParams.json.error.code, -32602);
  assert.equal(invalidParams.json.error.message, "Érvénytelen paraméterek");

  const missingMethod = await call({ jsonrpc: "2.0", id: 1, method: "missing" }, { language: "hu" });
  assert.equal(missingMethod.json.error.code, -32601);
  assert.equal(missingMethod.json.error.message, "A metódus nem található");

  const initialize = await call(
    { jsonrpc: "2.0", id: "init", method: "initialize", params: { protocolVersion: "2025-11-25" } },
    { language: "hu" },
  );
  assert.deepEqual(initialize.json.result, {
    protocolVersion: "2025-11-25",
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: "openhealth", version: "0.1.0" },
  });

  const unsupportedInitialize = await call(
    { jsonrpc: "2.0", id: "init-2", method: "initialize", params: { protocolVersion: "2099-01-01" } },
    { language: "hu" },
  );
  assert.equal(unsupportedInitialize.json.result.protocolVersion, "2025-11-25");

  const missingVersion = await call(
    { jsonrpc: "2.0", id: "init-3", method: "initialize", params: {} },
    { language: "hu" },
  );
  assert.equal(missingVersion.json.error.code, -32602);
  assert.equal(missingVersion.json.error.message, "Érvénytelen paraméterek");
});
