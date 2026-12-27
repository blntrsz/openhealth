function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function secret() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function digest(text) {
  return base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function invited(db, email) {
  return !!(await db.prepare("SELECT 1 FROM auth_invites WHERE email = ?").bind(email).first());
}

export async function active(db, email) {
  return !!(await db
    .prepare(
      `SELECT 1 FROM auth_invites JOIN memberships USING(email)
    WHERE email = ? LIMIT 1`,
    )
    .bind(email)
    .first());
}
