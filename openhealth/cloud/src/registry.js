export async function resolveMembership(db, email, requestedPersonId) {
  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const statement = db
    .prepare(
      "SELECT m.tenant_id AS tenant_id, m.person_id AS person_id, m.role AS role, p.tenant_id AS person_tenant_id " +
        "FROM memberships m JOIN persons p ON p.id = m.person_id " +
        "WHERE m.email = ? AND p.tenant_id = m.tenant_id " +
        "ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, m.tenant_id, m.person_id",
    )
    .bind(normalized);
  const result = await statement.all();
  const rows = result && Array.isArray(result.results) ? result.results : [];
  const hasRequested = requestedPersonId !== null && requestedPersonId !== undefined;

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

export async function setLanguage(db, email, language) {
  const normalized = normalizedEmail(email);
  if (!normalized || !LANGUAGES.has(language)) throw new Error("InvalidLanguage");
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO language_preferences (email, language, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        language = excluded.language,
        updated_at = excluded.updated_at`,
    )
    .bind(normalized, language, now)
    .run();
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
