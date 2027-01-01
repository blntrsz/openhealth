import { getLanguage } from "./registry.js";
import { verificationMail } from "./verification-mail.js";
import { json, readJson } from "./http.js";
import { digest, invited, secret } from "./identity.js";

const SESSION_COOKIE = "__Host-oh-session";
const CHALLENGE_COOKIE = "__Host-oh-challenge";
const OTP_TTL_MS = 10 * 60 * 1000;
const CHALLENGE_MAX_AGE_SECONDS = OTP_TTL_MS / 1000;
// expires_at is a non-null epoch-millisecond timestamp. -1 marks a browser
// session that does not expire server-side, matching the OAuth grant convention.
const NO_EXPIRY = -1;
const SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const RESEND_COOLDOWN_MS = 60 * 1000;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_EMAIL_SENDS = 5;
const MAX_IP_SENDS = 20;
const MAX_ATTEMPTS = 5;
export const EMAIL_SEND_TIMEOUT_MS = 5_000;
// Explicit delivery state is carried by the send_id prefix. Every attempt,
// including failed, timed-out, crashed or stale pending sends, keeps counting
// toward the original IP/email quotas until the normal window prunes it.
const PENDING_SEND_PREFIX = "p:";
const DELIVERED_SEND_PREFIX = "d:";
const FAILED_SEND_PREFIX = "f:";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const EMAIL_PATTERN = /^[^\s@\x00-\x1f<>;,]+@[^\s@\x00-\x1f<>;,]+\.[^\s@\x00-\x1f<>;,]+$/;
const encoder = new TextEncoder();

function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

function clientIp(request) {
  const cloudflareIp = request.headers.get("CF-Connecting-IP");
  if (cloudflareIp && cloudflareIp.trim()) return cloudflareIp.trim().slice(0, 128);
  return "unknown";
}

function cookieValue(request, name) {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    let value = part.slice(separator + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    return value || null;
  }
  return null;
}

function serializeCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function otpFor(secretValue, email, challenge, expiresAt) {
  if (typeof secretValue !== "string" || secretValue.length === 0) throw new Error("InvalidAuthSecret");
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secretValue),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const base = `openhealth:otp:v1\0${email}\0${challenge}\0${expiresAt}`;
  const limit = Math.floor(0x1000000 / 900000) * 900000;
  for (let counter = 0; counter < 32; counter += 1) {
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${base}\0${counter}`)));
    const value = (mac[0] << 16) | (mac[1] << 8) | mac[2];
    if (value < limit) return String(100000 + (value % 900000));
  }
  throw new Error("OTP");
}

function invalidCode() {
  return json({ error: "InvalidCode" }, 400);
}

export async function withTimeout(run, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(run),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timeout")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function markSendState(db, pendingId, stateId) {
  return db
    .prepare("UPDATE auth_send_events SET send_id = ? WHERE send_id = ?")
    .bind(stateId, pendingId)
    .run();
}

async function requestCode(request, env, ctx) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: "InvalidRequest" }, 400);

  const db = env.REGISTRY;
  const now = Date.now();
  const challenge = secret();
  const challengeDigest = await digest(challenge);
  const expiresAt = now + OTP_TTL_MS;
  const sendToken = crypto.randomUUID();
  const sendId = PENDING_SEND_PREFIX + sendToken;
  const deliveredSendId = DELIVERED_SEND_PREFIX + sendToken;
  const failedSendId = FAILED_SEND_PREFIX + sendToken;
  const ip = await digest(env.AUTH_SECRET + "\0ip\0" + clientIp(request));

  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO auth_send_events (send_id, email, ip, created_at)
      SELECT ?1, ?2, ?3, ?4
      WHERE (SELECT COUNT(*) FROM auth_send_events WHERE email = ?2 AND created_at > ?5) < ?6
        AND (SELECT COUNT(*) FROM auth_send_events WHERE ip = ?3 AND created_at > ?5) < ?7
        AND NOT EXISTS (
          SELECT 1 FROM auth_challenges WHERE email = ?2 AND created_at > ?8
        )`,
      )
      .bind(
        sendId,
        email,
        ip,
        now,
        now - SEND_WINDOW_MS,
        MAX_EMAIL_SENDS,
        MAX_IP_SENDS,
        now - RESEND_COOLDOWN_MS,
      ),
    db
      .prepare(
        `DELETE FROM auth_challenges
      WHERE email = ?1 AND EXISTS (SELECT 1 FROM auth_send_events WHERE send_id = ?2)`,
      )
      .bind(email, sendId),
    db
      .prepare(
        `INSERT INTO auth_challenges (email, challenge_digest, expires_at, attempts, created_at)
      SELECT ?1, ?2, ?3, 0, ?4
      WHERE EXISTS (SELECT 1 FROM auth_send_events WHERE send_id = ?5)`,
      )
      .bind(email, challengeDigest, expiresAt, now, sendId),
    db.prepare("DELETE FROM auth_send_events WHERE created_at <= ?1").bind(now - SEND_WINDOW_MS),
    db.prepare("DELETE FROM auth_challenges WHERE expires_at <= ?1").bind(now),
    db
      .prepare("DELETE FROM auth_sessions WHERE expires_at != ?1 AND expires_at <= ?2")
      .bind(NO_EXPIRY, now),
  ]);
  const allowed = results?.[0]?.meta?.changes === 1;
  if (!allowed) return json({ ok: true }, 202);

  // Mail delivery must not change the response time or reveal the invite list.
  // The attempt keeps its quota row in every state; explicitly record whether
  // delivery completed or failed, and leave crashed sends as pending/unknown.
  ctx.waitUntil(
    (async () => {
      try {
        if (await invited(db, email)) {
          const code = await otpFor(env.AUTH_SECRET, email, challenge, expiresAt);
          const mail = verificationMail(
            env.AUTH_FROM,
            email,
            code,
            await getLanguage(db, email),
          );
          await withTimeout(() => env.EMAIL.send(mail), EMAIL_SEND_TIMEOUT_MS);
        }
        await markSendState(db, sendId, deliveredSendId);
      } catch {
        await markSendState(db, sendId, failedSendId).catch(() => {});
        console.error("OpenHealth verification delivery failed");
      }
    })(),
  );

  return json({ ok: true }, 202, {
    "Set-Cookie": serializeCookie(CHALLENGE_COOKIE, challenge, CHALLENGE_MAX_AGE_SECONDS),
  });
}

async function verifyCode(request, env) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const code = body.code;
  if (!email || typeof code !== "string" || !/^\d{6}$/.test(code)) return invalidCode();

  const challenge = cookieValue(request, CHALLENGE_COOKIE);
  if (!challenge || !TOKEN_PATTERN.test(challenge)) return invalidCode();

  const db = env.REGISTRY;
  const now = Date.now();
  const challengeDigest = await digest(challenge);
  // Reserve one of five attempts before checking the PIN. Concurrent guesses
  // cannot all observe the same counter. Only one request can consume it.
  const row = await db
    .prepare(
      `UPDATE auth_challenges SET attempts = attempts + 1
    WHERE email = ? AND challenge_digest = ? AND attempts < ? AND expires_at > ?
    RETURNING expires_at`,
    )
    .bind(email, challengeDigest, MAX_ATTEMPTS, now)
    .first();
  if (!row) return invalidCode();
  const expected = await otpFor(env.AUTH_SECRET, email, challenge, row.expires_at);
  if (!crypto.subtle.timingSafeEqual(encoder.encode(expected), encoder.encode(code))) return invalidCode();

  const token = secret();
  const tokenDigest = await digest(env.AUTH_ORIGIN + "\0" + token);
  const [created] = await db.batch([
    db
      .prepare(
        `INSERT INTO auth_sessions (token_digest, email, expires_at, created_at)
      SELECT ?1, c.email, ?2, ?3 FROM auth_challenges c JOIN auth_invites USING(email)
      WHERE c.email = ?4 AND c.challenge_digest = ?5 AND c.expires_at > ?3`,
      )
      .bind(tokenDigest, NO_EXPIRY, now, email, challengeDigest),
    db
      .prepare("DELETE FROM auth_challenges WHERE email = ? AND challenge_digest = ?")
      .bind(email, challengeDigest),
  ]);
  if (created.meta.changes !== 1) return invalidCode();
  return json({ ok: true }, 200, {
    "Set-Cookie": serializeCookie(SESSION_COOKIE, token, SESSION_MAX_AGE_SECONDS),
  });
}

async function logout(request, env) {
  if (request.body !== null && request.headers.get("Content-Length") !== "0")
    return json({ error: "InvalidRequest" }, 400);
  const token = cookieValue(request, SESSION_COOKIE);
  if (token && TOKEN_PATTERN.test(token)) {
    const tokenDigest = await digest(env.AUTH_ORIGIN + "\0" + token);
    await env.REGISTRY.prepare("DELETE FROM auth_sessions WHERE token_digest = ?").bind(tokenDigest).run();
  }
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": serializeCookie(SESSION_COOKIE, "", 0),
    },
  });
}

export async function sessionForRequest(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !TOKEN_PATTERN.test(token)) return null;
  const row = await env.REGISTRY.prepare(
    `SELECT email, expires_at FROM auth_sessions
    JOIN auth_invites USING(email)
    WHERE token_digest = ? AND (expires_at = ? OR expires_at > ?)`,
  )
    .bind(await digest(env.AUTH_ORIGIN + "\0" + token), NO_EXPIRY, Date.now())
    .first();
  if (!row?.email) return null;
  return { email: row.email, token, persistent: row.expires_at === NO_EXPIRY };
}

export async function sessionEmail(request, env) {
  return (await sessionForRequest(request, env))?.email ?? null;
}

// Refresh the browser cookie only for non-expiring sessions on successful
// same-origin API responses. Legacy finite sessions keep their original
// server deadline and cookie behavior.
export function refreshSessionResponse(response, session) {
  if (!session?.persistent) return response;
  if (response.status < 200 || response.status >= 300 || response.status === 204) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set(
    "Set-Cookie",
    serializeCookie(SESSION_COOKIE, session.token, SESSION_MAX_AGE_SECONDS),
  );
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function handleSession(request, env, ctx) {
  if (request.method !== "POST") return json({ error: "MethodNotAllowed" }, 405);
  switch (new URL(request.url).pathname) {
    case "/auth/email":
      return requestCode(request, env, ctx);
    case "/auth/verify":
      return verifyCode(request, env);
    case "/auth/logout":
      return logout(request, env);
    default:
      return json({ error: "NotFound" }, 404);
  }
}
