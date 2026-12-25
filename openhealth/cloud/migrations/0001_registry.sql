CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE persons (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (tenant_id, id)
);

CREATE TABLE memberships (
  email TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  person_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  PRIMARY KEY (email, tenant_id, person_id),
  FOREIGN KEY (tenant_id, person_id) REFERENCES persons(tenant_id, id)
);

CREATE INDEX memberships_email ON memberships(email);
CREATE INDEX memberships_tenant ON memberships(tenant_id);
CREATE INDEX memberships_person ON memberships(person_id);
CREATE INDEX persons_tenant ON persons(tenant_id);
