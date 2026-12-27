#!/usr/bin/env node
// Read-only MCP OAuth discovery smoke check. No credentials, login or registration.
import { pathToFileURL } from "node:url";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_REDIRECTS = 3;
const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "openhealth-check-oauth", version: "1" },
  },
};

export class DiscoveryError extends Error {
  constructor(message) {
    super(message);
    this.name = "DiscoveryError";
  }
}

function fail(message) {
  throw new DiscoveryError(message);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function isCloudflareAccessHost(hostname) {
  const host = String(hostname).toLowerCase();
  return host.length > ".cloudflareaccess.com".length &&
    host.endsWith(".cloudflareaccess.com");
}

export function allowedUrl(value, mcpUrl, base = mcpUrl) {
  let mcp;
  let url;
  try {
    mcp = new URL(mcpUrl);
    url = new URL(value, base instanceof URL ? base : new URL(base));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (url.origin === mcp.origin) return url;
  if (isCloudflareAccessHost(url.hostname) && (url.port === "" || url.port === "443")) {
    return url;
  }
  return null;
}

export function isTrustedUrl(value, mcpUrl, base = mcpUrl) {
  return allowedUrl(value, mcpUrl, base) !== null;
}

export function parseBearerChallenge(header) {
  if (typeof header !== "string") return null;
  const scheme = /(?:^|,)\s*Bearer(?:\s+|$)/i.exec(header);
  if (!scheme) return null;
  const rest = header.slice(scheme.index + scheme[0].length);
  const params = {};
  const param = /(?:^|,)\s*([A-Za-z_][A-Za-z0-9_-]*)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/y;
  let match;
  while ((match = param.exec(rest)) !== null) {
    const value = match[2] !== undefined
      ? match[2].replace(/\\(.)/g, "$1")
      : match[3];
    params[match[1].toLowerCase()] = value;
  }
  return params;
}

export function protectedResourceMetadataUrl(resource) {
  const url = new URL(resource);
  if (url.protocol !== "https:" || url.username || url.password) {
    fail("MCP resource URL must be https without credentials");
  }
  const path = url.pathname === "/" ? "" : url.pathname;
  return `${url.origin}/.well-known/oauth-protected-resource${path}`;
}

// RFC 8414 section 3.1: insert the well-known path before an issuer path.
export function authorizationServerMetadataUrl(issuer) {
  const url = new URL(issuer);
  if (url.protocol !== "https:" || url.username || url.password ||
      url.search || url.hash) {
    fail("authorization server issuer must be an https URL without query or fragment");
  }
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}/.well-known/oauth-authorization-server${path}`;
}

function parseResourceUrl(value) {
  if (typeof value !== "string") fail("MCP URL is required");
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`invalid MCP URL: ${value}`);
  }
  if (url.protocol !== "https:") fail("MCP URL must use https");
  if (url.username || url.password) fail("MCP URL must not contain credentials");
  url.hash = "";
  return url;
}

function canonicalResource(value) {
  if (typeof value !== "string") return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  url.hash = "";
  return url.href;
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    fail(`${label} is missing`);
  }
  return value;
}

async function readJsonResponse(response, label) {
  if (response.status !== 200) {
    try {
      await response.body?.cancel();
    } catch {}
    fail(`${label} returned HTTP ${response.status}`);
  }
  let text;
  try {
    const decoder = new TextDecoder();
    let bytes = 0;
    text = "";
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > MAX_BODY_BYTES) fail(`${label} response is too large`);
      text += decoder.decode(chunk, { stream: true });
    }
    text += decoder.decode();
  } catch (error) {
    if (error instanceof DiscoveryError) throw error;
    fail(`${label} response could not be read`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    fail(`${label} is not JSON`);
  }
  if (!isObject(value)) fail(`${label} must be a JSON object`);
  return value;
}

async function fetchJson(url, { mcpUrl, fetchImpl, timeoutMs, label }) {
  let current = url;
  for (let redirects = 0; ; redirects += 1) {
    let response;
    try {
      response = await fetchImpl(current.href, {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "omit",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      fail(`${label} request failed: ${error?.message ?? error}`);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      try {
        await response.body?.cancel();
      } catch {}
      if (!location) fail(`${label} redirected without Location`);
      if (redirects >= MAX_REDIRECTS) fail(`${label} redirected too many times`);
      const next = allowedUrl(location, mcpUrl, current);
      if (!next || next.origin !== current.origin) fail(`${label} redirect points to an untrusted URL`);
      current = next;
      continue;
    }
    return await readJsonResponse(response, label);
  }
}

function validateProtectedMetadata(metadata, mcpUrl) {
  const expectedResource = canonicalResource(mcpUrl);
  const actualResource = canonicalResource(metadata.resource);
  if (!actualResource || actualResource !== expectedResource) {
    fail(`protected metadata resource mismatch: ${metadata.resource}`);
  }
  if (!Array.isArray(metadata.authorization_servers) ||
      metadata.authorization_servers.length === 0) {
    fail("protected metadata has no authorization_servers");
  }
  return metadata.authorization_servers;
}

function validateAuthorizationMetadata(metadata, issuer, mcpUrl) {
  if (metadata.issuer !== issuer) {
    fail(`authorization server issuer mismatch: expected ${issuer}, got ${metadata.issuer}`);
  }
  for (const field of ["authorization_endpoint", "token_endpoint", "registration_endpoint"]) {
    // A same-origin issuer can use a pre-registered public client.
    if (field === "registration_endpoint" && metadata[field] === undefined &&
        issuer === new URL(mcpUrl).origin && metadata.token_endpoint_auth_methods_supported?.includes("none")) continue;
    const value = requireString(metadata[field], field);
    if (!URL.canParse(value) || allowedUrl(value, mcpUrl)?.origin !== new URL(issuer).origin) fail(`${field} is not a trusted https URL`);
  }
  if (!Array.isArray(metadata.response_types_supported) ||
      !metadata.response_types_supported.includes("code")) {
    fail("authorization server does not support the code response type");
  }
  if (metadata.grant_types_supported !== undefined &&
      (!Array.isArray(metadata.grant_types_supported) ||
       !metadata.grant_types_supported.includes("authorization_code"))) {
    fail("authorization server does not support the authorization_code grant");
  }
  if (!Array.isArray(metadata.code_challenge_methods_supported) ||
      !metadata.code_challenge_methods_supported.includes("S256")) {
    fail("authorization server does not advertise S256 PKCE");
  }
}

export async function checkOAuth(mcpUrl, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") fail("fetch is unavailable");
  const timeoutMs = options.timeoutMs ?? 10_000;
  const resource = parseResourceUrl(mcpUrl);
  const resourceUrl = resource.href;

  let challengeResponse;
  try {
    challengeResponse = await fetchImpl(resourceUrl, {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(INITIALIZE),
      credentials: "omit",
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    fail(`initialize request failed: ${error?.message ?? error}`);
  }
  const authenticate = challengeResponse.headers.get("www-authenticate");
  try {
    await challengeResponse.body?.cancel();
  } catch {}
  if (challengeResponse.status >= 300 && challengeResponse.status < 400) {
    fail(`unauthenticated initialize must not redirect (HTTP ${challengeResponse.status})`);
  }
  if (challengeResponse.status !== 401) {
    fail(`unauthenticated initialize expected HTTP 401, got ${challengeResponse.status}`);
  }
  const challenge = parseBearerChallenge(authenticate);
  if (!challenge) fail("unauthenticated initialize is missing a Bearer challenge");

  let protectedUrl;
  if (challenge.resource_metadata !== undefined) {
    if (challenge.resource_metadata.trim() === "") {
      fail("challenge resource_metadata is empty");
    }
    protectedUrl = allowedUrl(challenge.resource_metadata, resourceUrl, resource);
    if (!protectedUrl || protectedUrl.origin !== resource.origin) {
      fail(`challenge resource_metadata is untrusted: ${challenge.resource_metadata}`);
    }
  } else {
    const fallback = protectedResourceMetadataUrl(resourceUrl);
    protectedUrl = allowedUrl(fallback, resourceUrl, resource);
    if (!protectedUrl) fail("protected resource metadata URL is untrusted");
  }

  const protectedMetadata = await fetchJson(protectedUrl, {
    mcpUrl: resourceUrl,
    fetchImpl,
    timeoutMs,
    label: "protected resource metadata",
  });
  const servers = validateProtectedMetadata(protectedMetadata, resourceUrl);
  const issuers = servers.map((value) => {
    if (typeof value !== "string" || value.trim() === "") {
      fail("protected metadata contains an invalid authorization server");
    }
    const url = allowedUrl(value, resourceUrl, resource);
    if (!url) fail(`protected metadata lists an untrusted authorization server: ${value}`);
    if (url.search || url.hash) {
      fail(`authorization server issuer must not have query or fragment: ${value}`);
    }
    authorizationServerMetadataUrl(value);
    return { value, url };
  });

  let teamDomain = null;
  if (protectedMetadata.team_domain !== undefined) {
    const team = requireString(protectedMetadata.team_domain, "team_domain").trim().toLowerCase();
    if (!isCloudflareAccessHost(team) || /[\s/]/.test(team)) {
      fail("protected metadata team_domain is not a Cloudflare Access host");
    }
    if (!issuers.some(({ url }) => url.hostname === team)) {
      fail("protected metadata team_domain does not match authorization_servers");
    }
    teamDomain = team;
  }

  const chosen = (teamDomain && issuers.find(({ url }) => url.hostname === teamDomain)) ||
    issuers.find(({ url }) => isCloudflareAccessHost(url.hostname)) ||
    issuers[0];
  if (options.expectedIssuer && chosen.value !== options.expectedIssuer) {
    fail("unexpected issuer for this deployment");
  }
  const metadataUrlText = authorizationServerMetadataUrl(chosen.value);
  const metadataUrl = allowedUrl(metadataUrlText, resourceUrl, resource);
  if (!metadataUrl) fail("authorization server metadata URL is untrusted");

  const authorizationMetadata = await fetchJson(metadataUrl, {
    mcpUrl: resourceUrl,
    fetchImpl,
    timeoutMs,
    label: "authorization server metadata",
  });
  validateAuthorizationMetadata(authorizationMetadata, chosen.value, resourceUrl);

  return {
    resource: resourceUrl,
    challengeStatus: challengeResponse.status,
    protectedResourceMetadataUrl: protectedUrl.href,
    authorizationServers: issuers.map(({ value }) => value),
    issuer: chosen.value,
    authorizationServerMetadataUrl: metadataUrl.href,
    registrationEndpoint: authorizationMetadata.registration_endpoint,
    codeChallengeMethodsSupported: authorizationMetadata.code_challenge_methods_supported,
  };
}

async function main() {
  const mcpUrl = process.argv[2];
  if (!mcpUrl || process.argv.length > 4) {
    console.error("Usage: node scripts/check-oauth.mjs https://host/mcp [expected-issuer]");
    process.exitCode = 2;
    return;
  }
  try {
    const result = await checkOAuth(mcpUrl, { expectedIssuer: process.argv[3] });
    console.log(`OK ${result.resource}`);
    console.log(`  challenge: ${result.challengeStatus} Bearer`);
    console.log(`  protected metadata: ${result.protectedResourceMetadataUrl}`);
    console.log(`  issuer: ${result.issuer}`);
    console.log(`  AS metadata: ${result.authorizationServerMetadataUrl}`);
    console.log(`  PKCE: ${result.codeChallengeMethodsSupported.join(", ")}`);
    console.log(`  registration: ${result.registrationEndpoint ?? "pre-registered client"}`);
  } catch (error) {
    console.error(`FAIL ${error?.message ?? error}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
