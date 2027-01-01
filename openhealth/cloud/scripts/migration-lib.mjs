import { readdir } from "node:fs/promises";
import { resolve } from "node:path";

// Wrangler applies only top-level migrations matching its default pattern.
// OpenHealth keeps sequential, immutable, four-digit numbered migrations.
const MIGRATION_NAME = /^(\d{4})_[a-z0-9][a-z0-9_-]*\.sql$/;

export async function listLocalMigrations(dir) {
  const migrationsDir = resolve(dir);
  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const sqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();
  if (sqlFiles.length === 0) {
    throw new Error(`No migrations found in ${migrationsDir}`);
  }
  let expected = 1;
  for (const name of sqlFiles) {
    const match = MIGRATION_NAME.exec(name);
    if (!match) {
      throw new Error(
        `Migration ${name} must match NNNN_lowercase_name.sql with a four-digit sequence number`,
      );
    }
    const number = Number(match[1]);
    if (number !== expected) {
      throw new Error(
        `Migration sequence is not contiguous: expected ${String(expected).padStart(4, "0")}, found ${name}`,
      );
    }
    expected += 1;
  }
  return sqlFiles;
}

export function migrationTable() {
  return "d1_migrations";
}

export function migrationSelectSql() {
  return "SELECT name FROM d1_migrations ORDER BY id";
}
