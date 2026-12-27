export class HttpError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export const MAX_BODY_BYTES = 1024 * 1024;

export async function readRequestBody(request, maxBytes = MAX_BODY_BYTES) {
  async function rejectBody(status, code) {
    try {
      await request.body?.cancel();
    } catch {}
    throw new HttpError(status, code);
  }

  const contentLength = request.headers.get("Content-Length");
  if (contentLength !== null) {
    const raw = contentLength.trim();
    if (!/^[0-9]+$/.test(raw)) return await rejectBody(400, "InvalidRequest");
    const normalized = raw.replace(/^0+(?=\d)/, "");
    if (normalized.length > 16) return await rejectBody(413, "TooLarge");
    const length = Number(normalized);
    if (!Number.isSafeInteger(length)) return await rejectBody(413, "TooLarge");
    if (length > maxBytes) return await rejectBody(413, "TooLarge");
  }

  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      if (chunk.byteLength === 0) continue;
      total += chunk.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        throw new HttpError(413, "TooLarge");
      }
      chunks.push(chunk);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    try {
      await reader.cancel();
    } catch {}
    throw new HttpError(400, "InvalidRequest");
  } finally {
    try {
      reader.releaseLock();
    } catch {}
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export function json(value, status = 200, headers = {}) {
  const response = Response.json(value, { status, headers });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function readText(request, mime) {
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== mime) {
    throw new HttpError(400, "invalid_request");
  }
  const bytes = await readRequestBody(request, 4096);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new HttpError(400, "invalid_request");
  }
}

export async function readJson(request) {
  const text = await readText(request, "application/json");
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new HttpError(400, "invalid_request");
}
