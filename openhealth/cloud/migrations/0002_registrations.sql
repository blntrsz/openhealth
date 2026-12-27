-- Keep a record after the last membership is revoked. Otherwise a still-valid
-- Access session could register again. Memberships remain the only grants.
CREATE TABLE registrations (
  email TEXT PRIMARY KEY NOT NULL
);

INSERT INTO registrations(email) SELECT DISTINCT email FROM memberships;

CREATE TRIGGER remember_registration AFTER INSERT ON memberships
BEGIN
  INSERT OR IGNORE INTO registrations(email) VALUES (NEW.email);
END;
