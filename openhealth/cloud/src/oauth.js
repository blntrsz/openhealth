import { getLanguage } from "./registry.js";
import { json, readText } from "./http.js";
import { active, digest, secret } from "./identity.js";
import { issueCode, exchangeCode, rotate, revoke, bearerEmail } from "./grants.js";
import { sessionEmail } from "./sessions.js";

// One public client and one resource per deployment. No client secrets or
// dynamic registration. Changing this registration requires retiring grants.
const CLIENT = "opencode";
const CALLBACK = "http://127.0.0.1:19876/callback";
const RESOURCE_METADATA = "/.well-known/oauth-protected-resource/mcp";
const OPAQUE = /^[A-Za-z0-9_-]{43}$/;
const FORM = "application/x-www-form-urlencoded";
const CONSENT_PROOF_VERSION = 2;
const invalid = (error = "invalid_request") => json({ error }, 400);

function fields(params, allowed) {
  const result = Object.create(null);
  for (const [key, value] of params) {
    if (!allowed.includes(key) || key in result || !value) return null;
    result[key] = value;
  }
  return result;
}

function metadata(origin) {
  return {
    issuer: origin,
    authorization_endpoint: origin + "/oauth/authorize",
    token_endpoint: origin + "/oauth/token",
    revocation_endpoint: origin + "/oauth/revoke",
    scopes_supported: ["mcp"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  };
}

function redirect(location, cookie) {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

const consentCookie = (nonce, ttl) =>
  `__Host-oh-consent=${nonce}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${ttl}`;

async function authorize(request, env, url) {
  const p = fields(url.searchParams, [
    "response_type",
    "client_id",
    "redirect_uri",
    "state",
    "resource",
    "scope",
    "code_challenge",
    "code_challenge_method",
  ]);
  if (
    !p ||
    p.client_id !== CLIENT ||
    p.redirect_uri !== CALLBACK ||
    p.response_type !== "code" ||
    !p.state ||
    p.state.length > 1024 ||
    p.code_challenge_method !== "S256" ||
    !OPAQUE.test(p.code_challenge ?? "")
  )
    return invalid();
  if (p.resource !== env.AUTH_ORIGIN + "/mcp") return invalid("invalid_target");
  if (p.scope !== undefined && p.scope !== "mcp") return invalid("invalid_scope");

  const email = await sessionEmail(request, env);
  if (!email || !(await active(env.REGISTRY, email))) {
    if (request.method !== "GET") return json({ error: "access_denied" }, 403);
    return redirect("/?authorize=" + encodeURIComponent(url.pathname + url.search));
  }

  // Bind the confirmation to the exact request, user, consent version and a
  // short-lived browser nonce. Opening a second prompt invalidates the first.
  const proof = (nonce) =>
    digest(JSON.stringify([CONSENT_PROOF_VERSION, nonce, email, url.href]));
  const legacyProof = (nonce) => digest(JSON.stringify([nonce, email, url.href]));
  if (request.method === "GET") {
    const hu = (await getLanguage(env.REGISTRY, email)) === "hu";
    const nonce = secret();
    const label = email.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return new Response(
      `<!doctype html><html lang="${hu ? "hu" : "en"}"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${hu ? "Az OpenCode csatlakoztatása" : "Connect OpenCode"} · OpenHealth</title><link rel="stylesheet" href="/app.css">
      <main class="wrap"><div id="auth"><section class="authcard">
      <p class="authKicker">OpenHealth · ${label}</p><h1>${hu ? "Csatlakoztatod az OpenCode-ot?" : "Connect OpenCode?"}</h1>
      <p class="authText">${hu ? "Az OpenCode minden olyan profilban, amelyhez hozzáférsz, olvashatja és módosíthatja az egészségügyi adatokat. Ez a kapcsolat nem jár le automatikusan; a hozzáférés visszavonásáig aktív marad. Csak akkor engedélyezd, ha te kezdeményezted a csatlakozást ezen az eszközön." : "OpenCode will be able to read and change health records in every profile you can access. This connection does not expire automatically; it stays active until access is revoked. Approve only if you started this connection on this device."}</p>
      <form method="post"><input type="hidden" name="proof" value="${await proof(nonce)}">
      <button class="authPrimary" name="decision" value="allow">${hu ? "Hozzáférés engedélyezése" : "Allow access"}</button>
      <button class="action" name="decision" value="deny">${hu ? "Mégse" : "Cancel"}</button></form>
      </section></div></main></html>`,
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Referrer-Policy": "same-origin",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": `default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' ${CALLBACK}`,
          "Set-Cookie": consentCookie(nonce, 300),
        },
      },
    );
  }
  const nonce = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-oh-consent=([\w-]{43})(?:;|$)/)?.[1];
  const body = fields(new URLSearchParams(await readText(request, FORM)), ["proof", "decision"]);
  if (!nonce || !body || !["allow", "deny"].includes(body.decision)) {
    return json({ error: "access_denied" }, 403);
  }
  if (body.proof !== (await proof(nonce))) {
    // Refresh a consent page issued before the proof was versioned instead of
    // honoring its stale 24-hour wording. Any other mismatch is rejected.
    if (body.proof === (await legacyProof(nonce))) {
      return redirect(url.pathname + url.search);
    }
    return json({ error: "access_denied" }, 403);
  }
  const callback = new URL(CALLBACK);
  callback.searchParams.set("state", p.state);
  callback.searchParams.set("iss", env.AUTH_ORIGIN);
  if (body.decision === "deny") callback.searchParams.set("error", "access_denied");
  else callback.searchParams.set("code", await issueCode(env, email, p.code_challenge));
  return redirect(callback.href, consentCookie("", 0));
}

async function token(request, env, revoking) {
  if (request.headers.has("Authorization")) return invalid("invalid_client");
  const params = new URLSearchParams(await readText(request, FORM));
  if (revoking) {
    const p = fields(params, ["client_id", "token", "token_type_hint"]);
    if (!p?.token || p.client_id !== CLIENT) return invalid();
    if (OPAQUE.test(p.token)) await revoke(env, p.token);
    return new Response(null, { headers: { "Cache-Control": "no-store" } });
  }
  const grant = params.get("grant_type");
  if (grant !== "authorization_code" && grant !== "refresh_token") return invalid("unsupported_grant_type");
  const code = grant === "authorization_code";
  const p = fields(params, [
    "grant_type",
    "client_id",
    "resource",
    "scope",
    ...(code ? ["code", "code_verifier", "redirect_uri"] : ["refresh_token"]),
  ]);
  if (!p) return invalid();
  if (p.client_id !== CLIENT) return invalid("invalid_client");
  if (p.resource !== env.AUTH_ORIGIN + "/mcp") return invalid("invalid_target");
  if (p.scope !== undefined && p.scope !== "mcp") return invalid("invalid_scope");
  if (
    code &&
    ((p.redirect_uri !== undefined && p.redirect_uri !== CALLBACK) ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(p.code_verifier ?? ""))
  )
    return invalid();
  if (!OPAQUE.test((code ? p.code : p.refresh_token) ?? "")) return invalid("invalid_grant");
  const result = code ? await exchangeCode(env, p.code, p.code_verifier) : await rotate(env, p.refresh_token);
  return result ? json(result, 200, { Pragma: "no-cache" }) : invalid("invalid_grant");
}

export async function oauthEndpoint(request, env, url) {
  const path = url.pathname;
  const get = request.method === "GET";
  if (get && path === "/.well-known/oauth-authorization-server") return json(metadata(env.AUTH_ORIGIN));
  if (get && (path === RESOURCE_METADATA || path === "/.well-known/oauth-protected-resource")) {
    return json({
      resource: env.AUTH_ORIGIN + "/mcp",
      authorization_servers: [env.AUTH_ORIGIN],
      scopes_supported: ["mcp"],
      bearer_methods_supported: ["header"],
    });
  }
  if (url.search.length > 4096) return invalid();
  if (request.method === "POST") {
    const origin = request.headers.get("Origin");
    if (origin !== env.AUTH_ORIGIN && (origin !== null || path === "/oauth/authorize")) {
      return json({ error: "access_denied" }, 403);
    }
    if (!url.search && (path === "/oauth/token" || path === "/oauth/revoke")) {
      return token(request, env, path === "/oauth/revoke");
    }
  }
  if (path === "/oauth/authorize" && (get || request.method === "POST")) return authorize(request, env, url);
  return json({ error: "not_found" }, 404);
}

export async function mcpIdentity(request, env) {
  const token = request.headers.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  const email = token && (await bearerEmail(env, token));
  if (email) return { email };
  return json({ error: "invalid_token" }, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${env.AUTH_ORIGIN}${RESOURCE_METADATA}", scope="mcp"`,
  });
}
