import { HttpError } from "./http.js";

export async function resolveMembership(db, email, requestedPersonId) {
  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const hasRequested = requestedPersonId !== null && requestedPersonId !== undefined;
  if (hasRequested && typeof requestedPersonId !== "string") return null;

  const statement = db
    .prepare(
      "SELECT m.tenant_id AS tenant_id, m.person_id AS person_id, m.role AS role, p.tenant_id AS person_tenant_id " +
        "FROM memberships m JOIN persons p ON p.id = m.person_id " +
        "WHERE m.email = ? AND p.tenant_id = m.tenant_id" +
        (hasRequested ? " AND m.person_id = ?" : "") +
        " ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, m.tenant_id, m.person_id LIMIT 1",
    )
    .bind(...(hasRequested ? [normalized, requestedPersonId] : [normalized]));
  const rows =
    typeof statement.first === "function"
      ? [await statement.first()].filter(Boolean)
      : ((await statement.all())?.results ?? []);

  for (const row of rows) {
    if (!row) continue;
    if (row.person_tenant_id !== row.tenant_id) continue;
    if (hasRequested && row.person_id !== requestedPersonId) continue;
    return {
      tenantId: row.tenant_id,
      personId: row.person_id,
      role: row.role,
    };
  }
  return null;
}

const LANGUAGES = new Set(["en", "hu"]);

function normalizedEmail(email) {
  if (typeof email !== "string") return "";
  return email.trim().toLowerCase();
}

// Missing or corrupt preferences behave like no preference yet.
export async function getLanguage(db, email) {
  const normalized = normalizedEmail(email);
  if (!normalized) return "";
  try {
    const row = await db
      .prepare("SELECT language FROM language_preferences WHERE email = ?")
      .bind(normalized)
      .first();
    return LANGUAGES.has(row?.language) ? row.language : "";
  } catch (error) {
    // Worker releases and registry migrations are independent. Keep sign-in
    // and existing profiles usable during the rollout of migration 0006.
    if (/no such table: (?:main\.)?language_preferences\b/i.test(error.message)) return "en";
    throw error;
  }
}

export async function setLanguage(db, email, language, options) {
  const normalized = normalizedEmail(email);
  if (!normalized || !LANGUAGES.has(language)) throw new Error("InvalidLanguage");
  const membership = options?.membership;
  if (
    !options ||
    typeof options !== "object" ||
    typeof options.requireInvite !== "boolean" ||
    !membership ||
    typeof membership !== "object" ||
    typeof membership.tenantId !== "string" ||
    typeof membership.personId !== "string" ||
    !membership.tenantId ||
    !membership.personId
  ) {
    throw new HttpError(403, "Forbidden");
  }
  const now = Date.now();
  const params = [normalized, language, now, membership.tenantId, membership.personId];
  // Guard the write with the exact selected active membership in the same D1
  // statement so a membership revoked after request resolution cannot receive
  // the update. OpenHealth auth mode also passes requireInvite.
  let membershipGuard = `EXISTS (
      SELECT 1 FROM memberships m JOIN persons p ON p.id = m.person_id
      WHERE m.email = ?1 AND m.tenant_id = ?4 AND m.person_id = ?5
        AND p.tenant_id = m.tenant_id
    )`;
  if (options.requireInvite) {
    membershipGuard += `\n      AND EXISTS (SELECT 1 FROM auth_invites i WHERE i.email = ?1)`;
  }
  const result = await db
    .prepare(
      `INSERT INTO language_preferences (email, language, updated_at)
      SELECT ?1, ?2, ?3
      WHERE ${membershipGuard}
      ON CONFLICT(email) DO UPDATE SET
        language = excluded.language,
        updated_at = excluded.updated_at`,
    )
    .bind(...params)
    .run();
  if (result?.meta?.changes !== 1) throw new HttpError(403, "Forbidden");
  return language;
}

// Authentication has established an invited identity.
// A registration receipt alone never grants access to records.
export async function accountStatus(db, email) {
  const { status } = await db
    .prepare(
      `
    SELECT CASE
      WHEN EXISTS (SELECT 1 FROM memberships WHERE email = ?1) THEN 'active'
      WHEN EXISTS (SELECT 1 FROM registrations WHERE email = ?1) THEN 'revoked'
      ELSE 'invited'
    END AS status
  `,
    )
    .bind(email)
    .first();
  return status;
}

export async function registerAccount(db, email, requireInvite = false) {
  const tenant = crypto.randomUUID();
  const person = crypto.randomUUID();
  const now = Date.now();
  // D1 executes a batch as one transaction. Only the first request inserts
  // its new tenant. Later statements depend on that request's generated IDs.
  await db.batch([
    db
      .prepare(
        `INSERT INTO tenants (id, name, created_at)
      SELECT ?, 'Personal', ? WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE email = ?3)
      ${requireInvite ? "AND EXISTS (SELECT 1 FROM auth_invites WHERE email = ?3)" : ""}`,
      )
      .bind(tenant, now, email),
    db
      .prepare(
        `INSERT INTO persons (id, tenant_id, name, created_at)
      SELECT ?, id, 'Person', ? FROM tenants WHERE id = ?`,
      )
      .bind(person, now, tenant),
    db
      .prepare(
        `INSERT INTO memberships (email, tenant_id, person_id, role)
      SELECT ?, tenant_id, id, 'owner' FROM persons WHERE id = ? AND tenant_id = ?`,
      )
      .bind(email, person, tenant),
  ]);
}
