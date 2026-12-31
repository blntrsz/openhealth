import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

async function mint(c, tenantId, personId, email, role = "owner") {
  await c.seed({ email, tenantId, personId, role });
  return { email, personId, token: c.auth.sign(email) };
}

async function ok(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, undefined, name + ": " + JSON.stringify(result));
  return result.structuredContent;
}

async function err(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, true, name + " should fail: " + JSON.stringify(result));
  return result.content?.[0]?.text ?? "";
}

function headers(c, extra = {}) {
  return { Origin: c.origin, "X-OpenHealth": "write", "Content-Type": "application/json", ...extra };
}

async function raw(c, path, { method = "POST", token, headers: extra = {}, body } = {}) {
  const requestHeaders = new Headers(extra);
  if (token) requestHeaders.set("Authorization", "Bearer " + token);
  const request = {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  };
  const response = await c.mf.dispatchFetch((c.origin ?? "http://localhost") + path, request);
  const text = await response.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  return { status: response.status, text, json };
}

async function view(c, token, body, extraHeaders = {}) {
  return raw(c, "/api/view", {
    token,
    headers: { "X-OpenHealth": "read", "Content-Type": "application/json", ...extraHeaders },
    body,
  });
}

async function favorite(c, token, body, extraHeaders = {}) {
  return raw(c, "/api/lab-favorite", {
    token,
    headers: headers(c, extraHeaders),
    body,
  });
}

async function mcpWithPerson(c, token, personId, name, args = {}) {
  const response = await raw(c, "/mcp", {
    token,
    headers: { "X-OpenHealth-Person": personId, "Content-Type": "application/json" },
    body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
  });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.json?.error, undefined, response.text);
  return response.json.result;
}

function quantity({ id, biomarker, label, amount, unit = "mmol/L", specimen = "serum", method = "hexokinase", flag, ranges, comparator, sourceValue }) {
  const value = { type: "quantity", amount, unit };
  if (comparator) value.comparator = comparator;
  const observation = {
    id,
    biomarker,
    source: { label, value: sourceValue ?? ((comparator ?? "") + amount), unit },
    value,
  };
  if (specimen !== null) observation.specimen = specimen;
  if (method !== null) observation.method = method;
  if (flag) observation.interpretation = flag;
  if (ranges && ranges.length) observation.referenceRanges = ranges;
  return observation;
}

function coded({ id, biomarker, label, code, specimen = "urine", method = "dipstick", flag }) {
  const observation = {
    id,
    biomarker,
    source: { label, value: code },
    value: { type: "coded", code },
    specimen,
    method,
  };
  if (flag) observation.interpretation = flag;
  return observation;
}

function report(laboratory, externalId, collectedAt, observations) {
  return { laboratory, externalId, collectedAt, observations };
}

function amountOf(measurement) {
  return measurement?.observation?.value?.amount;
}

function monthStamp(year, monthIndex) {
  const date = new Date(Date.UTC(year, monthIndex, 15, 8, 0, 0));
  return date.toISOString().replace(".000Z", "Z");
}

test("biomarker trends work across MCP, Wasm, cloud views, favorites and profiles", async (t) => {
  const c = await createCloud();
  try {
    const alice = await mint(c, "trends-a", "person-a", "trends-a@example.test");
    const bob = await mint(c, "trends-b", "person-b", "trends-b@example.test");

    let glucoseReport;
    let ferritinDuplicateReport;
    const logged = await ok(c, alice.token, "lab.log", {
      report: report("Lab North", "panel-2023-01", "2023-01-15T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Glucose", amount: "5.00",
          flag: "normal",
          ranges: [{ kind: "reference", low: "3.9", high: "5.6", lowInclusive: true, highInclusive: true, label: "Fasting" }],
        }),
        coded({ id: "p", biomarker: "urine_protein", label: "Urine protein", code: "negative", flag: "normal" }),
        quantity({
          id: "f", biomarker: "ferritin", label: "Ferritin", amount: "40.0", unit: "ug/L",
          method: "immunoturbidimetric", flag: "normal",
          ranges: [{ kind: "reference", low: "30", high: "200" }],
        }),
        quantity({
          id: "v", biomarker: "vitamin_d", label: "Vitamin D", amount: "30.0", unit: "ng/mL",
          method: "immunoassay", flag: "normal",
        }),
        quantity({
          id: "c", biomarker: "crp", label: "CRP", amount: "1.20", unit: "mg/L",
          method: "immunoturbidimetric", flag: "normal",
          ranges: [{ kind: "reference", high: "5.0" }],
        }),
      ]),
    });
    assert.equal(logged.revision, 1);

    await ok(c, alice.token, "lab.log", {
      report: report("Lab South", "panel-2023-06", "2023-06-10T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Blood glucose", amount: "6.00",
          flag: "high", ranges: [{ kind: "reference", high: "5.5" }],
        }),
        quantity({
          id: "h", biomarker: "hba1c", label: "HbA1c", amount: "5.4", unit: "%",
          specimen: "whole blood", method: "HPLC", flag: "normal",
        }),
        quantity({
          id: "t", biomarker: "tsh", label: "TSH", amount: "1.80", unit: "mIU/L",
          method: "immunoassay", flag: "normal",
        }),
        quantity({
          id: "c", biomarker: "crp", label: "CRP", amount: "5.0", unit: "mg/L",
          method: "immunoturbidimetric", flag: "high", comparator: ">",
          ranges: [{ kind: "reference", high: "5.0" }],
        }),
      ]),
    });

    await ok(c, alice.token, "lab.log", {
      report: report("Lab North", "panel-2024-01", "2024-01-10T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Glucose", amount: "7.40",
          flag: "high", ranges: [{ kind: "reference", low: "3.9", high: "5.6" }],
        }),
        quantity({
          id: "h", biomarker: "hba1c", label: "HbA1c", amount: "5.9", unit: "%",
          specimen: "whole blood", method: "HPLC", flag: "high",
        }),
        quantity({
          id: "t", biomarker: "tsh", label: "TSH", amount: "2.10", unit: "mIU/L",
          specimen: null, method: null, flag: "normal",
        }),
        quantity({
          id: "w", biomarker: "glucose_whole", label: "Glucose", amount: "110", unit: "mg/dL",
          specimen: "whole blood", method: "glucose oxidase", flag: "normal",
          ranges: [{ kind: "reference", high: "99" }],
        }),
      ]),
    });

    glucoseReport = await ok(c, alice.token, "lab.log", {
      report: report("Lab East", "panel-2024-06", "2024-06-10T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Blood glucose", amount: "8.00",
          flag: "high", ranges: [{ kind: "reference", low: "3.9", high: "5.6" }],
        }),
        quantity({
          id: "f", biomarker: "ferritin", label: "Ferritin", amount: "80.0", unit: "ug/L",
          method: "immunoturbidimetric", flag: "normal",
          ranges: [{ kind: "reference", low: "15", high: "150" }],
        }),
      ]),
    });

    ferritinDuplicateReport = await ok(c, alice.token, "lab.log", {
      report: report("Lab Central", "ferritin-2024-07", "2024-07-01T09:00:00Z", [
        quantity({
          id: "fer-a", biomarker: "ferritin", label: "Ferritin", amount: "50.0", unit: "ug/L",
          method: "immunoturbidimetric", flag: "normal",
          ranges: [{ kind: "reference", low: "30", high: "150" }],
        }),
        quantity({
          id: "fer-b", biomarker: "ferritin", label: "Ferritin", amount: "55.0", unit: "ug/L",
          method: "immunoturbidimetric", flag: "normal",
          ranges: [{ kind: "reference", low: "30", high: "150" }],
        }),
      ]),
    });

    const retractedReport = await ok(c, alice.token, "lab.log", {
      report: report("Lab West", "retracted-2024-09", "2024-09-01T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Glucose", amount: "11.10",
          flag: "critical", ranges: [{ kind: "reference", high: "5.6" }],
        }),
        quantity({
          id: "r", biomarker: "retracted_marker", label: "Retracted marker", amount: "9.0",
          unit: "U/L", method: "photometry", flag: "normal",
        }),
      ]),
    });
    await ok(c, alice.token, "lab.retract", {
      reportId: retractedReport.reportId,
      revision: 1,
      reason: "Synthetic duplicate",
    });

    for (let i = 0; i < 27; i += 1) {
      await ok(c, alice.token, "lab.log", {
        report: report(i % 2 === 0 ? "Lab North" : "Lab South", "b12-" + i, monthStamp(2022, i), [
          quantity({
            id: "b12", biomarker: "b12", label: "Vitamin B12", amount: (400 + i * 5).toFixed(1),
            unit: "pmol/L", method: "immunoassay",
            flag: i % 10 === 0 ? "low" : "normal",
            ranges: [{ kind: "reference", low: "200", high: "900" }],
          }),
        ]),
      });
    }

    await ok(c, bob.token, "lab.log", {
      report: report("Other Lab", "other-2024", "2024-05-01T08:00:00Z", [
        quantity({
          id: "g", biomarker: "glucose", label: "Glucose", amount: "9.99",
          flag: "high", ranges: [{ kind: "reference", high: "5.6" }],
        }),
      ]),
    });

    await t.test("overview summaries, aliases, changes, flags, censoring and exact source data", async () => {
      const page = await ok(c, alice.token, "lab.biomarkers");
      assert.deepEqual(page.items.map((item) => item.biomarker), [
        "b12", "crp", "ferritin", "glucose", "glucose_whole", "hba1c", "tsh", "urine_protein", "vitamin_d",
      ]);
      assert.equal(page.nextCursor, null);

      const byKey = Object.fromEntries(page.items.map((item) => [item.biomarker, item]));
      const glucose = byKey.glucose;
      assert.equal(glucose.count, 4);
      assert.equal(glucose.favorite, false);
      assert.deepEqual(glucose.aliases, ["Blood glucose", "Glucose"]);
      assert.equal(amountOf(glucose.latest), "8.00");
      assert.equal(glucose.latest.observation.value.unit, "mmol/L");
      assert.equal(glucose.latest.observation.value.comparator, undefined);
      assert.equal(glucose.latest.observation.interpretation, "high");
      assert.equal(glucose.latest.laboratory, "Lab East");
      assert.equal(glucose.latest.collectedAt, "2024-06-10T08:00:00Z");
      assert.equal(glucose.latest.observation.source.value, "8.00");
      assert.equal(glucose.latest.observation.source.label, "Blood glucose");
      assert.deepEqual(glucose.latest.observation.referenceRanges, [
        { kind: "reference", low: "3.9", high: "5.6" },
      ]);
      assert.equal(amountOf(glucose.previous), "7.40");
      assert.equal(glucose.change, "0.60");
      assert.equal(glucose.percentChange, "8.11");
      assert.equal(glucose.minimum, "5.00");
      assert.equal(glucose.maximum, "8.00");
      assert.deepEqual(glucose.sparkline.map(amountOf), ["5.00", "6.00", "7.40", "8.00"]);
      assert.equal(glucose.sparkline[0].observation.value.type, "quantity");
      assert.equal(glucose.sparkline[3].reportId, glucoseReport.reportId);

      const ferritin = byKey.ferritin;
      assert.equal(ferritin.count, 4);
      assert.deepEqual(ferritin.aliases, ["Ferritin"]);
      assert.equal(amountOf(ferritin.latest), "55.0");
      assert.equal(ferritin.latest.reportId, ferritinDuplicateReport.reportId);
      assert.equal(amountOf(ferritin.previous), "50.0");
      assert.equal(ferritin.change, "5.00");
      assert.equal(ferritin.percentChange, "10.00");
      assert.equal(ferritin.minimum, "40.0");
      assert.equal(ferritin.maximum, "80.0");
      assert.deepEqual(ferritin.sparkline.map(amountOf), ["40.0", "80.0", "50.0", "55.0"]);

      const hba1c = byKey.hba1c;
      assert.equal(hba1c.change, "0.50");
      assert.equal(hba1c.percentChange, null);
      assert.equal(hba1c.latest.observation.value.unit, "%");
      assert.equal(hba1c.latest.observation.value.amount, "5.9");

      const crp = byKey.crp;
      assert.equal(crp.count, 2);
      assert.equal(crp.latest.observation.value.comparator, ">");
      assert.equal(crp.latest.observation.value.amount, "5.0");
      assert.equal(amountOf(crp.previous), "1.20");
      assert.equal(crp.change, null);
      assert.equal(crp.percentChange, null);
      assert.equal(crp.minimum, "1.20");
      assert.equal(crp.maximum, "1.20");
      assert.deepEqual(crp.sparkline.map(amountOf), ["1.20"]);

      const tsh = byKey.tsh;
      assert.equal(tsh.count, 2);
      assert.equal(tsh.latest.observation.specimen, undefined);
      assert.equal(tsh.latest.observation.method, undefined);
      assert.equal(tsh.previous, null);
      assert.equal(tsh.change, null);
      assert.equal(tsh.minimum, null);
      assert.equal(tsh.sparkline.length, 0);

      const urine = byKey.urine_protein;
      assert.equal(urine.count, 1);
      assert.equal(urine.latest.observation.value.type, "coded");
      assert.equal(urine.latest.observation.value.code, "negative");
      assert.equal(urine.change, null);
      assert.equal(urine.minimum, null);
      assert.equal(urine.sparkline.length, 0);

      const vitaminD = byKey.vitamin_d;
      assert.equal(vitaminD.count, 1);
      assert.equal(vitaminD.previous, null);
      assert.equal(vitaminD.change, null);
      assert.equal(vitaminD.minimum, "30.0");
      assert.equal(vitaminD.maximum, "30.0");
      assert.equal(vitaminD.sparkline.length, 1);

      const whole = byKey.glucose_whole;
      assert.equal(whole.latest.observation.value.unit, "mg/dL");
      assert.deepEqual(whole.aliases, ["Glucose"]);
      assert.equal(whole.count, 1);
      assert.equal(byKey.retracted_marker, undefined);

      const b12 = byKey.b12;
      assert.equal(b12.count, 27);
      assert.equal(amountOf(b12.latest), "530.0");
      assert.equal(amountOf(b12.previous), "525.0");
      assert.equal(b12.change, "5.00");
      assert.equal(b12.percentChange, "0.95");
      assert.equal(b12.sparkline.length, 12);
      assert.equal(amountOf(b12.sparkline[0]), "475.0");
      assert.equal(amountOf(b12.sparkline[11]), "530.0");
      assert.equal(b12.latest.observation.interpretation, "normal");
    });

    await t.test("trend history is complete, chronologically comparable and paginated", async () => {
      const trend = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(trend.summary.count, 4);
      assert.equal(trend.nextCursor, null);
      assert.deepEqual(trend.items.map(amountOf), ["8.00", "7.40", "6.00", "5.00"]);
      assert.deepEqual(trend.items.map((item) => item.reportId).slice(1, 2), [
        trend.summary.previous.reportId,
      ]);
      assert.ok(trend.items.every((item) => item.observation.biomarker === "glucose"));
      assert.deepEqual(trend.items.map((item) => item.laboratory), [
        "Lab East", "Lab North", "Lab South", "Lab North",
      ]);
      assert.equal(trend.items[0].observation.value.unit, "mmol/L");
      assert.deepEqual(trend.items[0].observation.referenceRanges, [
        { kind: "reference", low: "3.9", high: "5.6" },
      ]);
      assert.equal(trend.items[3].observation.source.label, "Glucose");
      assert.equal(trend.items[3].observation.interpretation, "normal");

      const ferritin = await ok(c, alice.token, "lab.trend", { biomarker: "ferritin" });
      assert.deepEqual(ferritin.items.map(amountOf), ["55.0", "50.0", "80.0", "40.0"]);
      assert.deepEqual(ferritin.items.slice(0, 2).map((item) => item.observation.id), ["fer-b", "fer-a"]);
      assert.equal(ferritin.items[0].collectedAt, ferritin.items[1].collectedAt);

      const qualitative = await ok(c, alice.token, "lab.trend", { biomarker: "urine_protein" });
      assert.equal(qualitative.items.length, 1);
      assert.equal(qualitative.items[0].observation.value.type, "coded");
      assert.equal(qualitative.summary.sparkline.length, 0);

      const censored = await ok(c, alice.token, "lab.trend", { biomarker: "crp" });
      assert.equal(censored.items[0].observation.value.comparator, ">");
      assert.equal(censored.summary.change, null);

      const first = await ok(c, alice.token, "lab.trend", { biomarker: "b12", limit: 25 });
      assert.equal(first.items.length, 25);
      assert.equal(first.summary.count, 27);
      assert.ok(first.nextCursor);
      assert.equal(amountOf(first.items[0]), "530.0");
      assert.equal(amountOf(first.items[24]), "410.0");
      const second = await ok(c, alice.token, "lab.trend", {
        biomarker: "b12", limit: 25, cursor: first.nextCursor,
      });
      assert.equal(second.items.length, 2);
      assert.equal(second.nextCursor, null);
      assert.equal(second.summary.count, 27);
      assert.deepEqual(second.summary, first.summary);
      assert.deepEqual(second.items.map(amountOf), ["405.0", "400.0"]);
    });

    await t.test("corrections update summaries and histories immediately; retractions disappear", async () => {
      const replacement = quantity({
        id: "g", biomarker: "glucose", label: "Blood glucose", amount: "6.50",
        flag: "normal", ranges: [{ kind: "reference", low: "3.9", high: "5.6" }],
      });
      const corrected = await ok(c, alice.token, "lab.adjust", {
        reportId: glucoseReport.reportId,
        revision: 1,
        reason: "Transcription correction",
        observation: replacement,
      });
      assert.equal(corrected.revision, 2);
      const trend = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(amountOf(trend.items[0]), "6.50");
      assert.equal(trend.items[0].observation.interpretation, "normal");
      assert.equal(amountOf(trend.summary.latest), "6.50");
      assert.equal(amountOf(trend.summary.previous), "7.40");
      assert.equal(trend.summary.change, "-0.90");
      assert.equal(trend.summary.percentChange, "-12.16");
      assert.deepEqual(trend.summary.sparkline.map(amountOf), ["5.00", "6.00", "7.40", "6.50"]);
      const overview = await ok(c, alice.token, "lab.biomarkers");
      const glucose = overview.items.find((item) => item.biomarker === "glucose");
      assert.equal(amountOf(glucose.latest), "6.50");
      assert.equal(glucose.change, "-0.90");

      const afterRetraction = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(afterRetraction.summary.count, 4);
      assert.ok(afterRetraction.items.every((item) => amountOf(item) !== "11.10"));
      const markers = await ok(c, alice.token, "lab.biomarkers");
      assert.equal(markers.items.some((item) => item.biomarker === "retracted_marker"), false);

      const temporary = await ok(c, alice.token, "lab.log", {
        report: report("Lab West", "temporary-2024-10", "2024-10-01T08:00:00Z", [
          quantity({
            id: "g", biomarker: "glucose", label: "Glucose", amount: "12.00",
            flag: "critical", ranges: [{ kind: "reference", high: "5.6" }],
          }),
        ]),
      });
      const withTemporary = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(withTemporary.summary.count, 5);
      assert.equal(amountOf(withTemporary.items[0]), "12.00");
      const removed = await ok(c, alice.token, "lab.retract", {
        reportId: temporary.reportId,
        revision: 1,
        reason: "Synthetic withdrawal",
      });
      assert.equal(removed.revision, 2);
      const after = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(after.summary.count, 4);
      assert.equal(amountOf(after.items[0]), "6.50");
      assert.ok(after.items.every((item) => amountOf(item) !== "12.00"));
    });

    await t.test("dashboard views match MCP, validate input and share pagination", async () => {
      const trendMcp = await ok(c, alice.token, "lab.trend", { biomarker: "b12", limit: 25 });
      const trendView = await view(c, alice.token, { view: "trend", biomarker: "b12", limit: 25 });
      assert.equal(trendView.status, 200, trendView.text);
      assert.deepEqual(trendView.json, trendMcp);
      assert.ok(trendView.json.nextCursor);

      const defaultTrendView = await view(c, alice.token, { view: "trend", biomarker: "b12" });
      assert.equal(defaultTrendView.status, 200);
      assert.equal(defaultTrendView.json.items.length, 25);
      assert.ok(defaultTrendView.json.nextCursor);
      assert.equal(defaultTrendView.json.summary.count, 27);
      const nextTrendView = await view(c, alice.token, {
        view: "trend", biomarker: "b12", cursor: defaultTrendView.json.nextCursor,
      });
      assert.equal(nextTrendView.status, 200);
      assert.equal(nextTrendView.json.items.length, 2);
      assert.equal(nextTrendView.json.nextCursor, null);
      assert.deepEqual(nextTrendView.json.summary, defaultTrendView.json.summary);

      const firstMarkers = await ok(c, alice.token, "lab.biomarkers", { limit: 2 });
      const firstMarkersView = await view(c, alice.token, { view: "biomarkers", limit: 2 });
      assert.equal(firstMarkersView.status, 200);
      assert.deepEqual(firstMarkersView.json, firstMarkers);
      assert.deepEqual(firstMarkers.items.map((item) => item.biomarker), ["b12", "crp"]);
      assert.equal(firstMarkers.nextCursor, "crp");
      const nextMarkers = await ok(c, alice.token, "lab.biomarkers", {
        limit: 2, cursor: firstMarkers.nextCursor,
      });
      const nextMarkersView = await view(c, alice.token, {
        view: "biomarkers", limit: 2, cursor: firstMarkers.nextCursor,
      });
      assert.equal(nextMarkersView.status, 200);
      assert.deepEqual(nextMarkersView.json, nextMarkers);
      assert.deepEqual(nextMarkers.items.map((item) => item.biomarker), ["ferritin", "glucose"]);

      const allMarkers = await ok(c, alice.token, "lab.biomarkers");
      const allMarkersView = await view(c, alice.token, { view: "biomarkers" });
      assert.equal(allMarkersView.status, 200);
      assert.deepEqual(allMarkersView.json, allMarkers);

      const glucoseMvc = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      const glucoseView = await view(c, alice.token, { view: "trend", biomarker: "glucose" });
      assert.equal(glucoseView.status, 200);
      assert.deepEqual(glucoseView.json, glucoseMvc);

      for (const body of [
        { view: "trend" },
        { view: "trend", biomarker: "" },
        { view: "trend", biomarker: "glucose", cursor: "bogus" },
        { view: "trend", biomarker: "glucose", limit: 0 },
        { view: "trend", biomarker: "glucose", limit: 101 },
        { view: "trend", biomarker: "glucose", limit: 1.5 },
        { view: "trend", biomarker: "glucose", limit: "2" },
        { view: "trend", biomarker: "glucose", personId: "person-a" },
        { view: "trend", biomarker: 42 },
        { view: "biomarkers", cursor: "missing" },
        { view: "biomarkers", limit: 0 },
        { view: "biomarkers", limit: 101 },
        { view: "biomarkers", limit: null },
      ]) {
        const response = await view(c, alice.token, body);
        assert.equal(response.status, 400, JSON.stringify({ body, response }));
      }
      const missing = await view(c, alice.token, { view: "trend", biomarker: "missing" });
      assert.equal(missing.status, 404);

      assert.match(await err(c, alice.token, "lab.trend", {}), /invalid/i);
      assert.match(await err(c, alice.token, "lab.trend", { biomarker: "" }), /invalid/i);
      assert.match(await err(c, alice.token, "lab.trend", { biomarker: "glucose", cursor: "bogus" }), /cursor/i);
      assert.match(await err(c, alice.token, "lab.trend", { biomarker: "glucose", limit: 0 }), /invalid/i);
      assert.match(await err(c, alice.token, "lab.trend", { biomarker: "glucose", limit: 101 }), /invalid/i);
      assert.match(await err(c, alice.token, "lab.trend", { biomarker: "missing" }), /no matching record|not found/i);
      assert.match(await err(c, alice.token, "lab.biomarkers", { cursor: "missing" }), /cursor/i);
      assert.match(await err(c, alice.token, "lab.biomarkers", { limit: 0 }), /invalid/i);
      assert.match(await err(c, alice.token, "lab.biomarkers", { biomarker: "glucose" }), /invalid/i);
    });

    await t.test("favorites persist per profile through strict CSRF endpoint and MCP/dashboard reads", async () => {
      const added = await favorite(c, alice.token, { biomarker: "glucose", favorite: true });
      assert.equal(added.status, 200, added.text);
      assert.deepEqual(added.json, { biomarker: "glucose", favorite: true });
      const repeated = await favorite(c, alice.token, { biomarker: "glucose", favorite: true });
      assert.equal(repeated.status, 200, repeated.text);
      assert.deepEqual(repeated.json, added.json);

      const overview = await ok(c, alice.token, "lab.biomarkers");
      assert.equal(overview.items.find((item) => item.biomarker === "glucose").favorite, true);
      assert.equal(overview.items.find((item) => item.biomarker === "crp").favorite, false);
      const trend = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(trend.summary.favorite, true);
      const markersView = await view(c, alice.token, { view: "biomarkers" });
      assert.equal(markersView.json.items.find((item) => item.biomarker === "glucose").favorite, true);
      const trendView = await view(c, alice.token, { view: "trend", biomarker: "glucose" });
      assert.equal(trendView.json.summary.favorite, true);

      const temporaryFavoriteReport = await ok(c, alice.token, "lab.log", {
        report: report("Lab East", "favorite-refresh-2024-12", "2024-12-01T08:00:00Z", [
          quantity({
            id: "g", biomarker: "glucose", label: "Blood glucose", amount: "6.60",
            flag: "normal", ranges: [{ kind: "reference", low: "3.9", high: "5.6" }],
          }),
        ]),
      });
      const refreshedTrend = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(refreshedTrend.summary.count, 5);
      assert.equal(refreshedTrend.summary.favorite, true);
      assert.equal(amountOf(refreshedTrend.items[0]), "6.60");
      const refreshedMarkers = await view(c, alice.token, { view: "biomarkers", limit: 25 });
      assert.equal(refreshedMarkers.json.items.find((item) => item.biomarker === "glucose").favorite, true);
      await ok(c, alice.token, "lab.retract", {
        reportId: temporaryFavoriteReport.reportId,
        revision: 1,
        reason: "Synthetic refresh cleanup",
      });
      const refreshedAfterRetraction = await ok(c, alice.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(refreshedAfterRetraction.summary.count, 4);
      assert.equal(refreshedAfterRetraction.summary.favorite, true);

      const removed = await favorite(c, alice.token, { biomarker: "glucose", favorite: false });
      assert.equal(removed.status, 200, removed.text);
      assert.deepEqual(removed.json, { biomarker: "glucose", favorite: false });
      assert.equal(
        (await ok(c, alice.token, "lab.biomarkers")).items.find((item) => item.biomarker === "glucose").favorite,
        false,
      );

      const bobInitial = await ok(c, bob.token, "lab.biomarkers");
      assert.equal(bobInitial.items.length, 1);
      assert.equal(bobInitial.items[0].biomarker, "glucose");
      assert.equal(bobInitial.items[0].favorite, false);
      assert.equal(amountOf(bobInitial.items[0].latest), "9.99");
      const bobFavorite = await favorite(c, bob.token, { biomarker: "glucose", favorite: true });
      assert.equal(bobFavorite.status, 200);
      assert.equal((await ok(c, bob.token, "lab.biomarkers")).items[0].favorite, true);
      assert.equal(
        (await ok(c, alice.token, "lab.biomarkers")).items.find((item) => item.biomarker === "glucose").favorite,
        false,
      );

      assert.equal((await raw(c, "/api/lab-favorite", { body: { biomarker: "glucose", favorite: true } })).status, 401);
      for (const headersCase of [
        { "Content-Type": "application/json" },
        { Origin: c.origin, "Content-Type": "application/json" },
        { Origin: "https://evil.example", "X-OpenHealth": "write", "Content-Type": "application/json" },
        { Origin: c.origin, "X-OpenHealth": "read", "Content-Type": "application/json" },
        { Origin: c.origin, "X-OpenHealth": "favorites-write", "Content-Type": "application/json" },
      ]) {
        const response = await raw(c, "/api/lab-favorite", {
          token: alice.token,
          headers: headersCase,
          body: { biomarker: "glucose", favorite: true },
        });
        assert.equal(response.status, 403, JSON.stringify({ headersCase, response }));
      }
      for (const contentType of [undefined, "text/plain", "application/x-www-form-urlencoded"]) {
        const h = { Origin: c.origin, "X-OpenHealth": "write" };
        if (contentType) h["Content-Type"] = contentType;
        const response = await raw(c, "/api/lab-favorite", {
          token: alice.token,
          headers: h,
          body: '{"biomarker":"glucose","favorite":true}',
        });
        assert.equal(response.status, 415, JSON.stringify({ contentType, response }));
      }
      const method = await raw(c, "/api/lab-favorite", {
        method: "GET",
        token: alice.token,
        headers: { Origin: c.origin, "X-OpenHealth": "write", "Content-Type": "application/json" },
      });
      assert.equal(method.status, 405);
      const query = await raw(c, "/api/lab-favorite?extra=1", {
        token: alice.token,
        headers: headers(c),
        body: { biomarker: "glucose", favorite: true },
      });
      assert.equal(query.status, 400);
      const huge = await raw(c, "/api/lab-favorite", {
        token: alice.token,
        headers: headers(c),
        body: { biomarker: "x".repeat(1100), favorite: true },
      });
      assert.equal(huge.status, 413);
      for (const body of [
        "{",
        "[]",
        "null",
        { biomarker: "glucose" },
        { favorite: true },
        { biomarker: "glucose", favorite: true, extra: 1 },
        { biomarker: "", favorite: true },
        { biomarker: "  ", favorite: true },
        { biomarker: 12, favorite: true },
        { biomarker: "glucose", favorite: "true" },
        { biomarker: "glucose", favorite: 1 },
      ]) {
        const response = await raw(c, "/api/lab-favorite", {
          token: alice.token,
          headers: headers(c),
          body,
        });
        assert.equal(response.status, 400, JSON.stringify({ body, response }));
      }
      const longKey = await favorite(c, alice.token, { biomarker: "x".repeat(257), favorite: true });
      assert.equal(longKey.status, 400, longKey.text);
    });

    await t.test("biomarker trends honor profile isolation for reads and favorites", async () => {
      const alicePage = await ok(c, alice.token, "lab.biomarkers");
      assert.ok(alicePage.items.some((item) => item.biomarker === "glucose"));
      assert.equal(alicePage.items.find((item) => item.biomarker === "glucose").count, 4);

      const bobPage = await ok(c, bob.token, "lab.biomarkers");
      assert.equal(bobPage.items.length, 1);
      assert.equal(bobPage.items[0].biomarker, "glucose");
      assert.equal(bobPage.items[0].count, 1);
      assert.equal(amountOf(bobPage.items[0].latest), "9.99");
      assert.equal(bobPage.items[0].favorite, true);

      const bobTrend = await ok(c, bob.token, "lab.trend", { biomarker: "glucose" });
      assert.equal(bobTrend.summary.count, 1);
      assert.equal(amountOf(bobTrend.items[0]), "9.99");

      const bobDashboard = await view(c, bob.token, { view: "biomarkers" });
      assert.equal(bobDashboard.status, 200);
      assert.equal(bobDashboard.json.items.length, 1);
      assert.equal(bobDashboard.json.items[0].count, 1);
      assert.equal(amountOf(bobDashboard.json.items[0].latest), "9.99");

      assert.match(await err(c, bob.token, "lab.trend", { biomarker: "ferritin" }), /no matching record|not found/i);
      const missingTrend = await view(c, bob.token, { view: "trend", biomarker: "ferritin" });
      assert.equal(missingTrend.status, 404);
      const crossPerson = await view(c, bob.token, { view: "biomarkers", personId: "person-a" });
      assert.equal(crossPerson.status, 400);

      const multiEmail = "multi-profile@example.test";
      const multiToken = c.auth.sign(multiEmail);
      await c.seed({ email: multiEmail, tenantId: "multi-1", personId: "multi-person-1" });
      await c.seed({ email: multiEmail, tenantId: "multi-2", personId: "multi-person-2" });
      for (const [personId, amount] of [["multi-person-1", "4.20"], ["multi-person-2", "6.80"]]) {
        const result = await mcpWithPerson(c, multiToken, personId, "lab.log", {
          report: report("Multi Lab", "multi-" + personId, "2024-08-01T08:00:00Z", [
            quantity({
              id: "g", biomarker: "glucose", label: "Glucose", amount,
              flag: "normal", ranges: [{ kind: "reference", low: "3.9", high: "5.6" }],
            }),
          ]),
        });
        assert.equal(result.isError, undefined, JSON.stringify(result));
      }
      const p1Favorite = await raw(c, "/api/lab-favorite", {
        token: multiToken,
        headers: headers(c, { "X-OpenHealth-Person": "multi-person-1" }),
        body: { biomarker: "glucose", favorite: true },
      });
      assert.equal(p1Favorite.status, 200, p1Favorite.text);
      const p2Favorite = await raw(c, "/api/lab-favorite", {
        token: multiToken,
        headers: headers(c, { "X-OpenHealth-Person": "multi-person-2" }),
        body: { biomarker: "glucose", favorite: false },
      });
      assert.equal(p2Favorite.status, 200, p2Favorite.text);
      const p1View = await view(c, multiToken, { view: "biomarkers" }, { "X-OpenHealth-Person": "multi-person-1" });
      const p2View = await view(c, multiToken, { view: "biomarkers" }, { "X-OpenHealth-Person": "multi-person-2" });
      assert.equal(p1View.status, 200, p1View.text);
      assert.equal(p2View.status, 200, p2View.text);
      assert.equal(amountOf(p1View.json.items[0].latest), "4.20");
      assert.equal(amountOf(p2View.json.items[0].latest), "6.80");
      assert.equal(p1View.json.items[0].favorite, true);
      assert.equal(p2View.json.items[0].favorite, false);
      const p1After = await raw(c, "/api/lab-favorite", {
        token: multiToken,
        headers: headers(c, { "X-OpenHealth-Person": "multi-person-1" }),
        body: { biomarker: "glucose", favorite: false },
      });
      assert.equal(p1After.status, 200);
      const p2After = await raw(c, "/api/lab-favorite", {
        token: multiToken,
        headers: headers(c, { "X-OpenHealth-Person": "multi-person-2" }),
        body: { biomarker: "glucose", favorite: true },
      });
      assert.equal(p2After.status, 200);
      const p1Final = await view(c, multiToken, { view: "biomarkers" }, { "X-OpenHealth-Person": "multi-person-1" });
      const p2Final = await view(c, multiToken, { view: "biomarkers" }, { "X-OpenHealth-Person": "multi-person-2" });
      assert.equal(p1Final.json.items[0].favorite, false);
      assert.equal(p2Final.json.items[0].favorite, true);
    });
  } finally {
    await c.dispose();
  }
});
