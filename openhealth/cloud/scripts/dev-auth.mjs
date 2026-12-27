// Local, synthetic identities only. Nothing here is bundled into the Worker.
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { demoHost, demoServer } from "./demo-host.mjs";
import { cloudflareMail } from "./cloudflare-mail.mjs";
import { createCloud } from "../test/harness.mjs";

const args = process.argv.slice(2);
const { bind, address } = demoHost(args.filter((arg) => arg !== "--cloudflare-email"));
const mail = args.includes("--cloudflare-email") ? await cloudflareMail() : null;
const email = mail?.email ?? "demo@example.test";
const directory = await mkdtemp(join(tmpdir(), "openhealth-mail-"));
const inbox = join(directory, "latest.txt");
const port = 8791;
let cloud, server;
try {
  cloud = await createCloud({
    owned: true,
    origin: `https://${address}:${port}`,
    preview: {
      port: bind === "127.0.0.1" ? port : undefined,
      from: mail?.from,
      deliver: mail?.deliver ?? ((message) => writeFile(inbox, message.text + "\n", { mode: 0o600 })),
    },
  });
  await cloud.d1.prepare("INSERT INTO auth_invites(email) VALUES (?)").bind(email).run();
  if (bind !== "127.0.0.1") {
    const remote = demoServer(cloud, directory);
    server = remote.server;
    server.listen(port, bind);
    await once(server, "listening");
    console.log("Network demo · synthetic data only. TLS SHA-256:", remote.fingerprint);
  }
  console.log(`OpenHealth local demo: ${cloud.origin}`);
  console.log(mail ? "Cloudflare Email Sending enabled." : `Use ${email}. Simulated inbox: ${inbox}`);
  await new Promise((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
} finally {
  server?.close();
  server?.closeAllConnections();
  await cloud?.dispose();
  await rm(directory, { recursive: true, force: true });
}
