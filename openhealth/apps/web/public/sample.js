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
export function sample(day, shift) {
  const offset = Math.round((Date.parse(day) - Date.parse(shift(0, true))) / 86400000)
  const weights = Array.from({ length: Math.max(0, 90 + offset) }, (_, i) => ({
    loggedAtMs: +new Date(shift(-i) + "T08:00"),
    kg: values[29 - ((i - offset) % 30)] + Math.floor((i - offset) / 30) * 1.5,
  }))
  const diary = meals
    .slice(0, 4 - (Math.abs(offset) % 3))
    .map(([type, time, name, kcal, protein, carbs, fat]) => {
      const total = { nutrition: { kcal, protein, carbs, fat }, estimated: true }
      return { meal: { type, eatenAt: `${day}T${time}:00` }, lines: [{ name, total }], total }
    })
    .reverse()
  const nutrition = Object.fromEntries(
    ["kcal", "protein", "carbs", "fat"].map((k) => [k, diary.reduce((s, x) => s + x.total.nutrition[k], 0)]),
  )
  const reports = groups.map(([laboratory, ...rows], i) => ({
    laboratory,
    reportId: String(i),
    collectedAt: shift(-[2, 14, 39][i], true) + "T09:30:00",
    count: rows.length,
    observations: rows.map(([label, value, unit, sourceText, interpretation]) => ({
      source: { label, value, unit },
      referenceRanges: [{ sourceText }],
      interpretation,
    })),
  }))
  return { weights, diary, total: { nutrition, estimated: true }, reports }
}
