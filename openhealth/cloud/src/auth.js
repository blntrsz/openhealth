import { HttpError } from "./http.js";
export { HttpError };

const JWKS_TTL_MS = 5 * 60 * 1000;
const JWKS_FORCED_REFRESH_COOLDOWN_MS = 30 * 1000;
const JWKS_FETCH_TIMEOUT_MS = 5_000;
const jwksCache = new Map();

function unauthorized() {
  return new HttpError(401, "Unauthorized");
}

function authUnavailable() {
  return new HttpError(503, "AuthUnavailable");
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw unauthorized();
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJsonPart(part) {
  const bytes = decodeBase64Url(part);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const value = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw unauthorized();
  return value;
}

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function keysFromJwks(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") throw unauthorized();
  if (Array.isArray(value.keys)) return value.keys;
  if (typeof value.kty === "string") return [value];
  throw unauthorized();
}

function normalizeTeam(value) {
  if (typeof value !== "string") throw unauthorized();
  const team = value.trim().replace(/^https:\/\//i, "").replace(/\/+$/, "");
  if (!team) throw unauthorized();
  return team;
}

function expectedAudiences(value) {
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) throw unauthorized();
    if (text.startsWith("[")) {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw unauthorized();
      }
      if (!Array.isArray(parsed)) throw unauthorized();
      const values = parsed.filter((item) => typeof item === "string" && item.length > 0);
      if (values.length !== parsed.length || values.length === 0) throw unauthorized();
      return values;
    }
    const values = text.split(",").map((item) => item.trim()).filter(Boolean);
    if (values.length === 0) throw unauthorized();
    return values;
  }
  if (Array.isArray(value)) {
    const values = value.filter((item) => typeof item === "string" && item.length > 0);
    if (values.length !== value.length || values.length === 0) throw unauthorized();
    return values;
  }
  throw unauthorized();
}

function getJwksEntry(team) {
  let entry = jwksCache.get(team);
  if (!entry) {
    entry = {
      keys: [],
      retired: [],
      expiresAt: 0,
      refreshPromise: null,
      lastForcedRefreshAt: 0,
    };
    jwksCache.set(team, entry);
  }
  return entry;
}

function keyId(key) {
  return key && typeof key === "object" && typeof key.kid === "string" ? key.kid : null;
}

function activeKeys(entry, now) {
  entry.retired = entry.retired.filter((item) => item && item.expiresAt > now);
  const seen = new Set();
  const keys = [];
  for (const key of entry.keys) {
    const kid = keyId(key);
    if (kid !== null) {
      if (seen.has(kid)) continue;
      seen.add(kid);
    }
    keys.push(key);
  }
  for (const item of entry.retired) {
    const kid = keyId(item.key);
    if (kid !== null) {
      if (seen.has(kid)) continue;
      seen.add(kid);
    }
    keys.push(item.key);
  }
  return keys;
}

function storeFreshKeys(entry, freshKeys, now) {
  const freshById = new Map();
  for (const key of freshKeys) {
    const kid = keyId(key);
    if (kid !== null && !freshById.has(kid)) freshById.set(kid, key);
  }

  const retired = [];
  const retained = new Set();
  for (const item of entry.retired) {
    if (!item || item.expiresAt <= now) continue;
    const kid = keyId(item.key);
    if (kid !== null && freshById.has(kid)) continue;
    if (kid !== null && retained.has(kid)) continue;
    if (kid !== null) retained.add(kid);
    retired.push(item);
  }
  for (const key of entry.keys) {
    const kid = keyId(key);
    if (kid === null || freshById.has(kid) || retained.has(kid)) continue;
    retained.add(kid);
    retired.push({ key, expiresAt: now + JWKS_TTL_MS });
  }

  entry.keys = freshKeys;
  entry.retired = retired;
  entry.expiresAt = now + JWKS_TTL_MS;
}

async function fetchRemoteKeys(team) {
  let response;
  try {
    response = await fetch(`https://${team}/cdn-cgi/access/certs`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(JWKS_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw authUnavailable();
  }
  if (!response || !response.ok) {
    try {
      await response?.body?.cancel();
    } catch {}
    throw authUnavailable();
  }
  let parsed;
  try {
    parsed = await response.json();
  } catch {
    throw authUnavailable();
  }
  try {
    return keysFromJwks(parsed);
  } catch {
    throw authUnavailable();
  }
}

function findKey(keys, kid) {
  return keys.find((key) => key && typeof key === "object" && key.kid === kid) ?? null;
}

async function loadKeys(env, team, options = {}) {
  if (typeof env.ACCESS_JWKS === "string" && env.ACCESS_JWKS.trim() !== "") {
    let parsed;
    try {
      parsed = JSON.parse(env.ACCESS_JWKS);
    } catch {
      throw unauthorized();
    }
    return { keys: keysFromJwks(parsed), fetched: true };
  }

  const force = options.force === true;
  const entry = getJwksEntry(team);
  const now = Date.now();
  const cacheValid = entry.expiresAt > now;

  if (force) {
    if (entry.refreshPromise) {
      const keys = await entry.refreshPromise;
      return { keys, fetched: true };
    }
    if (cacheValid && now - entry.lastForcedRefreshAt < JWKS_FORCED_REFRESH_COOLDOWN_MS) {
      return { keys: activeKeys(entry, now), fetched: false };
    }
    entry.lastForcedRefreshAt = now;
  } else if (cacheValid) {
    // Serve cached keys, including overlap-retired keys, without blocking on a rotation refresh.
    return { keys: activeKeys(entry, now), fetched: false };
  } else if (entry.refreshPromise) {
    const keys = await entry.refreshPromise;
    return { keys, fetched: true };
  }

  const refreshPromise = (async () => {
    const freshKeys = await fetchRemoteKeys(team);
    const completedAt = Date.now();
    storeFreshKeys(entry, freshKeys, completedAt);
    return activeKeys(entry, completedAt);
  })();
  entry.refreshPromise = refreshPromise;
  try {
    const keys = await refreshPromise;
    return { keys, fetched: true };
  } finally {
    if (entry.refreshPromise === refreshPromise) entry.refreshPromise = null;
  }
}

function tokenFromRequest(request) {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (assertion && assertion.trim()) return assertion.trim();
  const authorization = request.headers.get("Authorization");
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match && match[1].trim()) return match[1].trim();
  }
  throw unauthorized();
}

function audienceMatches(claim, expected) {
  let claimValues;
  if (typeof claim === "string") claimValues = [claim];
  else if (Array.isArray(claim)) claimValues = claim.filter((item) => typeof item === "string");
  else throw unauthorized();
  if (claimValues.length === 0) throw unauthorized();
  return claimValues.some((item) => expected.includes(item));
}

export async function authenticateAccess(request, env) {
  try {
    const token = tokenFromRequest(request);
    const parts = token.split(".");
    if (parts.length !== 3) throw unauthorized();

    const header = decodeJsonPart(parts[0]);
    if (header.alg !== "RS256" || typeof header.kid !== "string" || header.kid.length === 0) {
      throw unauthorized();
    }

    const team = normalizeTeam(env.ACCESS_TEAM_DOMAIN);
    const expected = expectedAudiences(env.ACCESS_AUD);
    const initial = await loadKeys(env, team);
    let jwk = findKey(initial.keys, header.kid);
    if (!jwk && !initial.fetched) {
      const refreshed = await loadKeys(env, team, { force: true });
      jwk = findKey(refreshed.keys, header.kid);
    }
    if (!jwk || jwk.kty !== "RSA") throw unauthorized();

    let key;
    try {
      key = await crypto.subtle.importKey(
        "jwk",
        { kty: jwk.kty, n: jwk.n, e: jwk.e },
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"],
      );
    } catch {
      throw unauthorized();
    }

    const signature = decodeBase64Url(parts[2]);
    const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    let valid = false;
    try {
      valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signed);
    } catch {
      valid = false;
    }
    if (!valid) throw unauthorized();

    const payload = decodeJsonPart(parts[1]);
    const now = Date.now() / 1000;
    if (payload.iss !== `https://${team}`) throw unauthorized();
    if (!audienceMatches(payload.aud, expected)) throw unauthorized();
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp <= now) {
      throw unauthorized();
    }
    if (payload.nbf !== undefined) {
      if (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf) || payload.nbf > now) {
        throw unauthorized();
      }
    }
    if (typeof payload.email !== "string" || payload.email.trim().length === 0) {
      throw unauthorized();
    }
    return { email: payload.email.trim().toLowerCase() };
  } catch (error) {
    if (
      error instanceof HttpError &&
      (error.code === "Unauthorized" || error.code === "AuthUnavailable")
    ) {
      throw error;
    }
    throw unauthorized();
  }
}
