CREATE TABLE auth_sessions (
  token_digest TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL REFERENCES auth_invites(email) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX auth_sessions_email ON auth_sessions(email);
CREATE INDEX auth_sessions_expires_at ON auth_sessions(expires_at);

CREATE TABLE auth_challenges (
  email TEXT PRIMARY KEY NOT NULL,
  challenge_digest TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX auth_challenges_expires_at ON auth_challenges(expires_at);

CREATE TABLE auth_send_events (
  send_id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX auth_send_events_email ON auth_send_events(email, created_at);
CREATE INDEX auth_send_events_ip ON auth_send_events(ip, created_at);
CREATE INDEX auth_send_events_created_at ON auth_send_events(created_at);

CREATE TRIGGER discard_invite_challenge AFTER DELETE ON auth_invites
BEGIN
  DELETE FROM auth_challenges WHERE email = OLD.email;
END;
