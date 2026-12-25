import { blood } from "../wasm.js";
import { ok, fail, parseRowId, isWeightPerson } from "../util.js";


function validatePerson(person) {
  return isWeightPerson(person) ? null : fail("InvalidPerson");
}

function validateMeasurement(person, kg) {
  const badPerson = validatePerson(person);
  if (badPerson) return badPerson;
  const result = blood.weightValidate(person, kg);
  if (!result.ok) return result;
  return null;
}

function measurementFromRow(row) {
  return {
    id: Number(row.id),
    kg: Number(row.kg),
    loggedAtMs: Number(row.occurred_ms),
  };
}

export function log(sql, person, kg, nowMs) {
  const bad = validateMeasurement(person, kg);
  if (bad) return bad;
  const at = Number(nowMs);
  try {
    sql.exec(
      "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES(?, NULL, ?, ?)",
      person,
      kg,
      at
    );
    const row = sql.exec("SELECT last_insert_rowid() AS id").one();
    return ok({ id: Number(row.id), kg, loggedAtMs: at });
  } catch {
    return fail("Storage");
  }
}

export function adjust(sql, person, id, kg, nowMs) {
  const bad = validateMeasurement(person, kg);
  if (bad) return bad;
  const target = parseRowId(id);
  if (target === null) return fail("NotFound");
  const at = Number(nowMs);
  try {
    const rows = sql.exec(
      "SELECT CAST(occurred_ms AS INTEGER) AS occurred_ms FROM weight_events WHERE person = ? AND id = ? AND target IS NULL",
      person,
      target
    ).toArray();
    if (rows.length === 0) return fail("NotFound");
    const loggedAtMs = Number(rows[0].occurred_ms);
    sql.exec(
      "INSERT INTO weight_events(person, target, kg, occurred_ms) VALUES(?, ?, ?, ?)",
      person,
      target,
      kg,
      at
    );
    return ok({ id: target, kg, loggedAtMs });
  } catch {
    return fail("Storage");
  }
}

export function getLatest(sql, person) {
  const bad = validatePerson(person);
  if (bad) return bad;
  try {
    const rows = sql.exec(
      `SELECT l.id, l.occurred_ms, COALESCE((
          SELECT a.kg FROM weight_events a
          WHERE a.person = l.person AND a.target = l.id
          ORDER BY a.id DESC LIMIT 1
        ), l.kg) AS kg
        FROM weight_events l
        WHERE l.person = ? AND l.target IS NULL
        ORDER BY l.id DESC LIMIT 1`,
      person
    ).toArray();
    if (rows.length === 0) return ok(null);
    return ok(measurementFromRow(rows[0]));
  } catch {
    return fail("Storage");
  }
}

export function list(sql, person, cursor) {
  const bad = validatePerson(person);
  if (bad) return bad;
  let before = 0;
  if (cursor !== null && cursor !== undefined) {
    const parsedCursor = parseRowId(cursor);
    if (parsedCursor === null) return fail("InvalidCursor");
    try {
      const edge = sql.exec(
        "SELECT CAST(occurred_ms AS INTEGER) AS occurred_ms FROM weight_events WHERE person = ? AND id = ? AND target IS NULL",
        person,
        parsedCursor
      ).toArray();
      if (edge.length === 0) return fail("InvalidCursor");
    } catch {
      return fail("Storage");
    }
    before = parsedCursor;
  }
  try {
    const rows = sql.exec(
      `SELECT l.id, l.occurred_ms, COALESCE((
          SELECT a.kg FROM weight_events a
          WHERE a.person = l.person AND a.target = l.id
          ORDER BY a.id DESC LIMIT 1
        ), l.kg) AS kg
        FROM weight_events l
        WHERE l.person = ? AND l.target IS NULL AND (? = 0 OR l.id < ?)
        ORDER BY l.id DESC LIMIT 101`,
      person,
      before,
      before
    ).toArray();
    const items = rows.map(measurementFromRow);
    let nextCursor = null;
    if (items.length > 100) {
      items.pop();
      nextCursor = items[items.length - 1].id;
    }
    return ok({ items, nextCursor });
  } catch {
    return fail("Storage");
  }
}
