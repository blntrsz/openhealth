import test from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "../src/mcp.js";
import { toolSchemas } from "../src/tool-schemas.js";
import { validateToolInput } from "../src/schema-validation.js";
import {
  localizeToolSchemas,
  normalizeLanguage,
  rpcErrorMessage,
  toolErrorMessage,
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
  assert.equal(hungarianTools.length, 44);
  assert.deepEqual(withoutDescriptions(hungarianTools), withoutDescriptions(englishTools));

  const englishDescriptions = descriptions(englishTools);
  const hungarianDescriptions = descriptions(hungarianTools);
  const localizedDescriptions = descriptions(localizeToolSchemas(toolSchemas, "hu"));
  assert.equal(englishDescriptions.length, 343);
  assert.equal(hungarianDescriptions.length, englishDescriptions.length);
  for (let i = 0; i < englishDescriptions.length; i += 1) {
    assert.notEqual(hungarianDescriptions[i], englishDescriptions[i]);
    assert.equal(hungarianDescriptions[i], localizedDescriptions[i]);
  }
  assert.equal(
    hungarianTools.find((tool) => tool.name === "weight.log").description,
    "Rögzíti az aktuális testsúlyt kilogrammban. A visszaadott mezők: id, kg és loggedAtMs (Unix-idő ezredmásodpercben).",
  );
  assert.equal(toolSchemas[0].description, englishDescriptions[0], "source schemas stay unchanged");
  assert.equal(validateToolInput("meal.log", {}), false);
  assert.equal(validateToolInput("weight.log", { kg: 70 }), true);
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
    "Érvénytelen bemenet. Ellenőrizd az azonosítókat és a mezőket az eszköz sémája alapján.",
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
  assert.equal(thrown.json.result.content[0].text, "Az adatbázis-művelet sikertelen.");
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
