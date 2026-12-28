-- Per-account dashboard language. No row means the user has not chosen yet.
CREATE TABLE language_preferences (
  email TEXT PRIMARY KEY NOT NULL CHECK (email = lower(trim(email)) AND length(email) > 0),
  language TEXT NOT NULL CHECK (language IN ('en', 'hu')),
  updated_at INTEGER NOT NULL
);
