-- Registry integrity constraints for existing and future data.
-- SQLite cannot add NOT NULL or CHECK constraints to populated tables without a
-- destructive rebuild. Triggers enforce the same rules for new writes while all
-- existing rows, cascades and triggers remain in place.

-- Remove redundant indexes and add indexes used by expiry cleanup.
DROP INDEX IF EXISTS memberships_email;
-- memberships_email duplicates the memberships primary-key prefix.
DROP INDEX IF EXISTS oauth_families_expiry;
-- The issuer/expiry composite serves every oauth_families cleanup predicate.
CREATE INDEX oauth_families_issuer_expires_at ON oauth_families(issuer, expires_at);
CREATE INDEX oauth_credentials_kind_expires_at ON oauth_credentials(kind, expires_at);

CREATE TRIGGER tenants_id_not_null_insert BEFORE INSERT ON tenants
WHEN NEW.id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'NOT NULL constraint failed: tenants.id');
END;

CREATE TRIGGER tenants_id_not_null_update BEFORE UPDATE OF id ON tenants
WHEN NEW.id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'NOT NULL constraint failed: tenants.id');
END;

CREATE TRIGGER persons_id_not_null_insert BEFORE INSERT ON persons
WHEN NEW.id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'NOT NULL constraint failed: persons.id');
END;

CREATE TRIGGER persons_id_not_null_update BEFORE UPDATE OF id ON persons
WHEN NEW.id IS NULL
BEGIN
  SELECT RAISE(ABORT, 'NOT NULL constraint failed: persons.id');
END;

CREATE TRIGGER memberships_email_normalized_insert BEFORE INSERT ON memberships
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'memberships.email must be normalized');
END;

CREATE TRIGGER memberships_email_normalized_update BEFORE UPDATE OF email ON memberships
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'memberships.email must be normalized');
END;

CREATE TRIGGER registrations_email_normalized_insert BEFORE INSERT ON registrations
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'registrations.email must be normalized');
END;

CREATE TRIGGER registrations_email_normalized_update BEFORE UPDATE OF email ON registrations
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'registrations.email must be normalized');
END;

CREATE TRIGGER auth_invites_email_normalized_insert BEFORE INSERT ON auth_invites
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_invites.email must be normalized');
END;

CREATE TRIGGER auth_invites_email_normalized_update BEFORE UPDATE OF email ON auth_invites
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_invites.email must be normalized');
END;

CREATE TRIGGER auth_sessions_email_normalized_insert BEFORE INSERT ON auth_sessions
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_sessions.email must be normalized');
END;

CREATE TRIGGER auth_sessions_email_normalized_update BEFORE UPDATE OF email ON auth_sessions
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_sessions.email must be normalized');
END;

CREATE TRIGGER auth_challenges_email_normalized_insert BEFORE INSERT ON auth_challenges
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_challenges.email must be normalized');
END;

CREATE TRIGGER auth_challenges_email_normalized_update BEFORE UPDATE OF email ON auth_challenges
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_challenges.email must be normalized');
END;

CREATE TRIGGER auth_send_events_email_normalized_insert BEFORE INSERT ON auth_send_events
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_send_events.email must be normalized');
END;

CREATE TRIGGER auth_send_events_email_normalized_update BEFORE UPDATE OF email ON auth_send_events
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'auth_send_events.email must be normalized');
END;

CREATE TRIGGER oauth_families_email_normalized_insert BEFORE INSERT ON oauth_families
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'oauth_families.email must be normalized');
END;

CREATE TRIGGER oauth_families_email_normalized_update BEFORE UPDATE OF email ON oauth_families
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'oauth_families.email must be normalized');
END;

CREATE TRIGGER language_preferences_email_normalized_insert BEFORE INSERT ON language_preferences
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'language_preferences.email must be normalized');
END;

CREATE TRIGGER language_preferences_email_normalized_update BEFORE UPDATE OF email ON language_preferences
WHEN NEW.email IS NULL OR NEW.email <> lower(trim(NEW.email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) OR length(NEW.email) = 0
BEGIN
  SELECT RAISE(ABORT, 'language_preferences.email must be normalized');
END;

-- Add canonical registration tombstones for preserved legacy ASCII mixed/space
-- rows without deleting them, altering identities or granting memberships.
-- SQLite lower() folds ASCII only; Unicode rows require the operator audit.
INSERT INTO registrations (email)
SELECT DISTINCT lower(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13)))
FROM registrations
WHERE email IS NOT NULL
  AND email <> lower(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13)))
  AND length(trim(email, char(32) || char(9) || char(10) || char(11) || char(12) || char(13))) > 0
ON CONFLICT (email) DO NOTHING;
