// Synthetic native stdio MCP concurrency verification against one temporary SQLite database.
// Set OPENHEALTH_DB and OPENHEALTH_CONFIG_DIR to the temporary directory so live data is never used.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const binary = process.argv[2];
if (!binary) throw new Error("Usage: node scripts/check-workout-concurrency.mjs /path/to/openhealth-mcp");
const binaryPath = resolve(binary);
if (!existsSync(binaryPath)) throw new Error(`Native MCP binary not found: ${binaryPath}`);
const concurrency = 8;
const requestTimeoutMs = 30000;

const personA = "synthetic-workout-a";
const personB = "synthetic-workout-b";
const initialWorkout = {
  day: "2026-12-29",
  kind: "simple",
  efforts: [{ type: "simple", name: "Walk" }],
};
const conflictingWorkout = {
  day: "2026-12-29",
  kind: "simple",
  efforts: [{ type: "simple", name: "Run" }],
};
const otherWorkout = {
  day: "2026-12-29",
  kind: "simple",
  efforts: [{ type: "simple", name: "Stroll" }],
};
const recordArgs = { personId: personA, requestId: "workout-record", workout: initialWorkout };

const temporaryBase = tmpdir();
const dir = await mkdtemp(join(temporaryBase, "openhealth-workout-concurrency-"));
const databasePath = join(dir, "test.sqlite3");
const configDir = join(dir, "config");
await mkdir(configDir, { recursive: true });
const childEnv = {
  ...process.env,
  OPENHEALTH_DB: databasePath,
  OPENHEALTH_CONFIG_DIR: configDir,
};

class McpProcess {
  constructor(name) {
    this.name = name;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.stderr = "";
    this.exitInfo = null;
    this.failed = false;
    this.child = spawn(binaryPath, [], { env: childEnv, stdio: ["pipe", "pipe", "pipe"] });
    this.child.stdout.setEncoding("utf8");
    this.child.stderr.setEncoding("utf8");
    this.child.stdout.on("data", (chunk) => this.receive(chunk));
    this.child.stderr.on("data", (chunk) => {
      this.stderr = (this.stderr + chunk).slice(-8192);
    });
    this.child.stdin.on("error", (error) => this.fail(error));
    this.child.on("error", (error) => this.fail(error));
    this.exitPromise = new Promise((resolveExit) => {
      this.child.once("exit", (code, signal) => {
        this.exitInfo = { code, signal };
        if (!this.failed) {
          this.fail(new Error(`process exited with code ${code}, signal ${signal}: ${this.stderr.trim()}`));
        }
        resolveExit(this.exitInfo);
      });
    });
  }

  fail(error) {
    if (this.failed) return;
    this.failed = true;
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.pending.clear();
  }

  receive(chunk) {
    this.buffer += chunk;
    let newline;
    while ((newline = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, "").trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.fail(new Error(`invalid JSON on stdout: ${line.slice(0, 200)}`));
        return;
      }
      if (message.id === undefined || message.id === null) continue;
      const waiting = this.pending.get(message.id);
      if (!waiting) continue;
      this.pending.delete(message.id);
      clearTimeout(waiting.timer);
      waiting.resolve(message);
    }
  }

  request(method, params) {
    const id = this.nextId++;
    const message = { jsonrpc: "2.0", id, method };
    if (params !== undefined) message.params = params;
    return new Promise((resolveResponse, rejectResponse) => {
      if (this.failed) {
        rejectResponse(new Error(`${this.name}: process is not available`));
        return;
      }
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectResponse(new Error(`${this.name}: timed out waiting for ${method}; stderr: ${this.stderr.trim()}`));
      }, requestTimeoutMs);
      this.pending.set(id, { resolve: resolveResponse, reject: rejectResponse, timer });
      this.child.stdin.write(`${JSON.stringify(message)}\n`);
    });
  }

  notify(method) {
    if (this.failed) return;
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method })}\n`);
  }

  async close() {
    if (this.exitInfo) return this.exitInfo;
    try {
      this.child.stdin.end();
    } catch {
      // The child may already be gone.
    }
    const force = setTimeout(() => {
      try {
        this.child.kill("SIGKILL");
      } catch {
        // Already exited.
      }
    }, 2000);
    const info = await this.exitPromise;
    clearTimeout(force);
    return info;
  }
}

function toolText(response) {
  const parts = response?.result?.content;
  if (Array.isArray(parts)) {
    return parts.filter((part) => part?.type === "text").map((part) => part.text ?? "").join(" ");
  }
  return JSON.stringify(response?.result ?? response?.error ?? response);
}

function assertToolSuccess(response, label) {
  assert.ok(response && !response.error, `${label}: JSON-RPC error ${JSON.stringify(response?.error ?? response)}`);
  assert.ok(response.result && typeof response.result === "object", `${label}: missing result`);
  assert.notEqual(response.result.isError, true, `${label}: tool error: ${toolText(response)}`);
  const payload = response.result.structuredContent;
  assert.ok(payload && typeof payload === "object" && !Array.isArray(payload), `${label}: missing structuredContent: ${toolText(response)}`);
  return payload;
}

function assertToolError(response, label) {
  assert.ok(response && !response.error, `${label}: unexpected JSON-RPC error ${JSON.stringify(response?.error ?? response)}`);
  assert.equal(response.result?.isError, true, `${label}: expected tool error, got ${JSON.stringify(response?.result)}`);
  assert.match(toolText(response), /\S/, `${label}: error message is blank`);
}

async function connect(name) {
  const client = new McpProcess(name);
  try {
    const response = await client.request("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "workout-concurrency", version: "1" },
    });
    assert.ok(response && !response.error, `${name}: initialize failed: ${JSON.stringify(response)}`);
    assert.ok(response.result && typeof response.result === "object", `${name}: initialize missing result`);
    client.notify("notifications/initialized");
    return client;
  } catch (error) {
    await client.close().catch(() => {});
    throw error;
  }
}

async function callToolOnce(name, args, label = name) {
  const client = await connect(label);
  try {
    return await client.request("tools/call", { name, arguments: args });
  } finally {
    await client.close();
  }
}

async function runConcurrent(calls) {
  const clients = [];
  try {
    await Promise.all(calls.map(async (call, index) => {
      const client = await connect(`${call.label ?? call.name}-${index + 1}`);
      clients.push(client);
      return client;
    }));
    // All independent processes are initialized and idle; release every call in one tick.
    return await Promise.all(calls.map((call, index) =>
      clients[index].request("tools/call", { name: call.name, arguments: call.arguments }),
    ));
  } finally {
    await Promise.allSettled(clients.map((client) => client.close()));
  }
}

async function fetchHistory(personId, extra = {}) {
  const label = `workout_history ${JSON.stringify({ personId, ...extra })}`;
  const response = await callToolOnce("workout_history", { personId, ...extra }, label);
  const page = assertToolSuccess(response, label);
  assert.ok(Array.isArray(page.items), `${label}: items must be an array`);
  assert.ok(Object.hasOwn(page, "nextCursor"), `${label}: missing nextCursor`);
  assert.equal(page.nextCursor, null, `${label}: unexpected nextCursor in a small history`);
  return page;
}

function assertReceipt(receipt, { id, revision, workout }, label) {
  assert.equal(typeof receipt?.id, "string", `${label}: id must be a string`);
  assert.ok(receipt.id.length > 0, `${label}: id must be nonempty`);
  if (id !== undefined) assert.equal(receipt.id, id, `${label}: id mismatch`);
  assert.equal(receipt.revision, revision, `${label}: revision mismatch`);
  assert.equal(receipt.retracted, false, `${label}: retracted must be false`);
  assert.deepEqual(receipt.workout, workout, `${label}: workout mismatch`);
  assert.deepEqual(receipt, { id: receipt.id, revision, retracted: false, workout }, `${label}: unexpected receipt fields`);
}

function assertTombstoneReceipt(receipt, { id, revision, reason }, label) {
  assert.equal(typeof receipt?.id, "string", `${label}: id must be a string`);
  assert.ok(receipt.id.length > 0, `${label}: id must be nonempty`);
  if (id !== undefined) assert.equal(receipt.id, id, `${label}: id mismatch`);
  assert.equal(receipt.revision, revision, `${label}: revision mismatch`);
  assert.equal(receipt.retracted, true, `${label}: retracted must be true`);
  assert.equal(Object.hasOwn(receipt, "workout"), false, `${label}: tombstone must not expose workout`);
  assert.equal(receipt.reason, reason, `${label}: reason mismatch`);
  assert.deepEqual(receipt, { id: receipt.id, revision, retracted: true, reason }, `${label}: unexpected tombstone receipt fields`);
}

let exitCode = 1;
try {
  // Confirm the temporary database begins empty through a normal native process.
  const empty = await fetchHistory(personA);
  assert.equal(empty.items.length, 0, "synthetic profile must begin with no workouts");
  const emptyOther = await fetchHistory(personB);
  assert.equal(emptyOther.items.length, 0, "other synthetic profile must begin with no workouts");

  // Concurrent identical retries from independent processes: one event, identical receipts.
  const retryResponses = await runConcurrent(
    Array.from({ length: concurrency }, (_, index) => ({
      name: "record_workout",
      arguments: recordArgs,
      label: `record-retry-${index + 1}`,
    })),
  );
  const receipts = retryResponses.map((response, index) => {
    const label = `concurrent record_workout #${index + 1}`;
    const receipt = assertToolSuccess(response, label);
    assertReceipt(receipt, { revision: 1, workout: initialWorkout }, label);
    return receipt;
  });
  const originalReceipt = receipts[0];
  for (const receipt of receipts.slice(1)) {
    assert.deepEqual(receipt, originalReceipt, "concurrent identical retries must return the same receipt");
  }
  const afterRetry = await fetchHistory(personA);
  assert.equal(afterRetry.items.length, 1, "concurrent identical retries must append a single event");
  assert.deepEqual(afterRetry.items[0], originalReceipt, "the single event must match the original receipt");
  const afterRetryById = await fetchHistory(personA, { id: originalReceipt.id });
  assert.deepEqual(afterRetryById.items, [originalReceipt], "history by id must contain the single event");

  // Reusing the request identifier with a different payload is rejected without mutation.
  const conflictResponse = await callToolOnce("record_workout", {
    ...recordArgs,
    workout: conflictingWorkout,
  }, "conflicting record_workout reuse");
  assertToolError(conflictResponse, "conflicting record_workout reuse");
  const afterConflict = await fetchHistory(personA);
  assert.deepEqual(afterConflict.items, [originalReceipt], "a conflicting request must leave history unchanged");

  // Competing corrections from independent processes: exactly one wins, no extra mutation.
  const correctionCandidates = Array.from({ length: concurrency }, (_, index) => ({
    day: "2026-12-29",
    kind: "simple",
    efforts: [{ type: "simple", name: `Walk corrected ${index + 1}` }],
  }));
  const correctionCalls = correctionCandidates.map((workout, index) => ({
    name: "correct_workout",
    label: `competing-correction-${index + 1}`,
    arguments: {
      personId: personA,
      requestId: `workout-correction-${index + 1}`,
      id: originalReceipt.id,
      revision: originalReceipt.revision,
      workout,
    },
  }));
  const correctionResponses = await runConcurrent(correctionCalls);
  const winners = [];
  for (const [index, response] of correctionResponses.entries()) {
    const label = `competing correction #${index + 1}`;
    if (response.result?.isError === true) {
      assertToolError(response, label);
    } else {
      const receipt = assertToolSuccess(response, label);
      assertReceipt(receipt, {
        id: originalReceipt.id,
        revision: 2,
        workout: correctionCandidates[index],
      }, label);
      winners.push({ index, receipt });
    }
  }
  assert.equal(winners.length, 1, `exactly one competing correction must win, got ${winners.length}`);
  const winner = winners[0];
  const winnerReceipt = winner.receipt;
  const afterCorrection = await fetchHistory(personA);
  assert.deepEqual(
    afterCorrection.items,
    [winnerReceipt, originalReceipt],
    "competing corrections must leave only the winning revision and original revision, newest first",
  );
  const afterCorrectionById = await fetchHistory(personA, { id: originalReceipt.id });
  assert.deepEqual(
    afterCorrectionById.items,
    [winnerReceipt, originalReceipt],
    "history by id must contain only the winning revision and original revision",
  );

  // Retrying writes after a correction remains idempotent and does not modify history.
  const retryRecordResponse = await callToolOnce("record_workout", recordArgs, "record retry after correction");
  const retryRecordReceipt = assertToolSuccess(retryRecordResponse, "record retry after correction");
  assertReceipt(retryRecordReceipt, { id: originalReceipt.id, revision: 1, workout: initialWorkout }, "record retry after correction");
  assert.deepEqual(retryRecordReceipt, originalReceipt, "record retry after correction must return the original receipt");

  const retryCorrectionResponse = await callToolOnce(
    "correct_workout",
    correctionCalls[winner.index].arguments,
    "winning correction retry after correction",
  );
  const retryCorrectionReceipt = assertToolSuccess(retryCorrectionResponse, "winning correction retry after correction");
  assertReceipt(retryCorrectionReceipt, {
    id: originalReceipt.id,
    revision: 2,
    workout: correctionCandidates[winner.index],
  }, "winning correction retry after correction");
  assert.deepEqual(retryCorrectionReceipt, winnerReceipt, "winning correction retry must return the same receipt");

  const afterRetries = await fetchHistory(personA);
  assert.deepEqual(
    afterRetries.items,
    [winnerReceipt, originalReceipt],
    "retries after correction must not append or revert history",
  );

  // Profile privacy: another profile sees nothing, cannot correct, and stays isolated.
  const otherHistoryBefore = await fetchHistory(personB);
  assert.equal(otherHistoryBefore.items.length, 0, "another profile must not see the first profile's workouts");
  const otherLookup = await callToolOnce(
    "workout_history",
    { personId: personB, id: originalReceipt.id },
    "foreign profile history by id",
  );
  assertToolError(otherLookup, "another profile must not resolve a foreign workout id");
  const foreignCorrection = await callToolOnce("correct_workout", {
    personId: personB,
    requestId: "foreign-correction",
    id: originalReceipt.id,
    revision: winnerReceipt.revision,
    workout: otherWorkout,
  }, "foreign profile correction");
  assertToolError(foreignCorrection, "another profile must not correct a foreign workout id");
  const otherReceiptResponse = await callToolOnce("record_workout", {
    personId: personB,
    requestId: "other-profile-record",
    workout: otherWorkout,
  }, "other profile record");
  const otherReceipt = assertToolSuccess(otherReceiptResponse, "other profile record");
  assertReceipt(otherReceipt, { revision: 1, workout: otherWorkout }, "other profile record");
  const otherHistory = await fetchHistory(personB);
  assert.deepEqual(otherHistory.items, [otherReceipt], "another profile must see only its own workout");
  assert.equal(
    otherReceipt.id,
    originalReceipt.id,
    "per-person IDs may repeat across profiles",
  );

  const firstDay = assertToolSuccess(
    await callToolOnce("list_workouts", { personId: personA, day: "2026-12-29" }, "first profile daily review"),
    "first profile daily review",
  );
  assert.deepEqual(firstDay.items, [winnerReceipt], "first profile must see only its own active workout");
  const otherDay = assertToolSuccess(
    await callToolOnce("list_workouts", { personId: personB, day: "2026-12-29" }, "other profile daily review"),
    "other profile daily review",
  );
  assert.deepEqual(otherDay.items, [otherReceipt], "other profile must see only its own active workout");

  const otherCrossLookup = assertToolSuccess(
    await callToolOnce(
      "workout_history",
      { personId: personB, id: originalReceipt.id },
      "other profile same-id history",
    ),
    "other profile same-id history",
  );
  assert.deepEqual(otherCrossLookup.items, [otherReceipt], "same ID must resolve only the other profile's own workout");
  assert.deepEqual(otherCrossLookup.items[0].workout, otherWorkout);
  assert.notDeepEqual(otherCrossLookup.items[0].workout, initialWorkout);

  const firstCrossLookup = assertToolSuccess(
    await callToolOnce(
      "workout_history",
      { personId: personA, id: otherReceipt.id },
      "first profile same-id history",
    ),
    "first profile same-id history",
  );
  assert.deepEqual(
    firstCrossLookup.items,
    [winnerReceipt, originalReceipt],
    "same ID must resolve only the first profile's own history",
  );

  const missingId = "999";
  const missingOtherLookup = await callToolOnce(
    "workout_history",
    { personId: personB, id: missingId },
    "other profile missing-id history",
  );
  assertToolError(missingOtherLookup, "missing workout id on the other profile must be rejected");
  const missingFirstLookup = await callToolOnce(
    "workout_history",
    { personId: personA, id: missingId },
    "first profile missing-id history",
  );
  assertToolError(missingFirstLookup, "missing workout id on the first profile must be rejected");

  const finalHistory = await fetchHistory(personA);
  assert.deepEqual(
    finalHistory.items,
    [winnerReceipt, originalReceipt],
    "foreign operations and retries must leave the first profile's history unchanged",
  );

  // Retraction replay: one tombstone is appended, identical retries return the same receipt,
  // conflicting request reuse is rejected, and daily review hides the active record.
  const retractArgs = {
    personId: personA,
    requestId: "workout-retract-1",
    id: originalReceipt.id,
    revision: winnerReceipt.revision,
    reason: "Synthetic retraction",
  };
  const retractResponse = await callToolOnce("retract_workout", retractArgs, "retract workout");
  const retractReceipt = assertToolSuccess(retractResponse, "retract workout");
  assertTombstoneReceipt(retractReceipt, {
    id: originalReceipt.id,
    revision: winnerReceipt.revision + 1,
    reason: "Synthetic retraction",
  }, "retract workout");

  const retractReplayResponse = await callToolOnce("retract_workout", retractArgs, "retract replay");
  const retractReplayReceipt = assertToolSuccess(retractReplayResponse, "retract replay");
  assert.deepEqual(retractReplayReceipt, retractReceipt, "retraction replay must return the original tombstone receipt");

  const retractConflictResponse = await callToolOnce("retract_workout", {
    ...retractArgs,
    reason: "Different retraction payload",
  }, "retract request conflict");
  assertToolError(retractConflictResponse, "conflicting retraction request reuse must be rejected");

  const dayAfterRetract = assertToolSuccess(
    await callToolOnce("list_workouts", { personId: personA, day: "2026-12-29" }, "daily review after retraction"),
    "daily review after retraction",
  );
  assert.deepEqual(dayAfterRetract, { items: [], nextCursor: null }, "retracted workout must disappear from daily review");

  const historyAfterRetract = await fetchHistory(personA);
  assert.deepEqual(
    historyAfterRetract.items,
    [retractReceipt, winnerReceipt, originalReceipt],
    "retraction must append one tombstone while preserving prior revisions",
  );
  const historyByIdAfterRetract = await fetchHistory(personA, { id: originalReceipt.id });
  assert.deepEqual(
    historyByIdAfterRetract.items,
    [retractReceipt, winnerReceipt, originalReceipt],
    "history by id must include the retraction tombstone and prior revisions",
  );

  const recordReplayAfterRetractResponse = await callToolOnce("record_workout", recordArgs, "record replay after retraction");
  const recordReplayAfterRetract = assertToolSuccess(recordReplayAfterRetractResponse, "record replay after retraction");
  assert.deepEqual(recordReplayAfterRetract, originalReceipt, "original record replay after retraction must return the original receipt");
  const historyAfterRecordReplay = await fetchHistory(personA);
  assert.deepEqual(
    historyAfterRecordReplay.items,
    [retractReceipt, winnerReceipt, originalReceipt],
    "record replay after retraction must not append another event",
  );

  const otherDayAfterRetract = assertToolSuccess(
    await callToolOnce("list_workouts", { personId: personB, day: "2026-12-29" }, "other profile review after retraction"),
    "other profile review after retraction",
  );
  assert.deepEqual(
    otherDayAfterRetract.items,
    [otherReceipt],
    "retracting the first profile's workout must not affect the other profile's colliding ID",
  );

  console.log(`Native workout concurrency verification passed (${concurrency} independent processes, temporary database).`);
  exitCode = 0;
} finally {
  await rm(dir, { recursive: true, force: true });
}
process.exitCode = exitCode;
