import { blood } from "../wasm.js";
import { ok, fail, parseStringRowId, isKey, nowNs, canonicalJson, parseJson } from "../util.js";

const encoder = new TextEncoder();

function byteLength(text) {
  return encoder.encode(text).length;
}

function validateReport(report) {
  const result = blood.labValidate(report);
  if (!result.ok) return result;
  const value = result.value;
  if (
    !value ||
    typeof value !== "object" ||
    value.report === null ||
    typeof value.report !== "object" ||
    Array.isArray(value.report) ||
    value.collectedNs === undefined ||
    value.collectedNs === null
  ) {
    return fail("Storage");
  }
  return ok({ collectedNs: String(value.collectedNs), report: value.report });
}

function sameReport(encoded, report) {
  const parsed = parseJson(encoded);
  if (parsed === null) return encoded === JSON.stringify(report);
  return canonicalJson(parsed) === canonicalJson(report);
}

function append(sql, person, report, revision, kind, hasReason, reason) {
  if (!isKey(person)) return fail("InvalidInput");
  const validated = validateReport(report);
  if (!validated.ok) return validated;
  const { collectedNs, report: normalized } = validated.value;
  let note = null;
  if (hasReason) {
    if (!isKey(reason)) return fail("InvalidInput");
    note = reason;
  }
  const encoded = JSON.stringify(normalized);
  const body = kind === "retracted" ? null : encoded;
  try {
    sql.exec(
      `INSERT OR IGNORE INTO lab_events
        (person, laboratory, external_id, revision, collected_ns, recorded_ns, kind, reason, body)
        VALUES(?, ?, ?, ?, CAST(? AS INTEGER), CAST(? AS INTEGER), ?, ?, ?)`,
      person,
      normalized.laboratory,
      normalized.externalId,
      revision,
      collectedNs,
      nowNs(),
      kind,
      note,
      body
    );
    const changed = Number(sql.exec("SELECT changes() AS n").one().n);
    if (changed === 0 && revision !== 1) return fail("Conflict");
    const rows = sql.exec(
      "SELECT CAST(id AS TEXT) AS id, body FROM lab_events WHERE person = ? AND laboratory = ? AND external_id = ? AND revision = 1",
      person,
      normalized.laboratory,
      normalized.externalId
    ).toArray();
    if (rows.length === 0) return fail("Storage");
    const reportId = rows[0].id;
    if (parseStringRowId(reportId) === null) return fail("Storage");
    if (changed === 0) {
      const original = rows[0].body;
      if (typeof original !== "string") return fail("Storage");
      if (!sameReport(original, normalized)) return fail("Conflict");
    }
    return ok({ reportId, revision });
  } catch {
    return fail("Storage");
  }
}

function current(sql, person, id) {
  if (!isKey(person)) return fail("InvalidInput");
  const parsedId = parseStringRowId(id);
  if (parsedId === null) return fail("InvalidInput");
  try {
    const rows = sql.exec(
      `SELECT e.revision, e.body FROM lab_events r JOIN lab_events e
        ON e.person = r.person AND e.laboratory = r.laboratory AND e.external_id = r.external_id
        WHERE r.person = ? AND r.id = CAST(? AS INTEGER) AND r.revision = 1
        ORDER BY e.revision DESC LIMIT 1`,
      person,
      parsedId
    ).toArray();
    if (rows.length === 0) return fail("NotFound");
    const body = rows[0].body;
    if (body === null || body === undefined) return fail("NotFound");
    if (typeof body !== "string") return fail("Storage");
    const report = parseJson(body);
    if (!report || typeof report !== "object" || Array.isArray(report)) return fail("Storage");
    return ok({ id: parsedId, revision: Number(rows[0].revision), report });
  } catch {
    return fail("Storage");
  }
}

export function log(sql, person, report) {
  return append(sql, person, report, 1, "recorded", false, undefined);
}

export function get(sql, person, id) {
  const found = current(sql, person, id);
  if (!found.ok) return found;
  return ok({ revision: found.value.revision, report: found.value.report });
}

function change(sql, person, id, revision, replacement, hasReplacement, reason) {
  const found = current(sql, person, id);
  if (!found.ok) return found;
  const currentValue = found.value;
  if (revision !== currentValue.revision) return fail("Conflict");
  if (hasReplacement) {
    if (
      !replacement ||
      typeof replacement !== "object" ||
      Array.isArray(replacement) ||
      typeof replacement.id !== "string"
    ) {
      return fail("InvalidInput");
    }
    const observations = Array.isArray(currentValue.report.observations)
      ? currentValue.report.observations
      : [];
    let index = -1;
    for (let i = 0; i < observations.length; i += 1) {
      if (observations[i] && observations[i].id === replacement.id) {
        index = i;
        break;
      }
    }
    if (index < 0) return fail("NotFound");
    const nextReport = structuredClone(currentValue.report);
    nextReport.observations[index] = structuredClone(replacement);
    return append(
      sql,
      person,
      nextReport,
      currentValue.revision + 1,
      "corrected",
      true,
      reason
    );
  }
  return append(
    sql,
    person,
    currentValue.report,
    currentValue.revision + 1,
    "retracted",
    true,
    reason
  );
}

export function adjust(sql, person, id, revision, replacement, reason) {
  return change(sql, person, id, revision, replacement, true, reason);
}

export function retract(sql, person, id, revision, reason) {
  return change(sql, person, id, revision, null, false, reason);
}

function matchesObservation(item, kind, value) {
  if (kind === "reports") return false;
  if (kind === "flagged") {
    return item.interpretation !== undefined &&
      item.interpretation !== null &&
      item.interpretation !== "normal";
  }
  if (kind === "biomarker") {
    return (item.biomarker ?? "") === value;
  }
  if (kind === "search") {
    const needle = value.toLowerCase();
    const label = item.source && typeof item.source.label === "string" ? item.source.label : "";
    return (
      label.toLowerCase().includes(needle) ||
      String(item.biomarker ?? "").toLowerCase().includes(needle) ||
      String(item.loinc ?? "").includes(needle)
    );
  }
  return false;
}

export function list(sql, person, filter, cursor, limit) {
  if (!isKey(person)) return fail("InvalidInput");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) return fail("InvalidInput");
  if (!filter || typeof filter !== "object") return fail("InvalidInput");
  const kind = filter.kind;
  if (kind !== "reports" && kind !== "flagged" && kind !== "biomarker" && kind !== "search") {
    return fail("InvalidInput");
  }
  let value;
  if (kind === "biomarker" || kind === "search") {
    value = filter.value;
    if (!isKey(value)) return fail("InvalidInput");
  }

  let before = null;
  let tie = null;
  if (cursor !== null && cursor !== undefined) {
    const parsedCursor = parseStringRowId(cursor);
    if (parsedCursor === null) return fail("InvalidCursor");
    try {
      const edge = sql.exec(
        "SELECT CAST(collected_ns AS TEXT) AS collected_ns FROM lab_events WHERE person = ? AND id = CAST(? AS INTEGER) AND revision = 1",
        person,
        parsedCursor
      ).toArray();
      if (edge.length === 0) return fail("InvalidCursor");
      before = edge[0].collected_ns;
      tie = parsedCursor;
    } catch {
      return fail("Storage");
    }
  }

  const items = [];
  let size = 0;
  try {
    while (true) {
      const rows = sql.exec(
        `SELECT CAST(r.id AS TEXT) AS id, CAST(r.collected_ns AS TEXT) AS collected_ns,
          e.revision AS revision, e.body AS body
          FROM lab_events r JOIN lab_events e
          ON e.person = r.person AND e.laboratory = r.laboratory AND e.external_id = r.external_id
          LEFT JOIN lab_events newer ON newer.person = e.person AND newer.laboratory = e.laboratory
            AND newer.external_id = e.external_id AND newer.revision > e.revision
          WHERE r.person = ? AND r.revision = 1 AND e.body IS NOT NULL AND newer.id IS NULL
          AND (? IS NULL OR r.collected_ns < CAST(? AS INTEGER)
            OR (r.collected_ns = CAST(? AS INTEGER) AND r.id < CAST(? AS INTEGER)))
          ORDER BY r.collected_ns DESC, r.id DESC LIMIT 16`,
        person,
        before,
        before,
        before,
        tie
      ).toArray();

      for (const row of rows) {
        const reportId = row.id;
        if (parseStringRowId(reportId) === null || typeof row.collected_ns !== "string") {
          return fail("Storage");
        }
        const revision = Number(row.revision);
        before = row.collected_ns;
        tie = reportId;

        if (typeof row.body !== "string") return fail("Storage");
        const report = parseJson(row.body);
        if (!report || typeof report !== "object" || Array.isArray(report)) {
          return fail("Storage");
        }
        const allObservations = Array.isArray(report.observations)
          ? report.observations
          : [];
        const observations = [];
        for (const item of allObservations) {
          if (matchesObservation(item, kind, value)) observations.push(item);
        }
        if (kind !== "reports" && observations.length === 0) continue;

        const entry = {
          reportId,
          revision,
          laboratory: report.laboratory,
          collectedAt: report.collectedAt,
          count: allObservations.length,
        };
        if (observations.length > 0) entry.observations = observations;

        size += byteLength(JSON.stringify(entry));
        if (items.length === limit || (items.length > 0 && size > 524288)) {
          return ok({ items, nextCursor: items[items.length - 1].reportId });
        }
        items.push(entry);
      }

      if (rows.length < 16) break;
    }
  } catch {
    return fail("Storage");
  }
  return ok({ items, nextCursor: null });
}
