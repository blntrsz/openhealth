import { authenticateAccess, HttpError } from "./auth.js";
import { resolveMembership } from "./registry.js";
import { TenantStore } from "./tenant.js";
import { handleMcp, readRequestBody } from "./mcp.js";

export { TenantStore };

const VIEW_FIELDS = new Set(["view", "cursor", "start", "end", "report"]);
const API_SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
const DASHBOARD_SECURITY_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
};

function securityHeaders(extra = {}) {
  return { ...extra, ...API_SECURITY_HEADERS };
}

function jsonResponse(value, status = 200) {
  return Response.json(value, { status, headers: securityHeaders() });
}

function errorResponse(status, error) {
  return jsonResponse({ error }, status);
}

function withHeaders(response, headers) {
  const merged = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) merged.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: merged,
  });
}

function failStatus(code) {
  if (typeof code === "string" && code.startsWith("Invalid")) return 400;
  switch (code) {
    case "NotFound":
      return 404;
    case "Conflict":
      return 409;
    case "TooLarge":
      return 413;
    case "Storage":
      return 503;
    default:
      return 400;
  }
}

async function readView(request) {
  const bytes = await readRequestBody(request);

  let body;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "InvalidRequest");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "InvalidRequest");
  }

  for (const key of Object.keys(body)) {
    if (!VIEW_FIELDS.has(key)) throw new HttpError(400, "InvalidRequest");
  }
  if (typeof body.view !== "string") throw new HttpError(400, "InvalidRequest");
  for (const field of ["cursor", "start", "end", "report"]) {
    if (Object.hasOwn(body, field) && body[field] !== null && typeof body[field] !== "string") {
      throw new HttpError(400, "InvalidRequest");
    }
  }
  return body;
}

async function viewResult(query, stub, person) {
  const cursor = query.cursor ?? null;
  switch (query.view) {
    case "settings":
      return { connected: true };
    case "weight":
      return await stub.weightList(person, cursor);
    case "meals":
      return await stub.mealList(
        person,
        {
          kind: "diary",
          start: query.start ?? null,
          end: query.end ?? null,
          type: null,
        },
        cursor,
        25,
      );
    case "summary":
      return await stub.mealSummary(person, query.start ?? "", query.end ?? "", null);
    case "labs":
      return await stub.labList(person, { kind: "reports" }, cursor, 25);
    case "flagged":
      return await stub.labList(person, { kind: "flagged" }, cursor, 25);
    case "report":
      return await stub.labGet(person, query.report ?? "");
    default:
      throw new HttpError(400, "InvalidView");
  }
}

async function handleView(request, stub, person) {
  const query = await readView(request);
  const result = await viewResult(query, stub, person);
  if (result && typeof result === "object" && typeof result.ok === "boolean") {
    if (!result.ok) {
      const code = typeof result.error === "string" ? result.error : "InvalidRequest";
      return errorResponse(failStatus(code), code);
    }
    return jsonResponse(result.value);
  }
  return jsonResponse(result);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/health") {
        return jsonResponse({ ok: true });
      }

      const { email } = await authenticateAccess(request, env);
      const membership = await resolveMembership(
        env.REGISTRY,
        email,
        request.headers.get("X-OpenHealth-Person"),
      );
      if (!membership) return errorResponse(403, "Forbidden");

      const stub = env.TENANT.getByName(membership.tenantId);
      const person = membership.personId;

      if (request.method === "POST" && url.pathname === "/api/view") {
        return await handleView(request, stub, person);
      }
      if (url.pathname === "/mcp") {
        return await handleMcp(request, { stub, person });
      }
      if (request.method === "GET" || request.method === "HEAD") {
        if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
          const asset = await env.ASSETS.fetch(request);
          return withHeaders(asset, DASHBOARD_SECURITY_HEADERS);
        }
        return errorResponse(404, "NotFound");
      }
      return errorResponse(404, "NotFound");
    } catch (error) {
      if (error instanceof HttpError) {
        return errorResponse(error.status, error.code);
      }
      return errorResponse(500, "Internal");
    }
  },
};
