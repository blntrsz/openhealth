// Create OpenHealth tenant tables in a SQLite-backed Durable Object.
export const schema = [
  `CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `INSERT OR IGNORE INTO schema_meta(key, value) VALUES ('version', '1')`,
  `CREATE TABLE IF NOT EXISTS weight_events (
    id INTEGER PRIMARY KEY,
    person TEXT NOT NULL,
    target INTEGER REFERENCES weight_events(id),
    kg REAL NOT NULL CHECK (kg > 0),
    occurred_ms INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS weight_stream ON weight_events(person, target, id)`,
  `CREATE TABLE IF NOT EXISTS lab_events (
    id INTEGER PRIMARY KEY,
    person TEXT NOT NULL,
    laboratory TEXT NOT NULL,
    external_id TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    collected_ns INTEGER NOT NULL,
    recorded_ns INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('recorded','corrected','retracted')),
    reason TEXT,
    body TEXT,
    UNIQUE (person, laboratory, external_id, revision),
    CHECK ((kind = 'retracted') = (body IS NULL))
  )`,
  `CREATE INDEX IF NOT EXISTS lab_timeline ON lab_events(person, revision, collected_ns, id)`,
  `CREATE TABLE IF NOT EXISTS meal_events (
    seq INTEGER PRIMARY KEY,
    person TEXT NOT NULL,
    request TEXT NOT NULL,
    command TEXT NOT NULL,
    stream TEXT NOT NULL,
    entity TEXT NOT NULL,
    revision INTEGER NOT NULL,
    recorded_ns INTEGER NOT NULL,
    sort_ns INTEGER NOT NULL,
    day TEXT,
    removed INTEGER NOT NULL CHECK (removed IN (0,1)),
    body TEXT NOT NULL,
    UNIQUE (person, request),
    UNIQUE (person, stream, entity, revision)
  )`,
  `CREATE INDEX IF NOT EXISTS meal_order ON meal_events(person, stream, sort_ns, seq)`
];

export function initSchema(sql) {
  for (const statement of schema) sql.exec(statement);
}
