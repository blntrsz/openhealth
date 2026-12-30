import { cp, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cloud = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(cloud, "../apps/web/public");
const target = resolve(cloud, "public");
await mkdir(target, { recursive: true });
for (const name of ["index.html", "app.css", "app.js", "labels.js", "sample.js"]) {
  await cp(resolve(source, name), resolve(target, name));
}
console.log("Copied dashboard assets to cloud/public");
