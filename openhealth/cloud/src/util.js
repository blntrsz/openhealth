export const ok = (value) => ({ ok: true, value });
export const fail = (error) => ({ ok: false, error });

const encoder = new TextEncoder();
const MAX_I64 = "9223372036854775807";

// Matches Blood's meal_key/lab_key validation for untrusted identifiers.
export function isKey(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 256 &&
    encoder.encode(value).length <= 256 &&
    value.trim() === value &&
    !value.includes("\0")
  );
}

// Matches the weight domain's validate_person.
export function isWeightPerson(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim() === value &&
    !value.includes("\0")
  );
}

// A canonical positive decimal row identifier that fits exactly in JS.
export function parseRowId(value) {
  if (typeof value === "number") {
    if (Number.isSafeInteger(value) && value > 0) return value;
    return null;
  }
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || String(n) !== value) return null;
  return n;
}

// A canonical positive signed-64-bit decimal identifier kept as text.
export function parseStringRowId(value) {
  if (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value)) return null;
  if (value.length > MAX_I64.length) return null;
  if (value.length === MAX_I64.length && value > MAX_I64) return null;
  return value;
}

export function normalizeJson(value) {
  if (Array.isArray(value)) return value.map(normalizeJson);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = normalizeJson(value[key]);
    return out;
  }
  return value;
}

export function canonicalJson(value) {
  return JSON.stringify(normalizeJson(value));
}

export function parseJson(text) {
  if (typeof text !== "string") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function nowNs(nowMs = Date.now()) {
  return (BigInt(nowMs) * 1_000_000n).toString();
}

export function isEnvelope(value) {
  return Boolean(value && typeof value === "object" && typeof value.ok === "boolean");
}
