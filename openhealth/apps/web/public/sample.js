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
// Synthetic laboratory fixture: multiple years, changing labs/ranges, mixed units,
// censored/qualitative values, same-day duplicates, one corrected report and one
// retracted report that is intentionally excluded from active reports and trends.
const sampleLabReports = [
  { id: "sample-report-1", days: 2, time: "09:10:00+01:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-2", days: 14, time: "08:25:00+01:00", laboratory: "Sample Riverside Laboratory", revision: 2 },
  { id: "sample-report-3", days: 39, time: "10:05:00+01:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-4", days: 75, time: "11:20:00+02:00", laboratory: "Sample Riverside Laboratory", revision: 1 },
  { id: "sample-report-5", days: 120, time: "09:15:00+02:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-6", days: 120, time: "15:40:00+02:00", laboratory: "Sample Riverside Laboratory", revision: 1 },
  { id: "sample-report-7", days: 190, time: "08:50:00+02:00", laboratory: "Sample North Laboratory", revision: 1 },
  { id: "sample-report-8", days: 280, time: "09:30:00+02:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-9", days: 420, time: "10:40:00+02:00", laboratory: "Sample Riverside Laboratory", revision: 1 },
  { id: "sample-report-10", days: 560, time: "09:20:00+01:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-11", days: 760, time: "08:35:00+01:00", laboratory: "Sample North Laboratory", revision: 1 },
  { id: "sample-report-12", days: 980, time: "09:00:00+01:00", laboratory: "Sample Central Laboratory", revision: 1 },
  { id: "sample-report-13", days: 1200, time: "10:15:00+01:00", laboratory: "Sample Riverside Laboratory", revision: 1 },
  { id: "sample-report-14", days: 1450, time: "08:45:00+01:00", laboratory: "Sample North Laboratory", revision: 1 },
]
const retractedSampleLabReport = {
  id: "sample-report-retracted",
  days: 300,
  time: "12:00:00+02:00",
  laboratory: "Sample Central Laboratory",
  revision: 2,
}
const labRange = (low, high, extra = {}) => ({
  kind: "reference",
  low: String(low),
  high: String(high),
  sourceText: `${low}–${high}`,
  ...extra,
})
const labUpper = (high, extra = {}) => ({
  kind: "reference",
  high: String(high),
  highInclusive: false,
  sourceText: `< ${high}`,
  ...extra,
})
const labLower = (low, extra = {}) => ({
  kind: "reference",
  low: String(low),
  lowInclusive: false,
  sourceText: `> ${low}`,
  ...extra,
})
const sampleLabMarkers = [
  {
    key: "hemoglobin",
    label: "Hemoglobin",
    section: "Complete blood count",
    specimen: "blood",
    method: "photometric",
    loinc: "718-7",
    unit: "g/dL",
    favorite: true,
    entries: [
      { report: "sample-report-1", value: "14.2", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-2", value: "14.0", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-3", value: "14.1", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-5", value: "13.9", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-7", value: "14.0", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-8", value: "13.8", label: "Haemoglobin", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-9", value: "14.1", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-10", value: "13.7", interpretation: "normal", ranges: [labRange(13, 17)] },
      { report: "sample-report-11", value: "14.0", interpretation: "normal", ranges: [labRange(13, 17)] },
      { report: "sample-report-12", value: "13.9", interpretation: "normal", ranges: [labRange(13, 17)] },
      { report: "sample-report-13", value: "13.6", interpretation: "normal", ranges: [labRange(12, 16)] },
      { report: "sample-report-14", value: "13.8", label: "Hgb", interpretation: "normal", ranges: [labRange(13, 17)] },
    ],
  },
  {
    key: "platelets",
    label: "Platelets",
    section: "Complete blood count",
    specimen: "blood",
    method: "impedance",
    loinc: "777-3",
    unit: "G/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "251", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-2", value: "252", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-3", value: "245", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-5", value: "238", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-7", value: "246", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-8", value: "251", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-9", value: "242", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-10", value: "235", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-12", value: "228", interpretation: "normal", ranges: [labRange(150, 400)] },
      { report: "sample-report-14", value: "210", interpretation: "normal", ranges: [labRange(150, 400)] },
    ],
  },
  {
    key: "white_blood_cells",
    label: "White blood cells",
    section: "Complete blood count",
    specimen: "blood",
    method: "flow cytometry",
    loinc: "6690-2",
    unit: "G/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "6.8", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-2", value: "6.6", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-3", value: "6.8", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-5", value: "6.5", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-7", value: "6.2", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-8", value: "6.6", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-10", value: "6.4", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-12", value: "6.1", interpretation: "normal", ranges: [labRange(4, 10)] },
      { report: "sample-report-14", value: "5.8", interpretation: "normal", ranges: [labRange(4, 10)] },
    ],
  },
  {
    key: "ldl_cholesterol",
    label: "LDL cholesterol",
    section: "Lipid panel",
    specimen: "blood",
    method: "enzymatic",
    loinc: "2089-1",
    unit: "mg/dL",
    favorite: true,
    entries: [
      { report: "sample-report-1", value: "132", interpretation: "high", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-2", value: "129", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-3", value: "128", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-4", value: "121", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-5", value: "126", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-7", value: "124", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-8", value: "118", interpretation: "normal", ranges: [labUpper(130, { label: "Optimal" })] },
      { report: "sample-report-9", value: "112", label: "LDL-C", interpretation: "normal", ranges: [labUpper(160)] },
    ],
  },
  {
    key: "hdl_cholesterol",
    label: "HDL cholesterol",
    section: "Lipid panel",
    specimen: "blood",
    method: "enzymatic",
    loinc: "2085-9",
    unit: "mg/dL",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "59", interpretation: "normal", ranges: [labLower(50)] },
      { report: "sample-report-3", value: "57", interpretation: "normal", ranges: [labLower(50)] },
      { report: "sample-report-5", value: "54", interpretation: "normal", ranges: [labLower(40)] },
      { report: "sample-report-7", value: "55", interpretation: "normal", ranges: [labLower(40)] },
      { report: "sample-report-8", value: "58", interpretation: "normal", ranges: [labLower(40)] },
      { report: "sample-report-9", value: "62", interpretation: "normal", ranges: [labLower(40)] },
    ],
  },
  {
    key: "triglycerides",
    label: "Triglycerides",
    section: "Lipid panel",
    specimen: "blood",
    method: "enzymatic",
    loinc: "2571-8",
    unit: "mg/dL",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "111", interpretation: "normal", ranges: [labUpper(150)] },
      { report: "sample-report-3", value: "108", interpretation: "normal", ranges: [labUpper(150)] },
      { report: "sample-report-5", value: "111", interpretation: "normal", ranges: [labUpper(150)] },
      { report: "sample-report-7", value: "118", interpretation: "normal", ranges: [labUpper(150)] },
      { report: "sample-report-8", value: "104", interpretation: "normal", ranges: [labUpper(150)] },
      { report: "sample-report-9", value: "98", interpretation: "normal", ranges: [labUpper(150)] },
    ],
  },
  {
    key: "glucose",
    label: "Glucose",
    section: "Metabolic panel",
    specimen: "blood",
    method: "hexokinase",
    loinc: "2345-7",
    unit: "mg/dL",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "88", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-2", value: "90", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-3", value: "91", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-5", value: "88", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-7", value: "94", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-8", value: "90", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-9", value: "95", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-10", value: "92", interpretation: "normal", ranges: [labRange(70, 99)] },
      { report: "sample-report-12", value: "4.9", unit: "mmol/L", label: "Blood glucose", interpretation: "normal", ranges: [labRange(3.9, 5.6)] },
    ],
  },
  {
    key: "hba1c",
    label: "HbA1c",
    section: "Metabolic panel",
    specimen: "blood",
    method: "HPLC",
    loinc: "4548-4",
    unit: "%",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "5.9", interpretation: "high", ranges: [labRange(4.0, 5.6)] },
      { report: "sample-report-3", value: "5.7", interpretation: "high", ranges: [labRange(4.0, 5.6)] },
      { report: "sample-report-5", value: "5.8", interpretation: "high", ranges: [labRange(4.0, 5.6)] },
      { report: "sample-report-8", value: "5.6", interpretation: "normal", ranges: [labRange(4.0, 5.6)] },
      { report: "sample-report-10", value: "5.4", interpretation: "normal", ranges: [labRange(4.0, 5.6)] },
    ],
  },
  {
    key: "tsh",
    label: "Thyroid stimulating hormone",
    section: "Endocrine panel",
    specimen: "serum",
    method: "immunoassay",
    loinc: "3016-3",
    unit: "mIU/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "0.01", comparator: "<", interpretation: "low", ranges: [labRange(0.4, 4.0)] },
      { report: "sample-report-5", value: "1.7", interpretation: "normal", ranges: [labRange(0.4, 4.0)] },
      { report: "sample-report-7", value: "1.9", interpretation: "normal", ranges: [labRange(0.4, 4.0)] },
      { report: "sample-report-9", value: "2.1", label: "TSH", interpretation: "normal", ranges: [labRange(0.4, 4.0)] },
    ],
  },
  {
    key: "urine_protein",
    label: "Urine protein",
    section: "Urinalysis",
    specimen: "urine",
    method: "dipstick",
    loinc: "2885-2",
    kind: "coded",
    favorite: false,
    entries: [
      { report: "sample-report-1", code: "negative", value: "Negative", interpretation: "normal" },
      { report: "sample-report-5", code: "positive", value: "Positive", interpretation: "abnormal" },
      { report: "sample-report-8", code: "trace", value: "Trace", interpretation: "abnormal" },
      { report: "sample-report-12", code: "negative", value: "Negative", interpretation: "normal" },
    ],
  },
  {
    key: "vitamin_d",
    label: "Vitamin D (25-OH)",
    section: "Endocrine panel",
    specimen: "serum",
    method: "immunoassay",
    loinc: "1989-3",
    unit: "ng/mL",
    favorite: false,
    entries: [
      { report: "sample-report-2", value: "28", ranges: null },
    ],
  },
  {
    key: "crp",
    label: "C-reactive protein",
    section: "Inflammation",
    specimen: "serum",
    method: "immunoturbidimetric",
    loinc: "1988-5",
    unit: "mg/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "1.1", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-2", value: "1.5", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-4", value: "2.4", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-5", value: "3.9", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-6", value: "3.8", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-7", value: "4.8", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-9", value: "4.2", interpretation: "normal", ranges: [labUpper(5)] },
      { report: "sample-report-11", value: "5.8", label: "CRP", interpretation: "high", ranges: [labUpper(5)] },
    ],
  },
  {
    key: "ferritin",
    label: "Ferritin",
    section: "Iron studies",
    specimen: "serum",
    method: "immunoassay",
    loinc: "2276-4",
    unit: "ng/mL",
    favorite: false,
    entries: [
      { report: "sample-report-2", value: "86", notes: "Sample correction: result updated after laboratory review.", ranges: [labRange(30, 200)] },
      { report: "sample-report-5", value: "58", interpretation: "normal", ranges: [labRange(30, 200)] },
      { report: "sample-report-7", value: "42", interpretation: "low", ranges: [labRange(30, 200)] },
      { report: "sample-report-9", value: "55", interpretation: "normal", ranges: [labRange(30, 400)] },
      { report: "sample-report-10", value: "68", interpretation: "normal", ranges: [labRange(30, 400)] },
    ],
  },
  {
    key: "sodium",
    label: "Sodium",
    section: "Metabolic panel",
    specimen: "blood",
    method: "ion selective electrode",
    loinc: "2951-2",
    unit: "mmol/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "141", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-3", value: "140", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-5", value: "141", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-8", value: "140", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-12", value: "140", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-13", value: "140", interpretation: "normal", ranges: [labRange(135, 145)] },
      { report: "sample-report-14", value: "139", interpretation: "normal", ranges: [labRange(135, 145)] },
    ],
  },
  {
    key: "potassium",
    label: "Potassium",
    section: "Metabolic panel",
    specimen: "blood",
    method: "ion selective electrode",
    loinc: "2823-3",
    unit: "mmol/L",
    favorite: false,
    entries: [
      { report: "sample-report-1", value: "4.1", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
      { report: "sample-report-3", value: "4.0", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
      { report: "sample-report-5", value: "4.1", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
      { report: "sample-report-8", value: "4.2", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
      { report: "sample-report-12", value: "4.2", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
      { report: "sample-report-14", value: "4.0", interpretation: "normal", ranges: [labRange(3.5, 5.1)] },
    ],
  },
]
const fixed2 = (value) => {
  if (!Number.isFinite(value)) return undefined
  const sign = value < 0 ? -1 : 1
  const rounded = Math.floor(Math.abs(value) * 100 + 0.5) / 100
  const normalized = rounded === 0 ? 0 : sign * rounded
  return normalized.toFixed(2)
}
const exactObservation = (obs) =>
  obs.value?.type === "quantity" &&
  (!obs.value.comparator || obs.value.comparator === "=") &&
  Number.isFinite(Number(obs.value.amount))
const noBlank = (value) => typeof value === "string" && value.trim() !== ""
const sameSeries = (obs, anchor) =>
  obs.biomarker === anchor.biomarker &&
  obs.value?.type === "quantity" &&
  noBlank(obs.value.unit) &&
  noBlank(obs.specimen) &&
  noBlank(obs.method) &&
  obs.value.unit === anchor.value.unit &&
  obs.specimen === anchor.specimen &&
  obs.method === anchor.method
function summarizeSampleBiomarker(key, measurements, favorite) {
  const newest = measurements[0]
  const latestObs = newest.observation
  const aliases = []
  for (const measurement of measurements) {
    const label = measurement.observation.source?.label
    if (label && !aliases.includes(label)) aliases.push(label)
  }
  const anchorReady =
    latestObs.biomarker === key &&
    latestObs.value?.type === "quantity" &&
    noBlank(latestObs.value.unit) &&
    noBlank(latestObs.specimen) &&
    noBlank(latestObs.method)
  const compatibleExact = anchorReady
    ? measurements.filter(
        (measurement) =>
          sameSeries(measurement.observation, latestObs) && exactObservation(measurement.observation),
      )
    : []
  const latestExact = anchorReady && exactObservation(latestObs)
  const previousMeasurement = !anchorReady
    ? undefined
    : latestExact
      ? compatibleExact[1]
      : compatibleExact[0]
  let minimum
  let maximum
  for (const measurement of compatibleExact) {
    const amount = measurement.observation.value.amount
    if (minimum === undefined || Number(amount) < Number(minimum)) minimum = amount
    if (maximum === undefined || Number(amount) > Number(maximum)) maximum = amount
  }
  let change
  let percentChange
  if (latestExact && previousMeasurement) {
    const latestAmount = Number(latestObs.value.amount)
    const previousAmount = Number(previousMeasurement.observation.value.amount)
    const rawChange = latestAmount - previousAmount
    change = fixed2(rawChange)
    if (noBlank(latestObs.value.unit) && latestObs.value.unit.trim() !== "%" && previousAmount > 0) {
      percentChange = fixed2((rawChange / previousAmount) * 100)
    }
  }
  return {
    biomarker: key,
    latest: newest,
    ...(previousMeasurement ? { previous: previousMeasurement } : {}),
    count: measurements.length,
    aliases,
    favorite,
    ...(change !== undefined ? { change } : {}),
    ...(percentChange !== undefined ? { percentChange } : {}),
    ...(minimum !== undefined ? { minimum } : {}),
    ...(maximum !== undefined ? { maximum } : {}),
    sparkline: compatibleExact.slice(0, 12).reverse(),
  }
}
export function sampleLabFixture(day, shift, t) {
  const reportMeta = new Map(sampleLabReports.map((report) => [report.id, report]))
  const collectedAtOf = (report) => shift(-report.days, true) + "T" + report.time
  const observationsByReport = new Map(sampleLabReports.map((report) => [report.id, []]))
  const measurementsByBiomarker = new Map()
  for (const marker of sampleLabMarkers) {
    const defaultLabel = t(marker.label)
    const section = t(marker.section)
    for (const entry of marker.entries) {
      const report = reportMeta.get(entry.report)
      if (!report) continue
      const label = entry.label ? t(entry.label) : defaultLabel
      const unit = entry.unit ?? marker.unit
      const observation = {
        id: `obs-${marker.key}-${report.id}`,
        biomarker: marker.key,
        source: { label, value: entry.comparator ? `${entry.comparator}${entry.value}` : entry.value, section },
        value:
          marker.kind === "coded"
            ? { type: "coded", code: entry.code }
            : entry.comparator
              ? { type: "quantity", amount: entry.value, comparator: entry.comparator, unit }
              : { type: "quantity", amount: entry.value, unit },
        specimen: marker.specimen,
        method: marker.method,
        loinc: marker.loinc,
        origin: "reported",
      }
      if (unit) observation.source.unit = unit
      if (entry.interpretation) observation.interpretation = entry.interpretation
      if (entry.ranges && entry.ranges.length) {
        observation.referenceRanges = entry.ranges.map((range) =>
          range.label ? { ...range, label: t(range.label) } : range,
        )
      }
      if (entry.notes) observation.notes = t(entry.notes)
      observationsByReport.get(report.id).push(observation)
      if (!measurementsByBiomarker.has(marker.key)) measurementsByBiomarker.set(marker.key, [])
      measurementsByBiomarker.get(marker.key).push({
        reportId: report.id,
        collectedAt: collectedAtOf(report),
        laboratory: t(report.laboratory),
        observation,
      })
    }
  }
  const reports = sampleLabReports
    .map((report) => ({
      reportId: report.id,
      revision: report.revision,
      laboratory: t(report.laboratory),
      collectedAt: collectedAtOf(report),
      count: observationsByReport.get(report.id).length,
      observations: observationsByReport.get(report.id),
    }))
    .filter((report) => report.count > 0)
    .sort(
      (a, b) =>
        Date.parse(b.collectedAt) - Date.parse(a.collectedAt) ||
        b.reportId.localeCompare(a.reportId),
    )
  const favoriteBiomarkers = sampleLabMarkers.filter((marker) => marker.favorite).map((marker) => marker.key)
  const biomarkerTrends = {}
  const summaries = []
  for (const marker of sampleLabMarkers) {
    const measurements = measurementsByBiomarker.get(marker.key) ?? []
    measurements.sort(
      (a, b) =>
        Date.parse(b.collectedAt) - Date.parse(a.collectedAt) ||
        b.reportId.localeCompare(a.reportId) ||
        b.observation.id.localeCompare(a.observation.id),
    )
    const summary = summarizeSampleBiomarker(
      marker.key,
      measurements,
      favoriteBiomarkers.includes(marker.key),
    )
    summaries.push(summary)
    biomarkerTrends[marker.key] = { summary, items: measurements, nextCursor: null }
  }
  summaries.sort((a, b) => a.biomarker.localeCompare(b.biomarker))
  const retractedCollectedAt = collectedAtOf(retractedSampleLabReport)
  const retractedReports = [
    {
      reportId: retractedSampleLabReport.id,
      revision: retractedSampleLabReport.revision,
      retracted: true,
      laboratory: t(retractedSampleLabReport.laboratory),
      collectedAt: retractedCollectedAt,
      count: 2,
      observations: [
        {
          id: "obs-hemoglobin-retracted",
          biomarker: "hemoglobin",
          source: { label: t("Hemoglobin"), value: "9.9", unit: "g/dL", section: t("Complete blood count") },
          value: { type: "quantity", amount: "9.9", unit: "g/dL" },
          specimen: "blood",
          method: "photometric",
          loinc: "718-7",
          origin: "reported",
          interpretation: "low",
          referenceRanges: [labRange(12, 16)],
        },
        {
          id: "obs-ferritin-retracted",
          biomarker: "ferritin",
          source: { label: t("Ferritin"), value: "999", unit: "ng/mL", section: t("Iron studies") },
          value: { type: "quantity", amount: "999", unit: "ng/mL" },
          specimen: "serum",
          method: "immunoassay",
          loinc: "2276-4",
          origin: "reported",
          interpretation: "high",
          referenceRanges: [labRange(30, 200)],
        },
      ],
    },
  ]
  return {
    reports,
    biomarkers: { items: summaries, nextCursor: null },
    biomarkerTrends,
    favoriteBiomarkers,
    retractedReports,
  }
}
export function sampleBiomarkers(day, shift, t) {
  return sampleLabFixture(day, shift, t).biomarkers
}
export function sampleBiomarkerTrend(biomarker, day, shift, t) {
  return sampleLabFixture(day, shift, t).biomarkerTrends[biomarker] ?? null
}
export function sampleWeeklyLabReport(weekStart, shift, t) {
  const monday = weeklyMonday(weekStart)
  if (!monday) return null
  return weeklyFullLabReport(monday, t, shift)
}

// ---------------------------------------------------------------------------
// Synthetic weekly review preview. Shapes mirror core.Weekly.Report and its
// five domain outputs so the disconnected dashboard renders the same states
// and controls as a configured profile.
// ---------------------------------------------------------------------------
let weeklyPreviewToday = ""
const weeklyZonedNow = (zone) => {
  const now = new Date()
  let real
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now)
    const get = (type) => parts.find((part) => part.type === type)?.value || ""
    real = { date: `${get("year")}-${get("month")}-${get("day")}`, hm: `${get("hour")}:${get("minute")}` }
  } catch {
    const iso = now.toISOString()
    real = { date: iso.slice(0, 10), hm: iso.slice(11, 16) }
  }
  if (!weeklyPreviewToday) return real
  if (real.date === weeklyPreviewToday) return { date: weeklyPreviewToday, hm: real.hm }
  let fallback = { date: weeklyPreviewToday, hm: "12:00" }
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(`${weeklyPreviewToday}T12:00:00Z`))
    const get = (type) => parts.find((part) => part.type === type)?.value || ""
    const hour = get("hour")
    const minute = get("minute")
    if (hour && minute) fallback = { date: weeklyPreviewToday, hm: `${hour}:${minute}` }
  } catch {}
  return fallback
}
const weeklyRound = (value, digits = 2) => {
  if (value === null || value === undefined) return null
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  const factor = 10 ** digits
  return Math.round((number + Number.EPSILON) * factor) / factor
}
const weeklyDecimal = (value, digits = 2) => {
  const rounded = weeklyRound(value, digits)
  return rounded === null ? null : rounded.toFixed(digits)
}
const weeklySignedDecimal = (value, digits = 2) => {
  const rounded = weeklyRound(value, digits) ?? 0
  const text = Math.abs(rounded).toFixed(digits).replace(/0+$/, "").replace(/\.$/, "")
  return `${rounded > 0 ? "+" : rounded < 0 ? "-" : ""}${text}`
}
const weeklyHash = (text) =>
  [...String(text)].reduce((sum, char) => (sum * 33 + char.charCodeAt(0)) % 1000003, 17)
const weeklyDayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000)
const weeklyAddDays = (date, days) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const weeklyMonday = (date) => {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return ""
  return weeklyAddDays(date, -((d.getUTCDay() + 6) % 7))
}
const weeklyDaysBetween = (start, end) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000)
const weeklyInRange = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= "2007-01-01" && date <= "2099-12-21"
const weeklyPeriodFromWindow = (weekStart, elapsedDays, today, zone) => {
  const weekEndInclusive = weeklyAddDays(weekStart, 6)
  const status = today < weekStart ? "future" : today > weekEndInclusive ? "completed" : "in_progress"
  const elapsed =
    elapsedDays !== undefined
      ? elapsedDays
      : status === "completed"
        ? 7
        : status === "future"
          ? 0
          : Math.max(1, Math.min(7, weeklyDaysBetween(weekStart, today) + 1))
  const through = elapsed === 0 ? weekStart : weeklyAddDays(weekStart, elapsed - 1)
  return {
    weekStart,
    weekEndInclusive,
    weekEndExclusive: weeklyAddDays(weekStart, 7),
    timeZone: zone,
    status,
    elapsedDays: elapsed,
    through,
  }
}
const weeklySelectedPeriod = (date, today, zone) => weeklyPeriodFromWindow(weeklyMonday(date), undefined, today, zone)
const weeklyComparisonPeriod = (selected, weekStart, today, zone, keepElapsed = true) =>
  weeklyPeriodFromWindow(
    weekStart,
    keepElapsed ? selected.elapsedDays : undefined,
    today,
    zone,
  )

function weeklyWeightFor(period) {
  const daily = []
  const readings = []
  const measuredOffsets = [0, 1, 3, 5]
  for (let offset = 0; offset < period.elapsedDays; offset++) {
    if (!measuredOffsets.includes(offset)) continue
    const date = weeklyAddDays(period.weekStart, offset)
    const dayNumber = weeklyDayNumber(date)
    const weekIndex = Math.floor(dayNumber / 7)
    const mean = weeklyRound(75 - ((weekIndex % 156) * 0.004) + Math.sin(weekIndex * 1.3) * 0.32, 2)
    const refs = []
    const dayReadings = []
    if (offset === 1) {
      const lower = weeklyRound(mean - 0.14, 2)
      const upper = weeklyRound(mean + 0.14, 2)
      dayReadings.push({ id: dayNumber * 10 + 1, kg: lower, loggedAtMs: Date.parse(`${date}T08:00:00Z`) })
      dayReadings.push({ id: dayNumber * 10 + 2, kg: upper, loggedAtMs: Date.parse(`${date}T20:00:00Z`) })
    } else {
      const delta = ((weeklyHash(date) % 5) - 2) * 0.02
      dayReadings.push({
        id: dayNumber * 10 + 1,
        kg: weeklyRound(mean + delta, 2),
        loggedAtMs: Date.parse(`${date}T08:00:00Z`),
      })
    }
    for (const reading of dayReadings) {
      refs.push(reading.id)
      readings.push(reading)
    }
    const dayMean = dayReadings.reduce((sum, reading) => sum + reading.kg, 0) / dayReadings.length
    daily.push({ date, averageKg: weeklyRound(dayMean, 3), count: dayReadings.length, refs, refsTruncated: false })
  }
  readings.sort((a, b) => a.loggedAtMs - b.loggedAtMs || a.id - b.id)
  const count = readings.length
  const days = daily.length
  const averageKg = days ? weeklyRound(daily.reduce((sum, day) => sum + day.averageKg, 0) / days, 3) : null
  const first = count ? readings[0] : null
  const last = count ? readings[count - 1] : null
  const lowest = count ? readings.reduce((best, item) => (item.kg < best.kg ? item : best), readings[0]) : null
  const highest = count ? readings.reduce((best, item) => (item.kg > best.kg ? item : best), readings[0]) : null
  return {
    count,
    days,
    averageKg,
    daily,
    first: first ? { ...first } : null,
    last: last ? { ...last } : null,
    changeKg: count >= 2 ? weeklyRound(last.kg - first.kg, 3) : null,
    lowest: lowest ? { ...lowest } : null,
    highest: highest ? { ...highest } : null,
    refs: readings.map((reading) => reading.id),
    refsTruncated: false,
  }
}

const weeklyFoodItems = [
  { stream: "ingredient", id: "101", revision: 2, label: "Oats" },
  { stream: "ingredient", id: "102", revision: 1, label: "Greek yogurt" },
  { stream: "ingredient", id: "103", revision: 1, label: "Berries" },
  { stream: "ingredient", id: "201", revision: 1, label: "Chicken & rice bowl" },
  { stream: "recipe", id: "301", revision: 3, label: "Salmon with roasted vegetables" },
  { stream: "ingredient", id: "401", revision: 1, label: "Apple" },
  { stream: "ingredient", id: "402", revision: 1, label: "Almond butter" },
]
const weeklyDayMeals = {
  0: [
    { kind: "breakfast", time: "08:15", items: [0, 1, 2], split: 0.45 },
    { kind: "dinner", time: "19:30", items: [4], split: 0.55 },
  ],
  1: [
    { kind: "breakfast", time: "08:05", items: [0, 1], split: 0.4 },
    { kind: "lunch", time: "12:30", items: [3], split: 0.6 },
  ],
  3: [
    { kind: "lunch", time: "12:45", items: [3], split: 0.5 },
    { kind: "dinner", time: "19:15", items: [4], split: 0.5 },
  ],
  5: [{ kind: "snack", time: "16:00", items: [5, 6], split: 1 }],
}

function weeklyNutritionFor(period, t) {
  const privateNow = weeklyZonedNow(period.timeZone)
  const isElapsedMeal = (date, time) => {
    if (period.status === "completed") return true
    if (period.status === "future") return false
    if (date < privateNow.date) return true
    if (date > privateNow.date) return false
    return time <= privateNow.hm
  }
  const weekIndex = Math.floor(weeklyDayNumber(period.weekStart) / 7)
  const frequencies = new Map()
  const frequencyDays = new Map()
  const refs = []
  const daily = []
  let totalKcal = 0
  let totalProtein = 0
  let totalCarbs = 0
  let totalFat = 0
  let totalSugar = 0
  let totalSaturated = 0
  let mealsCount = 0
  let daysCount = 0
  let estimated = false
  let allFiber = true
  let allSalt = true
  let totalFiber = 0
  let totalSalt = 0
  for (let offset = 0; offset < 7; offset++) {
    const date = weeklyAddDays(period.weekStart, offset)
    const plan = offset < period.elapsedDays ? weeklyDayMeals[offset] : null
    const available = plan ? plan.filter((meal) => isElapsedMeal(date, meal.time)) : []
    if (!available.length) {
      daily.push({ date, meals: 0, total: null, kcal: null, protein: null, carbs: null, fat: null, estimated: false })
      continue
    }
    const dayKcal = 1760 + ((weekIndex + offset * 3) % 6) * 38 - (offset % 3) * 45
    const dayProtein = 92 + ((weekIndex + offset) % 7) * 4
    const dayCarbs = 198 + ((weekIndex * 2 + offset) % 8) * 6
    const dayFat = 61 + ((weekIndex + offset * 2) % 5) * 3
    const dayFiber = 24 + (offset % 3) * 2
    const daySugar = 52 + (offset % 4) * 4
    const daySaturated = 17 + (offset % 3)
    const daySalt = 4.6 + (offset % 2) * 0.4
    const dayEstimated = offset === 5
    estimated = estimated || dayEstimated
    const dayTotalNutrition = {
      kcal: weeklyDecimal(dayKcal),
      protein: weeklyDecimal(dayProtein),
      carbs: weeklyDecimal(dayCarbs),
      fat: weeklyDecimal(dayFat),
      sugar: weeklyDecimal(daySugar),
      saturatedFat: weeklyDecimal(daySaturated),
    }
    if (offset !== 5) {
      dayTotalNutrition.fiber = weeklyDecimal(dayFiber)
      dayTotalNutrition.salt = weeklyDecimal(daySalt)
    }
    daily.push({
      date,
      meals: available.length,
      total: { nutrition: dayTotalNutrition, estimated: dayEstimated },
      kcal: dayKcal,
      protein: dayProtein,
      carbs: dayCarbs,
      fat: dayFat,
      estimated: dayEstimated,
    })
    daysCount += 1
    mealsCount += available.length
    totalKcal += dayKcal
    totalProtein += dayProtein
    totalCarbs += dayCarbs
    totalFat += dayFat
    totalSugar += daySugar
    totalSaturated += daySaturated
    if (offset === 5) {
      allFiber = false
      allSalt = false
    } else {
      totalFiber += dayFiber
      totalSalt += daySalt
    }
    available.forEach((meal, mealIndex) => {
      const id = String(weekIndex * 100 + offset * 10 + mealIndex + 1)
      const eatenAt = `${date}T${meal.time}:00Z`
      refs.push({ id, revision: 1, date, kind: meal.kind, eatenAt })
      const seen = new Set()
      for (const itemIndex of meal.items) {
        const item = weeklyFoodItems[itemIndex]
        const key = `${item.stream}:${item.id}:${item.revision}`
        if (seen.has(key)) continue
        seen.add(key)
        const name = t(item.label)
        if (!frequencies.has(key)) {
          frequencies.set(key, { name, stream: item.stream, id: item.id, revision: item.revision, meals: 0, days: 0 })
          frequencyDays.set(key, new Set())
        }
        const entry = frequencies.get(key)
        entry.meals += 1
        const days = frequencyDays.get(key)
        if (!days.has(date)) {
          days.add(date)
          entry.days += 1
        }
      }
    })
  }
  const totalNutrition = {
    kcal: weeklyDecimal(totalKcal),
    protein: weeklyDecimal(totalProtein),
    carbs: weeklyDecimal(totalCarbs),
    fat: weeklyDecimal(totalFat),
    sugar: weeklyDecimal(totalSugar),
    saturatedFat: weeklyDecimal(totalSaturated),
  }
  if (allFiber) totalNutrition.fiber = weeklyDecimal(totalFiber)
  if (allSalt) totalNutrition.salt = weeklyDecimal(totalSalt)
  const days = daysCount
  const average = (value) => (days > 0 ? value / days : null)
  const calendarAverage = (value) => (period.elapsedDays > 0 && days === period.elapsedDays ? value / period.elapsedDays : null)
  const proteinKcal = totalProtein * 4
  const carbsKcal = totalCarbs * 4
  const fatKcal = totalFat * 9
  const macroSum = proteinKcal + carbsKcal + fatKcal
  const frequenciesList = [...frequencies.values()]
    .sort((a, b) => b.meals - a.meals || a.name.localeCompare(b.name) || a.stream.localeCompare(b.stream) || a.id.localeCompare(b.id))
    .slice(0, 10)
  return {
    meals: mealsCount,
    days,
    elapsedDays: period.elapsedDays,
    total: mealsCount > 0 ? { nutrition: totalNutrition, estimated } : null,
    estimated,
    averageKcal: average(totalKcal),
    averageProtein: average(totalProtein),
    averageCarbs: average(totalCarbs),
    averageFat: average(totalFat),
    calendarAverageKcal: calendarAverage(totalKcal),
    calendarAverageProtein: calendarAverage(totalProtein),
    calendarAverageCarbs: calendarAverage(totalCarbs),
    calendarAverageFat: calendarAverage(totalFat),
    macros:
      macroSum > 0
        ? {
            proteinPercent: weeklyRound((proteinKcal / macroSum) * 100, 2),
            carbsPercent: weeklyRound((carbsKcal / macroSum) * 100, 2),
            fatPercent: weeklyRound((fatKcal / macroSum) * 100, 2),
            approximate: true,
          }
        : null,
    frequencies: frequenciesList,
    daily,
    refs,
    refsTruncated: false,
  }
}

const weeklyWorkoutPlan = {
  0: {
    idSuffix: "a",
    time: "07:30",
    kind: "strength",
    durationSeconds: 2400,
    efforts: [
      {
        type: "strength",
        name: "Sample back squat",
        sets: [
          { reps: 8, load: { type: "external", kg: "80" } },
          { reps: 8, load: { type: "external", kg: "82.5" } },
          { reps: 6, load: { type: "external", kg: "85" } },
        ],
      },
      {
        type: "strength",
        name: "Sample bench press",
        sets: [
          { reps: 6, load: { type: "external", kg: "55" } },
          { reps: 6, load: { type: "external", kg: "57.5" } },
        ],
      },
    ],
  },
  2: {
    idSuffix: "b",
    time: "18:10",
    kind: "cardio",
    durationSeconds: 1800,
    distanceM: "5000",
    efforts: [
      {
        type: "cardio",
        name: "Sample row machine",
        measurements: { durationSeconds: 1800, distanceM: "5000" },
      },
      { type: "simple", name: "Sample stretch" },
    ],
  },
  5: {
    idSuffix: "c",
    time: "09:00",
    kind: "mixed",
    durationSeconds: null,
    efforts: [
      {
        type: "strength",
        name: "Sample pull-up",
        sets: [
          { reps: 8, load: { type: "bodyweight" } },
          { reps: 6, load: { type: "added", kg: "10" } },
          { reps: 5, load: { type: "assisted", kg: "15" } },
        ],
      },
      { type: "simple", name: "Sample plank" },
    ],
  },
}

function weeklyWorkoutsFor(period) {
  const sessions = []
  const dayTotals = new Map()
  const kinds = { simple: 0, strength: 0, cardio: 0, mixed: 0 }
  const efforts = { simple: 0, strength: 0, cardio: 0 }
  const loads = { bodyweight: 0, external: 0, added: 0, assisted: 0 }
  const frequencies = new Map()
  const frequencyDays = new Map()
  const timeline = []
  const refs = []
  let totalSets = 0
  let setsWithReps = 0
  let totalReps = 0
  let knownDurations = 0
  let totalDuration = 0
  let knownDistances = 0
  let totalDistance = 0
  for (let offset = 0; offset < period.elapsedDays; offset++) {
    const date = weeklyAddDays(period.weekStart, offset)
    const plan = weeklyWorkoutPlan[offset]
    if (!plan) continue
    const id = `sample-workout-${date}-${plan.idSuffix}`
    let sessionSets = 0
    let sessionSetsWithReps = 0
    let sessionReps = 0
    let cardioDistance = 0
    let hasCardioDistance = false
    const sessionNames = new Set()
    kinds[plan.kind] += 1
    for (const effort of plan.efforts) {
      efforts[effort.type] += 1
      sessionNames.add(effort.name)
      if (effort.type === "strength") {
        for (const set of effort.sets || []) {
          sessionSets += 1
          if (set.reps !== undefined) {
            sessionSetsWithReps += 1
            sessionReps += set.reps
          }
          if (set.load?.type) loads[set.load.type] += 1
        }
      } else if (effort.type === "cardio" && effort.measurements?.distanceM) {
        cardioDistance += Number(effort.measurements.distanceM)
        hasCardioDistance = true
      }
      if (!frequencies.has(effort.name)) {
        frequencies.set(effort.name, { name: effort.name, occurrences: 0, days: 0 })
        frequencyDays.set(effort.name, new Set())
      }
      const frequency = frequencies.get(effort.name)
      frequency.occurrences += 1
      const days = frequencyDays.get(effort.name)
      if (!days.has(date)) {
        days.add(date)
        frequency.days += 1
      }
    }
    const duration = plan.durationSeconds ?? null
    const distance = plan.distanceM !== undefined ? Number(plan.distanceM) : hasCardioDistance ? cardioDistance : null
    if (duration !== null) {
      knownDurations += 1
      totalDuration += duration
    }
    if (distance !== null) {
      knownDistances += 1
      totalDistance += distance
    }
    totalSets += sessionSets
    setsWithReps += sessionSetsWithReps
    totalReps += sessionReps
    sessions.push({
      id,
      revision: 1,
      day: date,
      time: plan.time,
      kind: plan.kind,
      durationSeconds: duration,
      distanceM: distance,
      sets: sessionSets,
      setsWithReps: sessionSetsWithReps,
      reps: sessionReps,
    })
    refs.push({ id, revision: 1, day: date })
    const daySummary = dayTotals.get(date) || {
      sessions: 0,
      duration: 0,
      knownDurations: 0,
      distance: 0,
      knownDistances: 0,
      sets: 0,
      setsWithReps: 0,
      reps: 0,
    }
    daySummary.sessions += 1
    daySummary.sets += sessionSets
    daySummary.setsWithReps += sessionSetsWithReps
    daySummary.reps += sessionReps
    if (duration !== null) {
      daySummary.duration += duration
      daySummary.knownDurations += 1
    }
    if (distance !== null) {
      daySummary.distance += distance
      daySummary.knownDistances += 1
    }
    dayTotals.set(date, daySummary)
  }
  sessions.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time))
  const byDay = new Map()
  for (const session of sessions) {
    if (!byDay.has(session.day)) byDay.set(session.day, [])
    byDay.get(session.day).push({
      id: session.id,
      revision: session.revision,
      day: session.day,
      time: session.time,
      kind: session.kind,
      durationSeconds: session.durationSeconds,
      distanceM: session.distanceM,
      sets: session.sets,
      setsWithReps: session.setsWithReps,
      reps: session.reps,
    })
  }
  for (const [date, items] of [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    timeline.push({ date, sessions: items })
  }
  const daily = []
  for (let offset = 0; offset < period.elapsedDays; offset++) {
    const date = weeklyAddDays(period.weekStart, offset)
    const summary = dayTotals.get(date)
    daily.push({
      date,
      sessions: summary?.sessions || 0,
      durationSeconds: summary && summary.knownDurations > 0 ? summary.duration : null,
      knownDurations: summary?.knownDurations || 0,
      distanceM: summary && summary.knownDistances > 0 ? summary.distance : null,
      knownDistances: summary?.knownDistances || 0,
      sets: summary?.sets || 0,
      setsWithReps: summary?.setsWithReps || 0,
      reps: summary?.reps || 0,
    })
  }
  const frequencyList = [...frequencies.values()].sort((a, b) => b.occurrences - a.occurrences || a.name.localeCompare(b.name))
  const distinctDays = new Set(sessions.map((session) => session.day)).size
  return {
    sessions: sessions.length,
    days: distinctDays,
    durationSeconds: knownDurations > 0 ? totalDuration : null,
    knownDurations,
    averageDurationSeconds: knownDurations > 0 ? totalDuration / knownDurations : null,
    distanceM: knownDistances > 0 ? totalDistance : null,
    knownDistances,
    kinds,
    efforts,
    sets: totalSets,
    setsWithReps,
    reps: totalReps,
    loads,
    frequencies: frequencyList,
    daily,
    timeline,
    refs,
  }
}

const weeklyMedOutcome = (date, time, regimenId) => {
  const bucket = weeklyHash(`${date}:${time}:${regimenId}`) % 10
  if (bucket < 8) return "taken"
  if (bucket === 8) return "skipped"
  return "unlogged"
}
const weeklyMedRecurs = (regimen, date) =>
  date >= regimen.startsOn &&
  (!regimen.endsOn || date <= regimen.endsOn) &&
  (regimen.schedule.type === "daily" || regimen.schedule.weekdays.includes(sampleWeekday(date)))
const weeklyMedElapsed = (period, date, time, zone) => {
  if (period.status === "future") return false
  if (period.status === "completed") return true
  const now = weeklyZonedNow(zone)
  if (date < now.date) return true
  if (date > now.date) return false
  return time <= now.hm
}
function weeklyCourseProgress(regimen, period) {
  let cutoffDate = period.weekEndInclusive
  let cutoffHm = "23:59"
  if (period.status === "future") {
    cutoffDate = period.weekStart
    cutoffHm = "00:00"
  } else if (period.status === "in_progress") {
    const now = weeklyZonedNow(regimen.timeZone)
    cutoffDate = now.date
    cutoffHm = now.hm
  }
  let totalExpected = regimen.endsOn ? 0 : null
  let elapsedExpected = 0
  let taken = 0
  let skipped = 0
  let unlogged = 0
  const endDate = regimen.endsOn || cutoffDate
  if (regimen.startsOn <= endDate) {
    let cursor = regimen.startsOn
    while (cursor <= endDate) {
      if (weeklyMedRecurs(regimen, cursor)) {
        for (const time of regimen.schedule.times) {
          if (totalExpected !== null) totalExpected += 1
          const elapsed =
            period.status === "completed"
              ? true
              : period.status === "future"
                ? false
                : cursor < cutoffDate || (cursor === cutoffDate && time <= cutoffHm)
          if (elapsed) {
            elapsedExpected += 1
            const state = weeklyMedOutcome(cursor, time, regimen.id)
            if (state === "taken") taken += 1
            else if (state === "skipped") skipped += 1
            else unlogged += 1
          }
        }
      }
      cursor = weeklyAddDays(cursor, 1)
    }
  }
  return {
    totalExpected,
    elapsedExpected,
    taken,
    skipped,
    unlogged,
    remaining: totalExpected !== null ? totalExpected - elapsedExpected : null,
    recordedAdherencePercent: samplePercent(taken, elapsedExpected),
  }
}

function weeklyMedicationsFor(period, t) {
  const weekStart = period.weekStart
  const regimens = [
    {
      id: "901",
      revision: 1,
      name: t("Sample daily supplement"),
      category: "supplement",
      strength: "500 mg",
      source: "self_directed",
      dose: { amount: "1", unit: t("tablet") },
      schedule: { type: "daily", times: ["08:00"] },
      startsOn: weeklyAddDays(weekStart, -45),
      timeZone: "Europe/Budapest",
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
      startsOn: weekStart,
      endsOn: weeklyAddDays(weekStart, 25),
      timeZone: "America/New_York",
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
      startsOn: weeklyAddDays(weekStart, 1),
      endsOn: weeklyAddDays(weekStart, 4),
      timeZone: "Europe/Budapest",
    },
  ]
  const daily = Array.from({ length: 7 }, (_, index) => ({
    date: weeklyAddDays(weekStart, index),
    expected: 0,
    taken: 0,
    skipped: 0,
    unlogged: 0,
    upcoming: 0,
    upcomingTaken: 0,
    upcomingSkipped: 0,
    upcomingUnlogged: 0,
  }))
  const dayIndex = new Map(daily.map((day, index) => [day.date, index]))
  const rows = []
  const coursesStarted = []
  const coursesCompleted = []
  let totalExpected = 0
  let totalTaken = 0
  let totalSkipped = 0
  let totalUnlogged = 0
  let totalUpcoming = 0
  let totalUpcomingTaken = 0
  let totalUpcomingSkipped = 0
  let totalUpcomingUnlogged = 0
  const cutoffDate = period.status === "future" ? period.weekStart : period.through
  for (const regimen of regimens) {
    let expected = 0
    let taken = 0
    let skipped = 0
    let unlogged = 0
    let upcoming = 0
    let upcomingTaken = 0
    let upcomingSkipped = 0
    let upcomingUnlogged = 0
    for (let offset = 0; offset < 7; offset++) {
      const date = weeklyAddDays(weekStart, offset)
      if (!weeklyMedRecurs(regimen, date)) continue
      for (const time of regimen.schedule.times) {
        const day = daily[dayIndex.get(date)]
        if (weeklyMedElapsed(period, date, time, regimen.timeZone)) {
          expected += 1
          day.expected += 1
          const state = weeklyMedOutcome(date, time, regimen.id)
          if (state === "taken") {
            taken += 1
            day.taken += 1
          } else if (state === "skipped") {
            skipped += 1
            day.skipped += 1
          } else {
            unlogged += 1
            day.unlogged += 1
          }
        } else {
          upcoming += 1
          upcomingUnlogged += 1
          day.upcoming += 1
          day.upcomingUnlogged += 1
        }
      }
    }
    const startedThisWeek =
      regimen.startsOn >= period.weekStart && regimen.startsOn <= period.weekEndInclusive && cutoffDate >= regimen.startsOn
    const completedThisWeek = Boolean(
      regimen.endsOn &&
        regimen.endsOn >= period.weekStart &&
        regimen.endsOn <= period.weekEndInclusive &&
        cutoffDate >= regimen.endsOn,
    )
    const status = cutoffDate < regimen.startsOn ? "upcoming" : regimen.endsOn && cutoffDate > regimen.endsOn ? "ended" : "active"
    const percent = samplePercent(taken, expected)
    const progress = weeklyCourseProgress(regimen, period)
    const row = {
      id: regimen.id,
      revision: regimen.revision,
      name: regimen.name,
      category: regimen.category,
      strength: regimen.strength,
      source: regimen.source,
      dose: { ...regimen.dose },
      schedule:
        regimen.schedule.type === "daily"
          ? { type: "daily", times: [...regimen.schedule.times] }
          : { type: "weekdays", weekdays: [...regimen.schedule.weekdays], times: [...regimen.schedule.times] },
      startsOn: regimen.startsOn,
      endsOn: regimen.endsOn,
      timeZone: regimen.timeZone,
      status,
      expected,
      taken,
      skipped,
      unlogged,
      upcoming,
      upcomingTaken,
      upcomingSkipped,
      upcomingUnlogged,
      adherence: percent === null ? null : Number(percent),
      adherencePercent: percent,
      progress,
      startedThisWeek,
      completedThisWeek,
    }
    if (!row.endsOn) delete row.endsOn
    if (!row.strength) delete row.strength
    rows.push(row)
    if (startedThisWeek) coursesStarted.push(regimen.id)
    if (completedThisWeek) coursesCompleted.push(regimen.id)
    totalExpected += expected
    totalTaken += taken
    totalSkipped += skipped
    totalUnlogged += unlogged
    totalUpcoming += upcoming
    totalUpcomingTaken += upcomingTaken
    totalUpcomingSkipped += upcomingSkipped
    totalUpcomingUnlogged += upcomingUnlogged
  }
  const overallPercent = samplePercent(totalTaken, totalExpected)
  return {
    from: weekStart,
    to: period.weekEndInclusive,
    expected: totalExpected,
    taken: totalTaken,
    skipped: totalSkipped,
    unlogged: totalUnlogged,
    upcoming: totalUpcoming,
    upcomingTaken: totalUpcomingTaken,
    upcomingSkipped: totalUpcomingSkipped,
    upcomingUnlogged: totalUpcomingUnlogged,
    adherence: overallPercent === null ? null : Number(overallPercent),
    adherencePercent: overallPercent,
    coursesStarted,
    coursesCompleted,
    regimens: rows,
    daily,
  }
}

const weeklyLabMarkerKeys = ["ldl_cholesterol", "hemoglobin", "glucose"]
const weeklyLabMarkerFor = (key) => sampleLabMarkers.find((marker) => marker.key === key)
const weeklyLabMarkerEntry = (marker) =>
  marker?.entries?.find((entry) => entry.report === "sample-report-1") || marker?.entries?.[0] || {}
const weeklyLabRangesFor = (marker, t) => {
  const entry = weeklyLabMarkerEntry(marker)
  if (!Array.isArray(entry.ranges) || !entry.ranges.length) return undefined
  return entry.ranges.map((range) => (range.label ? { ...range, label: t(range.label) } : { ...range }))
}
const weeklyLabFlagged = (observation) =>
  Boolean(observation?.flagged || (observation?.interpretation && observation.interpretation !== "normal"))
const weeklyLabObservationId = (key, reportId) => `obs-${key}-${reportId}`
function weeklyLabFullObservation(marker, amount, reportId, t) {
  const unit = marker.unit
  const entry = weeklyLabMarkerEntry(marker)
  const interpretation =
    marker.key === "ldl_cholesterol"
      ? Number(amount) > 130
        ? "high"
        : "normal"
      : entry.interpretation && entry.interpretation !== "high"
        ? entry.interpretation
        : "normal"
  const observation = {
    id: weeklyLabObservationId(marker.key, reportId),
    biomarker: marker.key,
    source: {
      label: t(marker.label),
      value: String(amount),
      ...(unit ? { unit } : {}),
      ...(marker.section ? { section: t(marker.section) } : {}),
    },
    value: { type: "quantity", amount: String(amount), ...(unit ? { unit } : {}) },
    specimen: marker.specimen,
    method: marker.method,
    ...(marker.loinc ? { loinc: marker.loinc } : {}),
    origin: "reported",
    interpretation,
  }
  const ranges = weeklyLabRangesFor(marker, t)
  if (ranges) observation.referenceRanges = ranges
  if (marker.key === "ldl_cholesterol") observation.notes = t("Synthetic sample laboratory value.")
  return observation
}
function weeklyLabCompactObservation(observation) {
  const value = observation?.value
  return {
    id: observation.id,
    label: observation.source?.label ?? observation.label ?? observation.biomarker ?? observation.id,
    ...(observation.biomarker ? { biomarker: observation.biomarker } : {}),
    value,
    ...(observation.specimen ? { specimen: observation.specimen } : {}),
    ...(observation.method ? { method: observation.method } : {}),
    ...(observation.loinc ? { loinc: observation.loinc } : {}),
    ...(observation.interpretation ? { interpretation: observation.interpretation } : {}),
    flagged: weeklyLabFlagged(observation),
  }
}
function weeklyLabValues(weekStart) {
  const weekIndex = Math.floor(weeklyDayNumber(weekStart) / 7)
  const ldl = 116 + ((weekIndex % 13) * 2)
  const hemoglobin = weeklyRound(14.1 + ((weekIndex % 7) - 3) * 0.1, 1)
  const glucose = 84 + (weekIndex % 7)
  return { ldl, hemoglobin, glucose }
}
function weeklyLabSyntheticValues(weekStart) {
  const values = weeklyLabValues(weekStart)
  return {
    ldl_cholesterol: values.ldl,
    hemoglobin: values.hemoglobin,
    glucose: values.glucose,
  }
}
function weeklyLabSyntheticReport(period, t) {
  const thursday = weeklyAddDays(period.weekStart, 3)
  const reportId = `weekly-lab-${period.weekStart}`
  const values = weeklyLabSyntheticValues(period.weekStart)
  const fullObservations = weeklyLabMarkerKeys
    .map((key) => {
      const marker = weeklyLabMarkerFor(key)
      return marker ? weeklyLabFullObservation(marker, values[key], reportId, t) : null
    })
    .filter(Boolean)
  const compact = fullObservations.map(weeklyLabCompactObservation)
  return {
    reportId,
    revision: 1,
    laboratory: t("Sample laboratory"),
    collectedAt: `${thursday}T09:00:00+01:00`,
    date: thursday,
    documentRef: `sample-report-${period.weekStart}`,
    count: fullObservations.length,
    flagged: compact.filter(weeklyLabFlagged).length,
    observations: compact,
    fullObservations,
  }
}
function weeklyLabMainReportsFor(weekStart, shift, t) {
  if (typeof shift !== "function") return null
  const weekEnd = weeklyAddDays(weekStart, 6)
  const fixture = sampleLabFixture(weekStart, shift, t)
  const reports = fixture.reports
    .filter((report) => {
      const day = String(report.collectedAt || "").slice(0, 10)
      return day >= weekStart && day <= weekEnd && day <= shift(0, true)
    })
    .map((report) => {
      const observations = (report.observations || []).map(weeklyLabCompactObservation)
      return {
        reportId: report.reportId,
        revision: report.revision,
        laboratory: report.laboratory,
        collectedAt: report.collectedAt,
        date: String(report.collectedAt || "").slice(0, 10),
        ...(report.documentRef ? { documentRef: report.documentRef } : {}),
        count: report.count ?? observations.length,
        flagged: observations.filter(weeklyLabFlagged).length,
        observations,
      }
    })
  return { reports, allReports: fixture.reports }
}
function weeklyLabChangesFromMain(weekReports, allReports, t) {
  const changes = []
  const seen = new Set()
  for (const report of weekReports) {
    for (const observation of report.observations || []) {
      const value = observation.value
      if (!observation.biomarker || seen.has(observation.biomarker)) continue
      if (value?.type !== "quantity" || !value.unit) continue
      if (value.comparator && value.comparator !== "=") continue
      if (!/^-?\d+(?:\.\d+)?$/.test(String(value.amount))) continue
      const currentIndex = allReports.findIndex((item) => item.reportId === report.reportId)
      if (currentIndex < 0) continue
      for (let index = currentIndex + 1; index < allReports.length; index++) {
        const priorReport = allReports[index]
        const prior = (priorReport.observations || []).find((item) => {
          const priorValue = item.value
          return (
            item.biomarker === observation.biomarker &&
            priorValue?.type === "quantity" &&
            priorValue.unit === value.unit &&
            (!priorValue.comparator || priorValue.comparator === "=") &&
            /^-?\d+(?:\.\d+)?$/.test(String(priorValue.amount))
          )
        })
        if (!prior) continue
        changes.push({
          biomarker: observation.biomarker,
          unit: value.unit,
          currentReportId: report.reportId,
          currentObservationId: observation.id,
          currentDate: report.date,
          currentCollectedAt: report.collectedAt,
          currentAmount: String(value.amount),
          previousReportId: priorReport.reportId,
          previousObservationId: prior.id,
          previousDate: String(priorReport.collectedAt || "").slice(0, 10),
          previousCollectedAt: priorReport.collectedAt,
          previousAmount: String(prior.value.amount),
          difference: weeklySignedDecimal(Number(value.amount) - Number(prior.value.amount), 2),
        })
        seen.add(observation.biomarker)
        break
      }
    }
  }
  return changes
}
function weeklyLabFor(period, t, shift) {
  const hasReport = period.elapsedDays > 3
  if (!hasReport) return { count: 0, observations: 0, flagged: 0, reports: [], changes: [] }
  const main = weeklyLabMainReportsFor(period.weekStart, shift, t)
  if (main && main.reports.length) {
    return {
      count: main.reports.length,
      observations: main.reports.reduce((sum, report) => sum + report.count, 0),
      flagged: main.reports.reduce((sum, report) => sum + report.flagged, 0),
      reports: main.reports,
      changes: weeklyLabChangesFromMain(main.reports, main.allReports, t),
    }
  }
  const report = weeklyLabSyntheticReport(period, t)
  const previousStart = weeklyAddDays(period.weekStart, -7)
  const changes = []
  if (weeklyInRange(previousStart)) {
    const previousValues = weeklyLabSyntheticValues(previousStart)
    const previousReportId = `weekly-lab-${previousStart}`
    const previousThursday = weeklyAddDays(previousStart, 3)
    changes.push({
      biomarker: "ldl_cholesterol",
      unit: "mg/dL",
      currentReportId: report.reportId,
      currentObservationId: weeklyLabObservationId("ldl_cholesterol", report.reportId),
      currentDate: report.date,
      currentCollectedAt: report.collectedAt,
      currentAmount: String(weeklyLabValues(period.weekStart).ldl),
      previousReportId,
      previousObservationId: weeklyLabObservationId("ldl_cholesterol", previousReportId),
      previousDate: previousThursday,
      previousCollectedAt: `${previousThursday}T09:00:00+01:00`,
      previousAmount: String(previousValues.ldl_cholesterol),
      difference: weeklySignedDecimal(weeklyLabValues(period.weekStart).ldl - previousValues.ldl_cholesterol, 2),
    })
  }
  const { fullObservations, ...compactReport } = report
  return {
    count: 1,
    observations: compactReport.count,
    flagged: compactReport.flagged,
    reports: [compactReport],
    changes,
  }
}

function weeklySampleData(period, t, shift) {
  return {
    weight: weeklyWeightFor(period),
    nutrition: weeklyNutritionFor(period, t),
    workouts: weeklyWorkoutsFor(period),
    medications: weeklyMedicationsFor(period, t),
    labs: weeklyLabFor(period, t, shift),
    errors: [],
  }
}

// Fixed synthetic comparison metrics and structured highlights. The domain
// sections are generated for the selected week; these preview payloads mirror
// the shape returned by core.Weekly without reimplementing its reporting rules.
const WEEKLY_SOURCE_LIMIT = 12
const WEEKLY_SAMPLE_COMPLETED_FIXTURE = JSON.parse(`{"metrics":[{"key":"averageKg","current":74.995,"previous":74.74,"change":0.25500000000000966,"relativePercent":null,"contributingWeeks":1,"coverage":4,"sampleSize":5,"commonRegimens":0},{"key":"weightDays","current":4,"previous":4,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":4,"sampleSize":5,"commonRegimens":0},{"key":"averageKcal","current":1887.75,"previous":1849.75,"change":38,"relativePercent":2.054331666441411,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"averageProtein","current":103,"previous":106,"change":-3,"relativePercent":-2.8301886792452833,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"averageCarbs","current":211.5,"previous":223.5,"change":-12,"relativePercent":-5.369127516778524,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"averageFat","current":69.25,"previous":66.25,"change":3,"relativePercent":4.528301886792453,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"meals","current":7,"previous":7,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"nutritionDays","current":4,"previous":4,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":4,"sampleSize":7,"commonRegimens":0},{"key":"sessions","current":3,"previous":3,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":3,"sampleSize":3,"commonRegimens":0},{"key":"workoutDays","current":3,"previous":3,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":3,"sampleSize":3,"commonRegimens":0},{"key":"durationSeconds","current":4200,"previous":null,"change":null,"relativePercent":null,"contributingWeeks":0,"coverage":2,"sampleSize":3,"commonRegimens":0,"reason":"partial_duration"},{"key":"distanceM","current":5000,"previous":5000,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":1,"sampleSize":3,"commonRegimens":0},{"key":"adherence","current":76.19047619047619,"previous":90.47619047619048,"change":-14.285714285714292,"relativePercent":null,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":3},{"key":"medicationExpected","current":21,"previous":21,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":0},{"key":"medicationTaken","current":16,"previous":19,"change":-3,"relativePercent":-15.789473684210526,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":0},{"key":"medicationSkipped","current":4,"previous":0,"change":4,"relativePercent":null,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":0},{"key":"medicationUnlogged","current":1,"previous":2,"change":-1,"relativePercent":-50,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":0},{"key":"medicationUpcoming","current":0,"previous":0,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":21,"sampleSize":3,"commonRegimens":0},{"key":"reports","current":1,"previous":1,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":1,"sampleSize":1,"commonRegimens":0},{"key":"labObservations","current":3,"previous":3,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":1,"sampleSize":3,"commonRegimens":0},{"key":"labFlagged","current":1,"previous":1,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":3,"sampleSize":1,"commonRegimens":0},{"key":"labComparableChanges","current":1,"previous":1,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":3,"sampleSize":1,"commonRegimens":0}],"highlights":[{"code":"medication_outcomes","metric":"adherence","direction":"decrease","priority":1,"current":76.19047619047619,"previous":90.47619047619048,"change":-14.285714285714292,"relativePercent":null,"contributingWeeks":1,"coverage":21,"sampleSize":3,"sourceRefs":[{"domain":"medications","id":"901","pointer":"/medications/regimens/0","revision":1},{"domain":"medications","id":"902","pointer":"/medications/regimens/1","revision":1},{"domain":"medications","id":"903","pointer":"/medications/regimens/2","revision":1}],"facts":[{"key":"expected","count":21},{"key":"taken","count":16},{"key":"skipped","count":4},{"key":"unlogged","count":1},{"key":"upcoming","count":0},{"key":"commonRegimens","count":3},{"key":"coursesStarted","count":2},{"key":"coursesCompleted","count":1},{"key":"overallAdherence","count":0,"value":76.19047619047619}],"metricPointer":"/metrics/12"},{"code":"weight_average_change","metric":"averageKg","direction":"increase","priority":2,"current":74.995,"previous":74.74,"change":0.25500000000000966,"relativePercent":null,"contributingWeeks":1,"coverage":4,"sampleSize":5,"sourceRefs":[{"domain":"weight","id":"208081","pointer":"/weight/refs/0"},{"domain":"weight","id":"208091","pointer":"/weight/refs/1"},{"domain":"weight","id":"208092","pointer":"/weight/refs/2"},{"domain":"weight","id":"208111","pointer":"/weight/refs/3"},{"domain":"weight","id":"208131","pointer":"/weight/refs/4"}],"facts":[{"key":"days","count":4},{"key":"readings","count":5}],"metricPointer":"/metrics/0"},{"code":"nutrition_kcal_change","metric":"averageKcal","direction":"increase","priority":4,"current":1887.75,"previous":1849.75,"change":38,"relativePercent":2.054331666441411,"contributingWeeks":1,"coverage":4,"sampleSize":7,"sourceRefs":[{"domain":"nutrition","id":"297201","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297202","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297211","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297212","pointer":"/nutrition/refs/3","revision":1},{"domain":"nutrition","id":"297231","pointer":"/nutrition/refs/4","revision":1},{"domain":"nutrition","id":"297232","pointer":"/nutrition/refs/5","revision":1},{"domain":"nutrition","id":"297251","pointer":"/nutrition/refs/6","revision":1}],"facts":[{"key":"days","count":4},{"key":"meals","count":7}],"metricPointer":"/metrics/2"},{"code":"nutrition_protein_change","metric":"averageProtein","direction":"decrease","priority":4,"current":103,"previous":106,"change":-3,"relativePercent":-2.8301886792452833,"contributingWeeks":1,"coverage":4,"sampleSize":7,"sourceRefs":[{"domain":"nutrition","id":"297201","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297202","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297211","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297212","pointer":"/nutrition/refs/3","revision":1},{"domain":"nutrition","id":"297231","pointer":"/nutrition/refs/4","revision":1},{"domain":"nutrition","id":"297232","pointer":"/nutrition/refs/5","revision":1},{"domain":"nutrition","id":"297251","pointer":"/nutrition/refs/6","revision":1}],"facts":[{"key":"days","count":4},{"key":"meals","count":7}],"metricPointer":"/metrics/3"},{"code":"nutrition_carbs_change","metric":"averageCarbs","direction":"decrease","priority":4,"current":211.5,"previous":223.5,"change":-12,"relativePercent":-5.369127516778524,"contributingWeeks":1,"coverage":4,"sampleSize":7,"sourceRefs":[{"domain":"nutrition","id":"297201","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297202","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297211","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297212","pointer":"/nutrition/refs/3","revision":1},{"domain":"nutrition","id":"297231","pointer":"/nutrition/refs/4","revision":1},{"domain":"nutrition","id":"297232","pointer":"/nutrition/refs/5","revision":1},{"domain":"nutrition","id":"297251","pointer":"/nutrition/refs/6","revision":1}],"facts":[{"key":"days","count":4},{"key":"meals","count":7}],"metricPointer":"/metrics/4"},{"code":"nutrition_fat_change","metric":"averageFat","direction":"increase","priority":4,"current":69.25,"previous":66.25,"change":3,"relativePercent":4.528301886792453,"contributingWeeks":1,"coverage":4,"sampleSize":7,"sourceRefs":[{"domain":"nutrition","id":"297201","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297202","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297211","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297212","pointer":"/nutrition/refs/3","revision":1},{"domain":"nutrition","id":"297231","pointer":"/nutrition/refs/4","revision":1},{"domain":"nutrition","id":"297232","pointer":"/nutrition/refs/5","revision":1},{"domain":"nutrition","id":"297251","pointer":"/nutrition/refs/6","revision":1}],"facts":[{"key":"days","count":4},{"key":"meals","count":7}],"metricPointer":"/metrics/5"}]}`)
const WEEKLY_SAMPLE_IN_PROGRESS_FIXTURE = JSON.parse(`{"metrics":[{"key":"averageKg","current":75.16,"previous":74.81,"change":0.3499999999999943,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":3,"commonRegimens":0},{"key":"weightDays","current":2,"previous":2,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":3,"commonRegimens":0},{"key":"averageKcal","current":1794.5,"previous":1870.5,"change":-76,"relativePercent":-4.063084736701416,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"averageProtein","current":114,"previous":110,"change":4,"relativePercent":3.6363636363636362,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"averageCarbs","current":213,"previous":201,"change":12,"relativePercent":5.970149253731343,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"averageFat","current":65.5,"previous":70,"change":-4.5,"relativePercent":-6.428571428571428,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"meals","current":4,"previous":4,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"nutritionDays","current":2,"previous":2,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":4,"commonRegimens":0},{"key":"sessions","current":2,"previous":2,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":2,"commonRegimens":0},{"key":"workoutDays","current":2,"previous":2,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":2,"commonRegimens":0},{"key":"durationSeconds","current":4200,"previous":4200,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":2,"commonRegimens":0},{"key":"distanceM","current":5000,"previous":5000,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":1,"sampleSize":2,"commonRegimens":0},{"key":"adherence","current":92.3076923076923,"previous":76.19047619047619,"change":16.117216117216117,"relativePercent":null,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":3},{"key":"medicationExpected","current":13,"previous":21,"change":-8,"relativePercent":-38.095238095238095,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":0},{"key":"medicationTaken","current":12,"previous":16,"change":-4,"relativePercent":-25,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":0},{"key":"medicationSkipped","current":0,"previous":4,"change":-4,"relativePercent":-100,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":0},{"key":"medicationUnlogged","current":1,"previous":1,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":0},{"key":"medicationUpcoming","current":8,"previous":0,"change":8,"relativePercent":null,"contributingWeeks":1,"coverage":13,"sampleSize":3,"commonRegimens":0},{"key":"reports","current":0,"previous":0,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":0,"sampleSize":0,"commonRegimens":0},{"key":"labObservations","current":0,"previous":0,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":0,"sampleSize":0,"commonRegimens":0},{"key":"labFlagged","current":0,"previous":0,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":0,"sampleSize":0,"commonRegimens":0},{"key":"labComparableChanges","current":0,"previous":0,"change":null,"relativePercent":null,"contributingWeeks":1,"coverage":0,"sampleSize":0,"commonRegimens":0}],"highlights":[{"code":"medication_outcomes","metric":"adherence","direction":"increase","priority":1,"current":92.3076923076923,"previous":76.19047619047619,"change":16.117216117216117,"relativePercent":null,"contributingWeeks":1,"coverage":13,"sampleSize":3,"sourceRefs":[{"domain":"medications","id":"901","pointer":"/medications/regimens/0","revision":1},{"domain":"medications","id":"902","pointer":"/medications/regimens/1","revision":1},{"domain":"medications","id":"903","pointer":"/medications/regimens/2","revision":1}],"facts":[{"key":"expected","count":13},{"key":"taken","count":12},{"key":"skipped","count":0},{"key":"unlogged","count":1},{"key":"upcoming","count":8},{"key":"commonRegimens","count":3},{"key":"coursesStarted","count":2},{"key":"coursesCompleted","count":0},{"key":"overallAdherence","count":0,"value":92.3076923076923}],"metricPointer":"/metrics/12"},{"code":"weight_average_change","metric":"averageKg","direction":"increase","priority":2,"current":75.16,"previous":74.81,"change":0.3499999999999943,"relativePercent":null,"contributingWeeks":1,"coverage":2,"sampleSize":3,"sourceRefs":[{"domain":"weight","id":"208151","pointer":"/weight/refs/0"},{"domain":"weight","id":"208161","pointer":"/weight/refs/1"},{"domain":"weight","id":"208162","pointer":"/weight/refs/2"}],"facts":[{"key":"days","count":2},{"key":"readings","count":3}],"metricPointer":"/metrics/0"},{"code":"nutrition_kcal_change","metric":"averageKcal","direction":"decrease","priority":4,"current":1794.5,"previous":1870.5,"change":-76,"relativePercent":-4.063084736701416,"contributingWeeks":1,"coverage":2,"sampleSize":4,"sourceRefs":[{"domain":"nutrition","id":"297301","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297302","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297311","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297312","pointer":"/nutrition/refs/3","revision":1}],"facts":[{"key":"days","count":2},{"key":"meals","count":4}],"metricPointer":"/metrics/2"},{"code":"nutrition_protein_change","metric":"averageProtein","direction":"increase","priority":4,"current":114,"previous":110,"change":4,"relativePercent":3.6363636363636362,"contributingWeeks":1,"coverage":2,"sampleSize":4,"sourceRefs":[{"domain":"nutrition","id":"297301","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297302","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297311","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297312","pointer":"/nutrition/refs/3","revision":1}],"facts":[{"key":"days","count":2},{"key":"meals","count":4}],"metricPointer":"/metrics/3"},{"code":"nutrition_carbs_change","metric":"averageCarbs","direction":"increase","priority":4,"current":213,"previous":201,"change":12,"relativePercent":5.970149253731343,"contributingWeeks":1,"coverage":2,"sampleSize":4,"sourceRefs":[{"domain":"nutrition","id":"297301","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297302","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297311","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297312","pointer":"/nutrition/refs/3","revision":1}],"facts":[{"key":"days","count":2},{"key":"meals","count":4}],"metricPointer":"/metrics/4"},{"code":"nutrition_fat_change","metric":"averageFat","direction":"decrease","priority":4,"current":65.5,"previous":70,"change":-4.5,"relativePercent":-6.428571428571428,"contributingWeeks":1,"coverage":2,"sampleSize":4,"sourceRefs":[{"domain":"nutrition","id":"297301","pointer":"/nutrition/refs/0","revision":1},{"domain":"nutrition","id":"297302","pointer":"/nutrition/refs/1","revision":1},{"domain":"nutrition","id":"297311","pointer":"/nutrition/refs/2","revision":1},{"domain":"nutrition","id":"297312","pointer":"/nutrition/refs/3","revision":1}],"facts":[{"key":"days","count":2},{"key":"meals","count":4}],"metricPointer":"/metrics/5"}]}`)
for (const metric of WEEKLY_SAMPLE_IN_PROGRESS_FIXTURE.metrics) {
  if (metric.current === 0 && (metric.key === "reports" || metric.key.startsWith("lab"))) {
    metric.current = null
    metric.previous = null
    metric.change = null
    metric.relativePercent = null
    metric.contributingWeeks = 0
    metric.coverage = 0
    metric.sampleSize = 0
    metric.reason = "no_reports"
  }
}

const weeklyComparisonKeys = [
  "averageKg",
  "weightDays",
  "averageKcal",
  "averageProtein",
  "averageCarbs",
  "averageFat",
  "meals",
  "nutritionDays",
  "sessions",
  "workoutDays",
  "durationSeconds",
  "distanceM",
  "adherence",
  "medicationExpected",
  "medicationTaken",
  "medicationSkipped",
  "medicationUnlogged",
  "medicationUpcoming",
  "reports",
  "labObservations",
  "labFlagged",
  "labComparableChanges",
]
const weeklyComparisonMissing = (reason, coverage = 0, sampleSize = 0) => ({
  value: null,
  comparable: false,
  coverage,
  sampleSize,
  commonRegimens: 0,
  reason,
})
const weeklyComparisonCount = (hasData, count, coverage, sampleSize, reason) =>
  hasData
    ? { value: Number(count), comparable: true, coverage, sampleSize, commonRegimens: 0, reason: null }
    : weeklyComparisonMissing(reason)
const weeklyComparisonSampleFor = (key, data) => {
  const weight = data.weight
  const nutrition = data.nutrition
  const workouts = data.workouts
  const med = data.medications
  const labs = data.labs
  switch (key) {
    case "averageKg":
      if (!weight) return weeklyComparisonMissing("unavailable")
      if (weight.days === 0 || weight.averageKg === null || !Number.isFinite(Number(weight.averageKg))) {
        return weeklyComparisonMissing("no_measurements")
      }
      return {
        value: Number(weight.averageKg),
        comparable: true,
        coverage: weight.days,
        sampleSize: weight.count,
        commonRegimens: 0,
        reason: null,
      }
    case "weightDays":
      if (!weight) return weeklyComparisonMissing("unavailable")
      return weeklyComparisonCount(weight.days > 0, weight.days, weight.days, weight.count, "no_measurements")
    case "averageKcal":
    case "averageProtein":
    case "averageCarbs":
    case "averageFat": {
      if (!nutrition) return weeklyComparisonMissing("unavailable")
      if (nutrition.days === 0) return weeklyComparisonMissing("no_recorded_days")
      const field = {
        averageKcal: "averageKcal",
        averageProtein: "averageProtein",
        averageCarbs: "averageCarbs",
        averageFat: "averageFat",
      }[key]
      const value = nutrition[field]
      if (value === null || value === undefined || !Number.isFinite(Number(value))) {
        return weeklyComparisonMissing("no_recorded_days")
      }
      return {
        value: Number(value),
        comparable: true,
        coverage: nutrition.days,
        sampleSize: nutrition.meals,
        commonRegimens: 0,
        reason: null,
      }
    }
    case "meals":
      if (!nutrition) return weeklyComparisonMissing("unavailable")
      return weeklyComparisonCount(nutrition.days > 0, nutrition.meals, nutrition.days, nutrition.meals, "no_recorded_days")
    case "nutritionDays":
      if (!nutrition) return weeklyComparisonMissing("unavailable")
      return weeklyComparisonCount(nutrition.days > 0, nutrition.days, nutrition.days, nutrition.meals, "no_recorded_days")
    case "sessions":
    case "workoutDays":
      if (!workouts) return weeklyComparisonMissing("unavailable")
      if (key === "sessions") {
        return weeklyComparisonCount(workouts.sessions > 0, workouts.sessions, workouts.days, workouts.sessions, "no_workouts")
      }
      return weeklyComparisonCount(workouts.sessions > 0, workouts.days, workouts.days, workouts.sessions, "no_workouts")
    case "durationSeconds":
      if (!workouts) return weeklyComparisonMissing("unavailable")
      if (workouts.sessions === 0) return weeklyComparisonMissing("no_sessions")
      if (workouts.durationSeconds === null || workouts.durationSeconds === undefined || !Number.isFinite(Number(workouts.durationSeconds))) {
        return weeklyComparisonMissing("no_sessions")
      }
      return {
        value: Number(workouts.durationSeconds),
        comparable: workouts.knownDurations === workouts.sessions,
        coverage: workouts.knownDurations,
        sampleSize: workouts.sessions,
        commonRegimens: 0,
        reason: workouts.knownDurations === workouts.sessions ? null : "partial_duration",
      }
    case "distanceM":
      if (!workouts) return weeklyComparisonMissing("unavailable")
      if (workouts.sessions === 0) return weeklyComparisonMissing("no_sessions")
      if (workouts.distanceM === null || workouts.distanceM === undefined || !Number.isFinite(Number(workouts.distanceM))) {
        return weeklyComparisonMissing("no_distance")
      }
      return {
        value: Number(workouts.distanceM),
        comparable: true,
        coverage: workouts.knownDistances,
        sampleSize: workouts.sessions,
        commonRegimens: 0,
        reason: null,
      }
    case "medicationExpected":
    case "medicationTaken":
    case "medicationSkipped":
    case "medicationUnlogged":
    case "medicationUpcoming": {
      if (!med) return weeklyComparisonMissing("unavailable")
      const active = med.expected > 0 || med.upcoming > 0 || (med.regimens?.length || 0) > 0
      const field = {
        medicationExpected: "expected",
        medicationTaken: "taken",
        medicationSkipped: "skipped",
        medicationUnlogged: "unlogged",
        medicationUpcoming: "upcoming",
      }[key]
      return weeklyComparisonCount(active, med[field], med.expected, med.regimens?.length || 0, "no_medications")
    }
    case "reports":
    case "labObservations":
    case "labFlagged":
    case "labComparableChanges": {
      if (!labs) return weeklyComparisonMissing("unavailable")
      if (!(labs.count > 0)) return weeklyComparisonMissing("no_reports")
      if (key === "reports") return weeklyComparisonCount(true, labs.count, labs.count, labs.count, "no_reports")
      if (key === "labObservations") return weeklyComparisonCount(true, labs.observations, labs.count, labs.observations, "no_reports")
      if (key === "labFlagged") return weeklyComparisonCount(true, labs.flagged, labs.observations, labs.flagged, "no_reports")
      return weeklyComparisonCount(true, labs.changes?.length || 0, labs.observations, labs.changes?.length || 0, "no_reports")
    }
    default:
      return weeklyComparisonMissing("unavailable")
  }
}
const weeklyComparisonRoundedZero = (value) => Math.round(value * 100) / 100 === 0
const weeklyComparisonChanges = (current, previous, allowRelative) => {
  const raw = current - previous
  if (weeklyComparisonRoundedZero(raw)) return { change: null, relative: null }
  let relative = null
  if (allowRelative && previous > 0) {
    const percent = (raw / previous) * 100
    if (!weeklyComparisonRoundedZero(percent)) relative = percent
  }
  return { change: raw, relative }
}
const weeklyComparisonBuildMetric = (key, current, baselines, allowRelative) => {
  let sum = 0
  let contributing = 0
  for (const sample of baselines) {
    if (!sample?.comparable || sample.value === null || sample.value === undefined || !Number.isFinite(Number(sample.value))) continue
    sum += Number(sample.value)
    contributing += 1
  }
  const previous = contributing > 0 ? sum / contributing : null
  let change = null
  let relativePercent = null
  let reason = null
  if (current.value !== null && current.value !== undefined) {
    if (current.comparable && previous !== null) {
      const changes = weeklyComparisonChanges(Number(current.value), previous, allowRelative)
      change = changes.change
      relativePercent = changes.relative
    }
    if (!current.comparable) reason = current.reason || "unavailable"
    else if (previous === null) reason = "no_comparable_baseline"
  } else {
    reason = current.reason || "no_data"
  }
  const metric = {
    key,
    current: current.value === undefined ? null : current.value,
    previous,
    change,
    relativePercent,
    contributingWeeks: contributing,
    coverage: current.coverage,
    sampleSize: current.sampleSize,
    commonRegimens: current.commonRegimens,
  }
  if (reason) metric.reason = reason
  return metric
}
const weeklyComparisonAdherenceRate = (taken, expected) => {
  if (expected === 0 || taken > expected) return null
  return (taken / expected) * 100
}
const weeklyComparisonAdherenceMetric = (current, baselines) => {
  const currentMed = current?.medications
  if (!currentMed) {
    return weeklyComparisonBuildMetric("adherence", weeklyComparisonMissing("unavailable"), [], false)
  }
  const overall = weeklyComparisonAdherenceRate(currentMed.taken, currentMed.expected)
  const currentIds = (currentMed.regimens || []).filter((row) => row.expected > 0).map((row) => row.id)
  if (currentMed.expected === 0 || currentIds.length === 0) {
    return weeklyComparisonBuildMetric(
      "adherence",
      { value: null, comparable: false, coverage: currentMed.expected, sampleSize: currentMed.taken, commonRegimens: 0, reason: "zero_expected" },
      [],
      false,
    )
  }
  if (overall === null) {
    return weeklyComparisonBuildMetric(
      "adherence",
      { value: null, comparable: false, coverage: currentMed.expected, sampleSize: currentMed.taken, commonRegimens: 0, reason: "inconsistent_outcomes" },
      [],
      false,
    )
  }
  const candidateIndices = []
  let failedBaselines = 0
  for (let index = 0; index < baselines.length; index++) {
    const baseMed = baselines[index]?.medications
    if (!baseMed) {
      failedBaselines += 1
      continue
    }
    const activeIds = new Set((baseMed.regimens || []).filter((row) => row.expected > 0).map((row) => row.id))
    if (currentIds.some((id) => activeIds.has(id))) candidateIndices.push(index)
  }
  if (!candidateIndices.length) {
    const reason = baselines.length === 0 ? "no_comparable_baseline" : failedBaselines === baselines.length ? "unavailable" : "no_common_regimens"
    return weeklyComparisonBuildMetric(
      "adherence",
      { value: overall, comparable: false, coverage: currentMed.expected, sampleSize: currentMed.taken, commonRegimens: 0, reason },
      [],
      false,
    )
  }
  const candidateMeds = candidateIndices.map((index) => baselines[index].medications)
  const commonIds = currentIds.filter((id) =>
    candidateMeds.every((med) => (med.regimens || []).some((row) => row.id === id && row.expected > 0)),
  )
  if (!commonIds.length) {
    return weeklyComparisonBuildMetric(
      "adherence",
      { value: overall, comparable: false, coverage: currentMed.expected, sampleSize: currentMed.taken, commonRegimens: 0, reason: "no_common_regimens" },
      [],
      false,
    )
  }
  const countsFor = (med, ids) => {
    let expected = 0
    let taken = 0
    for (const id of ids) {
      const row = (med.regimens || []).find((item) => item.id === id)
      if (!row) continue
      expected += row.expected
      taken += row.taken
    }
    return { expected, taken }
  }
  const currentCounts = countsFor(currentMed, commonIds)
  const currentRate = weeklyComparisonAdherenceRate(currentCounts.taken, currentCounts.expected)
  const currentSample =
    currentRate === null
      ? {
          value: null,
          comparable: false,
          coverage: currentCounts.expected,
          sampleSize: currentCounts.taken,
          commonRegimens: commonIds.length,
          reason: "inconsistent_outcomes",
        }
      : {
          value: currentRate,
          comparable: true,
          coverage: currentCounts.expected,
          sampleSize: currentCounts.taken,
          commonRegimens: commonIds.length,
          reason: null,
        }
  const baselineSamples = []
  for (const med of candidateMeds) {
    const counts = countsFor(med, commonIds)
    if (counts.expected === 0) continue
    const rate = weeklyComparisonAdherenceRate(counts.taken, counts.expected)
    if (rate === null) continue
    baselineSamples.push({
      value: rate,
      comparable: true,
      coverage: counts.expected,
      sampleSize: counts.taken,
      commonRegimens: commonIds.length,
      reason: null,
    })
  }
  return weeklyComparisonBuildMetric("adherence", currentSample, baselineSamples, false)
}
function weeklyMetricsFor(currentData, baselines) {
  return weeklyComparisonKeys.map((key) => {
    if (key === "adherence") return weeklyComparisonAdherenceMetric(currentData, baselines)
    const currentSample = weeklyComparisonSampleFor(key, currentData)
    const baselineSamples = baselines.map((data) => weeklyComparisonSampleFor(key, data))
    return weeklyComparisonBuildMetric(key, currentSample, baselineSamples, key !== "averageKg" && key !== "adherence")
  })
}
function weeklyPreviewHighlights(period, comparison) {
  if (period.status !== "completed" || period.weekStart !== "2026-12-21" || comparison !== "previous_week") return []
  return WEEKLY_SAMPLE_COMPLETED_FIXTURE.highlights.map((highlight) => ({ ...highlight }))
}
function weeklyFixtureFor(period, comparison, currentData, baselines) {
  if (period.status === "future") return { metrics: [], highlights: [] }
  return {
    metrics: weeklyMetricsFor(currentData, baselines),
    highlights: weeklyPreviewHighlights(period, comparison),
  }
}

function weeklyCalendarFor(period, data) {
  const sourceRef = (domain, id, revision, pointer) => {
    const ref = { domain, id: String(id), pointer }
    if (revision !== undefined && revision !== null) ref.revision = revision
    return ref
  }
  const hasMedActivity = (entry) =>
    entry &&
    (entry.expected > 0 ||
      entry.upcoming > 0 ||
      entry.taken > 0 ||
      entry.skipped > 0 ||
      entry.unlogged > 0 ||
      entry.upcomingTaken > 0 ||
      entry.upcomingSkipped > 0 ||
      entry.upcomingUnlogged > 0)
  const days = []
  for (let offset = 0; offset < 7; offset++) {
    const date = weeklyAddDays(period.weekStart, offset)
    const future = offset >= period.elapsedDays
    const weightDayIndex = data.weight ? data.weight.daily.findIndex((item) => item.date === date) : -1
    const weightDay = weightDayIndex >= 0 ? data.weight.daily[weightDayIndex] : null
    const nutritionDay = data.nutrition ? data.nutrition.daily.find((item) => item.date === date) : null
    const workoutDay = data.workouts ? data.workouts.daily.find((item) => item.date === date) : null
    const medicationDay = data.medications ? data.medications.daily.find((item) => item.date === date) : null
    const labReports = data.labs ? data.labs.reports.filter((report) => report.date === date) : []
    const weight = future
      ? "future"
      : !data.weight
        ? "unavailable"
        : weightDay && weightDay.count > 0
          ? "recorded"
          : "none"
    const nutrition = future
      ? "future"
      : !data.nutrition
        ? "unavailable"
        : nutritionDay && nutritionDay.meals > 0
          ? nutritionDay.meals === 1
            ? "partial"
            : "recorded"
          : "none"
    const workouts = future
      ? "future"
      : !data.workouts
        ? "unavailable"
        : workoutDay && workoutDay.sessions > 0
          ? workoutDay.knownDurations < workoutDay.sessions
            ? "partial"
            : "recorded"
          : "none"
    let medications
    if (future) {
      if (!data.medications) medications = "future"
      else if (
        medicationDay &&
        (medicationDay.expected > 0 ||
          medicationDay.upcoming > 0 ||
          medicationDay.upcomingTaken > 0 ||
          medicationDay.upcomingSkipped > 0 ||
          medicationDay.upcomingUnlogged > 0)
      )
        medications = "scheduled"
      else medications = "future"
    } else if (!data.medications) medications = "unavailable"
    else if (medicationDay && medicationDay.expected > 0) {
      const recorded = medicationDay.taken > 0 || medicationDay.skipped > 0
      medications = medicationDay.unlogged > 0 ? (recorded ? "partial" : "unlogged") : "recorded"
    } else if (
      medicationDay &&
      (medicationDay.upcoming > 0 ||
        medicationDay.upcomingTaken > 0 ||
        medicationDay.upcomingSkipped > 0 ||
        medicationDay.upcomingUnlogged > 0)
    )
      medications = "scheduled"
    else medications = "none"
    const labs = future ? "future" : !data.labs ? "unavailable" : labReports.length > 0 ? "recorded" : "none"
    const weightRefs = []
    if (weightDay) {
      weightDay.refs.slice(0, WEEKLY_SOURCE_LIMIT).forEach((id, index) =>
        weightRefs.push(sourceRef("weight", id, null, `/weight/daily/${weightDayIndex}/refs/${index}`)),
      )
    }
    const nutritionRefs = []
    const workoutsRefs = []
    const medicationsRefs = []
    const labsRefs = []
    if (data.nutrition) {
      data.nutrition.refs.forEach((ref, index) => {
        if (ref.date !== date || nutritionRefs.length >= WEEKLY_SOURCE_LIMIT) return
        nutritionRefs.push(sourceRef("nutrition", ref.id, ref.revision, `/nutrition/refs/${index}`))
      })
    }
    if (data.workouts) {
      data.workouts.refs.forEach((ref, index) => {
        if (ref.day !== date || workoutsRefs.length >= WEEKLY_SOURCE_LIMIT) return
        workoutsRefs.push(sourceRef("workouts", ref.id, ref.revision, `/workouts/refs/${index}`))
      })
    }
    if (data.medications && hasMedActivity(medicationDay)) {
      data.medications.regimens.slice(0, WEEKLY_SOURCE_LIMIT).forEach((regimen, index) =>
        medicationsRefs.push(sourceRef("medications", regimen.id, regimen.revision, `/medications/regimens/${index}`)),
      )
    }
    if (data.labs) {
      data.labs.reports.forEach((report, index) => {
        if (report.date !== date || labsRefs.length >= WEEKLY_SOURCE_LIMIT) return
        labsRefs.push(sourceRef("labs", report.reportId, report.revision, `/labs/reports/${index}`))
      })
    }
    days.push({
      date,
      weight,
      nutrition,
      workouts,
      medications,
      labs,
      weightRefs,
      nutritionRefs,
      workoutsRefs,
      medicationsRefs,
      labsRefs,
    })
  }
  return days
}
function weeklyDomainsFor(period, data, errors) {
  const domains = ["weight", "nutrition", "workouts", "medications", "labs"]
  const prefixes = ["weight.", "meal.", "workout.", "medication.", "lab."]
  const present = [data.weight, data.nutrition, data.workouts, data.medications, data.labs]
  const empty = [
    data.weight && data.weight.count === 0,
    data.nutrition && data.nutrition.meals === 0,
    data.workouts && data.workouts.sessions === 0,
    data.medications &&
      data.medications.expected === 0 &&
      data.medications.upcoming === 0 &&
      data.medications.taken === 0 &&
      data.medications.skipped === 0 &&
      data.medications.unlogged === 0 &&
      data.medications.upcomingTaken === 0 &&
      data.medications.upcomingSkipped === 0 &&
      data.medications.upcomingUnlogged === 0,
    data.labs && data.labs.count === 0,
  ]
  const future = period.status === "future"
  return domains.map((domain, index) => {
    if (future) return { domain, status: "future" }
    if (present[index]) return { domain, status: empty[index] ? "empty" : "available" }
    const error = errors.find((item) => item.startsWith(prefixes[index]))
    if (error) {
      const code = error.slice(error.lastIndexOf(".") + 1)
      return { domain, status: code === "TooLarge" ? "incomplete" : "unavailable", reason: code }
    }
    return { domain, status: "unavailable", reason: "unavailable" }
  })
}
function weeklyEmptyData() {
  return { weight: null, nutrition: null, workouts: null, medications: null, labs: null, errors: [] }
}

function weeklyFullLabReport(weekStart, t, shift) {
  if (typeof shift === "function") {
    const weekEnd = weeklyAddDays(weekStart, 6)
    const main = sampleLabFixture(weekStart, shift, t)
    const hasMain = main.reports.some((report) => {
      const day = String(report.collectedAt || "").slice(0, 10)
      return day >= weekStart && day <= weekEnd && day <= shift(0, true)
    })
    if (hasMain) return null
  }
  const thursday = weeklyAddDays(weekStart, 3)
  const reportId = `weekly-lab-${weekStart}`
  const values = weeklyLabSyntheticValues(weekStart)
  const observations = weeklyLabMarkerKeys
    .map((key) => {
      const marker = weeklyLabMarkerFor(key)
      return marker ? weeklyLabFullObservation(marker, values[key], reportId, t) : null
    })
    .filter(Boolean)
  return {
    laboratory: t("Sample laboratory"),
    reportId,
    collectedAt: `${thursday}T09:00:00+01:00`,
    documentRef: `sample-report-${weekStart}`,
    count: observations.length,
    observations,
  }
}

export function sampleWeekly(dayOrOptions, shift, t, options = {}) {
  let input = dayOrOptions
  let opts = typeof options === "string" ? { comparison: options } : options && typeof options === "object" ? options : {}
  if (input && typeof input === "object") {
    opts = { ...input, ...opts }
    input = input.week || input.date || ""
  }
  if (typeof opts === "string") opts = { comparison: opts }
  const today = shift(0, true)
  const previousPreviewToday = weeklyPreviewToday
  weeklyPreviewToday = today
  const zone = typeof opts.timeZone === "string" && opts.timeZone ? opts.timeZone : "UTC"
  const requested = typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input) ? input : today
  const weekStart = weeklyMonday(requested)
  const comparison = ["previous_week", "previous_four_weeks", "selected_week"].includes(opts.comparison)
    ? opts.comparison
    : "previous_week"
  const comparisonDate =
    typeof opts.comparisonDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(opts.comparisonDate)
      ? opts.comparisonDate
      : ""
  const period = weeklySelectedPeriod(requested, today, zone)
  const currentData = period.status === "future" ? weeklyEmptyData() : weeklySampleData(period, t, shift)
  const comparisonPeriods = []
  if (period.status !== "future") {
    if (comparison === "previous_week" || comparison === "previous_four_weeks") {
      const count = comparison === "previous_four_weeks" ? 4 : 1
      for (let week = 1; week <= count; week++) {
        const start = weeklyAddDays(weekStart, -7 * week)
        if (!weeklyInRange(start)) continue
        comparisonPeriods.push(weeklyComparisonPeriod(period, start, today, zone, true))
      }
    } else if (comparison === "selected_week") {
      const target = comparisonDate ? weeklyMonday(comparisonDate) : weeklyAddDays(weekStart, -7)
      if (weeklyInRange(target)) {
        comparisonPeriods.push(weeklyComparisonPeriod(period, target, today, zone, false))
      }
    }
  }
  const baselines =
    period.status === "future" ? [] : comparisonPeriods.map((comparisonPeriod) => weeklySampleData(comparisonPeriod, t, shift))
  const preview = weeklyFixtureFor(period, comparison, currentData, baselines)
  const metrics = preview.metrics
  const highlights = preview.highlights
  const trend = []
  for (let week = 7; week >= 1; week--) {
    const start = weeklyAddDays(weekStart, -7 * week)
    if (!weeklyInRange(start)) {
      trend.push({
        weekStart: start,
        averageKg: null,
        days: 0,
        count: 0,
        partial: false,
        averageKcal: null,
        averageProtein: null,
        sessions: 0,
        nutritionDays: 0,
        workoutDays: 0,
      })
      continue
    }
    const window = weeklyPeriodFromWindow(start, undefined, today, zone)
    const weight = weeklyWeightFor(window)
    const nutrition = weeklyNutritionFor(window, t)
    const workouts = weeklyWorkoutsFor(window)
    trend.push({
      weekStart: start,
      averageKg: weight.averageKg,
      days: weight.days,
      count: weight.count,
      partial: false,
      averageKcal: nutrition.averageKcal,
      averageProtein: nutrition.averageProtein,
      sessions: workouts.sessions,
      nutritionDays: nutrition.days,
      workoutDays: workouts.days,
    })
  }
  trend.push({
    weekStart: period.weekStart,
    averageKg: currentData.weight ? currentData.weight.averageKg : null,
    days: currentData.weight ? currentData.weight.days : 0,
    count: currentData.weight ? currentData.weight.count : 0,
    partial: period.status === "in_progress",
    averageKcal: currentData.nutrition ? currentData.nutrition.averageKcal : null,
    averageProtein: currentData.nutrition ? currentData.nutrition.averageProtein : null,
    sessions: currentData.workouts ? currentData.workouts.sessions : 0,
    nutritionDays: currentData.nutrition ? currentData.nutrition.days : 0,
    workoutDays: currentData.workouts ? currentData.workouts.days : 0,
  })
  const report = {
    period,
    comparison,
    comparisonPeriods,
    weight: currentData.weight,
    nutrition: currentData.nutrition,
    workouts: currentData.workouts,
    medications: currentData.medications,
    labs: currentData.labs,
    calendar: weeklyCalendarFor(period, currentData),
    domains: weeklyDomainsFor(period, currentData, currentData.errors || []),
    errors: [],
    metrics,
    highlights,
    trend,
  }
  weeklyPreviewToday = previousPreviewToday
  return report
}

export const sampleWeek = sampleWeekly
export const weeklySample = sampleWeekly

export function sample(day, shift, t, options = {}) {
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
  const lab = sampleLabFixture(day, shift, t)
  const weeklyOptions = options && typeof options === "object" ? { ...options } : {}
  const weeklyDate = weeklyOptions.week || weeklyOptions.date || day
  const weekly = sampleWeekly(weeklyDate, shift, t, weeklyOptions)
  const anchor = weeklyMonday(
    typeof weeklyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(weeklyDate) ? weeklyDate : shift(0, true),
  )
  const reportWeeks = new Set()
  for (let back = 0; back <= 8; back++) reportWeeks.add(weeklyAddDays(anchor, -7 * back))
  if (weekly.period?.weekStart) reportWeeks.add(weekly.period.weekStart)
  const seenReports = new Set(lab.reports.map((report) => report.reportId))
  const todayDate = shift(0, true)
  const weeklyReports = [...reportWeeks]
    .sort()
    .filter((week) => weeklyAddDays(week, 3) <= todayDate)
    .map((week) => weeklyFullLabReport(week, t, shift))
    .filter((report) => report && !seenReports.has(report.reportId))
  return {
    weights,
    diary,
    total: { nutrition, estimated: true },
    reports: [...lab.reports, ...weeklyReports],
    biomarkers: lab.biomarkers,
    biomarkerTrends: lab.biomarkerTrends,
    favoriteBiomarkers: lab.favoriteBiomarkers,
    workoutDiary: sampleWorkoutDiary(day, t),
    ...sampleMedicationFixtures(day, t),
    weekly,
  }
}
