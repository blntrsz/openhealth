import { blood } from "../wasm.js";
import {
  ok,
  fail,
  isKey,
  parseStringRowId,
  canonicalJson,
  parseJson,
  nowNs,
  isEnvelope,
} from "../util.js";

const encoder = new TextEncoder();
const MAX_COMMAND_BYTES = 262144;
const MAX_PAGE_BYTES = 524288;
const PAGE_WINDOW = 16;

function byteLength(text) {
  return encoder.encode(text).length;
}

function fromBlood(result) {
  return isEnvelope(result) ? result : fail("Storage");
}

function dbStream(stream) {
  if (stream === "ingredient") return "ingredient";
  if (stream === "recipe") return "recipe";
  if (stream === "diary") return "meal";
  return null;
}

function parseRecordBody(body) {
  const raw = parseJson(body);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw;
}

function lookupRecord(sql, person, stream, id, revision) {
  if (!isKey(person) || !isKey(id)) return fail("InvalidInput");
  let rev = null;
  if (revision !== null && revision !== undefined) {
    if (!Number.isSafeInteger(revision) || revision < 1) {
      return fail("InvalidInput");
    }
    rev = revision;
  }
  const rows = sql
    .exec(
      "SELECT body, removed FROM meal_events WHERE person=? AND stream=? AND entity=? AND (? IS NULL OR revision=?) ORDER BY revision DESC LIMIT 1",
      person,
      stream,
      id,
      rev,
      rev,
    )
    .toArray();
  if (rows.length === 0) return fail("NotFound");
  const row = rows[0];
  if (Number(row.removed) !== 0) return fail("NotFound");
  const record = parseRecordBody(row.body);
  if (!record) return fail("Storage");
  return ok(record);
}

function inspectVersion(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return fail("InvalidInput");
  }
  if (typeof value.id !== "string") return fail("InvalidInput");
  if (
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision)
  ) {
    return fail("InvalidInput");
  }
  return ok({ id: value.id, revision: value.revision });
}

function inspectChange(change) {
  if (change === null || typeof change !== "object" || Array.isArray(change)) {
    return fail("InvalidInput");
  }
  const kind = change.kind;
  if (kind === "ingredient" || kind === "recipe" || kind === "log") {
    let previous = null;
    if (change.previous !== null && change.previous !== undefined) {
      const checked = inspectVersion(change.previous);
      if (!checked.ok) return checked;
      previous = checked.value;
    }
    if (kind === "ingredient") {
      const ingredient = change.ingredient;
      if (
        ingredient === null ||
        typeof ingredient !== "object" ||
        Array.isArray(ingredient)
      ) {
        return fail("InvalidInput");
      }
      return ok({ kind, stream: "ingredient", previous, ingredient });
    }
    if (kind === "recipe") {
      const recipe = change.recipe;
      if (
        recipe === null ||
        typeof recipe !== "object" ||
        Array.isArray(recipe)
      ) {
        return fail("InvalidInput");
      }
      return ok({ kind, stream: "recipe", previous, recipe });
    }
    const entry = change.entry;
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      return fail("InvalidInput");
    }
    return ok({ kind, stream: "meal", previous, entry });
  }
  if (kind === "archive") {
    const stream = dbStream(change.stream);
    if (stream === null) return fail("InvalidInput");
    if (
      change.previous === null ||
      typeof change.previous !== "object" ||
      Array.isArray(change.previous)
    ) {
      return fail("InvalidInput");
    }
    const checked = inspectVersion(change.previous);
    if (!checked.ok) return checked;
    return ok({ kind, stream, previous: checked.value });
  }
  return fail("InvalidInput");
}

function nextVersion(sql, person, stream, previous) {
  if (previous !== null) {
    if (!isKey(previous.id)) return fail("InvalidInput");
    const found = lookupRecord(sql, person, stream, previous.id, null);
    if (!found.ok) return found;
    const current = Number(found.value.revision);
    if (!Number.isSafeInteger(current) || current < 1) return fail("Storage");
    if (current !== previous.revision) return fail("Conflict");
    return ok({ id: previous.id, revision: current + 1 });
  }
  const rows = sql
    .exec("SELECT CAST(COALESCE(MAX(seq),0)+1 AS TEXT) AS next_id FROM meal_events")
    .toArray();
  const next = rows.length === 0 ? null : parseStringRowId(rows[0].next_id);
  if (next === null) return fail("Storage");
  return ok({ id: next, revision: 1 });
}

function resolveRecipe(sql, person, input) {
  const recipe = structuredClone(input);
  if (!recipe || !Array.isArray(recipe.ingredients)) {
    return fail("InvalidInput");
  }
  const lines = [];
  for (const component of recipe.ingredients) {
    if (!component || typeof component !== "object") {
      return fail("InvalidInput");
    }
    const requested = component.revision ?? null;
    const found = lookupRecord(
      sql,
      person,
      "ingredient",
      component.ingredientId,
      requested,
    );
    if (!found.ok) return found;
    const record = found.value;
    if (record.type !== "ingredient") return fail("Storage");
    const resolvedRevision = Number(record.revision);
    if (!Number.isSafeInteger(resolvedRevision) || resolvedRevision < 1) {
      return fail("Storage");
    }
    if (requested !== null && resolvedRevision !== requested) {
      return fail("NotFound");
    }
    const line = fromBlood(
      blood.mealIngredientLine(record.ingredient, component.quantity),
    );
    if (!line.ok) return line;
    component.revision = resolvedRevision;
    lines.push(line.value);
  }
  const total = fromBlood(blood.mealSumLines(lines));
  if (!total.ok) return total;
  return ok({ recipe, lines, total: total.value });
}

function resolveEntry(sql, person, input) {
  const entry = structuredClone(input);
  if (!entry || !Array.isArray(entry.items)) return fail("InvalidInput");
  const lines = [];
  for (const item of entry.items) {
    if (!item || typeof item !== "object") return fail("InvalidInput");
    if (item.type === "ingredient") {
      const requested = item.revision ?? null;
      const found = lookupRecord(
        sql,
        person,
        "ingredient",
        item.ingredientId,
        requested,
      );
      if (!found.ok) return found;
      const record = found.value;
      if (record.type !== "ingredient") return fail("Storage");
      const resolvedRevision = Number(record.revision);
      if (!Number.isSafeInteger(resolvedRevision) || resolvedRevision < 1) {
        return fail("Storage");
      }
      if (requested !== null && resolvedRevision !== requested) {
        return fail("NotFound");
      }
      const line = fromBlood(
        blood.mealIngredientLine(record.ingredient, item.quantity),
      );
      if (!line.ok) return line;
      item.revision = resolvedRevision;
      lines.push(line.value);
    } else if (item.type === "recipe") {
      const requested = item.revision ?? null;
      const found = lookupRecord(
        sql,
        person,
        "recipe",
        item.recipeId,
        requested,
      );
      if (!found.ok) return found;
      const record = found.value;
      if (record.type !== "recipe") return fail("Storage");
      const resolvedRevision = Number(record.revision);
      if (!Number.isSafeInteger(resolvedRevision) || resolvedRevision < 1) {
        return fail("Storage");
      }
      if (requested !== null && resolvedRevision !== requested) {
        return fail("NotFound");
      }
      const line = fromBlood(
        blood.mealRecipeLine(record.recipe, record.total, item.quantity),
      );
      if (!line.ok) return line;
      item.revision = resolvedRevision;
      lines.push(line.value);
    } else {
      return fail("InvalidInput");
    }
  }
  const total = fromBlood(blood.mealSumLines(lines));
  if (!total.ok) return total;
  return ok({ entry, lines, total: total.value });
}

function insertEvent(sql, event) {
  sql.exec(
    `INSERT INTO meal_events
      (seq,person,request,command,stream,entity,revision,recorded_ns,sort_ns,day,removed,body)
     VALUES (CAST(? AS INTEGER),?,?,?,?,?,?,CAST(? AS INTEGER),CAST(? AS INTEGER),?,?,?)`,
    event.revision === 1 ? event.entity : null,
    event.person,
    event.request,
    event.command,
    event.stream,
    event.entity,
    event.revision,
    event.recordedNs,
    event.sortNs,
    event.day,
    event.removed,
    event.body,
  );
}

export function write(sql, person, request, change, nowMs) {
  try {
    if (!isKey(person) || !isKey(request)) return fail("InvalidInput");
    const inspected = inspectChange(change);
    if (!inspected.ok) return inspected;
    const checked = inspected.value;
    // Normalize through Blood before comparing retries. Only the pure input
    // validators run here; a retry never consults today's catalog.
    let validation;
    if (checked.kind === "ingredient") {
      const result = fromBlood(blood.mealValidateIngredient(checked.ingredient));
      if (!result.ok) return result;
      checked.ingredient = result.value;
    } else if (checked.kind === "recipe") {
      const result = fromBlood(blood.mealValidateRecipe(checked.recipe));
      if (!result.ok) return result;
      checked.recipe = result.value;
    } else if (checked.kind === "log") {
      const result = fromBlood(blood.mealValidateEntry(checked.entry));
      if (!result.ok) return result;
      validation = result.value;
      checked.entry = validation.entry;
    }
    const command = canonicalJson(checked);
    if (byteLength(command) > MAX_COMMAND_BYTES) return fail("InvalidInput");

    const prior = sql
      .exec(
        "SELECT command, body FROM meal_events WHERE person=? AND request=?",
        person,
        request,
      )
      .toArray();
    if (prior.length > 0) {
      if (prior[0].command !== command) return fail("Conflict");
      const raw = parseRecordBody(prior[0].body);
      if (!raw) return fail("Storage");
      return fromBlood(blood.mealDisplayRecord(raw));
    }

    const versionResult = nextVersion(
      sql,
      person,
      checked.stream,
      checked.previous,
    );
    if (!versionResult.ok) return versionResult;
    const version = versionResult.value;
    const recordedNs = nowNs(nowMs);

    let raw;
    let sortNs = recordedNs;
    let day = null;
    let removed = 0;

    if (checked.kind === "ingredient") {
      raw = {
        type: "ingredient",
        id: version.id,
        revision: version.revision,
        ingredient: structuredClone(checked.ingredient),
      };
    } else if (checked.kind === "recipe") {
      const resolved = resolveRecipe(sql, person, checked.recipe);
      if (!resolved.ok) return resolved;
      raw = {
        type: "recipe",
        id: version.id,
        revision: version.revision,
        recipe: resolved.value.recipe,
        lines: resolved.value.lines,
        total: resolved.value.total,
      };
    } else if (checked.kind === "log") {
      const resolved = resolveEntry(sql, person, checked.entry);
      if (!resolved.ok) return resolved;
      day = validation.day;
      sortNs = String(validation.timestampNs);
      raw = {
        type: "logged",
        id: version.id,
        revision: version.revision,
        meal: resolved.value.entry,
        lines: resolved.value.lines,
        total: resolved.value.total,
      };
    } else {
      raw = {
        type: "removed",
        id: version.id,
        revision: version.revision,
      };
      removed = 1;
    }

    insertEvent(sql, {
      person,
      request,
      command,
      stream: checked.stream,
      entity: version.id,
      revision: version.revision,
      recordedNs,
      sortNs,
      day,
      removed,
      body: JSON.stringify(raw),
    });
    return fromBlood(blood.mealDisplayRecord(raw));
  } catch {
    return fail("Storage");
  }
}

export function get(sql, person, stream, id, revision) {
  try {
    if (!isKey(person)) return fail("InvalidInput");
    const streamKey = dbStream(stream);
    if (streamKey === null) return fail("InvalidInput");
    if (!isKey(id)) return fail("InvalidInput");
    let rev = null;
    if (revision !== null && revision !== undefined) {
      if (!Number.isSafeInteger(revision) || revision < 1) {
        return fail("InvalidInput");
      }
      rev = revision;
    }
    const found = lookupRecord(sql, person, streamKey, id, rev);
    if (!found.ok) return found;
    return fromBlood(blood.mealDisplayRecord(found.value));
  } catch {
    return fail("Storage");
  }
}

export function preview(sql, person, entry) {
  try {
    if (!isKey(person)) return fail("InvalidInput");
    const valid = fromBlood(blood.mealValidateEntry(entry));
    if (!valid.ok) return valid;
    const resolved = resolveEntry(sql, person, entry);
    if (!resolved.ok) return resolved;
    const details = {
      entry: resolved.value.entry,
      lines: resolved.value.lines,
      total: resolved.value.total,
    };
    return fromBlood(blood.mealDisplayDetails(details));
  } catch {
    return fail("Storage");
  }
}

function lowerText(value) {
  return typeof value === "string" ? value.toLowerCase() : "";
}

function matchesRecord(raw, mode, query, selected) {
  if (mode === "ingredients") {
    if (raw.type !== "ingredient") return false;
    const ingredient = raw.ingredient;
    if (!ingredient || typeof ingredient !== "object") return false;
    if (lowerText(ingredient.name).includes(query)) return true;
    if (lowerText(ingredient.brand ?? "").includes(query)) return true;
    if (Array.isArray(ingredient.aliases)) {
      for (const alias of ingredient.aliases) {
        if (lowerText(alias).includes(query)) return true;
      }
    }
    return false;
  }
  if (mode === "recipes") {
    if (raw.type !== "recipe") return false;
    const recipe = raw.recipe;
    if (!recipe || typeof recipe !== "object") return false;
    return lowerText(recipe.name).includes(query);
  }
  if (mode === "diary") {
    if (raw.type !== "logged") return false;
    const meal = raw.meal;
    if (!meal || typeof meal !== "object") return false;
    if (selected === null) return true;
    return meal.type === selected;
  }
  return false;
}

export function list(sql, person, filter, cursor, limit) {
  try {
    if (!isKey(person)) return fail("InvalidInput");
    if (
      typeof limit !== "number" ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return fail("InvalidInput");
    }
    if (!filter || typeof filter !== "object" || Array.isArray(filter)) {
      return fail("InvalidInput");
    }
    const kind = filter.kind;
    let mode;
    let stream;
    let query = "";
    let lower = null;
    let upper = null;
    let selected = null;

    if (kind === "ingredients") {
      if (typeof filter.query !== "string") return fail("InvalidInput");
      mode = "ingredients";
      stream = "ingredient";
      query = filter.query.trim().toLowerCase();
    } else if (kind === "recipes") {
      if (typeof filter.query !== "string") return fail("InvalidInput");
      mode = "recipes";
      stream = "recipe";
      query = filter.query.trim().toLowerCase();
    } else if (kind === "diary") {
      const start = filter.start ?? null;
      const end = filter.end ?? null;
      const type = filter.type ?? null;
      if (start !== null && typeof start !== "string") {
        return fail("InvalidInput");
      }
      if (end !== null && typeof end !== "string") {
        return fail("InvalidInput");
      }
      const window = fromBlood(blood.mealValidateWindow(start, end));
      if (!window.ok) return window;
      if (
        type !== null &&
        type !== "breakfast" &&
        type !== "lunch" &&
        type !== "dinner" &&
        type !== "snack"
      ) {
        return fail("InvalidInput");
      }
      mode = "diary";
      stream = "meal";
      lower = start;
      upper = end;
      selected = type;
    } else {
      return fail("InvalidInput");
    }

    let before = null;
    let tie = null;
    if (cursor !== null && cursor !== undefined) {
      if (typeof cursor !== "string") return fail("InvalidCursor");
      const seq = parseStringRowId(cursor);
      if (seq === null) return fail("InvalidCursor");
      const edge = sql
        .exec(
          "SELECT CAST(sort_ns AS TEXT) AS sort_ns FROM meal_events WHERE person=? AND stream=? AND seq=CAST(? AS INTEGER)",
          person,
          stream,
          seq,
        )
        .toArray();
      if (edge.length === 0 || typeof edge[0].sort_ns !== "string") {
        return fail("InvalidCursor");
      }
      before = edge[0].sort_ns;
      tie = seq;
    }

    const items = [];
    let last = null;
    let bytes = 0;

    while (true) {
      const rows = sql
        .exec(
          `SELECT CAST(e.seq AS TEXT) AS seq, CAST(e.sort_ns AS TEXT) AS sort_ns, e.body
           FROM meal_events e
           LEFT JOIN meal_events newer
             ON newer.person=e.person AND newer.stream=e.stream
             AND newer.entity=e.entity AND newer.revision>e.revision
           WHERE e.person=? AND e.stream=? AND e.removed=0 AND newer.seq IS NULL
             AND (? IS NULL OR e.sort_ns < CAST(? AS INTEGER)
               OR (e.sort_ns = CAST(? AS INTEGER) AND e.seq < CAST(? AS INTEGER)))
             AND (? IS NULL OR e.day >= ?)
             AND (? IS NULL OR e.day < ?)
           ORDER BY e.sort_ns DESC, e.seq DESC
           LIMIT 16`,
          person,
          stream,
          before,
          before,
          before,
          tie,
          lower,
          lower,
          upper,
          upper,
        )
        .toArray();

      for (const row of rows) {
        const seq = row.seq;
        if (parseStringRowId(seq) === null || typeof row.sort_ns !== "string") {
          return fail("Storage");
        }
        before = row.sort_ns;
        tie = seq;
        const raw = parseRecordBody(row.body);
        if (!raw) return fail("Storage");
        if (!matchesRecord(raw, mode, query, selected)) continue;
        bytes += byteLength(JSON.stringify(raw));
        if (items.length === limit || (items.length > 0 && bytes > MAX_PAGE_BYTES)) {
          return ok({ items, nextCursor: last });
        }
        const displayed = fromBlood(blood.mealDisplayRecord(raw));
        if (!displayed.ok) return displayed;
        last = seq;
        items.push(displayed.value);
      }
      if (rows.length < PAGE_WINDOW) break;
    }
    return ok({ items, nextCursor: null });
  } catch {
    return fail("Storage");
  }
}

export function summary(sql, person, start, end, groupBy) {
  try {
    if (!isKey(person)) return fail("InvalidInput");
    if (typeof start !== "string" || typeof end !== "string") {
      return fail("InvalidInput");
    }
    const window = fromBlood(blood.mealValidateWindow(start, end));
    if (!window.ok) return window;
    const group = groupBy ?? null;
    if (group !== null && group !== "mealType" && group !== "day") {
      return fail("InvalidInput");
    }

    const rows = sql
      .exec(
        `SELECT e.body FROM meal_events e
         LEFT JOIN meal_events newer
           ON newer.person=e.person AND newer.stream=e.stream
           AND newer.entity=e.entity AND newer.revision>e.revision
         WHERE e.person=? AND e.stream='meal' AND e.removed=0 AND newer.seq IS NULL
           AND e.day >= ? AND e.day < ?
         ORDER BY e.sort_ns DESC, e.seq DESC`,
        person,
        start,
        end,
      )
      .toArray();

    let mealCount = 0;
    let total = null;
    const groups = [];
    const groupIndex = new Map();

    for (const row of rows) {
      const raw = parseRecordBody(row.body);
      if (!raw) return fail("Storage");
      if (raw.type !== "logged" || !raw.meal || !raw.total) {
        return fail("Storage");
      }
      mealCount += 1;
      if (total === null) {
        total = structuredClone(raw.total);
      } else {
        const added = fromBlood(blood.mealAddTotals(total, raw.total));
        if (!added.ok) return added;
        total = added.value;
      }
      if (group !== null) {
        let key;
        if (group === "day") {
          if (typeof raw.meal.eatenAt !== "string") return fail("Storage");
          key = raw.meal.eatenAt.slice(0, 10);
        } else {
          key = raw.meal.type;
        }
        if (typeof key !== "string") return fail("Storage");
        const existing = groupIndex.get(key);
        if (existing === undefined) {
          groupIndex.set(key, groups.length);
          groups.push({
            key,
            mealCount: 1,
            total: structuredClone(raw.total),
          });
        } else {
          const entry = groups[existing];
          entry.mealCount += 1;
          const added = fromBlood(blood.mealAddTotals(entry.total, raw.total));
          if (!added.ok) return added;
          entry.total = added.value;
        }
      }
    }

    let displayTotal = null;
    if (total !== null) {
      const shown = fromBlood(blood.mealDisplayTotal(total));
      if (!shown.ok) return shown;
      displayTotal = shown.value;
    }
    const displayGroups = [];
    for (const group of groups) {
      const shown = fromBlood(blood.mealDisplayTotal(group.total));
      if (!shown.ok) return shown;
      displayGroups.push({
        key: group.key,
        mealCount: group.mealCount,
        total: shown.value,
      });
    }
    return ok({ mealCount, total: displayTotal, groups: displayGroups });
  } catch {
    return fail("Storage");
  }
}
