// Local illustration only. This module is never loaded for a configured profile.
const meals = [
  ["breakfast", "08:15", "Greek yogurt, berries & granola", 425, 26, 51, 13],
  ["lunch", "12:40", "Grilled chicken & rice bowl", 638, 48, 71, 18],
  ["snack", "16:05", "Apple & almond butter", 235, 6, 28, 12],
  ["dinner", "19:30", "Salmon with roasted vegetables", 550, 38, 46, 24],
]
const values = [
  73.9, 74.1, 73.8, 73.7, 73.9, 73.5, 73.6, 73.3, 73.4, 73.7, 73.5, 73.6, 73.1, 72.9, 73.1, 73.3, 73, 73.1,
  72.7, 72.8, 73, 72.9, 72.6, 72.4, 72.7, 72.8, 72.5, 72.6, 72.2, 72.4,
]
const groups = [
  [
    "Complete blood count",
    ["Hemoglobin", "14.2", "g/dL", "12–16"],
    ["Platelets", "251", "G/L", "150–400"],
    ["White blood cells", "6.8", "G/L", "4–10"],
  ],
  [
    "Lipid panel",
    ["LDL cholesterol", "132", "mg/dL", "< 130", "high"],
    ["HDL cholesterol", "59", "mg/dL", "> 40"],
    ["Triglycerides", "111", "mg/dL", "< 150"],
  ],
  [
    "Metabolic panel",
    ["Glucose", "88", "mg/dL", "70–99"],
    ["Sodium", "141", "mmol/L", "135–145"],
    ["Potassium", "4.1", "mmol/L", "3.5–5.1"],
  ],
]
const pad2 = (n) => String(n).padStart(2, "0")
const sampleParse = (s) => new Date(s + "T12:00:00")
const sampleFmt = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const sampleAddDays = (s, n) => {
  const d = sampleParse(s)
  d.setDate(d.getDate() + n)
  return sampleFmt(d)
}
const sampleCurrentDay = () => sampleFmt(new Date())
const sampleWeekday = (s) => ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][sampleParse(s).getDay()]
const sampleRecurrence = (reg, date) =>
  date >= reg.startsOn &&
  (!reg.endsOn || date <= reg.endsOn) &&
  (reg.schedule.type === "daily" || reg.schedule.weekdays.includes(sampleWeekday(date)))
const sampleOccurrenceId = (reg, date, time) => `${reg.id}:${date}:${time}`
const sampleDoseCopy = (dose) => ({ amount: String(dose.amount), unit: dose.unit })
function sampleState(date, time, regimenId) {
  const at = Date.parse(`${date}T${time}:00+00:00`)
  if (at > Date.now()) return "upcoming"
  const hash = [...`${date}:${time}:${regimenId}`].reduce(
    (sum, char) => (sum * 31 + char.charCodeAt(0)) % 997,
    7,
  )
  return ["taken", "taken", "skipped", "unlogged"][hash % 4]
}
function samplePercent(taken, expected) {
  if (!expected) return null
  const hundredths = Math.floor((taken * 10000) / expected + 0.5)
  return `${Math.floor(hundredths / 100)}.${pad2(hundredths % 100)}`
}
function sampleOccurredAt(date, time) {
  const [hour, minute] = time.split(":").map(Number)
  const total = hour * 60 + minute + 5
  return `${date}T${pad2(Math.floor(total / 60) % 24)}:${pad2(total % 60)}:00+00:00`
}
function sampleMedicationFixtures(day, t) {
  const todayStr = sampleCurrentDay()
  const nowMs = Date.now()
  const regs = [
    {
      id: "901",
      revision: 1,
      name: t("Sample daily supplement"),
      category: "supplement",
      strength: "500 mg",
      source: "self_directed",
      dose: { amount: "1", unit: t("tablet") },
      schedule: { type: "daily", times: ["08:00"] },
      startsOn: sampleAddDays(day, -45),
      timeZone: "UTC",
    },
    {
      id: "902",
      revision: 1,
      name: t("Sample weekday tablet"),
      category: "medicine",
      strength: "10 mg",
      source: "prescribed",
      dose: { amount: "1", unit: t("tablet") },
      schedule: { type: "weekdays", weekdays: ["mon", "tue", "wed", "thu", "fri"], times: ["08:00", "20:00"] },
      startsOn: sampleAddDays(day, -10),
      endsOn: sampleAddDays(day, 20),
      timeZone: "UTC",
    },
    {
      id: "903",
      revision: 1,
      name: t("Sample short course"),
      category: "medicine",
      strength: "250 mg",
      source: "prescribed",
      dose: { amount: "2", unit: t("capsules") },
      schedule: { type: "daily", times: ["09:00"] },
      startsOn: sampleAddDays(day, -20),
      endsOn: sampleAddDays(day, -12),
      timeZone: "UTC",
    },
  ]
  const statusOf = (reg) =>
    todayStr < reg.startsOn ? "upcoming" : reg.endsOn && todayStr > reg.endsOn ? "ended" : "active"
  const progressFor = (reg) => {
    const bounded = Boolean(reg.endsOn)
    const to = reg.endsOn || todayStr
    let totalExpected = bounded ? 0 : null
    let elapsed = 0
    let taken = 0
    let skipped = 0
    let unlogged = 0
    let d = reg.startsOn
    while (d <= to) {
      if (sampleRecurrence(reg, d)) {
        for (const time of reg.schedule.times) {
          if (bounded) totalExpected++
          if (Date.parse(`${d}T${time}:00+00:00`) <= nowMs) {
            elapsed++
            const state = sampleState(d, time, reg.id)
            if (state === "taken") taken++
            else if (state === "skipped") skipped++
            else unlogged++
          }
        }
      }
      if (d >= to) break
      d = sampleAddDays(d, 1)
    }
    return {
      totalExpected,
      elapsedExpected: elapsed,
      taken,
      skipped,
      unlogged,
      remaining: bounded ? totalExpected - elapsed : null,
      recordedAdherencePercent: samplePercent(taken, elapsed),
    }
  }
  const viewOf = (reg) => {
    const view = {
      id: reg.id,
      revision: reg.revision,
      name: reg.name,
      category: reg.category,
      source: reg.source,
      dose: sampleDoseCopy(reg.dose),
      schedule:
        reg.schedule.type === "daily"
          ? { type: "daily", times: [...reg.schedule.times] }
          : { type: "weekdays", weekdays: [...reg.schedule.weekdays], times: [...reg.schedule.times] },
      startsOn: reg.startsOn,
      timeZone: reg.timeZone,
      status: statusOf(reg),
      progress: progressFor(reg),
    }
    if (reg.strength) view.strength = reg.strength
    if (reg.endsOn) view.endsOn = reg.endsOn
    return view
  }

  const monthStart = day.slice(0, 8) + "01"
  const monthBase = sampleParse(day)
  const monthEnd = sampleFmt(new Date(monthBase.getFullYear(), monthBase.getMonth() + 1, 0))
  const monthRecords = []
  const recordByOccurrence = new Map()
  let nextId = 9101
  for (let d = monthStart; d <= monthEnd; d = sampleAddDays(d, 1)) {
    if (d > todayStr) break
    for (const reg of regs) {
      if (!sampleRecurrence(reg, d)) continue
      for (const time of reg.schedule.times) {
        if (Date.parse(`${d}T${time}:00+00:00`) > nowMs) continue
        const state = sampleState(d, time, reg.id)
        if (state !== "taken" && state !== "skipped") continue
        const rec = {
          id: String(nextId++),
          revision: 1,
          state,
          occurrenceId: sampleOccurrenceId(reg, d, time),
          regimenId: reg.id,
          name: reg.name,
          category: reg.category,
          source: reg.source,
          dose: sampleDoseCopy(reg.dose),
          localDate: d,
          scheduledAt: `${d}T${time}:00+00:00`,
          retracted: false,
        }
        if (reg.strength) rec.strength = reg.strength
        if (state === "taken") rec.occurredAt = sampleOccurredAt(d, time)
        monthRecords.push(rec)
        recordByOccurrence.set(rec.occurrenceId, rec)
      }
    }
    const dayNumber = Number(d.slice(8, 10))
    if (dayNumber % 9 === 4 && Date.parse(`${d}T12:30:00+00:00`) <= nowMs) {
      monthRecords.push({
        id: String(nextId++),
        revision: 1,
        state: "taken",
        name: t("Sample standalone supplement"),
        category: "supplement",
        strength: "250 mg",
        source: "self_directed",
        dose: { amount: "1", unit: t("capsule") },
        occurredAt: `${d}T12:30:00+00:00`,
        localDate: d,
        retracted: false,
      })
    }
  }
  monthRecords.sort((a, b) => {
    const at = a.occurredAt || a.scheduledAt || a.localDate
    const bt = b.occurredAt || b.scheduledAt || b.localDate
    return bt.localeCompare(at) || Number(b.id) - Number(a.id)
  })

  const scheduleItems = []
  for (const reg of regs) {
    if (!sampleRecurrence(reg, day)) continue
    for (const time of reg.schedule.times) {
      const occurrenceId = sampleOccurrenceId(reg, day, time)
      const item = {
        occurrenceId,
        regimenId: reg.id,
        regimenRevision: reg.revision,
        name: reg.name,
        category: reg.category,
        source: reg.source,
        dose: sampleDoseCopy(reg.dose),
        localDate: day,
        localTime: time,
        timeZone: reg.timeZone,
        scheduledAt: `${day}T${time}:00+00:00`,
        state: sampleState(day, time, reg.id),
      }
      if (reg.strength) item.strength = reg.strength
      const record = recordByOccurrence.get(occurrenceId)
      if (record) {
        item.recordId = record.id
        item.recordRevision = record.revision
        if (record.occurredAt) item.occurredAt = record.occurredAt
        if (record.state === "taken") item.actualDose = sampleDoseCopy(record.dose)
      }
      scheduleItems.push(item)
    }
  }
  scheduleItems.sort(
    (a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.occurrenceId.localeCompare(b.occurrenceId),
  )

  const windowStart = sampleAddDays(day, -29)
  const streakDays = []
  let expected = 0
  let taken = 0
  let skipped = 0
  let unlogged = 0
  let latest = null
  for (let d = windowStart; d <= day; d = sampleAddDays(d, 1)) {
    let expectedDay = 0
    let takenDay = 0
    for (const reg of regs) {
      if (!sampleRecurrence(reg, d)) continue
      for (const time of reg.schedule.times) {
        if (Date.parse(`${d}T${time}:00+00:00`) > nowMs) continue
        expected++
        expectedDay++
        const state = sampleState(d, time, reg.id)
        if (state === "taken") {
          taken++
          takenDay++
          const occurredAt = sampleOccurredAt(d, time)
          if (!latest || occurredAt > latest.occurredAt) {
            const occurrenceId = sampleOccurrenceId(reg, d, time)
            const record = recordByOccurrence.get(occurrenceId)
            latest = {
              recordId: record ? record.id : "9000",
              name: reg.name,
              dose: sampleDoseCopy(reg.dose),
              occurredAt,
              occurrenceId,
              regimenId: reg.id,
            }
          }
        } else if (state === "skipped") skipped++
        else unlogged++
      }
    }
    if (expectedDay > 0) streakDays.push({ expected: expectedDay, taken: takenDay })
  }
  for (const record of monthRecords) {
    if (record.state !== "taken" || !record.occurredAt) continue
    if (!latest || record.occurredAt > latest.occurredAt) {
      latest = {
        recordId: record.id,
        name: record.name,
        dose: sampleDoseCopy(record.dose),
        occurredAt: record.occurredAt,
      }
      if (record.occurrenceId) latest.occurrenceId = record.occurrenceId
      if (record.regimenId) latest.regimenId = record.regimenId
    }
  }
  let currentStreak = 0
  let longestStreak = 0
  for (const info of streakDays) {
    if (info.taken === info.expected) {
      currentStreak++
      if (currentStreak > longestStreak) longestStreak = currentStreak
    } else currentStreak = 0
  }
  const courses = regs
    .filter((reg) => reg.endsOn)
    .map((reg) => {
      const progress = progressFor(reg)
      return {
        regimenId: reg.id,
        name: reg.name,
        startsOn: reg.startsOn,
        endsOn: reg.endsOn,
        totalExpected: progress.totalExpected,
        elapsedExpected: progress.elapsedExpected,
        taken: progress.taken,
        skipped: progress.skipped,
        unlogged: progress.unlogged,
        remaining: progress.remaining,
        recordedAdherencePercent: progress.recordedAdherencePercent,
      }
    })
  return {
    medications: { items: regs.map(viewOf) },
    medicationSchedule: { items: scheduleItems },
    medicationHistory: { items: monthRecords, nextCursor: null },
    medicationAdherence: {
      from: windowStart,
      to: day,
      expected,
      taken,
      skipped,
      unlogged,
      recordedAdherencePercent: samplePercent(taken, expected),
      currentStreak,
      longestStreak,
      lastIntake: latest,
      courses,
    },
  }
}
function sampleWorkoutDiary(day, t) {
  return {
    status: "ready",
    items: [
      {
        id: "701",
        revision: 1,
        retracted: false,
        workout: {
          day,
          time: "07:40",
          kind: "strength",
          notes: t("Synthetic sample notes."),
          measurements: { durationSeconds: 2520, caloriesKcal: "320" },
          efforts: [
            {
              type: "strength",
              name: t("Sample back squat"),
              sets: [
                { reps: 5, load: { type: "external", kg: "80" } },
                { reps: 5, load: { type: "external", kg: "82.5" } },
                { reps: 3, load: { type: "external", kg: "85" } },
              ],
            },
            {
              type: "strength",
              name: t("Sample pull-up"),
              sets: [
                { reps: 8, load: { type: "bodyweight" } },
                { reps: 6, load: { type: "added", kg: "10" } },
                { reps: 5, load: { type: "assisted", kg: "15" } },
              ],
            },
            {
              type: "strength",
              name: t("Sample bench press"),
              sets: [{ reps: 6, load: { type: "external", kg: "55" } }],
            },
          ],
        },
      },
      {
        id: "702",
        revision: 1,
        retracted: false,
        workout: {
          day,
          time: "19:10",
          kind: "mixed",
          measurements: {
            durationSeconds: 1200,
            distanceM: "2500",
            avgHeartRateBpm: 128,
            caloriesKcal: "210",
          },
          efforts: [
            {
              type: "cardio",
              name: t("Sample row machine"),
              measurements: { durationSeconds: 600, distanceM: "2000" },
            },
            { type: "simple", name: t("Sample plank") },
            {
              type: "strength",
              name: t("Sample stretch"),
              sets: [{ durationSeconds: 45, load: { type: "bodyweight" } }],
            },
          ],
        },
      },
    ],
  }
}
export function sample(day, shift, t) {
  const offset = Math.round((Date.parse(day) - Date.parse(shift(0, true))) / 86400000)
  const weights = Array.from({ length: Math.max(0, 90 + offset) }, (_, i) => ({
    loggedAtMs: +new Date(shift(-i) + "T08:00"),
    kg: values[29 - ((i - offset) % 30)] + Math.floor((i - offset) / 30) * 1.5,
  }))
  const diary = meals
    .slice(0, 4 - (Math.abs(offset) % 3))
    .map(([type, time, name, kcal, protein, carbs, fat]) => {
      const total = { nutrition: { kcal, protein, carbs, fat }, estimated: true }
      return { meal: { type, eatenAt: `${day}T${time}:00` }, lines: [{ name: t(name), total }], total }
    })
    .reverse()
  const nutrition = Object.fromEntries(
    ["kcal", "protein", "carbs", "fat"].map((k) => [k, diary.reduce((s, x) => s + x.total.nutrition[k], 0)]),
  )
  const reports = groups.map(([laboratory, ...rows], i) => ({
    laboratory: t(laboratory),
    reportId: String(i),
    collectedAt: shift(-[2, 14, 39][i], true) + "T09:30:00",
    count: rows.length,
    observations: rows.map(([label, value, unit, sourceText, interpretation]) => ({
      source: { label: t(label), value, unit },
      referenceRanges: [{ sourceText }],
      interpretation,
    })),
  }))
  return {
    weights,
    diary,
    total: { nutrition, estimated: true },
    reports,
    workoutDiary: sampleWorkoutDiary(day, t),
    ...sampleMedicationFixtures(day, t),
  }
}
