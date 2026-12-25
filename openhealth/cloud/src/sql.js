// This import is private to one Durable Object's Wasm instance. Statements
// come from compiled Blood; user input is always a bound value.
function parameter({ kind, value }) {
  switch (kind) {
    case "null": return null;
    case "text": return value;
    case "real": return Number(value);
    case "integer": {
      const n = Number(value);
      // SQLite's INTEGER affinity converts exact decimal text on insert and
      // comparison. Never let a nanosecond timestamp round through JS.
      return Number.isSafeInteger(n) ? n : value;
    }
    default: throw new Error("Unsupported SQL binding");
  }
}

function execute(db, { sql, params, shape }) {
  const values = params.map(parameter);
  if (!shape) {
    db.exec(sql, ...values);
    return db.exec("SELECT changes(), CAST(last_insert_rowid() AS TEXT)").raw().next().value.map(String);
  }
  // SQL cursors expose integers as doubles. Project exact integers as text
  // before the cursor enters JavaScript, preserving the original ORDER BY.
  const columns = Array.from(shape, (_, i) => `c${i}`);
  const select = columns.map((col, i) => shape[i] === "i" ? `CAST(${col} AS TEXT)` : col);
  const statement = `WITH result(${columns}) AS (${sql}) SELECT ${select} FROM result`;
  return Array.from(db.exec(statement, ...values).raw(), row =>
    row.map(value => value === null ? null : String(value)));
}

export function sqlImport(db, memory) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let pending;
  return (ptr, length, out, capacity) => {
    if (length) {
      const request = decoder.decode(new Uint8Array(memory().buffer, ptr, length));
      pending = encoder.encode(JSON.stringify(execute(db, JSON.parse(request))));
      return pending.length;
    }
    if (!pending || capacity !== pending.length) throw new Error("Invalid SQL response buffer");
    new Uint8Array(memory().buffer, out, capacity).set(pending);
    pending = undefined;
    return capacity;
  };
}
