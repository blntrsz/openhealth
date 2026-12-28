import { HttpError, readRequestBody } from "./http.js";
export { readRequestBody, MAX_BODY_BYTES } from "./http.js";
import { dispatchTool } from "./handlers.js";
import { toolSchemas } from "./tool-schemas.js";
import { parseRpc } from "./parse-rpc.js";

const MAX_BATCH_MESSAGES = 100;
const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2025-06-18", "2025-11-25"]);
const LATEST_PROTOCOL_VERSION = "2025-11-25";
const TOOL_NAMES = new Set(toolSchemas.map((tool) => tool.name));
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const METHOD_NOT_ALLOWED_HEADERS = { ...NO_STORE_HEADERS, Allow: "POST" };

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function acceptsJsonResponse(request) {
  const accept = request.headers.get("Accept");
  if (accept === null || accept.trim() === "") return true;
  for (const part of accept.split(",")) {
    const [rawType, ...rawParams] = part.split(";");
    const type = rawType.trim().toLowerCase();
    if (!type) continue;
    let quality = 1;
    for (const rawParam of rawParams) {
      const match = /^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(rawParam);
      if (match) {
        const parsed = Number(match[1]);
        if (Number.isFinite(parsed)) quality = parsed;
      }
    }
    if (quality <= 0) continue;
    if (
      type === "*/*" ||
      type === "application/*" ||
      type === "application/json" ||
      type === "text/event-stream"
    ) {
      return true;
    }
  }
  return false;
}

function hasJsonContentType(request) {
  const contentType = request.headers.get("Content-Type");
  if (contentType === null) return false;
  return contentType.split(";", 1)[0].trim().toLowerCase() === "application/json";
}

function originAllowed(request) {
  const origin = request.headers.get("Origin");
  if (origin === null) return true;
  let expected;
  try {
    expected = new URL(request.url).origin;
  } catch {
    return false;
  }
  return origin.trim() === expected;
}

function protocolHeaderValid(request) {
  const protocolVersion = request.headers.get("MCP-Protocol-Version");
  if (protocolVersion === null) return true;
  return SUPPORTED_PROTOCOL_VERSIONS.has(protocolVersion.trim());
}

function errorMessage(code) {
  switch (code) {
    case "InvalidPerson":
      return "Provide a nonblank personId without surrounding whitespace.";
    case "InvalidWeight":
      return "kg must be positive and finite.";
    case "InvalidInput":
      return "Invalid input. Check identifiers and fields against the tool schema.";
    case "InvalidTime":
      return "Use RFC 3339 timestamps with an offset, or YYYY-MM-DD dates with from before to.";
    case "InvalidDate":
      return "Use valid YYYY-MM-DD dates within supported bounds, with start not after end.";
    case "InvalidTimeZone":
      return "Use an explicit supported IANA time zone identifier.";
    case "InvalidDose":
      return "Provide a positive dose amount and a nonblank dose unit.";
    case "InvalidSchedule":
      return "Provide 1 to 8 unique HH:MM times and valid schedule weekdays, start and end dates.";
    case "InvalidOccurrence":
      return "Invalid occurrenceId. Use <regimenId>:<YYYY-MM-DD>:<HH:MM>.";
    case "InvalidDecimal":
      return "Expected an exact decimal string with a dot and no exponent.";
    case "InvalidRange":
      return "Invalid reference range.";
    case "InvalidObservation":
      return "Check observation ids, values and flags.";
    case "InvalidLink":
      return "Links must reference a different row in the same report.";
    case "InvalidNutrition":
      return "Check nutritional values per 100 g.";
    case "InvalidQuantity":
      return "Provide a positive quantity in a supported unit.";
    case "MissingDensity":
      return "Volume needs ingredient density in g/ml. Otherwise use grams.";
    case "MissingYield":
      return "Provide finished recipe weight or use a defined serving or batch fraction.";
    case "UnknownPortion":
      return "Unknown portion for this revision.";
    case "Overflow":
      return "Quantity exceeds decimal calculation limits.";
    case "TooLarge":
      return "Request exceeds size, observation, date span or result limits.";
    case "NotFound":
      return "No matching record, regimen, occurrence or report was found for this person.";
    case "Conflict":
      return "Conflicting write, active outcome or stale revision. Review the current data before retrying.";
    case "InvalidCursor":
      return "Invalid cursor for this person or record stream.";
    case "Storage":
      return "Database operation failed.";
    default:
      return `Tool failed: ${code}`;
  }
}

function rpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function jsonResponse(payload, status = 200) {
  return Response.json(payload, { status, headers: NO_STORE_HEADERS });
}

function accepted() {
  return new Response(null, { status: 202, headers: NO_STORE_HEADERS });
}

async function processMessage(message, { stub, person }) {
  if (!isObject(message) || message.jsonrpc !== "2.0" ||
      (Object.hasOwn(message, "id") && message.id !== null &&
       typeof message.id !== "string" && !Number.isSafeInteger(message.id))) {
    return rpcError(null, -32600, "Invalid Request");
  }

  if (!Object.prototype.hasOwnProperty.call(message, "id")) {
    return null;
  }

  const id = message.id;
  if (typeof message.method !== "string" || message.method.length === 0) {
    return rpcError(id, -32600, "Invalid Request");
  }

  const method = message.method;

  if (method === "initialize") {
    if (!isObject(message.params)) {
      return rpcError(id, -32602, "Invalid params");
    }
    const requested = message.params.protocolVersion;
    if (typeof requested !== "string" || requested.length === 0) {
      return rpcError(id, -32602, "Invalid params");
    }
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requested)
      ? requested
      : LATEST_PROTOCOL_VERSION;
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "openhealth", version: "0.1.0" },
      },
    };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: toolSchemas } };
  }

  if (method === "tools/call") {
    if (!isObject(message.params)) {
      return rpcError(id, -32602, "Invalid params");
    }
    const name = message.params.name;
    const args = message.params.arguments;
    if (typeof name !== "string" || !TOOL_NAMES.has(name)) {
      return rpcError(id, -32602, "Invalid params");
    }
    if (args !== undefined && !isObject(args)) {
      return rpcError(id, -32602, "Invalid params");
    }

    try {
      const envelope = await dispatchTool(stub, person, name, args);
      if (envelope && envelope.ok === true) {
        const value = envelope.value;
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: value === undefined ? "null" : JSON.stringify(value),
              },
            ],
            structuredContent: value,
          },
        };
      }
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [
            { type: "text", text: errorMessage(envelope?.error) },
          ],
        },
      };
    } catch {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: "Tool execution failed." }],
        },
      };
    }
  }

  return rpcError(id, -32601, "Method not found");
}

export async function handleMcp(request, { stub, person }) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: METHOD_NOT_ALLOWED_HEADERS });
  }
  if (!originAllowed(request)) {
    return new Response(null, { status: 403, headers: NO_STORE_HEADERS });
  }
  if (!acceptsJsonResponse(request)) {
    return new Response(null, { status: 406, headers: NO_STORE_HEADERS });
  }
  if (!hasJsonContentType(request)) {
    return new Response(null, { status: 415, headers: NO_STORE_HEADERS });
  }
  if (!protocolHeaderValid(request)) {
    return new Response(null, { status: 400, headers: NO_STORE_HEADERS });
  }

  let bytes;
  try {
    bytes = await readRequestBody(request);
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json(
        { error: error.code },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  let parsed;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    parsed = parseRpc(text);
  } catch {
    return jsonResponse(rpcError(null, -32700, "Parse error"), 400);
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return jsonResponse(rpcError(null, -32600, "Invalid Request"), 400);
    if (parsed.length > MAX_BATCH_MESSAGES) {
      return Response.json(
        { error: "TooLarge" },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }
    const responses = [];
    for (const message of parsed) {
      const response = await processMessage(message, { stub, person });
      if (response !== null) responses.push(response);
    }
    if (responses.length === 0) return accepted();
    return jsonResponse(responses);
  }

  const response = await processMessage(parsed, { stub, person });
  if (response === null) return accepted();
  return jsonResponse(response);
}
