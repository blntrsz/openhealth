-- Admission is explicit. Never infer invitations from all past memberships.
CREATE TABLE auth_invites (
  email TEXT PRIMARY KEY NOT NULL CHECK (email = lower(trim(email)) AND length(email) > 0)
);
