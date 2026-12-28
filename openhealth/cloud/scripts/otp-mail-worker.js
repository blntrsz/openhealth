// Separate from the application Worker. The remote demo may submit only a
// six-digit PIN; it cannot choose recipients, sender, subject or message text.
import { verificationMail } from "../src/verification-mail.js";

const encode = (value) => new TextEncoder().encode(value);

export default {
  async fetch(request, env) {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/code") {
      return new Response(null, { status: 404 });
    }
    const token = request.headers.get("Authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
    if (!token || !env.KEY_HASH || !env.RECIPIENT || !env.SENDER) return new Response(null, { status: 401 });
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encode(token)));
    const expected = Uint8Array.from(atob(env.KEY_HASH), (c) => c.charCodeAt(0));
    if (expected.length !== hash.length || !crypto.subtle.timingSafeEqual(hash, expected)) {
      return new Response(null, { status: 401 });
    }
    if (request.headers.get("Content-Length") !== "6") return new Response(null, { status: 400 });
    const code = await request.text();
    if (!/^[0-9]{6}$/.test(code)) return new Response(null, { status: 400 });
    try {
      const result = await env.EMAIL.send(verificationMail(env.SENDER, env.RECIPIENT, code, request.headers.get("Accept-Language")));
      if (!result.messageId) throw new Error();
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 502 });
    }
  },
};
