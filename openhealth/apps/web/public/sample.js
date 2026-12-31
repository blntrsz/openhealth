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
  const lab = sampleLabFixture(day, shift, t)
  return {
    weights,
    diary,
    total: { nutrition, estimated: true },
    reports: lab.reports,
    biomarkers: lab.biomarkers,
    biomarkerTrends: lab.biomarkerTrends,
    favoriteBiomarkers: lab.favoriteBiomarkers,
    workoutDiary: sampleWorkoutDiary(day, t),
    ...sampleMedicationFixtures(day, t),
  }
}
