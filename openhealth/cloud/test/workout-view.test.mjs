import test from "node:test";
import assert from "node:assert/strict";
import { createCloud } from "./harness.mjs";

const DAY = "2026-12-27";
const PREVIOUS_DAY = "2026-12-26";
const CORRECTED_DAY = "2026-12-24";
const DECIMAL_DAY = "2026-12-22";

const strengthWorkout = {
  day: DAY,
  time: "07:30",
  kind: "strength",
  notes: "Synthetic leg day",
  measurements: { durationSeconds: 2700, caloriesKcal: 280 },
  efforts: [
    {
      type: "strength",
      name: "Synthetic back squat",
      sets: [
        { reps: 5, load: { type: "external", kg: 62.5 } },
        { reps: 5, load: { type: "bodyweight" } },
      ],
    },
  ],
};

const strengthStoredWorkout = {
  day: DAY,
  time: "07:30",
  kind: "strength",
  notes: "Synthetic leg day",
  measurements: { durationSeconds: 2700, caloriesKcal: "280" },
  efforts: [
    {
      type: "strength",
      name: "Synthetic back squat",
      sets: [
        { reps: 5, load: { type: "external", kg: "62.5" } },
        { reps: 5, load: { type: "bodyweight" } },
      ],
    },
  ],
};

const cardioWorkout = {
  day: DAY,
  time: "18:15",
  kind: "cardio",
  efforts: [
    {
      type: "cardio",
      name: "Synthetic row",
      measurements: {
        durationSeconds: 600,
        distanceM: "2000",
        avgHeartRateBpm: 132,
        caloriesKcal: "140",
      },
    },
  ],
};

const cardioStoredWorkout = cardioWorkout;

function simpleWorkout(day, name) {
  return { day, kind: "simple", efforts: [{ type: "simple", name }] };
}

async function mint(c, tenantId, personId, email, role = "owner") {
  await c.seed({ email, tenantId, personId, role });
  return { email, tenantId, personId, token: c.auth.sign(email) };
}

async function ok(c, token, name, args = {}) {
  const result = await c.mcpCall(token, name, args);
  assert.equal(result.isError, undefined, `${name}: ${JSON.stringify(result)}`);
  return result.structuredContent;
}

test("cloud workout view returns authenticated daily pages, isolates profiles and validates input", async (t) => {
  const c = await createCloud();
  t.after(() => c.dispose());
  const alice = await mint(c, "tenant-workout-view", "person-workout-a", "alice-workout@example.test");
  const bob = await mint(c, "tenant-workout-view", "person-workout-b", "bob-workout@example.test");

  const strength = await ok(c, alice.token, "record_workout", {
    requestId: "alice-strength",
    workout: strengthWorkout,
  });
  const cardio = await ok(c, alice.token, "record_workout", {
    requestId: "alice-cardio",
    workout: cardioWorkout,
  });
  const previous = await ok(c, alice.token, "record_workout", {
    requestId: "alice-previous",
    workout: simpleWorkout(PREVIOUS_DAY, "Synthetic stretch"),
  });
  const bobWorkout = await ok(c, bob.token, "record_workout", {
    requestId: "bob-simple",
    workout: simpleWorkout(DAY, "Synthetic bob stretch"),
  });

  assert.equal(strength.id, "1");
  assert.equal(cardio.id, "2");
  assert.equal(previous.id, "3");
  assert.equal(bobWorkout.id, "1", "IDs are allocated per person");

  const tenants = await c.mf.getDurableObjectNamespace("TENANT", "openhealth");
  const aliceStore = tenants.get(tenants.idFromName(alice.tenantId));
  const preciseResult = await aliceStore.tool(alice.personId, "record_workout", {
    requestId: "alice-precise-decimal",
    workout: {
      day: DECIMAL_DAY,
      time: "06:45",
      kind: "mixed",
      efforts: [
        {
          type: "strength",
          name: "Synthetic precision lift",
          sets: [{ reps: 1, load: { type: "external", kg: "60.125000000000000001" } }],
        },
        {
          type: "cardio",
          name: "Synthetic precision row",
          measurements: {
            durationSeconds: 120,
            distanceM: "1500.123456789012345678",
            avgHeartRateBpm: 130,
            caloriesKcal: "123.456789012345678901",
          },
        },
      ],
    },
  });
  assert.equal(preciseResult.ok, true, JSON.stringify(preciseResult));
  const preciseRecord = preciseResult.value;

  await t.test("preserves exact decimal strings for numeric and string inputs", async () => {
    const response = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: DECIMAL_DAY },
    });
    assert.equal(response.status, 200, response.text);
    assert.deepEqual(response.json, { items: [preciseRecord], nextCursor: null });
    assert.equal(response.json.items[0].workout.efforts[0].sets[0].load.kg, "60.125000000000000001");
    assert.equal(
      response.json.items[0].workout.efforts[1].measurements.distanceM,
      "1500.123456789012345678",
    );
    assert.equal(
      response.json.items[0].workout.efforts[1].measurements.caloriesKcal,
      "123.456789012345678901",
    );
  });

  await t.test("returns the selected day for the authenticated profile in submitted order", async () => {
    assert.deepEqual(strength, { id: strength.id, revision: 1, retracted: false, workout: strengthStoredWorkout });
    assert.deepEqual(cardio, { id: cardio.id, revision: 1, retracted: false, workout: cardioStoredWorkout });
    assert.equal(typeof strength.workout.efforts[0].sets[0].load.kg, "string");
    assert.equal(typeof strength.workout.measurements.caloriesKcal, "string");
    assert.equal(typeof cardio.workout.efforts[0].measurements.distanceM, "string");
    assert.equal(typeof cardio.workout.efforts[0].measurements.caloriesKcal, "string");

    const selected = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: DAY },
    });
    assert.equal(selected.status, 200, selected.text);
    assert.equal(selected.headers.get("cache-control"), "no-store");
    assert.equal(selected.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(selected.json, { items: [strength, cardio], nextCursor: null });
    const aliceIdOne = selected.json.items.find((item) => item.id === bobWorkout.id);
    assert.equal(aliceIdOne.workout.efforts[0].name, "Synthetic back squat");

    const previousDay = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: PREVIOUS_DAY },
    });
    assert.equal(previousDay.status, 200, previousDay.text);
    assert.deepEqual(previousDay.json, { items: [previous], nextCursor: null });

    const emptyDay = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: "2026-12-23" },
    });
    assert.equal(emptyDay.status, 200, emptyDay.text);
    assert.deepEqual(emptyDay.json, { items: [], nextCursor: null });

    const bobDay = await c.request("/api/view", {
      method: "POST",
      token: bob.token,
      body: { view: "workouts", start: DAY },
    });
    assert.equal(bobDay.status, 200, bobDay.text);
    assert.deepEqual(bobDay.json, { items: [bobWorkout], nextCursor: null });
    assert.equal(bobDay.json.items[0].workout.efforts[0].name, "Synthetic bob stretch");
  });

  await t.test("moves a corrected workout to the corrected day only", async () => {
    const corrected = await ok(c, alice.token, "correct_workout", {
      requestId: "alice-move",
      id: previous.id,
      revision: 1,
      reason: "Synthetic day correction",
      workout: simpleWorkout(CORRECTED_DAY, "Synthetic stretch corrected"),
    });
    assert.equal(corrected.id, previous.id);
    assert.equal(corrected.revision, 2);
    assert.equal(corrected.reason, "Synthetic day correction");
    assert.deepEqual(corrected.workout, simpleWorkout(CORRECTED_DAY, "Synthetic stretch corrected"));

    for (const [day, expected] of [
      [PREVIOUS_DAY, []],
      [CORRECTED_DAY, [corrected]],
      [DAY, [strength, cardio]],
    ]) {
      const response = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        body: { view: "workouts", start: day },
      });
      assert.equal(response.status, 200, response.text);
      assert.deepEqual(response.json, { items: expected, nextCursor: null }, day);
    }

    const bobCorrectedDay = await c.request("/api/view", {
      method: "POST",
      token: bob.token,
      body: { view: "workouts", start: CORRECTED_DAY },
    });
    assert.equal(bobCorrectedDay.status, 200, bobCorrectedDay.text);
    assert.deepEqual(bobCorrectedDay.json, { items: [], nextCursor: null });
  });

  await t.test("rejects person and tenant overrides", async () => {
    const anonymous = await c.request("/api/view", {
      method: "POST",
      body: { view: "workouts", start: DAY },
    });
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.json.error, "Unauthorized");

    const wrongHeader = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      headers: { "X-OpenHealth-Person": bob.personId },
      body: { view: "workouts", start: DAY },
    });
    assert.equal(wrongHeader.status, 403);
    assert.equal(wrongHeader.json.error, "Forbidden");

    for (const extra of [
      { personId: bob.personId },
      { tenantId: "tenant-other" },
    ]) {
      const response = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        body: { view: "workouts", start: DAY, ...extra },
      });
      assert.equal(response.status, 400, response.text);
      assert.equal(response.json.error, "InvalidRequest");
    }

    const selected = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: DAY },
    });
    assert.equal(selected.status, 200, selected.text);
    assert.deepEqual(selected.json, { items: [strength, cardio], nextCursor: null });
    assert.equal(
      selected.json.items.some((item) => item.workout?.efforts?.[0]?.name === "Synthetic bob stretch"),
      false,
    );
  });

  await t.test("validates day, cursor and view fields", async () => {
    const cases = [
      [{ view: "workouts" }, "InvalidInput"],
      [{ view: "workouts", start: null }, "InvalidInput"],
      [{ view: "workouts", start: "2026-02-30" }, "InvalidDay"],
      [{ view: "workouts", start: DAY, cursor: "not-a-cursor" }, "InvalidCursor"],
      [{ view: "workouts", start: DAY, cursor: "999" }, "InvalidCursor"],
      [{ view: "workouts", start: DAY, cursor: bobWorkout.id }, "InvalidCursor"],
      [{ view: "workouts", start: DAY, cursor: 7 }, "InvalidRequest"],
      [{ view: "workouts", start: DAY, query: "synthetic" }, "InvalidRequest"],
      [{ view: "workouts", start: DAY, limit: 0 }, "InvalidRequest"],
      [{ view: "workouts", start: DAY, limit: 101 }, "InvalidRequest"],
    ];
    for (const [body, error] of cases) {
      const response = await c.request("/api/view", {
        method: "POST",
        token: alice.token,
        body,
      });
      assert.equal(response.status, 400, `${JSON.stringify(body)} => ${response.text}`);
      assert.equal(response.json.error, error, JSON.stringify(body));
    }
  });

  await t.test("hides a retracted workout from the daily view", async () => {
    const retracted = await ok(c, alice.token, "retract_workout", {
      requestId: "alice-retract-cardio",
      id: cardio.id,
      revision: 1,
      reason: "Synthetic retraction",
    });
    assert.equal(retracted.id, cardio.id);
    assert.equal(retracted.revision, 2);
    assert.equal(retracted.retracted, true);
    assert.equal(Object.hasOwn(retracted, "workout"), false);
    assert.equal(retracted.reason, "Synthetic retraction");

    const selected = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: DAY },
    });
    assert.equal(selected.status, 200, selected.text);
    assert.deepEqual(selected.json, { items: [strength], nextCursor: null });

    const bobDay = await c.request("/api/view", {
      method: "POST",
      token: bob.token,
      body: { view: "workouts", start: DAY },
    });
    assert.equal(bobDay.status, 200, bobDay.text);
    assert.deepEqual(bobDay.json, { items: [bobWorkout], nextCursor: null });
  });

  await t.test("paginates 101 active workouts with scoped opaque cursors", async () => {
    const pages = await mint(c, "tenant-workout-pages", "person-workout-pages", "pages-workout@example.test");
    const other = await mint(c, "tenant-workout-pages", "person-workout-other", "other-pages-workout@example.test");
    const pageDay = "2026-03-01";
    const nextDay = "2026-03-02";
    const receipts = [];
    for (let i = 0; i < 101; i += 1) {
      receipts.push(await ok(c, pages.token, "record_workout", {
        requestId: `page-${i}`,
        workout: simpleWorkout(pageDay, `Synthetic walk ${i}`),
      }));
    }
    const nextDayWorkout = await ok(c, pages.token, "record_workout", {
      requestId: "page-next-day",
      workout: simpleWorkout(nextDay, "Synthetic next day"),
    });
    const otherReceipts = [];
    for (let i = 0; i < 101; i += 1) {
      otherReceipts.push(await ok(c, other.token, "record_workout", {
        requestId: `other-page-${i}`,
        workout: simpleWorkout(pageDay, `Synthetic other walk ${i}`),
      }));
    }
    assert.deepEqual(receipts.map((item) => item.id), Array.from({ length: 101 }, (_, i) => String(i + 1)));
    assert.deepEqual(otherReceipts.map((item) => item.id), Array.from({ length: 101 }, (_, i) => String(i + 1)));

    const first = await c.request("/api/view", {
      method: "POST",
      token: pages.token,
      body: { view: "workouts", start: pageDay },
    });
    assert.equal(first.status, 200, first.text);
    assert.equal(first.json.items.length, 100);
    assert.deepEqual(
      first.json.items.map((item) => item.id),
      receipts.slice(0, 100).map((item) => item.id),
    );
    assert.equal(typeof first.json.nextCursor, "string");
    assert.ok(first.json.nextCursor.length > 0);
    assert.equal(first.json.items.some((item) => item.id === nextDayWorkout.id), false);

    const second = await c.request("/api/view", {
      method: "POST",
      token: pages.token,
      body: { view: "workouts", start: pageDay, cursor: first.json.nextCursor },
    });
    assert.equal(second.status, 200, second.text);
    assert.deepEqual(second.json, { items: [receipts[100]], nextCursor: null });

    const wrongDay = await c.request("/api/view", {
      method: "POST",
      token: pages.token,
      body: { view: "workouts", start: nextDay, cursor: first.json.nextCursor },
    });
    assert.equal(wrongDay.status, 400, wrongDay.text);
    assert.equal(wrongDay.json.error, "InvalidCursor");

    const wrongPerson = await c.request("/api/view", {
      method: "POST",
      token: alice.token,
      body: { view: "workouts", start: pageDay, cursor: first.json.nextCursor },
    });
    assert.equal(wrongPerson.status, 400, wrongPerson.text);
    assert.equal(wrongPerson.json.error, "InvalidCursor");

    const otherFirst = await c.request("/api/view", {
      method: "POST",
      token: other.token,
      body: { view: "workouts", start: pageDay },
    });
    assert.equal(otherFirst.status, 200, otherFirst.text);
    assert.equal(otherFirst.json.items.length, 100);
    assert.equal(first.json.items[99].id, "100");
    assert.equal(otherFirst.json.items[99].id, "100");
    assert.deepEqual(otherFirst.json.items, otherReceipts.slice(0, 100));
    assert.equal(typeof otherFirst.json.nextCursor, "string");

    const otherSecond = await c.request("/api/view", {
      method: "POST",
      token: other.token,
      body: { view: "workouts", start: pageDay, cursor: otherFirst.json.nextCursor },
    });
    assert.equal(otherSecond.status, 200, otherSecond.text);
    assert.deepEqual(otherSecond.json, { items: [otherReceipts[100]], nextCursor: null });

    for (const [token, cursor, label] of [
      [other.token, first.json.nextCursor, "pages cursor on other profile"],
      [pages.token, otherFirst.json.nextCursor, "other cursor on pages profile"],
    ]) {
      const crossed = await c.request("/api/view", {
        method: "POST",
        token,
        body: { view: "workouts", start: pageDay, cursor },
      });
      assert.equal(crossed.status, 400, `${label}: ${crossed.text}`);
      assert.equal(crossed.json.error, "InvalidCursor", label);
    }
  });
});
