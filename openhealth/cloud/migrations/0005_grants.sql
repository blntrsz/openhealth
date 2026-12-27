CREATE TABLE oauth_families (
  id TEXT PRIMARY KEY NOT NULL,
  issuer TEXT NOT NULL,
  email TEXT NOT NULL REFERENCES auth_invites(email) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX oauth_families_expiry ON oauth_families(expires_at);
CREATE INDEX oauth_families_email ON oauth_families(email);

CREATE TABLE oauth_credentials (
  hash TEXT PRIMARY KEY NOT NULL,
  family TEXT NOT NULL REFERENCES oauth_families(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('code','access','refresh')),
  challenge TEXT,
  expires_at INTEGER NOT NULL,
  spent_by TEXT,
  CHECK ((kind = 'code') = (challenge IS NOT NULL))
);

CREATE INDEX oauth_credentials_family ON oauth_credentials(family);

-- Changes to the accessible profiles require fresh consent.
CREATE TRIGGER revoke_grants_on_removal AFTER DELETE ON memberships
BEGIN
  DELETE FROM oauth_families WHERE email = OLD.email;
END;

CREATE TRIGGER revoke_grants_on_addition AFTER INSERT ON memberships
BEGIN
  DELETE FROM oauth_families WHERE email = NEW.email;
END;

CREATE TRIGGER revoke_grants_on_update AFTER UPDATE ON memberships
BEGIN
  DELETE FROM oauth_families WHERE email IN (OLD.email, NEW.email);
END;
