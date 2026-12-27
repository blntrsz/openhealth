import assert from "node:assert/strict";
import test from "node:test";
import { demoHost } from "../scripts/demo-host.mjs";

const interfaces = {
  lo: [{ family: "IPv4", internal: true, address: "127.0.0.1" }],
  eth0: [{ family: "IPv4", internal: false, address: "192.0.2.10" }],
};

test("auth demo is loopback-only unless explicitly shared", () => {
  assert.deepEqual(demoHost([], interfaces), { bind: "127.0.0.1", address: "127.0.0.1" });
  for (const args of [["--host"], ["--host", "0.0.0.0"]]) {
    assert.deepEqual(demoHost(args, interfaces), { bind: "0.0.0.0", address: "192.0.2.10" });
  }
  for (const args of [["--host", "192.0.2.10"], ["--host=192.0.2.10"]]) {
    assert.deepEqual(demoHost(args, interfaces), { bind: "192.0.2.10", address: "192.0.2.10" });
  }
  assert.throws(() => demoHost(["--host"], { lo: interfaces.lo }), /No non-loopback/);
  for (const args of [["--hot"], ["--host", "invalid"], ["--host", "127.0.0.1", "extra"]]) {
    assert.throws(() => demoHost(args, interfaces), /Usage/);
  }
});
