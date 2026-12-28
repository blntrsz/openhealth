import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { verificationMail } from "../src/verification-mail.js";

export async function cloudflareMail() {
  const file = join(homedir(), ".local/state/openhealth/demo-mail.json");
  if ((await stat(file)).mode & 0o077) throw new Error("Mail settings must be owner-only (chmod 600)");
  const { endpoint, email, from = "codes@login.useopenhealth.com", token } = JSON.parse(await readFile(file, "utf8"));
  if (
    !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/code$/.test(endpoint) ||
    !/^[\w-]{43}$/.test(token) ||
    !email ||
    !from
  )
    throw new Error("Invalid demo mail settings");
  return {
    email,
    from,
    async deliver(message) {
      const code = message.text.match(/\b[0-9]{6}\b/)?.[0];
      const language = message.text === verificationMail(from, email, code, "hu").text ? "hu" : "en";
      if (
        !code ||
        message.to !== email ||
        message.from !== from ||
        message.text !== verificationMail(from, email, code, language).text
      )
        throw new Error("Unexpected message");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Accept-Language": language },
        body: code,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (response.status !== 204) throw new Error("Cloudflare did not accept the email");
      console.log("Cloudflare accepted a login email.");
    },
  };
}
