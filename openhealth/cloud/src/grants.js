import { digest, secret } from "./identity.js";

const DAY = 86_400_000;
const ACCESS_SECONDS = 900;

// One grant family per consent, tied to the exact issuer. This deployment
// has one client (opencode), one callback and one resource (issuer + /mcp).
// Keep spent credentials until the family expires for replay and revocation.
export async function issueCode(env, email, challenge) {
  const db = env.REGISTRY;
  const now = Date.now();
  const id = crypto.randomUUID();
  const code = secret();
  await db.batch([
    db.prepare("DELETE FROM oauth_families WHERE expires_at <= ?").bind(now),
    db
      .prepare(
        `INSERT INTO oauth_families (id, issuer, email, expires_at)
      VALUES (?, ?, ?, ?)`,
      )
      .bind(id, env.AUTH_ORIGIN, email, now + DAY),
    db
      .prepare(
        `INSERT INTO oauth_credentials (hash, family, kind, challenge, expires_at)
      VALUES (?, ?, 'code', ?, ?)`,
      )
      .bind(await digest(code), id, challenge, now + 60_000),
  ]);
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

  // D1 serializes batches. A replay revokes the family inside the same
  // transaction. The per-request marker ensures only the winning request
  // can mint tokens, including when two requests arrive simultaneously.
  const insert = db.prepare(`INSERT INTO oauth_credentials (hash, family, kind, expires_at)
    SELECT ?1, family, ?2, MIN(?3, f.expires_at)
    FROM oauth_credentials c JOIN oauth_families f ON c.family = f.id
    WHERE c.hash = ?4 AND c.spent_by = ?5`);
  const result = await db.batch([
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
        AND expires_at > ?5 AND family IN (
          SELECT id FROM oauth_families f WHERE issuer = ?6 AND expires_at > ?5
            AND EXISTS (SELECT 1 FROM memberships m WHERE m.email = f.email)
        )`,
      )
      .bind(marker, hash, kind, challenge, now, env.AUTH_ORIGIN),
    insert.bind(accessHash, "access", now + ACCESS_SECONDS * 1000, hash, marker),
    insert.bind(await digest(refresh), "refresh", now + DAY, hash, marker),
    db.prepare("SELECT expires_at FROM oauth_credentials WHERE hash = ?").bind(accessHash),
  ]);
  const expires = result[4].results[0]?.expires_at;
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
      AND c.expires_at > ?3 AND f.expires_at > ?3
      AND EXISTS (SELECT 1 FROM memberships m WHERE m.email = f.email)`,
  )
    .bind(await digest(token), env.AUTH_ORIGIN, Date.now())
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
