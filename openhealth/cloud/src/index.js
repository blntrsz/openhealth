import { authenticateAccess, HttpError } from "./auth.js";
import {
  accountStatus,
  getLanguage,
  registerAccount,
  resolveMembership,
  setLanguage,
} from "./registry.js";
import { handleSession, refreshSessionResponse, sessionForRequest } from "./sessions.js";
import { mcpIdentity, oauthEndpoint } from "./oauth.js";
import { TenantStore } from "./tenant.js";
import { readJson, readRequestBody } from "./http.js";
import { handleMcp } from "./mcp.js";

export { TenantStore };

const VIEW_FIELDS = new Set([
  "view", "cursor", "start", "end", "report", "biomarker", "limit",
  "date", "timeZone", "comparison", "comparisonDate",
]);
const WEEKLY_QUERY_FIELDS = ["date", "timeZone", "comparison", "comparisonDate"];
const LANGUAGE_VALUES = new Set(["en", "hu"]);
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

const TRANSIENT_STORAGE_PATTERNS = [
  /database is locked/i,
  /sqlite_busy/i,
  /sqlite_locked/i,
  /too many requests/i,
  /overloaded/i,
  /temporarily unavailable/i,
  /service unavailable/i,
  /\b(?:request|operation|connection) timed out\b/i,
  /\btimeout\b/i,
  /connection (?:reset|refused|closed|lost)/i,
  /network (?:error|connection|timeout)/i,
  /fetch failed/i,
  /durable object.*(?:reset|unavailable|overloaded)/i,
  /storage (?:operation )?(?:failed|unavailable)/i,
  /d1_error:.*(?:internal|temporary|transient|busy|locked|timeout)/i,
];

function isTransientStorageError(error) {
  if (!error || typeof error !== "object") return false;
  if (error.retryable === true || error.transient === true) return true;
  if (error.status === 429 || error.status === 503 || error.status === 504) return true;
  if (error.name === "TimeoutError" || error.name === "AbortError") return true;
  const message = typeof error.message === "string" ? error.message : "";
  return TRANSIENT_STORAGE_PATTERNS.some((pattern) => pattern.test(message));
}

function jsonResponse(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: securityHeaders(headers) });
}

function errorResponse(status, error, headers = {}) {
  const extra = status === 503 ? { "Retry-After": "1", ...headers } : headers;
  return jsonResponse({ error }, status, extra);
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
  for (const field of [
    "cursor", "start", "end", "report", "biomarker",
    "date", "timeZone", "comparison", "comparisonDate",
  ]) {
    if (Object.hasOwn(body, field) && body[field] !== null && typeof body[field] !== "string") {
      throw new HttpError(400, "InvalidRequest");
    }
  }
  if (Object.hasOwn(body, "limit") &&
      (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > 100)) {
    throw new HttpError(400, "InvalidRequest");
  }
  return body;
}

async function viewResult(query, stub, person) {
  const cursor = query.cursor ?? null;
  switch (query.view) {
    case "settings":
      return { connected: true };
    case "weight": {
      if (cursor !== null && (!/^[1-9]\d*$/.test(cursor) || !Number.isSafeInteger(Number(cursor)))) {
        throw new HttpError(400, "InvalidCursor");
      }
      return stub.tool(person, "weight.list", { cursor: cursor === null ? null : Number(cursor) });
    }
    case "meals":
      return stub.tool(person, "meal.list", { from: query.start, to: query.end, cursor, limit: 25 });
    case "summary":
      return stub.tool(person, "meal.summary", { from: query.start, to: query.end });
    case "workouts":
      return stub.tool(person, "list_workouts", { day: query.start, cursor, limit: 100 });
    case "labs":
    case "flagged":
      return stub.tool(person, query.view === "labs" ? "lab.list" : "lab.flagged", { cursor, limit: 25 });
    case "report":
      return stub.tool(person, "lab.get", { reportId: query.report });
    case "biomarkers":
      return stub.tool(person, "lab.biomarkers", { cursor, limit: query.limit ?? 25 });
    case "trend": {
      if (typeof query.biomarker !== "string") throw new HttpError(400, "InvalidInput");
      return stub.tool(person, "lab.trend", {
        biomarker: query.biomarker,
        cursor,
        limit: query.limit ?? 25,
      });
    }
    case "medications":
      return stub.tool(person, "medication_regimens", { status: "all" });
    case "medicationSchedule":
      return stub.tool(person, "medication_schedule", { from: query.start, to: query.end });
    case "medicationHistory":
      return stub.tool(person, "medication_history", {
        from: query.start,
        to: query.end,
        cursor: query.cursor ?? null,
        limit: 100,
      });
    case "medicationAdherence":
      return stub.tool(person, "medication_adherence", { from: query.start, to: query.end });
    case "weekly": {
      const args = {};
      for (const field of WEEKLY_QUERY_FIELDS) {
        if (Object.hasOwn(query, field) && query[field] !== null) args[field] = query[field];
      }
      return stub.tool(person, "weekly_review", args);
    }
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

async function readLanguage(request) {
  const body = await readJson(request);
  if (Object.keys(body).length !== 1 || !LANGUAGE_VALUES.has(body.language)) {
    throw new HttpError(400, "InvalidRequest");
  }
  return body.language;
}

const FAVORITE_FIELDS = new Set(["biomarker", "favorite"]);

async function readLabFavorite(request) {
  const contentType = request.headers.get("Content-Type");
  if (contentType === null || contentType.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw new HttpError(415, "UnsupportedMediaType");
  }
  const bytes = await readRequestBody(request, 1024);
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
    if (!FAVORITE_FIELDS.has(key)) throw new HttpError(400, "InvalidRequest");
  }
  if (typeof body.biomarker !== "string" || body.biomarker.trim().length === 0 ||
      typeof body.favorite !== "boolean") {
    throw new HttpError(400, "InvalidRequest");
  }
  return { biomarker: body.biomarker, favorite: body.favorite };
}

async function handleLabFavorite(request, url, stub, person) {
  if (url.search) return errorResponse(400, "InvalidRequest");
  if (request.method !== "POST") return errorResponse(405, "MethodNotAllowed");
  if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("X-OpenHealth") !== "write") {
    return errorResponse(403, "Forbidden");
  }
  const body = await readLabFavorite(request);
  const result = await stub.tool(person, "lab.favorite", body);
  if (result && typeof result === "object" && typeof result.ok === "boolean") {
    if (!result.ok) {
      const code = typeof result.error === "string" ? result.error : "InvalidRequest";
      return errorResponse(failStatus(code), code);
    }
  }
  return jsonResponse({ biomarker: body.biomarker, favorite: body.favorite });
}

async function handleLanguage(request, env, url, email, membership) {
  if (url.search) return errorResponse(400, "InvalidRequest");
  if (request.method === "GET") {
    return jsonResponse({ language: await getLanguage(env.REGISTRY, email) });
  }
  if (request.method !== "POST") return errorResponse(405, "MethodNotAllowed");
  if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("X-OpenHealth") !== "write") {
    return errorResponse(403, "Forbidden");
  }
  const language = await readLanguage(request);
  await setLanguage(env.REGISTRY, email, language, {
    membership,
    requireInvite: env.AUTH_MODE === "openhealth",
  });
  return jsonResponse({ language });
}

async function handleAccount(request, env, url, email) {
  const owned = env.AUTH_MODE === "openhealth";
  if (!owned && !request.headers.get("Cf-Access-Jwt-Assertion")?.trim()) return errorResponse(401, "Unauthorized");
  const registering = url.pathname === "/api/register";
  if (request.method !== (registering ? "POST" : "GET")) return errorResponse(405, "MethodNotAllowed");
  if (request.headers.has("X-OpenHealth-Person") || url.search) return errorResponse(400, "InvalidRequest");
  if (registering) {
    if (request.headers.get("Origin") !== url.origin || request.headers.get("X-OpenHealth") !== "register") {
      return errorResponse(403, "Forbidden");
    }
    if (request.body !== null && request.headers.get("Content-Length") !== "0") return errorResponse(400, "InvalidRequest");
    await registerAccount(env.REGISTRY, email, owned);
  }
  const status = await accountStatus(env.REGISTRY, email);
  if (registering && status !== "active") return errorResponse(403, "Forbidden");
  return jsonResponse(owned ? { email, status, auth: "openhealth" } : { email, status });
}

async function firstParty(request, env, url, ctx) {
  const path = url.pathname;
  if (env.AUTH_ORIGIN !== url.origin || url.protocol !== "https:" ||
      typeof env.AUTH_SECRET !== "string" || env.AUTH_SECRET.length < 32 ||
      !env.AUTH_FROM || typeof env.EMAIL?.send !== "function") {
    return errorResponse(503, "AuthUnavailable");
  }
  if (path.startsWith("/oauth/") || path.startsWith("/.well-known/")) {
    return oauthEndpoint(request, env, url);
  }
  if (path.startsWith("/auth/")) {
    if (url.search || request.headers.get("Origin") !== env.AUTH_ORIGIN ||
        request.headers.get("X-OpenHealth") !== "auth") return errorResponse(403, "Forbidden");
    return handleSession(request, env, ctx);
  }
  if (path === "/mcp") return mcpIdentity(request, env);
  if (isShell(request, path)) return shell(request, env);
  if (
    (path === "/api/view" && (request.headers.get("Origin") !== env.AUTH_ORIGIN ||
      request.headers.get("X-OpenHealth") !== "read")) ||
    (path === "/api/language" && request.method === "POST" &&
      (request.headers.get("Origin") !== env.AUTH_ORIGIN ||
        request.headers.get("X-OpenHealth") !== "write")) ||
    (path === "/api/lab-favorite" &&
      (request.headers.get("Origin") !== env.AUTH_ORIGIN ||
        request.headers.get("X-OpenHealth") !== "write"))
  ) return errorResponse(403, "Forbidden");

  const session = await sessionForRequest(request, env);
  if (session) return { email: session.email, session };
  if (path === "/api/account" && request.method === "GET") {
    return jsonResponse({ status: "signed_out", auth: "openhealth" });
  }
  return errorResponse(401, "Unauthorized");
}

function isShell(request, path) {
  return ["GET", "HEAD"].includes(request.method) &&
    ["/", "/app.css", "/app.js", "/labels.js"].includes(path);
}

async function shell(request, env) {
  return withHeaders(await env.ASSETS.fetch(request), DASHBOARD_SECURITY_HEADERS);
}

async function routeAuthenticated(request, env, url, email) {
  if (url.pathname === "/api/account" || url.pathname === "/api/register") {
    return await handleAccount(request, env, url, email);
  }
  // The static shell contains no records. New invitees need it to register.
  if (isShell(request, url.pathname)) return await shell(request, env);
  const membership = await resolveMembership(
    env.REGISTRY,
    email,
    request.headers.get("X-OpenHealth-Person"),
  );
  if (!membership) return errorResponse(403, "Forbidden");

  const tenants = env.TENANT.jurisdiction("eu");
  const stub = tenants.get(tenants.idFromName(membership.tenantId));
  const person = membership.personId;

  if (request.method === "POST" && url.pathname === "/api/view") {
    return await handleView(request, stub, person);
  }
  if (url.pathname === "/api/lab-favorite") {
    return await handleLabFavorite(request, url, stub, person);
  }
  if (url.pathname === "/api/language") {
    return await handleLanguage(request, env, url, email, membership);
  }
  if (url.pathname === "/mcp") {
    const language = await getLanguage(env.REGISTRY, email);
    return await handleMcp(request, { stub, person }, language);
  }
  if (request.method === "GET" || request.method === "HEAD") {
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      const asset = await env.ASSETS.fetch(request);
      return withHeaders(asset, DASHBOARD_SECURITY_HEADERS);
    }
    return errorResponse(404, "NotFound");
  }
  return errorResponse(404, "NotFound");
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/health") {
        return jsonResponse({ ok: true });
      }

      // Choose one identity authority. Never retry a rejected credential in another mode.
      if (env.AUTH_MODE && !["access", "openhealth"].includes(env.AUTH_MODE)) {
        return errorResponse(503, "AuthUnavailable");
      }
      const identity = env.AUTH_MODE === "openhealth"
        ? await firstParty(request, env, url, ctx)
        : await authenticateAccess(request, env);
      if (identity instanceof Response) return identity;
      const response = await routeAuthenticated(request, env, url, identity.email);
      if (!url.pathname.startsWith("/api/")) return response;
      return refreshSessionResponse(response, identity.session);
    } catch (error) {
      if (error instanceof HttpError) {
        return errorResponse(error.status, error.code);
      }
      if (isTransientStorageError(error)) {
        return errorResponse(503, "Storage");
      }
      return errorResponse(500, "Internal");
    }
  },
};
