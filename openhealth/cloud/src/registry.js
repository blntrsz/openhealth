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
