// Keep Miniflare's control endpoints on loopback. Only forward dashboard and
// OAuth requests, with an exact Host and a fresh per-run TLS certificate.
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { MAX_BODY_BYTES } from "../src/http.js";

export function demoHost(args, interfaces = networkInterfaces()) {
  if (!args.length) return { bind: "127.0.0.1", address: "127.0.0.1" };
  const bind =
    args[0] === "--host" && args.length <= 2
      ? (args[1] ?? "0.0.0.0")
      : args.length === 1 && args[0].startsWith("--host=")
        ? args[0].slice(7)
        : "";
  if (isIP(bind) !== 4) throw new Error("Usage: npm run dev:auth -- --host [IPv4 address]");
  if (bind !== "0.0.0.0") return { bind, address: bind };
  const nic = Object.values(interfaces)
    .flat()
    .find((ip) => ip.family === "IPv4" && !ip.internal);
  if (!nic) throw new Error("No non-loopback IPv4 address found");
  return { bind, address: nic.address };
}

const forwarded = [
  "accept",
  "content-type",
  "cookie",
  "authorization",
  "origin",
  "x-openhealth",
  "x-openhealth-person",
  "mcp-protocol-version",
  "mcp-session-id",
];

export function demoServer(cloud, directory) {
  const { host, hostname } = new URL(cloud.origin);
  const key = join(directory, "key.pem");
  const cert = execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=OpenHealth demo",
      "-addext",
      `subjectAltName=IP:${hostname}`,
      "-keyout",
      key,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const fingerprint = new X509Certificate(cert).fingerprint256;
  const server = createServer({ cert, key: readFileSync(key), requestTimeout: 15000 }, async (req, res) => {
    try {
      if (req.headers.host !== host || !req.url.startsWith("/") || req.url.startsWith("//")) {
        return res.writeHead(421).end();
      }
      if (!["GET", "HEAD", "POST"].includes(req.method)) return res.writeHead(405).end();
      const headers = { "cf-connecting-ip": req.socket.remoteAddress };
      for (const name of forwarded) if (req.headers[name]) headers[name] = req.headers[name];
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      if (size && req.method !== "POST") return res.writeHead(400).end();
      const response = await cloud.mf.dispatchFetch(cloud.origin + req.url, {
        method: req.method,
        headers,
        redirect: "manual",
        body: size ? Buffer.concat(chunks) : undefined,
      });
      for (const [name, value] of response.headers) {
        if (!["set-cookie", "content-encoding", "content-length", "transfer-encoding"].includes(name)) {
          res.setHeader(name, value);
        }
      }
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader("Set-Cookie", cookies);
      res.writeHead(response.status).end(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    }
  });
  return { server, fingerprint };
}
