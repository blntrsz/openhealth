-- Synthetic example registry seed. Replace placeholders with private values.
-- Run after applying migrations/0001_registry.sql.
INSERT INTO tenants(id, name, created_at)
VALUES ('replace-with-opaque-tenant-id', 'Personal', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

INSERT INTO persons(id, tenant_id, name, created_at)
VALUES ('replace-with-opaque-person-id', 'replace-with-opaque-tenant-id', 'Person', CAST(strftime('%s', 'now') AS INTEGER) * 1000);

-- Use the lowercase email claim from the Cloudflare Access JWT.
INSERT INTO memberships(email, tenant_id, person_id, role)
VALUES ('owner@example.test', 'replace-with-opaque-tenant-id', 'replace-with-opaque-person-id', 'owner');
