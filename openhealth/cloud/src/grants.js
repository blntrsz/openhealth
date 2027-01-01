import { digest, secret } from "./identity.js";

const DAY = 86_400_000;
const ACCESS_SECONDS = 900;
// expires_at is a non-null epoch-millisecond timestamp. -1 explicitly marks
// a grant family or refresh token that does not expire.
const NO_EXPIRY = -1;

// One grant family per consent, tied to the exact issuer. This deployment
// has one client (opencode), one callback and one resource (issuer + /mcp).
// New families and refresh tokens use NO_EXPIRY; legacy finite families keep
// their original deadline. Spent refresh tokens and spent codes stay for
// replay detection.
function cleanupIssued(db, now, issuer) {
  return [
    db
      .prepare(
        "DELETE FROM oauth_families WHERE issuer = ?1 AND expires_at != ?2 AND expires_at <= ?3",
      )
      .bind(issuer, NO_EXPIRY, now),
    db
      .prepare(
        `DELETE FROM oauth_credentials
        WHERE kind = 'access' AND expires_at != ?1 AND expires_at <= ?2
          AND EXISTS (
            SELECT 1 FROM oauth_families f
            WHERE f.id = oauth_credentials.family AND f.issuer = ?3
          )`,
      )
      .bind(NO_EXPIRY, now, issuer),
    db
      .prepare(
        `DELETE FROM oauth_credentials
        WHERE kind = 'code' AND spent_by IS NULL AND expires_at != ?1 AND expires_at <= ?2
          AND EXISTS (
            SELECT 1 FROM oauth_families f
            WHERE f.id = oauth_credentials.family AND f.issuer = ?3
          )`,
      )
      .bind(NO_EXPIRY, now, issuer),
    db
      .prepare(
        `DELETE FROM oauth_families
        WHERE expires_at = ?1 AND issuer = ?2
          AND NOT EXISTS (
            SELECT 1 FROM oauth_credentials c WHERE c.family = oauth_families.id
          )`,
      )
      .bind(NO_EXPIRY, issuer),
  ];
}

function cleanupRedeem(db, now, issuer, hash, kind) {
  return [
    db
      .prepare(
        `DELETE FROM oauth_credentials
        WHERE kind = 'access' AND expires_at != ?1 AND expires_at <= ?2
          AND EXISTS (
            SELECT 1 FROM oauth_credentials c
            JOIN oauth_families f ON f.id = c.family
            WHERE c.hash = ?3 AND c.kind = ?4 AND f.issuer = ?5
              AND c.family = oauth_credentials.family
          )`,
      )
      .bind(NO_EXPIRY, now, hash, kind, issuer),
    db
      .prepare(
        `DELETE FROM oauth_families
        WHERE issuer = ?1 AND expires_at != ?2 AND expires_at <= ?3
          AND EXISTS (
            SELECT 1 FROM oauth_credentials c
            JOIN oauth_families f ON f.id = c.family
            WHERE c.hash = ?4 AND c.kind = ?5 AND f.issuer = ?1
              AND c.family = oauth_families.id
          )`,
      )
      .bind(issuer, NO_EXPIRY, now, hash, kind),
  ];
}

export async function issueCode(env, email, challenge) {
  const db = env.REGISTRY;
  const now = Date.now();
  const id = crypto.randomUUID();
  const code = secret();
  const cleanup = cleanupIssued(db, now, env.AUTH_ORIGIN);
  const results = await db.batch([
    ...cleanup,
    db
      .prepare(
        `INSERT INTO oauth_families (id, issuer, email, expires_at)
      SELECT ?1, ?2, ?3, ?4
      WHERE EXISTS (SELECT 1 FROM memberships m WHERE m.email = ?3)
        AND EXISTS (SELECT 1 FROM auth_invites i WHERE i.email = ?3)`,
      )
      .bind(id, env.AUTH_ORIGIN, email, NO_EXPIRY),
    db
      .prepare(
        `INSERT INTO oauth_credentials (hash, family, kind, challenge, expires_at)
      SELECT ?1, ?2, 'code', ?3, ?4
      WHERE EXISTS (
        SELECT 1 FROM oauth_families f WHERE f.id = ?2 AND f.email = ?5
      )`,
      )
      .bind(await digest(code), id, challenge, now + 60_000, email),
  ]);
  if (results?.[cleanup.length]?.meta?.changes !== 1) return null;
  if (results?.[cleanup.length + 1]?.meta?.changes !== 1) return null;
  return code;
}

export function exchangeCode(env, code, verifier) {
  return redeem(env, code, verifier);
}

export function rotate(env, token) {
  return redeem(env, token, null);
}

async function redeem(env, credential, verifier) {
  const db = env.REGISTRY;
  const hash = await digest(credential);
  const challenge = verifier === null ? null : await digest(verifier);
  const kind = verifier === null ? "refresh" : "code";
  const access = secret();
  const refresh = secret();
  const accessHash = await digest(access);
  const marker = crypto.randomUUID();
  const now = Date.now();
  const accessExpiry = now + ACCESS_SECONDS * 1000;
  const refreshExpiry = now + DAY;

  // D1 serializes batches. A replay revokes the family inside the same
  // transaction. The per-request marker ensures only the winning request
  // can mint tokens, including when two requests arrive simultaneously.
  const insertAccess = db.prepare(`INSERT INTO oauth_credentials (hash, family, kind, expires_at)
    SELECT ?1, family, 'access',
      CASE WHEN f.expires_at = ?2 THEN ?3 ELSE MIN(?3, f.expires_at) END
    FROM oauth_credentials c JOIN oauth_families f ON c.family = f.id
    WHERE c.hash = ?4 AND c.spent_by = ?5`);
  const insertRefresh = db.prepare(`INSERT INTO oauth_credentials (hash, family, kind, expires_at)
    SELECT ?1, family, 'refresh',
      CASE WHEN f.expires_at = ?2 THEN ?2 ELSE MIN(?3, f.expires_at) END
    FROM oauth_credentials c JOIN oauth_families f ON c.family = f.id
    WHERE c.hash = ?4 AND c.spent_by = ?5`);
  const result = await db.batch([
    ...cleanupRedeem(db, now, env.AUTH_ORIGIN, hash, kind),
    db
      .prepare(
        `DELETE FROM oauth_families WHERE issuer = ? AND id IN (
      SELECT family FROM oauth_credentials WHERE hash = ? AND kind = ?
        AND challenge IS ? AND spent_by IS NOT NULL
    )`,
      )
      .bind(env.AUTH_ORIGIN, hash, kind, challenge),
    db
      .prepare(
        `UPDATE oauth_credentials SET spent_by = ?1
      WHERE hash = ?2 AND kind = ?3 AND challenge IS ?4 AND spent_by IS NULL
        AND (expires_at = ?7 OR expires_at > ?5) AND family IN (
          SELECT id FROM oauth_families f WHERE issuer = ?6
            AND (f.expires_at = ?7 OR f.expires_at > ?5)
            AND EXISTS (SELECT 1 FROM memberships m WHERE m.email = f.email)
        )`,
      )
      .bind(marker, hash, kind, challenge, now, env.AUTH_ORIGIN, NO_EXPIRY),
    insertAccess.bind(accessHash, NO_EXPIRY, accessExpiry, hash, marker),
    insertRefresh.bind(await digest(refresh), NO_EXPIRY, refreshExpiry, hash, marker),
    db.prepare("SELECT expires_at FROM oauth_credentials WHERE hash = ?").bind(accessHash),
  ]);
  const expires = result.at(-1).results[0]?.expires_at;
  if (!expires) return null;
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: "Bearer",
    expires_in: Math.floor((expires - now) / 1000),
    scope: "mcp",
  };
}

export async function bearerEmail(env, token) {
  const row = await env.REGISTRY.prepare(
    `SELECT f.email FROM oauth_credentials c
    JOIN oauth_families f ON f.id = c.family
    WHERE c.hash = ?1 AND c.kind = 'access' AND f.issuer = ?2
      AND c.expires_at > ?3
      AND (f.expires_at = ?4 OR f.expires_at > ?3)
      AND EXISTS (SELECT 1 FROM memberships m WHERE m.email = f.email)`,
  )
    .bind(await digest(token), env.AUTH_ORIGIN, Date.now(), NO_EXPIRY)
    .first();
  return row?.email ?? null;
}

export async function revoke(env, token) {
  await env.REGISTRY.prepare(
    `DELETE FROM oauth_families WHERE issuer = ? AND id IN (
    SELECT family FROM oauth_credentials WHERE hash = ? AND kind IN ('access','refresh')
  )`,
  )
    .bind(env.AUTH_ORIGIN, await digest(token))
    .run();
}
