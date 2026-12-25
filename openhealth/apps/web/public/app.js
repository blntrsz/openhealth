const $ = (s) => document.querySelector(s)
const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  weight: "M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3 M7 8q5-4 10 0l-2 4H9z M12 11l1-2",
  meals: "M3 3v6q0 3 3 3t3-3V3 M6 3v18 M19 21V3q-5 4-5 11h5",
  labs: "M9 3h6 M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3 M8 14h8",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4 M17 3v4 M3 10h18",
  refresh: "M20 10a8 8 0 1 0-2 8 M20 4v6h-6",
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21q0-6 8-6t8 6",
  next: "m9 6 6 6-6 6",
  prev: "m15 6-6 6 6 6",
  close: "M6 6l12 12M6 18 18 6",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  down: "M4 6l7 7 3-3 6 7 M14 17h6v-6",
  up: "M4 18l7-7 3 3 6-7 M14 7h6v6",
  report: "M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4",
  breakfast:
    "M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z M17 9h2a3 3 0 1 1 0 6h-2 M6 3v2 M10 3v2 M14 3v2 M3 21h16",
  lunch: "M2 12h20q-1 9-10 9T2 12 M5 12q-4-7 4-6 3-5 6 0 7 0 4 6 M9 8l2 4 M16 9l-2 3",
  dinner: "M2 18h20 M4 15a8 8 0 0 1 16 0z M12 7V4 M10 4h4",
  snack: "M12 9C-2 2 3 24 11 20h2C21 24 26 2 12 9 M12 8q-1-6 6-6-1 5-6 6",
}
const icon = (name, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
const tile = (name, color = "") => `<span class="icon ${color}">${icon(name, 20)}</span>`
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const number = (x) => Number(x).toLocaleString("en-US", { maximumFractionDigits: 2 })
const local = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const today = () => local(new Date())
const date = (s, year = true) =>
  new Date(s + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  })
const shift = (days, now = false) => {
  const d = new Date((now ? today() : day) + "T12:00")
  d.setDate(d.getDate() + days)
  return local(d)
}
const tabs = { overview: "Overview", weight: "Weight", meals: "Meals", labs: "Lab results" }
let day = today(),
  period = 30,
  tab,
  connected,
  loading = 0,
  data,
  flagsOnly = false
const dialog = $("dialog"),
  content = $("#content")
const empty = (text) => `<div class="empty">${text}</div>`
const more = (key) =>
  data[key + "Cursor"] ? `<button class="action" data-more="${key}">Load more</button>` : ""
const link = (key) => `<a class="link" href="#${key}">View all ${icon("arrow", 16)}</a>`
function open(title, html) {
  $(".dialogHead h2").textContent = title
  $("#detail").innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
async function api(view, args = {}) {
  const res = await fetch("/api/view", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-OpenHealth": "read" },
    body: JSON.stringify({ view, ...args }),
    cache: "no-store",
  })
  if (!res.ok) throw Error("Could not read records")
  return res.json()
}
const views = { diary: "meals", weights: "weight", reports: "labs" }
function page(key, cursor) {
  const view = key === "reports" && flagsOnly ? "flagged" : views[key]
  const args = key === "diary" ? { start: day, end: shift(1) } : {}
  if (cursor != null) args.cursor = String(cursor)
  return api(view, args)
}
async function load() {
  const id = ++loading
  tab = Object.hasOwn(tabs, location.hash.slice(1)) ? location.hash.slice(1) : "overview"
  if (tab !== "labs") flagsOnly = false
  dialog.close()
  $("nav").innerHTML = Object.entries(tabs)
    .map(([k, v]) => `<a href="#${k}" ${tab === k ? 'aria-current="page"' : ""}>${icon(k)}${v}</a>`)
    .join("")
  $("h1").textContent = tabs[tab]
  document.title = tabs[tab] + " · OpenHealth"
  $("#subtitle").textContent = {
    overview: "Daily nutrition, weight trends and recent lab reports.",
    weight: "Measurements over time, in kilograms.",
    meals: "Nutrition and meals for the selected day.",
    labs: "Reports by collection date and flags from your laboratory.",
  }[tab]
  $(".dates").style.display = tab === "labs" ? "none" : "flex"
  $("#picker span").textContent = (day === today() ? "Today, " : "") + date(day, day !== today())
  $("#picker input").value = day
  $("#picker input").max = today()
  $("#next").disabled = day >= today()
  content.setAttribute("aria-busy", "true")
  content.textContent = "Loading records…"
  try {
    connected = (await api("settings")).connected
    if (id !== loading) return
    $("#profile").innerHTML = `<i>${icon("profile", 20)}</i>${connected ? "My records" : "Sample data"}`
    const result = {}
    if (!connected) {
      Object.assign(result, (await import("./sample.js")).sample(day, shift))
      if (flagsOnly) result.reports = result.reports.filter((r) => r.observations.some(flagged))
    } else {
      const keys =
        tab === "overview"
          ? Object.keys(views)
          : [{ weight: "weights", meals: "diary", labs: "reports" }[tab]]
      await Promise.all(
        keys.map(async (key) => {
          const p = await page(key)
          result[key] = p.items
          result[key + "Cursor"] = p.nextCursor
          if (key === "diary") result.total = (await api("summary", { start: day, end: shift(1) })).total
          if (key === "weights") {
            const since = shift(1 - period)
            while (
              result.weightsCursor &&
              local(new Date(result.weights.at(-1).loggedAtMs)) >= since &&
              id === loading
            ) {
              const next = await page(key, result.weightsCursor)
              result.weights.push(...next.items)
              result.weightsCursor = next.nextCursor
            }
          }
        }),
      )
    }
    if (id !== loading) return
    data = result
    render()
  } catch {
    if (id === loading)
      content.innerHTML = empty(
        'Unable to load records. Check the connection and database.<button class="action" data-retry>Try again</button>',
      )
  } finally {
    if (id === loading) content.removeAttribute("aria-busy")
  }
}
const flagged = (o) => o.interpretation && o.interpretation !== "normal"
const rangeKinds = { reference: "Reference", therapeutic: "Therapeutic", interpretation: "Interpretation" }
const rangeHtml = (r) => {
  const kind = rangeKinds[r.kind] || r.kind || "Range"
  const value =
    r.sourceText ||
    [
      r.low != null
        ? (r.lowInclusive === false ? ">" : r.lowInclusive === true ? "≥" : "Low: ") + r.low
        : "",
      r.high != null
        ? (r.highInclusive === false ? "<" : r.highInclusive === true ? "≤" : "High: ") + r.high
        : "",
    ]
      .filter(Boolean)
      .join(" ")
  return `<div><b>${esc(kind)}</b>${r.label ? ` · <b>${esc(r.label)}</b>` : ""}${value ? ` · ${esc(value)}` : ""}</div>`
}
const head = (name, title, color, right) =>
  `<div class="cardhead"><h2>${tile(name, color)}${title}</h2>${right}</div>`
const segments = (choices, active, key) =>
  `<div class="segments">${Object.entries(choices)
    .map(
      ([v, label]) => `<button data-${key}="${v}" aria-pressed="${v === String(active)}">${label}</button>`,
    )
    .join("")}</div>`
function weight() {
  const rows = data.weights.filter((r) => local(new Date(r.loggedAtMs)) <= day)
  const points = rows.filter((r) => local(new Date(r.loggedAtMs)) >= shift(1 - period)).reverse()
  const last = rows[0],
    change = points.length > 1 ? +(last.kg - points[0].kg).toFixed(2) : null
  const trend =
    change === null
      ? ""
      : `<b class="trend" title="Change within the selected period">${change ? icon(change > 0 ? "up" : "down", 15) : ""}${change > 0 ? "+" : ""}${change} kg</b>`
  return `<section class="card">${head("weight", "Body weight", "", segments({ 7: "7D", 30: "30D", 90: "90D" }, period, "period"))}
    ${last ? `<div class="value"><strong>${number(last.kg)}</strong><span>kg</span>${trend}</div>` : ""}
    ${points.length ? '<div class="chart"></div>' : empty(last ? "No measurements in this range. Last entry: " + date(local(new Date(last.loggedAtMs))) : "No weight measurements yet.")}</section>`
}
function chart() {
  const el = $(".chart")
  if (!el) return
  const rows = data.weights
    .filter((r) => {
      const d = local(new Date(r.loggedAtMs))
      return d >= shift(1 - period) && d <= day
    })
    .reverse()
  el.innerHTML = `<svg aria-label="Weight in kilograms over ${period} days" role="img"></svg>`
  const rect = el.querySelector("svg").getBoundingClientRect()
  const w = rect.width || el.clientWidth,
    h = rect.height || 174,
    left = 42,
    right = w - 12,
    top = 13,
    base = h - 29
  let low = Infinity,
    high = -Infinity
  for (const r of rows) {
    low = Math.min(low, r.kg)
    high = Math.max(high, r.kg)
  }
  const step = Math.max(0.5, Math.ceil(((high - low) * 2) / 3.5) / 2)
  low = Math.floor((low - (4 * step - (high - low)) / 2) / step) * step
  if (low + 4 * step < high) low += step
  const start = Date.parse(shift(1 - period)),
    end = Date.parse(day)
  const x = (r) =>
    left + ((right - left) * (Date.parse(local(new Date(r.loggedAtMs))) - start)) / (end - start)
  const y = (r) => base - ((r.kg - low) / (4 * step)) * (base - top)
  const line = rows.map((r, i) => `${i ? "L" : "M"}${x(r)},${y(r)}`).join(" ")
  let axes = ""
  for (let i = 0; i < 5; i++) {
    const py = base - ((base - top) * i) / 4
    axes += `<text x="0" y="${py + 4}">${number(low + i * step)}</text><path d="M${left} ${py}H${right}" stroke="#dce7e1" stroke-dasharray="4 4"/>`
  }
  const ticks = w < 430 ? 3 : 5
  for (let i = 0; i <= ticks; i++) {
    const off = Math.round(((period - 1) * i) / ticks)
    axes += `<text text-anchor="${i === ticks ? "end" : i ? "middle" : "start"}" x="${left + ((right - left) * off) / (period - 1)}" y="${h - 2}">${date(shift(1 - period + off), false)}</text>`
  }
  const last = rows.at(-1)
  el.innerHTML = `<svg aria-label="Weight in kilograms over ${period} days" role="img"><defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#4ab997" stop-opacity=".28"/><stop offset="1" stop-color="#4ab997" stop-opacity=".02"/></linearGradient></defs>
    ${axes}<path d="${line} L${x(last)} ${base} L${x(rows[0])} ${base}Z" fill="url(#area)"/>
    <path d="${line}" fill="none" stroke="#15936f" stroke-width="2.7" stroke-linejoin="round"/>
    <circle cx="${x(last)}" cy="${y(last)}" r="9" fill="#d3f0e5"/>
    ${rows.map((r, i) => `<circle class="${i === rows.length - 1 ? "last" : "point"}" cx="${x(r)}" cy="${y(r)}" r="5" stroke="white" fill="#138966" stroke-width="2" tabindex="0" aria-label="${date(local(new Date(r.loggedAtMs)))} · ${number(r.kg)} kg"/>`).join("")}</svg><output hidden></output>`
  const out = el.querySelector("output")
  for (const c of el.querySelectorAll("circle[tabindex]")) {
    c.onmouseenter = c.onfocus = () => {
      out.hidden = false
      out.textContent = c.getAttribute("aria-label")
      out.style.left = Math.max(68, Math.min(w - 68, +c.getAttribute("cx"))) + "px"
      out.style.top = c.getAttribute("cy") + "px"
    }
    c.onmouseleave = c.onblur = () => (out.hidden = true)
  }
}
function nutrition() {
  const t = data.total,
    n = t?.nutrition
  const parts = [
    ["Protein", +n?.protein, 4, "#239875"],
    ["Carbs", +n?.carbs, 4, "#f2a35e"],
    ["Fat", +n?.fat, 9, "#9b85d6"],
  ]
  const sum = parts.reduce((s, [, v, k]) => s + v * k, 0)
  let offset = 0
  const ring = sum
    ? parts
        .map(([, v, k, color]) => {
          const len = ((v * k) / sum) * 100
          const path = `<circle cx="60" cy="60" r="52" stroke="${color}" pathLength="100" stroke-dasharray="${Math.max(0, len - 1)} 100" stroke-dashoffset="${-offset}"/>`
          offset += len
          return path
        })
        .join("")
    : '<circle cx="60" cy="60" r="52" stroke="#edf2ef"/>'
  return `<section class="card">${head("meals", "Daily nutrition", "gold", t?.estimated ? '<span class="badge">Estimated</span>' : "")}
    ${
      n
        ? `<div class="ringbox"><div class="ring"><svg viewBox="0 0 120 120" stroke-width="13" fill="none" role="img" aria-label="Approximate energy split by macronutrient using 4, 4 and 9 kcal per gram">${ring}</svg><div><strong>${number(n.kcal)}</strong>kcal</div></div>
    <div class="legend">${parts.map(([k, v, , c]) => `<div class="between"><span><i class="dot" style="background:${c}"></i>${k}</span><b>${number(v)} g</b></div>`).join("")}</div></div>`
        : empty("No nutrition logged for this day.")
    }</section>`
}
function meals() {
  const colors = { breakfast: "gold", lunch: "", snack: "purple", dinner: "blue" }
  const items = tab === "overview" ? data.diary.slice(0, 4) : data.diary
  return `<section class="card rows">${head("meals", "Meal diary", "gold", tab === "overview" ? link("meals") : "")}${
    items
      .map((r, i) => {
        const k = r.meal.type
        return `<button class="row" data-meal="${i}">${tile(k, colors[k])}<span class="grow"><b>${esc(k[0].toUpperCase() + k.slice(1))}</b><small>${esc(r.meal.eatenAt.slice(11, 16))} · ${esc(r.lines.map((l) => l.name).join(", "))}</small></span><b class="amount">${number(r.total.nutrition.kcal)} <span>kcal</span></b>${icon("next", 16)}</button>`
      })
      .join("") || empty("No meals on this day.")
  }${tab === "meals" ? more("diary") : ""}</section>`
}
function labs() {
  const items = tab === "overview" ? data.reports.slice(0, 4) : data.reports
  return `<section class="card rows">${head("labs", tab === "overview" ? "Recent labs" : "Reports", "purple", tab === "overview" ? link("labs") : segments({ all: "All", flags: "Flagged" }, flagsOnly ? "flags" : "all", "filter"))}
    ${items.map((r, i) => `<button class="row" data-report="${i}">${tile("report", "purple")}<span class="grow"><b>${esc(r.laboratory)}</b><small>${date(r.collectedAt.slice(0, 10))} · ${r.count} result${r.count === 1 ? "" : "s"}</small></span>${flagsOnly ? `<span class="badge flag">${r.observations.filter(flagged).length} flagged</span>` : ""}${icon("next", 16)}</button>`).join("") || empty(flagsOnly ? "No flagged results." : "No lab reports yet.")}
    ${tab === "labs" ? more("reports") : ""}</section>`
}
function render() {
  let body
  if (tab === "overview") body = weight() + nutrition() + meals() + labs()
  if (tab === "weight")
    body =
      weight() +
      `<section class="card rows">${head("calendar", "Measurement history", "", "")}${
        data.weights
          .filter((r) => local(new Date(r.loggedAtMs)) <= day)
          .map(
            (r) =>
              `<div class="row between"><span>${date(local(new Date(r.loggedAtMs)))} <small>${new Date(r.loggedAtMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></span><b>${number(r.kg)} kg</b></div>`,
          )
          .join("") || empty("No measurements by this date.")
      }${more("weights")}</section>`
  if (tab === "meals") body = nutrition() + meals()
  if (tab === "labs") body = labs()
  content.className = tab === "overview" ? "grid" : "stack"
  content.innerHTML = body
  chart()
}
function mealDetail(r) {
  const n = r.total.nutrition
  open(
    "Meal breakdown",
    `<p>${esc(r.meal.eatenAt.slice(11, 16))} · ${number(n.kcal)} kcal${r.total.estimated ? " · Estimated" : ""}</p>
  ${r.lines.map((l) => `<div class="row"><span class="grow">${esc(l.name)}${l.grams != null ? `<small>${number(l.grams)} g</small>` : ""}</span><b>${number(l.total.nutrition.kcal)} kcal</b></div>`).join("")}
  <h3>Nutrients</h3>${Object.entries(n)
    .filter(([k]) => k !== "kcal")
    .map(
      ([k, v]) =>
        `<div class="between"><span>${esc(k === "saturatedFat" ? "Saturated fat" : k[0].toUpperCase() + k.slice(1))}</span><b>${number(v)} g</b></div>`,
    )
    .join("")}`,
  )
}
async function reportDetail(r) {
  open(r.laboratory, "Loading report…")
  const id = ++reportRequest
  try {
    const report = connected ? (await api("report", { report: r.reportId })).report : r
    if (id !== reportRequest || !dialog.open) return
    const observations = report.observations
    $("#detail").innerHTML =
      `<p>${date(report.collectedAt.slice(0, 10))} · ${observations.length} results · ${observations.filter(flagged).length} flagged</p><input type="search" aria-label="Filter results" placeholder="Filter results"><div id="results"></div>`
    const draw = () => {
      const q = $("#detail input").value.trim().toLowerCase()
      $("#results").innerHTML =
        observations
          .filter((o) =>
            [o.source.label, o.biomarker, o.loinc, o.interpretation].join(" ").toLowerCase().includes(q),
          )
          .map((o) => {
            const ranges = (o.referenceRanges || []).map(rangeHtml).join("")
            return `<div class="row"><span class="grow"><b>${esc(o.source.label)}</b><small>${esc(o.source.section)}</small></span><b>${esc(o.source.value)} ${esc(o.source.unit ?? o.value?.unit)}</b>${o.interpretation ? `<span class="badge ${flagged(o) ? "flag" : ""}">${esc(o.interpretation)}</span>` : ""}${ranges ? `<div class="range">${ranges}</div>` : ""}${o.notes ? `<div class="range">${esc(o.notes)}</div>` : ""}</div>`
          })
          .join("") || empty("No matching results.")
    }
    $("#detail input").oninput = draw
    draw()
  } catch {
    if (id === reportRequest) $("#detail").textContent = "Report unavailable. Refresh to check for changes."
  }
}
let reportRequest = 0
content.onclick = async (e) => {
  const button = e.target.closest("button")
  if (!button) return
  const a = button.dataset
  if (a.period) {
    period = Number(a.period)
    return load()
  }
  if (a.filter) {
    flagsOnly = a.filter === "flags"
    return load()
  }
  if (a.meal) return mealDetail(data.diary[a.meal])
  if (a.report) return reportDetail(data.reports[a.report])
  if ("retry" in a) return load()
  if (a.more) {
    const key = a.more,
      id = loading
    button.disabled = true
    try {
      const p = await page(key, data[key + "Cursor"])
      if (id !== loading) return
      data[key].push(...p.items)
      data[key + "Cursor"] = p.nextCursor
      render()
    } catch {
      button.disabled = false
      button.textContent = "Retry loading more"
    }
  }
}
for (const k of ["prev", "next", "refresh"]) $("#" + k).innerHTML = icon(k)
$("#picker").insertAdjacentHTML("afterbegin", icon("calendar", 17))
$("#picker input").onchange = (e) => {
  if (e.target.value && e.target.validity.valid) {
    day = e.target.value
    load()
  }
}
$("#prev").onclick = () => {
  day = shift(-1)
  load()
}
$("#next").onclick = () => {
  day = shift(1)
  load()
}
$("#refresh").onclick = load
$("#profile").onclick = () => {
  reportRequest++
  open(
    "Data source",
    connected
      ? "<p>Showing the profile selected on the OpenHealth server. This dashboard is read-only.</p><p>Use Refresh after logging new data.</p>"
      : "<p>Sample data is active. These examples are fictional.</p><p>To view your records, restart the Blood app with <code>OPENHEALTH_DB</code> set to your database path and <code>OPENHEALTH_PERSON</code> set to your MCP person ID.</p>",
  )
}
$(".dialogHead button").innerHTML = icon("close")
$(".dialogHead button").onclick = () => dialog.close()
dialog.onclose = () => {
  if (!dialog.open) reportRequest++
}
window.onhashchange = () => {
  window.scrollTo(0, 0)
  load()
}
window.onresize = chart
load()
