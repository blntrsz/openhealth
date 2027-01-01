import { labels } from "./labels.js"
const $ = (s) => document.querySelector(s)
const paths = {
  overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  weight: "M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3 M7 8q5-4 10 0l-2 4H9z M12 11l1-2",
  meals: "M3 3v6q0 3 3 3t3-3V3 M6 3v18 M19 21V3q-5 4-5 11h5",
  labs: "M9 3h6 M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3 M8 14h8",
  medications: "M10.5 3.5a4.95 4.95 0 0 1 7 7l-7 7a4.95 4.95 0 0 1-7-7z M7.5 7.5l9 9",
  workouts: "M6 7v10 M3 9v6 M18 7v10 M21 9v6 M6 12h12",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2",
  target:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2",
  streak: "M12 3c2 3 5 4 5 8a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-5 1-7",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M7 3v4 M17 3v4 M3 10h18",
  refresh: "M20 10a8 8 0 1 0-2 8 M20 4v6h-6",
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21q0-6 8-6t8 6",
  next: "m9 6 6 6-6 6",
  prev: "m15 6-6 6 6 6",
  close: "M6 6l12 12M6 18 18 6",
  mail: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2 M3 7l9 6 9-6",
  lock: "M7 10h10q2 0 2 2v7q0 2-2 2H7q-2 0-2-2v-7q0-2 2-2 M8 10V7a4 4 0 0 1 8 0v3",
  shield: "M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z M9 12l2 2 4-4",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  down: "M4 6l7 7 3-3 6 7 M14 17h6v-6",
  up: "M4 18l7-7 3 3 6-7 M14 7h6v6",
  report: "M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4",
  trends: "M4 19V5 M4 19h16 M7 15l4-5 3 3 5-7",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.9z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13 M15.5 15.5L20 20",
  weekly: "M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M8 14h3 M13 14h3 M8 17h2 M13 17h3",
  breakfast:
    "M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z M17 9h2a3 3 0 1 1 0 6h-2 M6 3v2 M10 3v2 M14 3v2 M3 21h16",
  lunch: "M2 12h20q-1 9-10 9T2 12 M5 12q-4-7 4-6 3-5 6 0 7 0 4 6 M9 8l2 4 M16 9l-2 3",
  dinner: "M2 18h20 M4 15a8 8 0 0 1 16 0z M12 7V4 M10 4h4",
  snack: "M12 9C-2 2 3 24 11 20h2C21 24 26 2 12 9 M12 8q-1-6 6-6-1 5-6 6",
}
const icon = (name, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
const tile = (name, color = "") => `<span class="icon ${color}">${icon(name, 20)}</span>`
// Trusted Tier-0 shell: server/API data inserted into innerHTML goes through esc();
// translation strings are authored markup and must remain trusted.
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const number = (x) => Number(x).toLocaleString(locale, { maximumFractionDigits: 2 })
const local = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const today = () => local(new Date())
const date = (s, year = true) =>
  new Date(s + "T12:00").toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  })
const shift = (days, now = false) => {
  const d = new Date((now ? today() : day) + "T12:00")
  d.setDate(d.getDate() + days)
  return local(d)
}
const pad = (n) => String(n).padStart(2, "0")
const parseDay = (s) => new Date(s + "T12:00")
const firstDayOfMonth = (s) => s.slice(0, 8) + "01"
const lastDayOfMonth = (s) => {
  const d = parseDay(s)
  return local(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}
const dateTime = (s) => {
  const d = new Date(s)
  return Number.isNaN(d.getTime())
    ? String(s)
    : d.toLocaleString(locale, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
}
const tabs = {
  overview: "Overview",
  weekly: "Weekly review",
  weight: "Weight",
  meals: "Meals",
  labs: "Lab results",
  medications: "Medications",
}
// Civil-date and time-zone helpers below are presentation/routing only; all health
// calculations and period comparisons come from core.Weekly.
const addDaysISO = (s, days) => {
  if (!s) return ""
  const d = new Date(s + "T12:00:00Z")
  if (Number.isNaN(d.getTime())) return ""
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const mondayOf = (s) => {
  if (!s) return ""
  const d = new Date(s + "T12:00:00Z")
  if (Number.isNaN(d.getTime())) return ""
  return addDaysISO(s, -((d.getUTCDay() + 6) % 7))
}
const isISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "")
const WEEK_MIN = "2007-01-01"
const WEEK_MAX = "2099-12-21"
const isValidISODate = (s) => isISODate(s) && addDaysISO(s, 0) === s
const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}
const todayInZone = (zone) => zonedDate(Date.now(), zone) || today()
const previousWeekStart = (week) => {
  const start = mondayOf(week)
  if (!start) return ""
  const previous = addDaysISO(start, -7)
  return previous >= WEEK_MIN && previous <= WEEK_MAX ? previous : ""
}
const validComparisonDate = (date, selectedWeek) => {
  if (!isValidISODate(date) || !selectedWeek) return false
  const selectedStart = mondayOf(selectedWeek)
  const comparisonStart = mondayOf(date)
  return (
    selectedStart >= WEEK_MIN &&
    selectedStart <= WEEK_MAX &&
    comparisonStart >= WEEK_MIN &&
    comparisonStart < selectedStart
  )
}
const weeklyComparisonTarget = (week, comparison, comparisonDate, zone = browserTimeZone()) => {
  const mode = ["previous_week", "previous_four_weeks", "selected_week"].includes(comparison)
    ? comparison
    : "previous_week"
  if (mode !== "selected_week") return { comparison: mode, comparisonDate: "" }
  const selectedStart = week ? mondayOf(week) : mondayOf(todayInZone(zone))
  if (validComparisonDate(comparisonDate, selectedStart)) {
    return { comparison: "selected_week", comparisonDate }
  }
  const fallback = previousWeekStart(selectedStart)
  if (fallback) return { comparison: "selected_week", comparisonDate: fallback }
  return { comparison: "previous_week", comparisonDate: "" }
}
const weeklyQueryParams = (backWeek, comparison, comparisonDate) => {
  const params = new URLSearchParams()
  if (backWeek) params.set("week", backWeek)
  const mode = comparison || "previous_week"
  if (mode !== "previous_week") params.set("comparison", mode)
  if (mode === "selected_week" && comparisonDate) params.set("comparisonDate", comparisonDate)
  return params
}
const weeklyHref = (week, comparison, comparisonDate) => {
  const path = "#weekly" + (week ? "/" + week : "")
  const params = weeklyQueryParams("", comparison, comparisonDate)
  const query = params.toString()
  return path + (query ? "?" + query : "")
}
const weeklyNavHref = (week, comparison, comparisonDate, zone = browserTimeZone()) => {
  const target = weeklyComparisonTarget(week || mondayOf(todayInZone(zone)), comparison, comparisonDate, zone)
  return weeklyHref(week, target.comparison, target.comparisonDate)
}
const normalizeWeeklyRoute = (route, zone = browserTimeZone()) => {
  if (route?.tab !== "weekly") return route
  const target = weeklyComparisonTarget(route.week || todayInZone(zone), route.comparison, route.comparisonDate, zone)
  if (route.comparison === target.comparison && (route.comparisonDate || "") === target.comparisonDate) return route
  return { ...route, comparison: target.comparison, comparisonDate: target.comparisonDate }
}
const dayHref = (tabName, dayValue, backWeek) => {
  const params = weeklyQueryParams(backWeek, currentRoute?.comparison, currentRoute?.comparisonDate)
  const query = params.toString()
  return "#" + tabName + "/" + encodeURIComponent(dayValue) + (query ? "?" + query : "")
}
const civilDate = (s, options) => {
  const d = new Date(s + "T12:00:00Z")
  if (Number.isNaN(d.getTime())) return String(s ?? "")
  return d.toLocaleDateString(locale, { ...options, timeZone: "UTC" })
}
const formatRange = (start, end) => {
  if (!start && !end) return ""
  if (!end) return date(start)
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  return sameYear ? `${date(start, false)} – ${date(end)}` : `${date(start)} – ${date(end)}`
}
const zonedParts = (ms, zone, options) => {
  const d = new Date(Number(ms))
  if (Number.isNaN(d.getTime())) return ""
  try {
    return d.toLocaleString(locale, { ...options, timeZone: zone || "UTC" })
  } catch {
    return d.toLocaleString(locale, options)
  }
}
const zonedDate = (ms, zone) => {
  const d = new Date(Number(ms))
  if (Number.isNaN(d.getTime())) return ""
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: zone || "UTC",
    }).formatToParts(d)
    const get = (type) => parts.find((p) => p.type === type)?.value || ""
    return `${get("year")}-${get("month")}-${get("day")}`
  } catch {
    return ""
  }
}
const zonedTime = (ms, zone) => {
  const d = new Date(Number(ms))
  if (Number.isNaN(d.getTime())) return ""
  try {
    return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: zone || "UTC" })
  } catch {
    return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
  }
}
const hasValue = (value) => value !== null && value !== undefined && value !== ""
let day = today(),
  period = 30,
  tab,
  connected,
  loading = 0,
  data,
  flagsOnly = false,
  weeklyCharts = new Map(),
  weeklyZoneFallback = false,
  focusWeekly = false
let currentRoute = null
const trendState = {
  query: "",
  flag: "all",
  multi: false,
  sort: "name",
  detail: new Map(),
  previewFavorites: new Map(),
  overviewScroll: 0,
  restoreOverviewScroll: false,
  error: "",
}
const reportState = { id: "", filter: "", scroll: 0, restore: false, filters: new Map() }
const dialog = $("dialog"),
  content = $("#content")
let nativeHost = false
const auth = $("#auth")
const logoutUrl = "/cdn-cgi/access/logout"
let session = "checking",
  accountEmail = "",
  authMode = "access",
  authStep = "email",
  pendingEmail = "",
  codeDraft = "",
  authError = "",
  authNotice = "",
  authBusy = "",
  accountCheck = 0
const empty = (text) => `<div class="empty">${text}</div>`
const more = (key) =>
  data[key + "Cursor"] ? `<button class="action" data-more="${key}">${esc(t("Load more"))}</button>` : ""
const link = (key) => `<a class="link" href="#${key}">${esc(t("View all"))} ${icon("arrow", 16)}</a>`
const backLink = () => `<a class="back" href="#labs">${icon("prev", 16)}${esc(t("Back to lab results"))}</a>`
function open(title, html) {
  $(".dialogHead h2").textContent = title
  $("#detail").innerHTML = html
  dialog.showModal()
  dialog.scrollTop = 0
}
const hungarian = Object.fromEntries(
  Object.keys(labels.en)
    .filter((field) => field.startsWith("web_") && Object.hasOwn(labels.hu, field))
    .map((field) => [labels.en[field], labels.hu[field]]),
)
let language, locale
function t(key, vars = {}) {
  const text = language === "hu" && Object.hasOwn(hungarian, key) ? hungarian[key] : key
  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? "")
}
function setLanguage(code) {
  language = code
  locale = code === "hu" ? "hu-HU" : "en-US"
  document.documentElement.lang = code
  for (const [selector, label] of Object.entries({
    nav: "Health sections", "#refresh": "Refresh data", "#profile": nativeHost ? "Data source" : "Account",
    "#prev": "Previous day", "#next": "Next day", "#picker input": "Select date", ".dialogHead button": "Close",
  })) $(selector).setAttribute("aria-label", t(label))
  $("#refresh").title = t("Refresh data")
}
async function requestLanguage(code) {
  const options = { cache: "no-store", credentials: "same-origin", redirect: "manual" }
  if (code) {
    options.method = "POST"
    options.headers = { "Content-Type": "application/json", "X-OpenHealth": "write" }
    options.body = JSON.stringify({ language: code })
  }
  const res = await fetch("/api/language", options)
  if (!res.ok) throw Error()
  const value = (await res.json()).language
  if (!["", "en", "hu"].includes(value) || (code && value !== code)) throw Error()
  return value
}
function languagePicker(container, onboarding) {
  const group = document.createElement("section")
  group.className = onboarding ? "authcard" : "languageSettings"
  group.innerHTML = `${onboarding
    ? `<h1><span lang="en">${labels.en.web_choose_language}</span><br><span lang="hu">${labels.hu.web_choose_language}</span></h1>
       <p class="authText"><span lang="en">${labels.en.web_language_picker_help}</span><br><span lang="hu">${labels.hu.web_language_picker_help}</span></p>`
    : `<h3>${t("Language")}</h3>`}
    <div class="languageChoices">
      <button class="action" lang="en">English</button>
      <button class="action" lang="hu">Magyar</button>
    </div><p class="authError" role="alert" hidden></p>`
  container.append(group)
  const buttons = group.querySelectorAll("button")
  const error = group.querySelector("[role=alert]")
  for (const button of buttons) {
    if (!onboarding) button.setAttribute("aria-pressed", String(button.lang === language))
    button.onclick = async () => {
      const id = accountCheck
      for (const el of buttons) el.disabled = true
      error.hidden = true
      try {
        await requestLanguage(button.lang)
      } catch {
        error.textContent = t("Could not save your language. Try again.")
        error.hidden = false
        for (const el of buttons) el.disabled = false
        return
      }
      if (id !== accountCheck) return
      sessionChanges?.postMessage("language")
      enterApp(button.lang)
    }
  }
}
function enterApp(code) {
  setLanguage(code)
  const target = authMode === "openhealth" ? authorizeTarget() : null
  if (target) location.replace(target)
  else activateDashboard()
}
async function startWorkspace() {
  const id = ++accountCheck
  showScreen("checking")
  let code
  try {
    code = await requestLanguage()
  } catch {
    if (id === accountCheck) showScreen("error")
    return
  }
  if (id !== accountCheck) return
  if (code) return enterApp(code)
  session = "language"
  auth.replaceChildren()
  languagePicker(auth, true)
}
const authExpired = (res) =>
  res.type === "opaqueredirect" || res.status === 0 || res.status === 401 || res.redirected
function authorizeTarget() {
  let raw
  try {
    raw = new URLSearchParams(location.search).get("authorize")
  } catch {
    return null
  }
  if (typeof raw !== "string" || raw.length > 8192) return null
  if (raw !== "/oauth/authorize" && !raw.startsWith("/oauth/authorize?")) return null
  if (/[\\#\x00-\x1f\x7f]/.test(raw)) return null
  let url
  try {
    url = new URL(raw, location.origin)
  } catch {
    return null
  }
  if (url.origin !== location.origin || url.pathname !== "/oauth/authorize") return null
  return url.pathname + url.search
}
async function authFetch(path, data) {
  const options = {
    method: "POST",
    headers: { "X-OpenHealth": "auth" },
    cache: "no-store",
    credentials: "same-origin",
    redirect: "manual",
  }
  if (data !== undefined) {
    options.headers["Content-Type"] = "application/json"
    options.body = JSON.stringify(data)
  }
  try {
    return await fetch(path, options)
  } catch {
    return null
  }
}
async function fetchAccount() {
  let res
  try {
    res = await fetch("/api/account", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
    })
  } catch {
    return { kind: "error" }
  }
  if (authExpired(res)) return { kind: "expired" }
  // An older loopback process may already be serving these updated assets.
  if (res.status === 404 && ["localhost", "127.0.0.1"].includes(location.hostname))
    return { kind: "local" }
  if (res.status === 403) return { kind: "ok", status: "revoked", auth: "access" }
  if (!res.ok) return { kind: "error" }
  try {
    const body = await res.json()
    if (body?.status === "local") return { kind: "local" }
    if (body?.status === "signed_out") return { kind: "signed_out" }
    if (
      body &&
      typeof body.email === "string" &&
      (body.status === "active" || body.status === "invited" || body.status === "revoked")
    )
      return {
        kind: "ok",
        status: body.status,
        email: body.email,
        auth: body.auth === "openhealth" ? "openhealth" : "access",
      }
  } catch {}
  return { kind: "error" }
}
function authLogoutControl(label = t("Sign out")) {
  if (authMode === "openhealth") {
    const busy = authBusy === "logout"
    return `<button class="authLink" type="button" data-auth="logout"${busy ? " disabled" : ""}>${busy ? t("Signing out…") : label}</button>`
  }
  return `<a class="authLink" href="${logoutUrl}">${label}</a>`
}
function authPrimaryLogout() {
  if (authMode === "openhealth") {
    const busy = authBusy === "logout"
    return `<button class="authPrimary" type="button" data-auth="logout"${busy ? ' disabled aria-busy="true"' : ""}>${busy ? t("Signing out…") : t("Sign out")}</button>`
  }
  return `<a class="authPrimary" href="${logoutUrl}">${t("Sign out")}</a>`
}
function renderAuth(focusId = "") {
  const error = authError ? `<p class="authError" role="alert">${esc(authError)}</p>` : ""
  const email = accountEmail
    ? `<div class="authEmail"><span>${t("Verified email")}</span><strong>${esc(accountEmail)}</strong></div>`
    : ""
  if (session === "checking")
    auth.innerHTML = `<section class="authcard authSkeleton skeleton" role="status" aria-label="${t("Checking your access")}" aria-live="polite">
      <div aria-hidden="true">
        <span class="sk sk-authIcon"></span>
        <span class="sk sk-kicker"></span>
        <span class="sk sk-authTitle"></span>
        <span class="sk sk-authText"></span>
        <span class="sk sk-authText sk-short"></span>
        <span class="sk sk-fieldLabel"></span>
        <span class="sk sk-input"></span>
        <span class="sk sk-authButton"></span>
      </div>
    </section>`
  else if (session === "signed_out" && authStep === "code")
    auth.innerHTML = `<section class="authcard">
      <span class="authIcon">${icon("mail", 25)}</span>
      <p class="authKicker">${t("Check your inbox")}</p>
      <h1>${t("Enter your code")}</h1>
      <p class="authText">${t("If that address can sign in, we sent a six-digit code. It expires in 10 minutes. Enter it in this browser.")}</p>
      <div class="authEmail"><span>${t("Email address")}</span><strong>${esc(pendingEmail)}</strong></div>
      ${error}
      ${authNotice ? `<p class="authNotice" role="status">${esc(authNotice)}</p>` : ""}
      <form method="post" class="authForm" data-auth-form="verify">
        <label for="auth-code">${t("Six-digit code")}</label>
        <input id="auth-code" name="code" class="authCode" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required value="${esc(codeDraft)}"${authBusy ? " disabled" : ""} />
        <button class="authPrimary" type="submit"${authBusy ? ' disabled aria-busy="true"' : ""}>${authBusy === "verify" ? t("Verifying…") : t("Verify and continue")}</button>
      </form>
      <div class="authActions">
        <button class="authLink" type="button" data-auth="resend"${authBusy ? " disabled" : ""}>${authBusy === "resend" ? t("Sending…") : t("Resend code")}</button>
        <button class="authLink" type="button" data-auth="change-email"${authBusy ? " disabled" : ""}>${t("Use a different email")}</button>
      </div>
    </section>`
  else if (session === "signed_out")
    auth.innerHTML = `<section class="authcard">
      <span class="authIcon">${icon("shield", 25)}</span>
      <p class="authKicker">${t("OpenHealth account")}</p>
      <h1>${t("Sign in")}</h1>
      <p class="authText">${t("Enter your invited email address. We'll send a six-digit verification code.")}</p>
      ${error}
      <form method="post" class="authForm" data-auth-form="email">
        <label for="auth-email">${t("Email address")}</label>
        <input id="auth-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required value="${esc(pendingEmail)}"${authBusy ? " disabled" : ""} />
        <button class="authPrimary" type="submit"${authBusy ? ' disabled aria-busy="true"' : ""}>${authBusy === "email" ? t("Sending code…") : t("Send sign-in code")}</button>
      </form>
      <p class="authFine">${t("We only send a code if this address can access OpenHealth.")}</p>
    </section>`
  else if (session === "invited")
    auth.innerHTML = `<section class="authcard">
      <span class="authIcon">${icon("shield", 25)}</span>
      <p class="authKicker">${t("Invitation only")}</p>
      <h1>${t("Create your workspace")}</h1>
      <p class="authText">${authMode === "openhealth" ? t("Your email is verified. Create your private workspace to start using OpenHealth.") : t("Your email was verified by Cloudflare Access. Create your private workspace to start using OpenHealth.")}</p>
      ${email}
      ${error}
      <button class="authPrimary" type="button" data-auth="register"${authBusy === "register" ? ' disabled aria-busy="true"' : ""}>${authBusy === "register" ? t("Creating workspace…") : t("Create workspace")}</button>
      <div class="authFoot"><span>${t("Not you?")}</span>${authLogoutControl()}</div>
    </section>`
  else if (session === "revoked")
    auth.innerHTML = `<section class="authcard">
      <span class="authIcon warn">${icon("lock", 25)}</span>
      <p class="authKicker">${t("Access revoked")}</p>
      <h1>${t("Your access was revoked")}</h1>
      <p class="authText">${authMode === "openhealth" ? t("Access for this OpenHealth account has been revoked. Contact the workspace owner if you believe this is a mistake.") : t("Access for this verified email has been revoked. Contact the workspace owner if you believe this is a mistake.")}</p>
      ${email}
      ${error}
      ${authPrimaryLogout()}
    </section>`
  else if (session === "expired")
    auth.innerHTML =
      authMode === "openhealth"
        ? `<section class="authcard">
      <span class="authIcon">${icon("lock", 25)}</span>
      <p class="authKicker">${t("Session expired")}</p>
      <h1>${t("Your session has expired")}</h1>
      <p class="authText">${t("Sign in again to continue to OpenHealth.")}</p>
      ${error}
      <button class="authPrimary" type="button" data-auth="signin-again">${t("Sign in again")}</button>
      <div class="authFoot"><span>${t("Different account?")}</span>${authLogoutControl()}</div>
    </section>`
        : `<section class="authcard">
      <span class="authIcon">${icon("lock", 25)}</span>
      <p class="authKicker">${t("Session expired")}</p>
      <h1>${t("Your session has expired")}</h1>
      <p class="authText">${t("Sign in again to continue to OpenHealth.")}</p>
      <a class="authPrimary" href="/">${t("Sign in again")}</a>
      <div class="authFoot"><span>${t("Different account?")}</span><a class="authLink" href="${logoutUrl}">${t("Sign out")}</a></div>
    </section>`
  else
    auth.innerHTML = `<section class="authcard">
      <span class="authIcon warn">${icon("refresh", 25)}</span>
      <p class="authKicker">${t("Connection problem")}</p>
      <h1>${t("Couldn't check your access")}</h1>
      <p class="authText">${t("Check your connection and try again. No records have been loaded.")}</p>
      ${error}
      <button class="authPrimary" type="button" data-auth="retry">${t("Try again")}</button>
      <div class="authFoot"><span>${t("Need to switch accounts?")}</span>${authLogoutControl()}</div>
    </section>`
  if (session === "signed_out" || session === "invited") {
    const toggle = document.createElement("button")
    toggle.className = "authLink"
    toggle.lang = language === "hu" ? "en" : "hu"
    toggle.textContent = language === "hu" ? "English" : "Magyar"
    toggle.disabled = Boolean(authBusy)
    toggle.onclick = () => {
      setLanguage(toggle.lang)
      authError = authNotice = ""
      renderAuth()
    }
    auth.append(toggle)
  }
  if (focusId) {
    const input = document.getElementById(focusId)
    if (input && !input.disabled) input.focus()
  }
}
function showScreen(kind, error = "", focusId = "") {
  session = kind
  authError = error
  authBusy = ""
  authNotice = ""
  authStep = "email"
  codeDraft = ""
  if (kind === "signed_out") authMode = "openhealth"
  loading++
  clearQueries()
  if (dialog.open) dialog.close()
  $(".dialogHead h2").textContent = ""
  $("#detail").textContent = ""
  $("#profile").innerHTML = ""
  data = undefined
  connected = undefined
  content.innerHTML = ""
  content.removeAttribute("aria-busy")
  document.body.classList.add("auth-mode")
  document.body.classList.remove("booting")
  auth.hidden = false
  document.title = "OpenHealth"
  renderAuth(focusId)
}
function activateDashboard() {
  session = "active"
  accountCheck++
  authBusy = ""
  authError = ""
  authNotice = ""
  pendingEmail = ""
  codeDraft = ""
  auth.hidden = true
  auth.innerHTML = ""
  document.body.classList.remove("auth-mode", "booting")
  clearQueries()
  data = undefined
  connected = undefined
  load()
}
async function checkAccount() {
  const id = ++accountCheck
  showScreen("checking")
  const result = await fetchAccount()
  if (id !== accountCheck) return result
  if (result.kind === "local") {
    authMode = "local"
    nativeHost = true
    await startWorkspace()
  } else if (result.kind === "signed_out") {
    authMode = "openhealth"
    nativeHost = false
    accountEmail = ""
    showScreen("signed_out", "", "auth-email")
  } else if (result.kind === "ok") {
    nativeHost = false
    authMode = result.auth === "openhealth" ? "openhealth" : "access"
    if (typeof result.email === "string") accountEmail = result.email
    if (result.status === "active") {
      await startWorkspace()
    } else showScreen(result.status)
  } else if (result.kind === "expired") showScreen("expired")
  else showScreen("error")
  return result
}
async function register() {
  if (authBusy) return
  authBusy = "register"
  authError = ""
  renderAuth()
  let res
  try {
    res = await fetch("/api/register", {
      method: "POST",
      headers: { "X-OpenHealth": "register" },
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
    })
  } catch {
    showScreen("invited", t("Couldn't create your workspace. Check your connection and try again."))
    return
  }
  if (authExpired(res)) {
    showScreen("expired")
    return
  }
  if (res.status === 403) {
    showScreen("revoked")
    return
  }
  if (!res.ok) {
    showScreen("invited", t("Couldn't create your workspace. Please try again."))
    return
  }
  let body
  try {
    body = await res.json()
  } catch {}
  if (!body || body.status !== "active") {
    showScreen("invited", t("Couldn't create your workspace. Please try again."))
    return
  }
  if (typeof body.email === "string") accountEmail = body.email
  authBusy = ""
  await startWorkspace()
}
async function submitEmail() {
  const input = $("#auth-email")
  const email = (input ? input.value : pendingEmail).trim()
  if (!email) {
    authError = t("Enter your email address.")
    renderAuth("auth-email")
    return
  }
  pendingEmail = email
  authBusy = "email"
  authError = ""
  authNotice = ""
  renderAuth()
  const res = await authFetch("/auth/email", { email: pendingEmail })
  authBusy = ""
  if (res && res.status === 202) {
    authStep = "code"
    codeDraft = ""
    authError = ""
    authNotice = ""
    renderAuth("auth-code")
    return
  }
  authError =
    res?.status === 429
      ? t("Please wait a moment before requesting another code.")
      : t("Couldn't send a code. Check your connection and try again.")
  renderAuth("auth-email")
}
async function resendCode() {
  if (authBusy || !pendingEmail) return
  authBusy = "resend"
  authError = ""
  authNotice = ""
  renderAuth()
  const res = await authFetch("/auth/email", { email: pendingEmail })
  authBusy = ""
  if (res && res.status === 202) {
    codeDraft = ""
    authNotice = t("Please check your inbox. Wait one minute between requests.")
    renderAuth("auth-code")
    return
  }
  authError =
    res?.status === 429
      ? t("Please wait a moment before requesting another code.")
      : t("Couldn't resend the code. Check your connection and try again.")
  renderAuth("auth-code")
}
async function submitCode() {
  const input = $("#auth-code")
  const code = (input ? input.value : codeDraft).replace(/\D/g, "").slice(0, 6)
  if (code.length !== 6) {
    authError = t("Enter the six-digit code from your email.")
    renderAuth("auth-code")
    return
  }
  codeDraft = code
  authBusy = "verify"
  authError = ""
  authNotice = ""
  renderAuth()
  const res = await authFetch("/auth/verify", { email: pendingEmail, code })
  if (res && res.status === 200) {
    authBusy = ""
    codeDraft = ""
    sessionChanges?.postMessage("changed")
    await checkAccount()
    return
  }
  authBusy = ""
  codeDraft = ""
  if (res && res.status === 400) {
    let error = ""
    try {
      const body = await res.json()
      if (typeof body?.error === "string") error = body.error
    } catch {}
    authError = /expir/i.test(error)
      ? t("That code has expired. Request a new code.")
      : t("That code is incorrect or has expired. Check the code and try again.")
  } else if (res && res.status === 429) {
    authError = t("Too many attempts. Wait a moment and try again.")
  } else {
    authError = t("Couldn't verify the code. Check your connection and try again.")
  }
  renderAuth("auth-code")
}
function changeEmail() {
  if (authBusy) return
  authStep = "email"
  authError = ""
  authNotice = ""
  codeDraft = ""
  renderAuth("auth-email")
}
function signInAgain() {
  if (authBusy) return
  accountEmail = ""
  pendingEmail = ""
  authMode = "openhealth"
  showScreen("signed_out", "", "auth-email")
}
async function logout(button) {
  if (authBusy) return
  authBusy = "logout"
  authError = ""
  const inAuth = session !== "active"
  const dialogError = $("#logoutError")
  if (inAuth) renderAuth()
  else if (button) {
    button.disabled = true
    button.textContent = t("Signing out…")
  }
  if (dialogError) {
    dialogError.hidden = true
    dialogError.textContent = ""
  }
  const res = await authFetch("/auth/logout")
  if (!res || res.status !== 204) {
    authBusy = ""
    const message =
      res?.status === 429
        ? t("Please wait a moment and try again.")
        : t("Couldn't sign out. Check your connection and try again.")
    if (inAuth) {
      authError = message
      renderAuth()
    } else {
      if (button) {
        button.disabled = false
        button.textContent = t("Sign out")
      }
      if (dialogError) {
        dialogError.hidden = false
        dialogError.textContent = message
      }
    }
    return
  }
  sessionChanges?.postMessage("changed")
  authBusy = ""
  accountEmail = ""
  pendingEmail = ""
  codeDraft = ""
  authNotice = ""
  nativeHost = false
  authMode = "openhealth"
  showScreen("signed_out", "", "auth-email")
}
// The session cookie is shared across tabs. Never broadcast records or credentials.
const sessionChanges = typeof BroadcastChannel === "function" ? new BroadcastChannel("openhealth-session") : null
if (sessionChanges) sessionChanges.onmessage = (event) => {
  if (authMode === "openhealth" || event.data === "language") checkAccount()
}

// Treat cached responses as immutable; only the weight history builder needs a mutable copy.
const queryCache = new Map()
const pendingQueries = new Map()
const QUERY_FRESH_MS = 45_000
const QUERY_LIMIT = 100
let queryEpoch = 0
function clearQueries() {
  queryEpoch++
  queryCache.clear()
  pendingQueries.clear()
}
const queryKey = (view, args = {}) =>
  JSON.stringify([view, Object.keys(args).sort().map((key) => [key, args[key]])])
function freshQuery(view, args = {}) {
  const key = queryKey(view, args)
  const hit = queryCache.get(key)
  if (!hit) return null
  if (Date.now() - hit.at >= QUERY_FRESH_MS) {
    queryCache.delete(key)
    return null
  }
  queryCache.delete(key)
  queryCache.set(key, hit)
  return hit
}
function cacheQuery(view, args, value) {
  const key = queryKey(view, args)
  queryCache.delete(key)
  queryCache.set(key, { value, at: Date.now() })
  while (queryCache.size > QUERY_LIMIT) queryCache.delete(queryCache.keys().next().value)
}
async function fetchApi(view, args, epoch) {
  const res = await fetch("/api/view", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-OpenHealth": "read" },
    body: JSON.stringify({ view, ...args }),
    cache: "no-store",
    credentials: "same-origin",
    redirect: "manual",
  })
  if (epoch !== queryEpoch) throw Error(t("Stale request"))
  if (!nativeHost && authExpired(res)) {
    showScreen("expired")
    throw Error(t("Session expired"))
  }
  if (!res.ok) {
    if (!nativeHost && res.status === 403) {
      const result = await fetchAccount()
      if (epoch !== queryEpoch) throw Error(t("Stale request"))
      if (result.kind === "expired") showScreen("expired")
      else if (result.kind === "signed_out") {
        authMode = "openhealth"
        accountEmail = ""
        showScreen("signed_out", "", "auth-email")
      } else if (result.kind === "ok" && result.status !== "active") {
        authMode = result.auth === "openhealth" ? "openhealth" : "access"
        if (typeof result.email === "string") accountEmail = result.email
        showScreen(result.status)
      }
      const error = Error(t("Could not read records"))
      error.status = res.status
      throw error
    }
    const error = Error(t("Could not read records"))
    error.status = res.status
    throw error
  }
  const value = await res.json()
  if (epoch !== queryEpoch) throw Error(t("Stale request"))
  cacheQuery(view, args, value)
  return value
}
async function api(view, args = {}) {
  const hit = freshQuery(view, args)
  if (hit) return hit.value
  const key = queryKey(view, args)
  const epoch = queryEpoch
  let pending = pendingQueries.get(key)
  if (!pending) {
    pending = fetchApi(view, args, epoch).finally(() => {
      if (pendingQueries.get(key) === pending) pendingQueries.delete(key)
    })
    pendingQueries.set(key, pending)
  }
  const value = await pending
  if (epoch !== queryEpoch) throw Error(t("Stale request"))
  return value
}
const views = { diary: "meals", weights: "weight", reports: "labs", workouts: "workouts" }
function page(key, cursor) {
  const view = key === "reports" && flagsOnly ? "flagged" : views[key]
  const args =
    key === "diary" ? { start: day, end: shift(1) } : key === "workouts" ? { start: day } : {}
  if (cursor != null) args.cursor = String(cursor)
  return api(view, args)
}
const reportHref = (id, backWeek = "") => {
  const params = weeklyQueryParams(backWeek, currentRoute?.comparison, currentRoute?.comparisonDate)
  const query = params.toString()
  return `#labs/${encodeURIComponent(id)}${query ? "?" + query : ""}`
}
const trendHref = (key, from = "", backWeek = "", comparison = "", comparisonDate = "") => {
  const params = new URLSearchParams()
  if (from) params.set("from", from)
  if (backWeek) params.set("week", backWeek)
  const mode = comparison || "previous_week"
  if (mode !== "previous_week") params.set("comparison", mode)
  if (mode === "selected_week" && comparisonDate) params.set("comparisonDate", comparisonDate)
  const query = params.toString()
  return `#labs/trends/${encodeURIComponent(key)}${query ? "?" + query : ""}`
}
function readRoute() {
  const raw = location.hash.slice(1)
  const queryAt = raw.indexOf("?")
  const pathPart = queryAt >= 0 ? raw.slice(0, queryAt) : raw
  const params = new URLSearchParams(queryAt >= 0 ? raw.slice(queryAt + 1) : "")
  const backWeek = isISODate(params.get("week") || "") ? params.get("week") : ""
  const rawComparison = params.get("comparison") || ""
  const comparison = ["previous_week", "previous_four_weeks", "selected_week"].includes(rawComparison)
    ? rawComparison
    : "previous_week"
  const rawComparisonDate = params.get("comparisonDate") || ""
  const comparisonDate = comparison === "selected_week" && isValidISODate(rawComparisonDate) ? rawComparisonDate : ""
  const base = {
    tab: "overview",
    view: "",
    reportId: "",
    biomarker: "",
    from: "",
    day: "",
    workoutDay: "",
    week: "",
    backWeek,
    comparison,
    comparisonDate,
  }
  const slash = pathPart.indexOf("/")
  const head = slash >= 0 ? pathPart.slice(0, slash) : pathPart
  const tail = slash >= 0 ? pathPart.slice(slash + 1) : ""
  if (head === "labs") {
    if (tail === "trends" || tail.startsWith("trends/")) {
      let biomarker = ""
      if (tail.startsWith("trends/")) {
        try {
          biomarker = decodeURIComponent(tail.slice("trends/".length))
        } catch {
          return { ...base, tab: "labs", view: "trends", backWeek: "" }
        }
      }
      return { ...base, tab: "labs", view: biomarker ? "trend" : "trends", biomarker, from: params.get("from") || "" }
    }
    if (!tail) return { ...base, tab: "labs", view: "reports" }
    try {
      return { ...base, tab: "labs", view: "reports", reportId: decodeURIComponent(tail) }
    } catch {
      return { ...base, tab: "overview", backWeek: "" }
    }
  }
  if (head === "weekly") {
    return { ...base, tab: "weekly", week: isISODate(tail) ? tail : "", backWeek: "" }
  }
  if (["overview", "weight", "meals", "medications", "workouts"].includes(head)) {
    const routeDay = isISODate(tail) ? tail : ""
    return {
      ...base,
      tab: head === "workouts" ? "overview" : head,
      day: routeDay,
      workoutDay: head === "workouts" ? routeDay : "",
    }
  }
  if (!head) return { ...base, tab: "overview", backWeek: "" }
  return { ...base, tab: Object.hasOwn(tabs, head) ? head : "overview", backWeek: "" }
}
function weeklyArgs(route = {}, zone = browserTimeZone()) {
  const args = { timeZone: zone }
  if (route.week) args.date = route.week
  const target = weeklyComparisonTarget(route.week || "", route.comparison || "previous_week", route.comparisonDate || "", zone)
  args.comparison = target.comparison
  if (target.comparison === "selected_week") args.comparisonDate = target.comparisonDate
  return args
}
async function fetchWeekly(route = {}) {
  const zone = weeklyZoneFallback ? "UTC" : browserTimeZone()
  try {
    return await api("weekly", weeklyArgs(route, zone))
  } catch (error) {
    if (zone !== "UTC" && error.status === 400) {
      try {
        const value = await api("weekly", weeklyArgs(route, "UTC"))
        weeklyZoneFallback = true
        return value
      } catch (fallbackError) {
        throw fallbackError
      }
    }
    throw error
  }
}
function captureViewState() {
  if (!currentRoute || session !== "active") return
  if (currentRoute.tab !== "labs") return
  if (currentRoute.view === "trends") {
    trendState.overviewScroll = window.scrollY
    trendState.restoreOverviewScroll = true
  } else if (currentRoute.view === "reports" && currentRoute.reportId) {
    const input = document.getElementById("reportFilter")
    if (input) reportState.filters.set(currentRoute.reportId, input.value)
    reportState.id = currentRoute.reportId
    reportState.filter = input ? input.value : reportState.filters.get(currentRoute.reportId) || ""
    reportState.scroll = window.scrollY
    reportState.restore = true
  }
}
function labTabs(active) {
  const tabLink = (view, href, iconName, label) =>
    `<a class="labTab" role="tab" data-lab-view="${view}" href="${href}"${view === active ? ' aria-current="page" aria-selected="true"' : ' aria-selected="false"'}>${icon(iconName, 16)}${esc(t(label))}</a>`
  return `<div class="labTabs" role="tablist" aria-label="${esc(t("Laboratory views"))}">${tabLink("reports", "#labs", "report", "Reports")}${tabLink("trends", "#labs/trends", "trends", "Trends")}</div>`
}
function humanizeBiomarker(key) {
  const text = String(key ?? "")
    .replace(/[_-]+/g, " ")
    .trim()
  return text ? text[0].toUpperCase() + text.slice(1) : ""
}
const nonBlankString = (v) => typeof v === "string" && v.trim() !== ""
const strictDecimalAmount = (v) =>
  typeof v === "string" &&
  v.length > 0 &&
  v.length <= 64 &&
  /^-?\d+(?:\.\d+)?$/.test(v) &&
  Number.isFinite(Number(v))
function measurementInfo(m) {
  const o = m?.observation || {}
  const src = o.source || {}
  const val = o.value || {}
  const isQuantity = val.type === "quantity"
  const valueUnit = isQuantity && nonBlankString(val.unit) ? val.unit : ""
  const rawUnit = nonBlankString(src.unit) ? src.unit : valueUnit
  const sourceText = src.value != null && String(src.value) !== "" ? String(src.value) : ""
  const comparator = val.comparator != null ? String(val.comparator) : ""
  let text = sourceText
  if (!text) {
    if (isQuantity) text = `${comparator}${val.amount ?? ""}`
    else if (val.type === "coded") text = String(val.code ?? "")
    else if (val.type === "text") text = String(val.text ?? "")
    else if (val.type === "absent") text = String(val.reason ?? "")
  }
  const displayComparator = isQuantity && comparator !== "" && comparator !== "=" ? comparator : ""
  if (displayComparator && text && !/^[<>≤≥⩽⩾]/.test(text.trim()) && !text.trim().startsWith(displayComparator)) {
    text = `${displayComparator} ${text}`
  }
  const censored = isQuantity && val.comparator != null && val.comparator !== "="
  const exact = isQuantity && !censored && strictDecimalAmount(val.amount)
  const exactNumber = exact ? Number(val.amount) : null
  return {
    text: text || "—",
    unit: rawUnit,
    valueUnit,
    exactNumber,
    exact,
    exactText: exact ? val.amount : null,
    comparator,
    censored,
    isQuantity,
    qualitative: !isQuantity,
    rawValue: val,
  }
}
const collectionDay = (s) => String(s ?? "").slice(0, 10)
function measurementSortNewest(items) {
  return (Array.isArray(items) ? items : [])
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ta = Date.parse(a.m?.collectedAt) || 0
      const tb = Date.parse(b.m?.collectedAt) || 0
      return tb - ta || a.i - b.i
    })
    .map((x) => x.m)
}
function confirmedSeriesSignature(m, expectedKey = "") {
  const o = m?.observation || {}
  const v = o.value
  if (!v || v.type !== "quantity") return null
  if (!nonBlankString(o.biomarker)) return null
  if (expectedKey && o.biomarker !== expectedKey) return null
  if (!nonBlankString(v.unit)) return null
  if (!nonBlankString(o.specimen)) return null
  if (!nonBlankString(o.method)) return null
  return JSON.stringify([o.biomarker, v.unit, o.specimen, o.method])
}
function seriesSignature(m, expectedKey = "") {
  return confirmedSeriesSignature(m, expectedKey)
}
function trendSeries(items, key = "") {
  const newest = measurementSortNewest(items)
  const anchor = newest[0] || null
  const anchorSig = anchor ? confirmedSeriesSignature(anchor, key) : null
  const primary = anchorSig ? newest.filter((m) => confirmedSeriesSignature(m, key) === anchorSig) : []
  const primarySet = new Set(primary)
  const others = newest.filter((m) => !primarySet.has(m))
  return { newest, anchor, anchorSig, anchorConfirmed: Boolean(anchorSig), primary, primarySet, others, primaryKey: anchorSig || "" }
}
function ownSeriesIssues(m, key) {
  const o = m?.observation || {}
  const v = o.value
  const issues = []
  if (!nonBlankString(o.biomarker)) {
    issues.push({ code: "missing_key", text: `${t("Key")}: —` })
  } else if (key && o.biomarker !== key) {
    issues.push({ code: "wrong_key", text: `${t("Key")}: ${o.biomarker} ≠ ${key}` })
  }
  if (!v || v.type !== "quantity") {
    issues.push({ code: "non_numeric", text: `${t("Non-numeric result")}${v && v.type ? ` (${v.type})` : ""}` })
  } else {
    if (!nonBlankString(v.unit)) issues.push({ code: "missing_unit", text: t("Missing unit") })
    if (!nonBlankString(o.specimen)) issues.push({ code: "missing_specimen", text: t("Missing specimen") })
    if (!nonBlankString(o.method)) issues.push({ code: "missing_method", text: t("Missing method") })
  }
  return issues
}
function comparabilityReason(m, series, key) {
  const primary = series.primarySet.has(m)
  if (!series.anchorConfirmed) {
    if (primary) return null
    const own = ownSeriesIssues(m, key)
    if (own.length) return { code: own.map((i) => i.code).join(" "), text: own.map((i) => i.text).join(" · ") }
    const anchorIssues = ownSeriesIssues(series.anchor, key)
    return {
      code: "anchor_unconfirmed",
      text: `${t("Latest result")}: ${anchorIssues.map((i) => i.text).join(" · ") || t("Not comparable")}`,
    }
  }
  if (!primary) {
    const own = ownSeriesIssues(m, key)
    const issues = [...own]
    if (!own.length) {
      const o = m?.observation || {}
      const a = series.anchor?.observation || {}
      const v = o.value || {}
      const av = a.value || {}
      if (v.unit !== av.unit) issues.push({ code: "unit_mismatch", text: `${t("Unit")}: ${v.unit} ≠ ${av.unit}` })
      if (o.specimen !== a.specimen) issues.push({ code: "specimen_mismatch", text: `${t("Specimen")}: ${o.specimen} ≠ ${a.specimen}` })
      if (o.method !== a.method) issues.push({ code: "method_mismatch", text: `${t("Method")}: ${o.method} ≠ ${a.method}` })
      if (!issues.length) issues.push({ code: "not_comparable", text: `${t("Key")}: ${o.biomarker ?? "—"} ≠ ${a.biomarker ?? key}` })
    }
    return { code: issues.map((i) => i.code).join(" "), text: issues.map((i) => i.text).join(" · ") || t("Not combined") }
  }
  if (measurementInfo(m).censored) {
    return { code: "censored", text: t("Comparator result (not plotted as exact)") }
  }
  return null
}
function effectiveFavorite(summary) {
  if (!summary) return false
  if (!connected && trendState.previewFavorites.has(summary.biomarker)) return Boolean(trendState.previewFavorites.get(summary.biomarker))
  return Boolean(summary.favorite)
}
function normalizeSummary(summary, items) {
  const s = summary || {}
  const key = s.biomarker ?? ""
  const rawItems = Array.isArray(items) ? items : []
  const sparkline = Array.isArray(s.sparkline) ? s.sparkline : []
  const latestM =
    s.latest && typeof s.latest === "object" && s.latest.observation
      ? s.latest
      : rawItems.length
        ? measurementSortNewest(rawItems)[0]
        : null
  const latestInfo = latestM ? measurementInfo(latestM) : null
  const latestObs = latestM?.observation || {}
  const aliases = Array.isArray(s.aliases) ? s.aliases.filter((a) => typeof a === "string" && a.trim() !== "") : []
  const name = latestObs.source?.label || aliases[0] || humanizeBiomarker(key)
  const latestText = latestInfo ? latestInfo.text : ""
  const unit = latestInfo ? latestInfo.unit : ""
  const valueUnit = latestInfo ? latestInfo.valueUnit : ""
  const latestDate = latestM?.collectedAt || ""
  const latestFlag = latestObs.interpretation != null ? latestObs.interpretation : ""
  const prevM =
    s.previous && typeof s.previous === "object" && s.previous.observation ? s.previous : null
  const prevInfo = prevM ? measurementInfo(prevM) : null
  const previousText = prevInfo ? prevInfo.text : ""
  return {
    biomarker: key,
    name,
    aliases,
    favorite: effectiveFavorite(s),
    latest: latestText,
    unit,
    valueUnit,
    latestMeasurement: latestM,
    latestDate,
    latestDay: collectionDay(latestDate),
    latestFlag: latestFlag || "",
    previous: previousText,
    hasPrevious: Boolean(prevM && previousText),
    change: s.change != null && String(s.change) !== "" ? String(s.change) : "",
    percentChange:
      s.percentChange != null && String(s.percentChange) !== "" ? String(s.percentChange) : "",
    minimum: s.minimum != null && String(s.minimum) !== "" ? String(s.minimum) : "",
    maximum: s.maximum != null && String(s.maximum) !== "" ? String(s.maximum) : "",
    count: Number.isFinite(Number(s.count)) ? Number(s.count) : rawItems.length || sparkline.length || 0,
    sparkline,
    specimen: latestObs.specimen || "",
    method: latestObs.method || "",
    loinc: latestObs.loinc || "",
  }
}
const flagKeys = new Set(["normal", "high", "low", "abnormal", "critical"])
function flagLabel(flag) {
  const key = String(flag ?? "").toLowerCase()
  return flagKeys.has(key) ? t(key) : String(flag ?? "")
}
function flagBadge(flag) {
  if (!flag) return ""
  const key = String(flag).toLowerCase()
  return `<span class="badge ${key !== "normal" ? "flag" : ""}">${esc(flagLabel(flag))}</span>`
}
function formatSigned(value) {
  const text = String(value ?? "").trim()
  if (!text) return ""
  const n = Number(text)
  if (!Number.isFinite(n)) return text
  if (n > 0 && !text.startsWith("+")) return `+${text}`
  return text
}
function withUnit(text, unit) {
  if (!text) return ""
  if (!unit) return text
  return String(text).includes(unit) ? String(text) : `${text} ${unit}`
}
function changeUnit(info) {
  return (info && info.valueUnit) || (info && info.unit) || ""
}
function changeText(info) {
  if (!info.change) return ""
  return withUnit(formatSigned(info.change), changeUnit(info))
}
function percentChangeText(info) {
  const unit = changeUnit(info)
  if (unit === "%") {
    if (!info.change) return ""
    return `${formatSigned(info.change)} ${t("pp")}`
  }
  if (!info.percentChange) return ""
  return `${formatSigned(info.percentChange)}%`
}
function measurementCountText(count) {
  const n = Number(count) || 0
  return t(n === 1 ? "{count} measurement" : "{count} measurements", { count: n })
}
function rangeValues(r) {
  const low = r?.low != null && String(r.low).trim() !== "" && Number.isFinite(Number(r.low)) ? Number(r.low) : null
  const high = r?.high != null && String(r.high).trim() !== "" && Number.isFinite(Number(r.high)) ? Number(r.high) : null
  return { low, high }
}
function referenceRangeText(r) {
  if (!r) return ""
  if (r.sourceText) return String(r.sourceText)
  const parts = []
  if (r.low != null && String(r.low).trim() !== "") {
    const lowCmp = r.lowInclusive === false ? ">" : r.lowInclusive === true ? "≥" : ""
    parts.push(`${lowCmp}${r.low}`)
  }
  if (r.high != null && String(r.high).trim() !== "") {
    const highCmp = r.highInclusive === false ? "<" : r.highInclusive === true ? "≤" : ""
    parts.push(`${highCmp}${r.high}`)
  }
  if (parts.length === 2) {
    const lowCmp = r.lowInclusive === false ? ">" : r.lowInclusive === true ? "≥" : ""
    const highCmp = r.highInclusive === false ? "<" : r.highInclusive === true ? "≤" : ""
    if (!lowCmp && !highCmp) return `${r.low}–${r.high}`
    return parts.join(", ")
  }
  if (parts.length === 1) {
    if (r.low != null && r.high == null) return r.lowInclusive === false ? `> ${r.low}` : `≥ ${r.low}`
    return r.highInclusive === false ? `< ${r.high}` : `≤ ${r.high}`
  }
  return r.label ? String(r.label) : ""
}
function observationRanges(o) {
  return Array.isArray(o?.referenceRanges) ? o.referenceRanges : []
}
function compactRanges(o) {
  const ranges = observationRanges(o)
  if (!ranges.length) return "—"
  return ranges.map((r) => referenceRangeText(r) || t("Range")).filter(Boolean).join(" · ") || "—"
}
function fullRanges(o) {
  const ranges = observationRanges(o)
  if (!ranges.length) return ""
  return ranges.map(rangeHtml).join("")
}
const shiftMonthsDay = (dayStr, months) => {
  const d = parseDay(dayStr)
  if (Number.isNaN(d.getTime())) return dayStr
  const y = d.getFullYear()
  const m = d.getMonth() - months
  const target = new Date(y, m, 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  return local(new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last)))
}
const validDayString = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDay(s).getTime())
async function load() {
  if (session !== "active") return
  if (currentRoute) captureViewState()
  const id = ++loading
  let route = readRoute()
  if (route.tab === "weekly") route = normalizeWeeklyRoute(route, weeklyZoneFallback ? "UTC" : browserTimeZone())
  trendState.error = ""
  currentRoute = route
  if (route.tab === "overview" && route.workoutDay && location.hash.startsWith("#workouts/")) {
    const query = weeklyQueryParams(route.backWeek, route.comparison, route.comparisonDate).toString()
    const canonical = "#overview/" + encodeURIComponent(route.workoutDay) + (query ? "?" + query : "")
    history.replaceState(null, "", canonical)
  }
  tab = route.tab
  if (route.day) day = route.day
  const reportId = route.reportId
  const isTrendOverview = tab === "labs" && route.view === "trends"
  const isTrendDetail = tab === "labs" && route.view === "trend"
  if (tab !== "labs") flagsOnly = false
  dialog.close()
  $("nav").innerHTML = Object.entries(tabs)
    .map(([k, v]) => `<a href="#${k}" ${tab === k ? 'aria-current="page"' : ""}>${icon(k)}${esc(t(v))}</a>`)
    .join("")
  if (reportId) {
    $("h1").textContent = t("Lab results")
    document.title = t("Lab results") + " · OpenHealth"
    $("#subtitle").textContent = t("Loading report")
  } else if (isTrendOverview) {
    $("h1").textContent = t("Trends")
    document.title = t("Trends") + " · OpenHealth"
    $("#subtitle").textContent = t("Biomarkers tracked across your laboratory reports.")
  } else if (isTrendDetail) {
    $("h1").textContent = t("Trends")
    document.title = t("Trends") + " · OpenHealth"
    $("#subtitle").textContent = t("Loading trend")
  } else {
    $("h1").textContent = t(tabs[tab])
    document.title = t(tabs[tab]) + " · OpenHealth"
    $("#subtitle").textContent = {
      overview: t("Daily nutrition, weight trends and recent lab reports."),
      weekly: t("Weekly report across weight, nutrition, workouts, medications and laboratory records."),
      weight: t("Measurements over time, in kilograms."),
      meals: t("Nutrition and meals for the selected day."),
      labs: t("Reports by collection date and flags from your laboratory."),
      medications: t("Regimens, daily schedule, intake history and adherence."),
    }[tab]
  }
  $(".dates").style.display = tab === "labs" || tab === "weekly" ? "none" : "flex"
  $("#picker span").textContent = (day === today() ? t("Today") + ", " : "") + date(day, day !== today())
  $("#picker input").value = day
  $("#picker input").max = today()
  $("#next").disabled = day >= today()
  content.className = tab === "overview" ? "grid" : tab === "weekly" ? "stack weeklyPage" : "stack"
  content.setAttribute("aria-busy", "true")
  const keys =
    tab === "overview"
      ? Object.keys(views)
      : [{ weight: "weights", meals: "diary", labs: "reports" }[tab]]
  // Cached promises (including paginated history) settle before the next paint.
  const frame = requestAnimationFrame(() => {
    if (id !== loading) return
    content.innerHTML = reportId
      ? `${labTabs("reports")}${currentRoute.backWeek ? weeklyBack() : backLink()}<section class="card">${reportSkeleton()}</section>`
      : isTrendOverview
        ? `${labTabs("trends")}${trendsSkeleton()}`
        : isTrendDetail
          ? `${labTabs("trends")}${trendDetailSkeleton()}`
          : dashboardSkeleton(tab)
  })
  try {
    connected = (await api("settings")).connected
    if (id !== loading) return
    $("#profile").innerHTML = `<i>${icon("profile", 20)}</i>${connected ? esc(t("My records")) : esc(t("Sample data"))}`
    if (reportId) {
      let report = connected
        ? (await api("report", { report: reportId })).report
        : (await import("./sample.js")).sample(day, shift, t).reports.find((r) => r.reportId === reportId)
      if (!report && !connected) {
        const weeklyMatch = /^weekly-lab-(\d{4}-\d{2}-\d{2})$/.exec(reportId)
        if (weeklyMatch) {
          const sampleModule = await import("./sample.js")
          if (typeof sampleModule.sampleWeeklyLabReport === "function") {
            report = sampleModule.sampleWeeklyLabReport(weeklyMatch[1], shift, t)
          }
        }
      }
      if (id !== loading) return
      if (!report) throw Error()
      renderReport(report, reportId)
      return
    }
    if (isTrendOverview) {
      let items = []
      if (!connected) {
        const mod = await import("./sample.js")
        const sampleData = mod.sample(day, shift, t)
        const page = sampleData.biomarkers ?? sampleData.labBiomarkers
        items = Array.isArray(page?.items) ? page.items : []
        const favorites = Array.isArray(sampleData.favoriteBiomarkers) ? sampleData.favoriteBiomarkers : null
        items = items.map((s) => ({
          ...s,
          favorite: trendState.previewFavorites.has(s.biomarker)
            ? Boolean(trendState.previewFavorites.get(s.biomarker))
            : favorites
              ? favorites.includes(s.biomarker) || Boolean(s.favorite)
              : Boolean(s.favorite),
        }))
      } else {
        let cursor = null
        const seen = new Set()
        do {
          const args = cursor ? { cursor } : {}
          const p = await api("biomarkers", args)
          if (!p || !Array.isArray(p.items)) throw Error()
          items.push(...p.items)
          cursor = p.nextCursor ?? null
          if (cursor) {
            if (seen.has(cursor)) throw Error()
            seen.add(cursor)
          }
          if (id !== loading) return
        } while (cursor)
      }
      if (id !== loading) return
      data = { biomarkers: items }
      render()
      return
    }
    if (isTrendDetail) {
      let trend
      if (!connected) {
        const mod = await import("./sample.js")
        const sampleData = mod.sample(day, shift, t)
        trend = sampleData.biomarkerTrends?.[route.biomarker] ?? sampleData.labTrends?.[route.biomarker]
        if (!trend && typeof mod.sampleBiomarkerTrend === "function") {
          trend = mod.sampleBiomarkerTrend(route.biomarker, day, shift, t)
        }
        if (!trend) throw Error()
        const favorites = Array.isArray(sampleData.favoriteBiomarkers) ? sampleData.favoriteBiomarkers : null
        const favorite = trendState.previewFavorites.has(route.biomarker)
          ? Boolean(trendState.previewFavorites.get(route.biomarker))
          : favorites
            ? favorites.includes(route.biomarker) || Boolean(trend.summary?.favorite)
            : Boolean(trend.summary?.favorite)
        trend = {
          ...trend,
          summary: { ...(trend.summary || {}), biomarker: trend.summary?.biomarker ?? route.biomarker, favorite },
        }
      } else {
        let items = []
        let cursor = null
        let summary = null
        let first = true
        const seen = new Set()
        do {
          const args = { biomarker: route.biomarker }
          if (cursor) args.cursor = cursor
          const p = await api("trend", args)
          if (!p || !Array.isArray(p.items)) throw Error()
          if (first) {
            summary = p.summary
            first = false
          }
          items.push(...p.items)
          cursor = p.nextCursor ?? null
          if (cursor) {
            if (seen.has(cursor)) throw Error()
            seen.add(cursor)
          }
          if (id !== loading) return
        } while (cursor)
        if (!summary) throw Error()
        trend = { summary, items, nextCursor: null }
      }
      if (id !== loading) return
      data = { trend }
      render()
      return
    }
    const result = {}
    if (!connected) {
      const sampleModule = await import("./sample.js")
      Object.assign(result, sampleModule.sample(day, shift, t))
      if (flagsOnly) result.reports = result.reports.filter((r) => r.observations.some(flagged))
      if (tab === "weekly" || tab === "overview") {
        const sampleRoute = tab === "weekly" ? route : {}
        const zone = weeklyZoneFallback ? "UTC" : browserTimeZone()
        try {
          result.weekly = sampleModule.sampleWeekly
            ? sampleModule.sampleWeekly(sampleRoute.week || "", shift, t, {
                timeZone: zone,
                comparison: sampleRoute.comparison || "previous_week",
                comparisonDate: sampleRoute.comparisonDate || "",
              })
            : null
        } catch {
          result.weekly = null
        }
      }
    } else if (tab === "weekly") {
      try {
        result.weekly = await fetchWeekly(route)
      } catch (error) {
        result.weekly = null
        result.weeklyError = error.status === 400 ? "invalid" : "failed"
      }
    } else if (tab === "medications") {
      const monthStart = firstDayOfMonth(day)
      const monthEnd = lastDayOfMonth(day)
      const [meds, schedule, history, adherence] = await Promise.all([
        api("medications"),
        api("medicationSchedule", { start: day, end: day }),
        api("medicationHistory", { start: monthStart, end: monthEnd }),
        api("medicationAdherence", { start: shift(-29), end: day }),
      ])
      const historyItems = [...history.items]
      let historyCursor = history.nextCursor
      while (historyCursor && id === loading) {
        const next = await api("medicationHistory", {
          start: monthStart,
          end: monthEnd,
          cursor: historyCursor,
        })
        historyItems.push(...next.items)
        historyCursor = next.nextCursor
      }
      result.medications = meds
      result.medicationSchedule = schedule
      result.medicationHistory = { ...history, items: historyItems, nextCursor: null }
      result.medicationAdherence = adherence
    } else {
      await Promise.all([
        ...keys.map(async (key) => {
          if (key === "workouts") {
            try {
              const first = await page(key)
              if (!first || !Array.isArray(first.items)) throw Error()
              const items = [...first.items]
              const seen = new Set()
              let cursor = first.nextCursor
              while (cursor && id === loading) {
                if (seen.has(cursor)) throw Error()
                seen.add(cursor)
                const next = await page(key, cursor)
                if (!next || !Array.isArray(next.items)) throw Error()
                items.push(...next.items)
                cursor = next.nextCursor
              }              result.workoutDiary = { status: "ready", items }
            } catch {
              result.workoutDiary = { status: "error", items: [] }
            }
            return
          }
          if (key === "diary") {
            const [p, summary] = await Promise.all([
              page(key),
              api("summary", { start: day, end: shift(1) }),
            ])
            result.diary = p.items
            result.diaryCursor = p.nextCursor
            result.total = summary.total
          } else {
            const p = await page(key)
            result[key] = key === "weights" ? [...p.items] : p.items
            result[key + "Cursor"] = p.nextCursor
          }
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
        ...(tab === "overview"
          ? [
              api("medicationSchedule", { start: day, end: day }).then((schedule) => {
                result.medicationSchedule = schedule
              }),
              fetchWeekly({})
                .then((weekly) => {
                  result.weekly = weekly
                })
                .catch(() => {
                  result.weekly = null
                }),
            ]
          : []),
      ])
    }
    if (id !== loading) return
    data = result
    render()
  } catch {
    if (id !== loading) return
    if (reportId) {
      $("h1").textContent = t("Lab results")
      document.title = t("Lab results") + " · OpenHealth"
      $("#subtitle").textContent = t("Reports by collection date and flags from your laboratory.")
      content.innerHTML = `${labTabs("reports")}${currentRoute.backWeek ? weeklyBack() : backLink()}<section class="card">${empty(esc(t("Report unavailable. Refresh to check for changes.")))}</section>`
    } else if (isTrendDetail) {
      $("h1").textContent = t("Trends")
      document.title = t("Trends") + " · OpenHealth"
      $("#subtitle").textContent = t("Biomarkers tracked across your laboratory reports.")
      const back = route.from
        ? `<a class="back" data-back="report" href="${reportHref(route.from, route.backWeek)}">${icon("prev", 16)}${esc(t("Back to report"))}</a>`
        : `<a class="back" data-back="trends" href="#labs/trends">${icon("prev", 16)}${esc(t("Back to trends"))}</a>`
      content.innerHTML = `${labTabs("trends")}${back}<section class="card">${empty(`${esc(t("Trend unavailable. Refresh to check for changes."))}<div><button class="action" data-trend-retry>${esc(t("Try again"))}</button></div>`)}</section>`
    } else if (isTrendOverview) {
      content.innerHTML = `${labTabs("trends")}${empty(
        `${esc(t("Unable to load records. Check the connection and database."))}<button class="action" data-retry>${esc(t("Try again"))}</button>`,
      )}`
    } else
      content.innerHTML = empty(
        `${esc(t("Unable to load records. Check the connection and database."))}<button class="action" data-retry>${esc(t("Try again"))}</button>`,
      )
  } finally {
    cancelAnimationFrame(frame)
    if (id === loading) content.removeAttribute("aria-busy")
  }
}
const flagged = (o) => o.interpretation && o.interpretation !== "normal"
function flagCount(items) {
  const count = items.filter(flagged).length
  return t(count === 1 ? "{count} flagged result" : "{count} flagged", { count })
}
const rangeKinds = { reference: "Reference", therapeutic: "Therapeutic", interpretation: "Interpretation" }
const rangeHtml = (r) => {
  const kind = t(rangeKinds[r.kind] || r.kind || "Range")
  const value =
    r.sourceText ||
    [
      r.low != null
        ? (r.lowInclusive === false ? ">" : r.lowInclusive === true ? "≥" : t("Low") + ": ") + r.low
        : "",
      r.high != null
        ? (r.highInclusive === false ? "<" : r.highInclusive === true ? "≤" : t("High") + ": ") + r.high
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
function trendView(key) {
  let view = trendState.detail.get(key)
  if (!view) {
    view = { range: "all", from: "", to: "", order: "desc" }
    trendState.detail.set(key, view)
  }
  return view
}
function trendsSkeleton() {
  return `<div class="skeleton" role="status" aria-label="${esc(t("Loading trends"))}" aria-live="polite">
    <section class="card skeleton skeleton-card" aria-hidden="true">
      <div class="cardhead"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:120px"></span></span></div>
      <div class="sk sk-reportInput"></div>
      <div class="sk" style="height:38px;margin:8px 0 16px"></div>
      ${Array.from({ length: 5 }, (_, i) => `<div class="row"><span class="sk skel-rowicon"></span><span class="grow skel-rowtext"><span class="sk" style="width:${[42, 34, 48, 38, 44][i]}%"></span><span class="sk" style="width:${[64, 56, 70, 60, 66][i]}%"></span></span><span class="sk sk-amount"></span></div>`).join("")}
    </section>
  </div>`
}
function trendDetailSkeleton() {
  return `<div class="skeleton" role="status" aria-label="${esc(t("Loading trend"))}" aria-live="polite">
    <section class="card skeleton skeleton-card" aria-hidden="true">
      <div class="cardhead"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:150px"></span></span></div>
      <div class="sk sk-reportSummary"></div>
      <div class="trendSkStats">${Array.from({ length: 6 }, () => '<span class="sk"></span>').join("")}</div>
    </section>
    <section class="card skeleton skeleton-card" aria-hidden="true">
      <div class="cardhead"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:90px"></span></span></div>
      <div class="sk sk-chart"></div>
    </section>
    <section class="card skeleton skeleton-card" aria-hidden="true">
      <div class="cardhead"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:160px"></span></span></div>
      ${Array.from({ length: 5 }, (_, i) => `<div class="row between"><span class="grow skel-rowtext"><span class="sk" style="width:${[50, 44, 56, 48, 52][i]}%"></span><span class="sk" style="width:42px"></span></span><span class="sk sk-measure"></span></div>`).join("")}
    </section>
  </div>`
}
function trendModel(key) {
  const trend = data?.trend
  if (!trend) return null
  const items = Array.isArray(trend.items) ? trend.items : []
  const series = trendSeries(items, key)
  const view = trendView(key)
  const info = normalizeSummary(trend.summary, items)
  const latestDay = series.newest.length ? collectionDay(series.newest[0].collectedAt) : info.latestDay
  let bounds = { from: "", to: "" }
  let error = ""
  if (view.range === "custom") {
    if (!validDayString(view.from) || !validDayString(view.to) || view.from > view.to) {
      error = t("Enter a valid date range.")
    } else {
      bounds = { from: view.from, to: view.to }
    }
  } else if (view.range === "6m" || view.range === "1y" || view.range === "3y") {
    const months = view.range === "6m" ? 6 : view.range === "1y" ? 12 : 36
    if (latestDay) bounds = { from: shiftMonthsDay(latestDay, months), to: latestDay }
  }
  const inRange = (day) => !error && (!bounds.from || day >= bounds.from) && (!bounds.to || day <= bounds.to)
  const rangeItems = error ? [] : series.primary.filter((m) => inRange(collectionDay(m.collectedAt)))
  const exactPoints = rangeItems
    .map((m) => {
      const mi = measurementInfo(m)
      if (!mi.exact || mi.exactNumber == null || !mi.isQuantity) return null
      const day = collectionDay(m.collectedAt)
      const time = Date.parse(m.collectedAt) || Date.parse(day + "T12:00:00") || 0
      return { m, info: mi, day, time, value: mi.exactNumber }
    })
    .filter(Boolean)
    .sort((a, b) => a.time - b.time || String(a.m.collectedAt || "").localeCompare(String(b.m.collectedAt || "")))
  const hasQuantity = series.primary.length > 0 && series.primary.some((m) => measurementInfo(m).isQuantity)
  const censored = items.some((m) => measurementInfo(m).censored)
  const allQualitative = items.length > 0 && items.every((m) => measurementInfo(m).qualitative)
  return {
    trend,
    items,
    series,
    view,
    info,
    bounds,
    error,
    rangeItems,
    exactPoints,
    hasQuantity,
    censored,
    allQualitative,
    latestDay,
  }
}
function sparklineSvg(info) {
  const key = info.biomarker || ""
  const anchorSig = info.latestMeasurement ? confirmedSeriesSignature(info.latestMeasurement, key) : null
  const spark = anchorSig
    ? (Array.isArray(info.sparkline) ? info.sparkline : []).filter(
        (m) => confirmedSeriesSignature(m, key) === anchorSig,
      )
    : []
  const chronological = spark
    .map((m, i) => ({ m, i, info: measurementInfo(m) }))
    .filter((x) => x.info.exact && x.info.exactNumber != null && x.info.isQuantity)
    .sort(
      (a, b) =>
        (Date.parse(a.m.collectedAt) || 0) - (Date.parse(b.m.collectedAt) || 0) || a.i - b.i,
    )
  if (!chronological.length) return `<span class="sparkEmpty muted" aria-hidden="true">—</span>`
  const W = 86,
    H = 26,
    P = 4
  const values = chronological.map((x) => x.info.exactNumber)
  let low = Math.min(...values)
  let high = Math.max(...values)
  if (low === high) {
    const pad = Math.abs(low) * 0.12 || 1
    low -= pad
    high += pad
  }
  const times = chronological.map((x) => Date.parse(x.m.collectedAt) || 0)
  const t0 = Math.min(...times)
  const t1 = Math.max(...times)
  const x = (i) => (t1 === t0 ? W / 2 : P + ((times[i] - t0) / (t1 - t0)) * (W - P * 2))
  const y = (v) => H - P - ((v - low) / (high - low)) * (H - P * 2)
  const path = chronological
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.info.exactNumber).toFixed(1)}`)
    .join(" ")
  const lastIndex = chronological.length - 1
  return `<svg class="sparkline" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${chronological.length === 1 ? ' opacity="0"' : ""}></path><circle cx="${x(lastIndex).toFixed(1)}" cy="${y(chronological[lastIndex].info.exactNumber).toFixed(1)}" r="2.3" fill="currentColor"></circle></svg>`
}
function biomarkerRowHtml(entry) {
  const { summary, info } = entry
  const key = summary.biomarker || info.biomarker
  const fav = info.favorite
  const name = info.name || humanizeBiomarker(key)
  const aliasOthers = info.aliases.filter((a) => a !== name).slice(0, 2)
  const sub = [key, ...aliasOthers].filter(Boolean).join(" · ")
  const latestUnit = info.unit && !String(info.latest).includes(info.unit) ? ` <span class="unit">${esc(info.unit)}</span>` : ""
  const latest = info.latest
    ? `<b>${esc(info.latest)}</b>${latestUnit} ${flagBadge(info.latestFlag)}`
    : `<span class="muted">—</span>`
  const previous = info.hasPrevious
    ? esc(withUnit(info.previous, changeUnit(info)))
    : `<span class="muted" title="${esc(t("No previous comparable measurement."))}">—</span>`
  const abs = changeText(info)
  const pct = percentChangeText(info)
  const changeHtml =
    abs || pct
      ? `${abs ? `<b class="changeAbs">${esc(abs)}</b>` : ""}${pct ? `<span class="changePct">${esc(pct)}</span>` : ""}`
      : `<span class="muted">—</span>`
  const latestDayOk = info.latestDay && validDayString(info.latestDay)
  const dateHtml = latestDayOk
    ? `<time datetime="${esc(info.latestDate)}">${esc(date(info.latestDay, true))}</time>`
    : `<span class="muted">—</span>`
  const label = t(fav ? "Remove {name} from favorites" : "Add {name} to favorites", { name })
  return `<tr class="biomarker-row" data-biomarker="${esc(key)}" data-favorite="${fav}">
    <td class="col-fav"><button type="button" class="favorite-toggle" data-biomarker="${esc(key)}" aria-pressed="${fav}" aria-label="${esc(label)}" title="${esc(t(fav ? "Remove from favorites" : "Add to favorites"))}">${icon("star", 17)}</button></td>
    <td class="col-name" data-label="${esc(t("Biomarkers"))}"><a class="biomarker-link" data-biomarker="${esc(key)}" href="#labs/trends/${encodeURIComponent(key)}"><b>${esc(name)}</b><small>${esc(sub)}</small></a></td>
    <td class="col-latest" data-label="${esc(t("Latest"))}">${latest}</td>
    <td class="col-prev" data-label="${esc(t("Previous"))}">${previous}</td>
    <td class="col-change" data-label="${esc(t("Change"))}">${changeHtml}</td>
    <td class="col-date" data-label="${esc(t("Collected"))}">${dateHtml}</td>
    <td class="col-spark" data-label="${esc(t("Trends"))}">${sparklineSvg(info)}</td>
    <td class="col-count" data-label="${esc(t("Measurement history"))}">${esc(info.count)}</td>
  </tr>`
}
function trendTableHtml(entries, kind) {
  if (!entries.length) return ""
  return `<div class="tableScroll"><table class="trendTable" data-trend-table="${kind}">
    <thead><tr>
      <th class="col-fav"><span class="sr-only">${esc(t("Favorites"))}</span></th>
      <th scope="col">${esc(t("Biomarkers"))}</th>
      <th scope="col">${esc(t("Latest"))}</th>
      <th scope="col">${esc(t("Previous"))}</th>
      <th scope="col">${esc(t("Change"))}</th>
      <th scope="col">${esc(t("Collected"))}</th>
      <th scope="col">${esc(t("Trends"))}</th>
      <th scope="col" aria-label="${esc(t("Measurement history"))}"><span aria-hidden="true">#</span></th>
    </tr></thead>
    <tbody>${entries.map(biomarkerRowHtml).join("")}</tbody>
  </table></div>`
}
function trendOverviewEntries() {
  return (Array.isArray(data?.biomarkers) ? data.biomarkers : []).map((summary) => {
    const info = normalizeSummary(summary)
    info.favorite = effectiveFavorite(summary)
    return { summary, info }
  })
}
function trendChangeMagnitude(info) {
  if (!info.change) return -Infinity
  const n = Number(String(info.change).replace(",", "."))
  return Number.isFinite(n) ? Math.abs(n) : -Infinity
}
function filterSortTrendEntries(entries) {
  const q = trendState.query.trim().toLowerCase()
  const filter = trendState.flag
  const filtered = entries.filter(({ summary, info }) => {
    if (q) {
      const hay = [
        info.name,
        summary.biomarker || info.biomarker,
        ...(info.aliases || []),
        info.specimen,
        info.method,
        info.latest,
      ]
        .join(" ")
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    const flag = String(info.latestFlag || "").toLowerCase()
    if (filter === "flagged" && !(flag && flag !== "normal")) return false
    if (filter === "normal" && flag !== "normal") return false
    if (["high", "low", "abnormal", "critical"].includes(filter) && flag !== filter) return false
    if (trendState.multi && !(Number(info.count) > 1)) return false
    return true
  })
  const byName = (a, b) =>
    String(a.info.name || a.summary.biomarker).localeCompare(
      String(b.info.name || b.summary.biomarker),
      locale || undefined,
      { sensitivity: "base" },
    ) || String(a.summary.biomarker).localeCompare(String(b.summary.biomarker))
  filtered.sort((a, b) => {
    if (trendState.sort === "latest") {
      const ta = Date.parse(a.info.latestDate) || 0
      const tb = Date.parse(b.info.latestDate) || 0
      return tb - ta || byName(a, b)
    }
    if (trendState.sort === "change") {
      const ma = trendChangeMagnitude(a.info)
      const mb = trendChangeMagnitude(b.info)
      if (ma !== mb) return mb - ma
      return byName(a, b)
    }
    return byName(a, b)
  })
  return filtered
}
function refreshTrendRows() {
  const root = document.getElementById("trendsOverview")
  if (!root) return
  const entries = trendOverviewEntries()
  const favorites = filterSortTrendEntries(entries.filter((e) => e.info.favorite))
  const rest = filterSortTrendEntries(entries.filter((e) => !e.info.favorite))
  const favTotal = entries.filter((e) => e.info.favorite).length
  const favList = root.querySelector('[data-trend-list="favorites"]')
  if (favList) {
    if (!entries.length) favList.innerHTML = empty(esc(t("No biomarkers recorded yet.")))
    else if (!favTotal) favList.innerHTML = empty(esc(t("Mark frequently monitored biomarkers to see them here.")))
    else if (!favorites.length) favList.innerHTML = empty(esc(t("No matching biomarkers.")))
    else favList.innerHTML = trendTableHtml(favorites, "favorites")
  }
  const allList = root.querySelector('[data-trend-list="all"]')
  if (allList) {
    if (!entries.length) allList.innerHTML = empty(esc(t("No biomarkers recorded yet.")))
    else if (!rest.length) allList.innerHTML = empty(esc(t("No matching biomarkers.")))
    else allList.innerHTML = trendTableHtml(rest, "all")
  }
  const err = root.querySelector("[data-trend-error]")
  if (err) {
    err.textContent = trendState.error
    err.hidden = !trendState.error
  }
}
function bindTrendsOverview() {
  const root = document.getElementById("trendsOverview")
  if (!root) return
  const search = document.getElementById("trendSearch")
  if (search) {
    search.oninput = () => {
      trendState.query = search.value
      trendState.error = ""
      refreshTrendRows()
    }
  }
  const flag = document.getElementById("trendFlag")
  if (flag) {
    flag.onchange = () => {
      trendState.flag = flag.value
      trendState.error = ""
      refreshTrendRows()
    }
  }
  const multi = document.getElementById("trendMulti")
  if (multi) {
    multi.onchange = () => {
      trendState.multi = multi.checked
      trendState.error = ""
      refreshTrendRows()
    }
  }
  const sort = document.getElementById("trendSort")
  if (sort) {
    sort.onchange = () => {
      trendState.sort = sort.value
      trendState.error = ""
      refreshTrendRows()
    }
  }
  refreshTrendRows()
  if (trendState.restoreOverviewScroll) {
    const y = trendState.overviewScroll
    trendState.restoreOverviewScroll = false
    window.scrollTo(0, y)
  }
}
function trendsOverview() {
  const flagOptions = [
    ["all", t("All flags")],
    ["flagged", t("Any flag")],
    ["normal", t("Normal")],
    ["high", t("High")],
    ["low", t("Low")],
    ["abnormal", t("abnormal")],
    ["critical", t("critical")],
  ]
  const sortOptions = [
    ["name", t("Name")],
    ["latest", t("Latest measurement")],
    ["change", t("Change magnitude")],
  ]
  return `${labTabs("trends")}<div id="trendsOverview" class="trendsOverview">
    <section class="card trendToolbar" aria-label="${esc(t("Filter results"))}">
      <div class="trendFilters">
        <label class="field trendSearchField" for="trendSearch"><span>${esc(t("Search biomarkers"))}</span><span class="searchInput">${icon("search", 16)}<input id="trendSearch" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(t("Search by name, key or alias"))}" value="${esc(trendState.query)}" aria-label="${esc(t("Search biomarkers"))}"></span></label>
        <label class="field" for="trendFlag"><span>${esc(t("Filter by lab flag"))}</span><select id="trendFlag">${flagOptions.map(([value, label]) => `<option value="${value}"${value === trendState.flag ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label class="field" for="trendSort"><span>${esc(t("Sort by"))}</span><select id="trendSort">${sortOptions.map(([value, label]) => `<option value="${value}"${value === trendState.sort ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label class="checkField" for="trendMulti"><input id="trendMulti" type="checkbox"${trendState.multi ? " checked" : ""}><span>${esc(t("Multiple measurements"))}</span></label>
      </div>
    </section>
    <p class="trendError" role="alert" data-trend-error${trendState.error ? "" : " hidden"}>${esc(trendState.error)}</p>
    <section class="card" id="trendFavorites" aria-labelledby="trendFavoritesTitle">
      <div class="cardhead"><h2 id="trendFavoritesTitle">${tile("star", "gold")}${esc(t("Favorites"))}</h2></div>
      <div data-trend-list="favorites"></div>
    </section>
    <section class="card" id="trendAll" aria-labelledby="trendAllTitle">
      <div class="cardhead"><h2 id="trendAllTitle">${tile("trends", "")}${esc(t("All biomarkers"))}</h2></div>
      <div data-trend-list="all"></div>
    </section>
  </div>`
}
function trendChartTableHtml(model) {
  const chronological = model.rangeItems
    .map((m, i) => ({ m, i }))
    .sort(
      (a, b) =>
        (Date.parse(a.m.collectedAt) || 0) - (Date.parse(b.m.collectedAt) || 0) || a.i - b.i,
    )
    .map((x) => x.m)
  if (!chronological.length) return ""
  const rows = chronological
    .map((m) => {
      const mi = measurementInfo(m)
      const day = collectionDay(m.collectedAt)
      const flag = m.observation?.interpretation || ""
      const ranges = observationRanges(m.observation)
      return `<tr data-report-id="${esc(m.reportId || "")}">
        <td>${day && validDayString(day) ? `<time datetime="${esc(m.collectedAt || "")}">${esc(date(day, true))}</time>` : esc(m.collectedAt || "—")}</td>
        <td>${esc(mi.text)}</td>
        <td>${esc(mi.unit || "—")}</td>
        <td>${esc(m.laboratory || "—")}</td>
        <td>${ranges.length ? esc(ranges.map((r) => referenceRangeText(r)).filter(Boolean).join(" · ")) : "—"}</td>
        <td>${flag ? esc(flagLabel(flag)) : "—"}</td>
      </tr>`
    })
    .join("")
  return `<details class="chartDetails"><summary>${esc(t("Show chart as table"))}</summary>
    <div class="tableScroll"><table class="chart-table">
      <caption class="sr-only">${esc(t("Chart data table"))}</caption>
      <thead><tr><th scope="col">${esc(t("Collected"))}</th><th scope="col">${esc(t("Result"))}</th><th scope="col">${esc(t("Unit"))}</th><th scope="col">${esc(t("Laboratory"))}</th><th scope="col">${esc(t("Reference range"))}</th><th scope="col">${esc(t("Lab flag"))}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </details>`
}
function trendDetail() {
  const route = currentRoute || readRoute()
  const key = route.biomarker
  const model = trendModel(key)
  if (!model) {
    const back = route.from ? reportHref(route.from, route.backWeek) : "#labs/trends"
    return `${labTabs("trends")}<a class="back" data-back="${route.from ? "report" : "trends"}" href="${back}">${icon("prev", 16)}${esc(t(route.from ? "Back to report" : "Back to trends"))}</a>${empty(esc(t("Trend unavailable. Refresh to check for changes.")))} `
  }
  const { info, series, view, error, rangeItems, exactPoints, hasQuantity, censored, allQualitative, latestDay } = model
  const backHref = route.from ? reportHref(route.from, route.backWeek) : "#labs/trends"
  const backKind = route.from ? "report" : "trends"
  const backLabel = t(route.from ? "Back to report" : "Back to trends")
  const fav = info.favorite
  const favLabel = t(fav ? "Remove {name} from favorites" : "Add {name} to favorites", { name: info.name })
  const aliasOthers = info.aliases.filter((a) => a !== info.name)
  const ident = [
    `<span><b>${esc(t("Key"))}:</b> ${esc(key)}</span>`,
    info.specimen ? `<span><b>${esc(t("Specimen"))}:</b> ${esc(info.specimen)}</span>` : "",
    info.method ? `<span><b>${esc(t("Method"))}:</b> ${esc(info.method)}</span>` : "",
    info.loinc ? `<span><b>LOINC:</b> ${esc(info.loinc)}</span>` : "",
    aliasOthers.length
      ? `<span><b>${esc(t("Also known as"))}:</b> ${esc(aliasOthers.join(", "))}</span>`
      : "",
  ]
    .filter(Boolean)
    .join("")
  const latestUnit =
    info.unit && !String(info.latest).includes(info.unit)
      ? ` <span class="statUnit">${esc(info.unit)}</span>`
      : ""
  const latestValue = info.latest ? `<b class="statBig">${esc(info.latest)}</b>${latestUnit}` : "—"
  const latestDate =
    info.latestDay && validDayString(info.latestDay)
      ? `<time datetime="${esc(info.latestDate)}">${esc(date(info.latestDay, true))}</time>`
      : ""
  const latestMeta = `<span class="statMeta">${latestDate}${info.latestFlag ? ` ${flagBadge(info.latestFlag)}` : ""}</span>`
  const summaryUnit = changeUnit(info)
  const prevText = info.hasPrevious
    ? `${esc(withUnit(info.previous, summaryUnit))}`
    : `<span class="statMuted">${esc(t("No previous comparable measurement."))}</span>`
  const abs = changeText(info)
  const pct = percentChangeText(info)
  const changeVal = abs ? esc(abs) : `<span class="statMuted">${esc(info.hasPrevious ? t("Not available") : "—")}</span>`
  const pctVal = pct ? esc(pct) : `<span class="statMuted">${esc(info.hasPrevious ? t("Not available") : "—")}</span>`
  const unitSpan = summaryUnit ? ` <span class="statUnit">${esc(summaryUnit)}</span>` : ""
  const minVal = info.minimum ? `${esc(info.minimum)}${unitSpan}` : "—"
  const maxVal = info.maximum ? `${esc(info.maximum)}${unitSpan}` : "—"
  const notes = [
    `<p class="trend-note" data-note="comparability">${esc(t("Only results with the same biomarker key, unit, specimen and method are compared. Units are never converted and censored results are kept as recorded."))}</p>`,
  ]
  if (series.others.length && (series.anchorConfirmed || !allQualitative)) {
    notes.push(
      `<p class="trend-note" data-note="incompatible">${esc(t("Some results could not be compared. They are shown in the full history but not combined in the chart."))}</p>`,
    )
  }
  if (allQualitative) {
    notes.push(
      `<p class="trend-note" data-note="qualitative">${esc(t("This biomarker has non-numeric results. Its chronological history is shown instead of a chart."))}</p>`,
    )
  }
  if (censored) {
    notes.push(
      `<p class="trend-note" data-note="censored">${esc(t("Comparator result (not plotted as exact)"))}</p>`,
    )
  }
  const rangeLabels = [
    ["6m", t("6 months")],
    ["1y", t("1 year")],
    ["3y", t("3 years")],
    ["all", t("All time")],
    ["custom", t("Custom")],
  ]
  const rangeButtons = `<div class="segments rangeSegments" role="group" aria-label="${esc(t("Chart range"))}">${rangeLabels.map(([value, label]) => `<button type="button" data-range="${value}" aria-pressed="${view.range === value}">${esc(label)}</button>`).join("")}</div>`
  const customRange = `<div class="customRange"${view.range === "custom" ? "" : " hidden"}>
    <label class="field" for="customFrom"><span>${esc(t("From"))}</span><input id="customFrom" type="date" value="${esc(view.from)}"></label>
    <label class="field" for="customTo"><span>${esc(t("To"))}</span><input id="customTo" type="date" value="${esc(view.to)}"></label>
    <button type="button" class="action rangeApply" data-apply-custom>${esc(t("Apply"))}</button>
  </div>`
  let chartBody
  if (error) chartBody = `<div class="chart-empty" data-chart-empty>${esc(error)}</div>`
  else if (!series.anchorConfirmed || !hasQuantity) {
    chartBody = allQualitative
      ? `<div class="chart-empty" data-chart-empty>${esc(t("This biomarker has non-numeric results. Its chronological history is shown instead of a chart."))}</div>`
      : `<div class="chart-empty" data-chart-empty>${esc(t("Only results with the same biomarker key, unit, specimen and method are compared. Units are never converted and censored results are kept as recorded."))}</div>`
  } else if (!exactPoints.length) {
    const rangeHasCensored = rangeItems.some((m) => measurementInfo(m).censored)
    chartBody = `<div class="chart-empty" data-chart-empty>${esc(rangeHasCensored ? t("Comparator result (not plotted as exact)") : t("No measurements in this range."))}</div>`
  } else {
    chartBody = `<div class="chart-wrap" id="trendChartWrap"><svg class="trend-chart" data-trend-chart tabindex="0" role="img" aria-label="${esc(t("History chart for {name}", { name: info.name }))}" aria-describedby="trendChartHelp"></svg><div class="chart-tooltip" data-chart-tooltip hidden></div><div class="sr-only" data-chart-live aria-live="polite"></div></div><p class="sr-only" id="trendChartHelp">${esc(t("Use the left and right arrow keys to inspect measurements."))}</p>`
  }
  const chartTable = exactPoints.length && hasQuantity && !error ? trendChartTableHtml(model) : ""
  const order = view.order === "asc" ? "asc" : "desc"
  const historyItems = series.newest
    .map((m, i) => ({ m, i }))
    .sort((a, b) => {
      const ta = Date.parse(a.m.collectedAt) || 0
      const tb = Date.parse(b.m.collectedAt) || 0
      if (ta === tb) return a.i - b.i
      return order === "asc" ? ta - tb : tb - ta
    })
    .map((x) => x.m)
  const historyRows = historyItems
    .map((m) => {
      const mi = measurementInfo(m)
      const primary = series.primarySet.has(m)
      const reason = comparabilityReason(m, series, key)
      const day = collectionDay(m.collectedAt)
      const flag = m.observation?.interpretation || ""
      const ranges = fullRanges(m.observation)
      const titleAttr = !primary || reason ? ` title="${esc(reason ? reason.text : t("Some results could not be compared. They are shown in the full history but not combined in the chart."))}"` : ""
      return `<tr class="history-row${primary ? "" : " secondary"}" data-report-id="${esc(m.reportId || "")}" data-biomarker="${esc(key)}"${reason ? ` data-reason="${esc(reason.code)}"` : ""}${titleAttr}>
        <td data-label="${esc(t("Collected"))}">${day && validDayString(day) ? `<time datetime="${esc(m.collectedAt || "")}">${esc(date(day, true))}</time>` : esc(m.collectedAt || "—")}</td>
        <td data-label="${esc(t("Result"))}"><b>${esc(mi.text)}</b>${mi.unit ? ` <span class="unit">${esc(mi.unit)}</span>` : ""}${primary ? "" : ` <span class="badge">${esc(t("Not combined"))}</span>`}${reason ? `<small class="historyReason">${esc(reason.text)}</small>` : ""}</td>
        <td data-label="${esc(t("Reference range"))}">${ranges ? `<div class="rangeCell">${ranges}</div>` : `<span class="muted">—</span>`}</td>
        <td data-label="${esc(t("Lab flag"))}">${flag ? flagBadge(flag) : `<span class="muted">${esc(t("None"))}</span>`}</td>
        <td data-label="${esc(t("Laboratory"))}">${esc(m.laboratory || "—")}</td>
        <td data-label="${esc(t("Reports"))}"><a class="report-link" href="#labs/${encodeURIComponent(m.reportId || "")}">${esc(t("View report"))}${icon("next", 14)}</a></td>
      </tr>`
    })
    .join("")
  const historyTable = historyRows
    ? `<div class="tableScroll"><table class="historyTable" id="trendHistory">
        <thead><tr><th scope="col">${esc(t("Collected"))}</th><th scope="col">${esc(t("Result"))}</th><th scope="col">${esc(t("Reference range"))}</th><th scope="col">${esc(t("Lab flag"))}</th><th scope="col">${esc(t("Laboratory"))}</th><th scope="col">${esc(t("Reports"))}</th></tr></thead>
        <tbody>${historyRows}</tbody>
      </table></div>`
    : empty(esc(t("No measurements recorded.")))
  return `${labTabs("trends")}<div id="trendDetail" class="trendDetail" data-biomarker="${esc(key)}">
    <div class="trendDetailBar">
      <a class="back" data-back="${backKind}" href="${backHref}">${icon("prev", 16)}${esc(backLabel)}</a>
      <button type="button" class="favorite-toggle detailFav" data-biomarker="${esc(key)}" aria-pressed="${fav}" aria-label="${esc(favLabel)}" title="${esc(t(fav ? "Remove from favorites" : "Add to favorites"))}">${icon("star", 18)}</button>
    </div>
    <p class="trendError" role="alert" data-trend-error${trendState.error ? "" : " hidden"}>${esc(trendState.error)}</p>
    <section class="card trendSummaryCard">
      <div class="cardhead"><h2>${tile("trends", "")}${esc(info.name)}</h2></div>
      <div class="trendIdent">${ident}</div>
      <dl class="trend-stats">
        <div class="trend-stat statLatest"><dt>${esc(t("Latest result"))}</dt><dd data-stat="latest">${latestValue}<br>${latestMeta}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Previous comparable result"))}</dt><dd data-stat="previous">${prevText}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Absolute change"))}</dt><dd data-stat="change">${changeVal}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Percentage change"))}</dt><dd data-stat="percent">${pctVal}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Minimum observed"))}</dt><dd data-stat="min">${minVal}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Maximum observed"))}</dt><dd data-stat="max">${maxVal}</dd></div>
        <div class="trend-stat"><dt>${esc(t("Measurement history"))}</dt><dd data-stat="count">${esc(info.count)}</dd></div>
      </dl>
      <div class="trendNotes">${notes.join("")}</div>
    </section>
    <section class="card trendChartCard">
      <div class="cardhead"><h2>${tile("trends", "")}${esc(t("Trends"))}</h2></div>
      <div class="rangeControls">
        <span class="rangeLabel">${esc(t("Chart range"))}</span>
        ${rangeButtons}
      </div>
      ${customRange}
      <p class="trendError" role="alert" data-range-error${error ? "" : " hidden"}>${esc(error)}</p>
      ${chartBody}
      ${chartTable}
    </section>
    <section class="card trendHistoryCard">
      <div class="cardhead">
        <h2>${tile("report", "purple")}${esc(t("Measurement history"))}</h2>
        <label class="field historyOrder" for="historyOrder"><span>${esc(t("History order"))}</span><select id="historyOrder"><option value="desc"${order === "desc" ? " selected" : ""}>${esc(t("Newest first"))}</option><option value="asc"${order === "asc" ? " selected" : ""}>${esc(t("Oldest first"))}</option></select></label>
      </div>
      ${historyTable}
    </section>
  </div>`
}
function paintTrendDetailHeader(info) {
  if (!info) return
  $("h1").textContent = info.name
  document.title = info.name + " · OpenHealth"
  const parts = [`${t("Key")}: ${info.biomarker}`, measurementCountText(info.count)]
  if (info.specimen) parts.push(`${t("Specimen")}: ${info.specimen}`)
  if (info.method) parts.push(`${t("Method")}: ${info.method}`)
  $("#subtitle").textContent = parts.join(" · ")
}
function bindTrendDetail() {
  if (!currentRoute || currentRoute.view !== "trend") return
  const model = trendModel(currentRoute.biomarker)
  if (!model) return
  paintTrendDetailHeader(model.info)
  const order = document.getElementById("historyOrder")
  if (order) {
    order.onchange = () => {
      const view = trendView(currentRoute.biomarker)
      view.order = order.value === "asc" ? "asc" : "desc"
      repaintTrendDetail()
    }
  }
  drawTrendChart()
}
function repaintTrendDetail() {
  if (!currentRoute || currentRoute.view !== "trend") return
  const model = trendModel(currentRoute.biomarker)
  if (!model) return
  content.innerHTML = trendDetail()
  bindTrendDetail()
}
function niceYScale(values) {
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { low: 0, high: 1, step: 0.25, decimals: 2 }
  if (min === max) {
    const pad = Math.abs(min) * 0.12 || 1
    min -= pad
    max += pad
  } else {
    const pad = (max - min) * 0.08
    min -= pad
    max += pad
  }
  const rawStep = (max - min) / 4
  const mag = 10 ** Math.floor(Math.log10(rawStep || 1))
  const norm = rawStep / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag
  const low = Math.floor(min / step) * step
  let high = Math.ceil(max / step) * step
  if (low === high) high = low + step
  let decimals = 0
  for (let d = 0; d <= 6; d++) {
    if (Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-8) {
      decimals = d
      break
    }
  }
  return { low, high, step, decimals }
}
function drawTrendChart() {
  const wrap = document.getElementById("trendChartWrap")
  if (!wrap || !currentRoute || currentRoute.view !== "trend") return
  const model = trendModel(currentRoute.biomarker)
  if (!model || !model.exactPoints.length) return
  const svg = wrap.querySelector("[data-trend-chart]")
  const tooltip = wrap.querySelector("[data-chart-tooltip]")
  const live = wrap.querySelector("[data-chart-live]")
  if (!svg || !tooltip) return
  const points = model.exactPoints
  const width = Math.max(280, Math.round(wrap.getBoundingClientRect().width || wrap.clientWidth || 720))
  const height = width < 560 ? 242 : 300
  const left = width < 420 ? 44 : 54
  const right = width - 16
  const top = 18
  const base = height - 34
  const view = model.view
  const bounds = model.bounds
  let xMin
  let xMax
  if (view.range === "all" || (!bounds.from && !bounds.to)) {
    xMin = points[0].time
    xMax = points[points.length - 1].time
  } else {
    xMin = Date.parse((bounds.from || collectionDay(points[0].m.collectedAt)) + "T00:00:00")
    xMax = Date.parse((bounds.to || collectionDay(points[points.length - 1].m.collectedAt)) + "T23:59:59")
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax)) {
    xMin = points[0].time
    xMax = points[points.length - 1].time
  }
  if (xMin === xMax) {
    xMin -= 43200000
    xMax += 43200000
  }
  if (xMax < xMin) {
    const tmp = xMin
    xMin = xMax
    xMax = tmp
  }
  const scaleVals = []
  for (const p of points) {
    scaleVals.push(p.value)
    for (const r of observationRanges(p.m.observation)) {
      if (r.kind && r.kind !== "reference") continue
      const { low, high } = rangeValues(r)
      if (low != null) scaleVals.push(low)
      if (high != null) scaleVals.push(high)
    }
  }
  const scale = niceYScale(scaleVals)
  const x = (time) => left + ((right - left) * (time - xMin)) / (xMax - xMin)
  const y = (value) => base - ((value - scale.low) / (scale.high - scale.low)) * (base - top)
  const clampY = (v) => Math.max(top, Math.min(base, v))
  const formatTick = (value) =>
    Number(value.toFixed(scale.decimals)).toLocaleString(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: scale.decimals,
    })
  let svgParts = ""
  for (const p of points) {
    const xc = x(p.time)
    for (const r of observationRanges(p.m.observation)) {
      if (r.kind && r.kind !== "reference") continue
      const { low, high } = rangeValues(r)
      if (low == null && high == null) continue
      const yTop = clampY(y(high != null ? high : scale.high))
      const yBot = clampY(y(low != null ? low : scale.low))
      if (yBot - yTop < 1) continue
      const idx = points.indexOf(p)
      let x0 = idx === 0 ? left : (x(points[idx - 1].time) + xc) / 2
      let x1 = idx === points.length - 1 ? right : (xc + x(points[idx + 1].time)) / 2
      if (x1 - x0 < 2) {
        x0 = Math.max(left, xc - 3)
        x1 = Math.min(right, xc + 3)
      }
      svgParts += `<rect class="chart-band" x="${x0.toFixed(1)}" y="${yTop.toFixed(1)}" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${(yBot - yTop).toFixed(1)}"></rect>`
    }
  }
  const ticks = Math.round((scale.high - scale.low) / scale.step)
  for (let i = 0; i <= ticks; i++) {
    const val = scale.low + i * scale.step
    const py = clampY(y(val))
    svgParts += `<path d="M${left} ${py.toFixed(1)}H${right}" stroke="#dce7e1" stroke-dasharray="3 4" stroke-width="1"></path><text x="${left - 8}" y="${(py + 4).toFixed(1)}" text-anchor="end" class="axisLabel">${esc(formatTick(val))}</text>`
  }
  const xSpanDays = (xMax - xMin) / 86400000
  const axisDate = (ms) => {
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return ""
    if (xSpanDays <= 120) return d.toLocaleDateString(locale, { month: "short", day: "numeric" })
    if (xSpanDays <= 730) return d.toLocaleDateString(locale, { month: "short", year: "2-digit" })
    return d.toLocaleDateString(locale, { month: "short", year: "numeric" })
  }
  const xTicks = width < 430 ? 2 : 4
  for (let i = 0; i <= xTicks; i++) {
    const ratio = i / xTicks
    const tx = left + (right - left) * ratio
    const ms = xMin + (xMax - xMin) * ratio
    const anchor = i === 0 ? "start" : i === xTicks ? "end" : "middle"
    svgParts += `<text x="${tx.toFixed(1)}" y="${height - 10}" text-anchor="${anchor}" class="axisLabel">${esc(axisDate(ms))}</text>`
  }
  const line = points
    .map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(" ")
  svgParts += `<path class="chart-line" d="${line}" fill="none" stroke="#15936f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"></path>`
  svgParts += points
    .map(
      (p, i) =>
        `<circle class="chart-point" cx="${x(p.time).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="4.6" fill="#138966" stroke="#ffffff" stroke-width="2" data-point-index="${i}" data-report-id="${esc(p.m.reportId || "")}" data-laboratory="${esc(p.m.laboratory || "")}"></circle>`,
    )
    .join("")
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`)
  svg.setAttribute("width", String(width))
  svg.setAttribute("height", String(height))
  svg.innerHTML = svgParts
  const pointEls = [...svg.querySelectorAll(".chart-point")]
  let active = -1
  const hide = () => {
    active = -1
    for (const el of pointEls) {
      el.classList.remove("active")
      el.setAttribute("r", "4.6")
    }
    tooltip.hidden = true
    if (live) live.textContent = ""
  }
  const select = (index, announce) => {
    if (index < 0 || index >= points.length) return
    active = index
    for (let i = 0; i < pointEls.length; i++) {
      pointEls[i].classList.toggle("active", i === index)
      pointEls[i].setAttribute("r", i === index ? "6.4" : "4.6")
    }
    const p = points[index]
    const mi = p.info
    const m = p.m
    const flag = m.observation?.interpretation || ""
    const ranges = observationRanges(m.observation)
    const rangeText = ranges.length
      ? ranges
          .map((r) => {
            const kind = r.kind && r.kind !== "reference" ? `${t(rangeKinds[r.kind] || r.kind)}: ` : ""
            return `${kind}${referenceRangeText(r) || t("Range")}`
          })
          .join(" · ")
      : "—"
    const dayLabel = p.day && validDayString(p.day) ? date(p.day, true) : String(m.collectedAt || "")
    tooltip.innerHTML = `<div class="tooltip-value">${esc(mi.text)}${mi.unit ? ` <span>${esc(mi.unit)}</span>` : ""}</div><div class="tooltip-date">${esc(dayLabel)}</div><div class="tooltip-lab">${esc(m.laboratory || "")}</div><div class="tooltip-range">${esc(t("Reference range"))}: ${esc(rangeText)}</div>${flag ? `<div class="tooltip-flag">${flagBadge(flag)}</div>` : ""}`
    const cx = x(p.time)
    const cy = y(p.value)
    const clampLeft = Math.max(74, Math.min(width - 74, cx))
    tooltip.style.left = `${clampLeft.toFixed(1)}px`
    tooltip.style.top = `${cy.toFixed(1)}px`
    tooltip.classList.toggle("below", cy < 118)
    tooltip.hidden = false
    if (announce && live) {
      const value = mi.text
      const unit = mi.unit || ""
      const label = flag
        ? t("{value} {unit} on {date}, {laboratory}, flagged {flag}", {
            value,
            unit,
            date: dayLabel,
            laboratory: m.laboratory || "",
            flag: flagLabel(flag),
          })
        : t("{value} {unit} on {date}, {laboratory}", {
            value,
            unit,
            date: dayLabel,
            laboratory: m.laboratory || "",
          })
      live.textContent = label
    }
  }
  const localPoint = (clientX, clientY) => {
    const rect = svg.getBoundingClientRect()
    if (!rect.width || !rect.height) return { x: 0, y: 0 }
    return {
      x: ((clientX - rect.left) / rect.width) * width,
      y: ((clientY - rect.top) / rect.height) * height,
    }
  }
  const nearest = (px, py, limit) => {
    let best = -1
    let bestDist = limit
    for (let i = 0; i < points.length; i++) {
      const dx = x(points[i].time) - px
      const dy = y(points[i].value) - py
      const dist = Math.hypot(dx, dy)
      if (dist <= bestDist) {
        bestDist = dist
        best = i
      }
    }
    return best
  }
  svg.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return
    const pt = localPoint(e.clientX, e.clientY)
    const idx = nearest(pt.x, pt.y, width < 500 ? 28 : 36)
    if (idx >= 0) select(idx, false)
    else if (document.activeElement !== svg) hide()
  })
  svg.addEventListener("pointerleave", () => {
    if (document.activeElement !== svg) hide()
  })
  svg.addEventListener("click", (e) => {
    const pt = localPoint(e.clientX, e.clientY)
    const idx = nearest(pt.x, pt.y, 48)
    if (idx >= 0) select(idx, true)
  })
  svg.addEventListener("focus", () => {
    if (active < 0) select(points.length - 1, true)
  })
  svg.addEventListener("blur", hide)
  svg.addEventListener("keydown", (e) => {
    const last = points.length - 1
    let next = active
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = active < 0 ? 0 : Math.min(last, active + 1)
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = active < 0 ? last : Math.max(0, active - 1)
    else if (e.key === "Home") next = 0
    else if (e.key === "End") next = last
    else if (e.key === "Escape") {
      hide()
      return
    } else return
    e.preventDefault()
    select(next, true)
  })
}
function weight() {
  const rows = data.weights.filter((r) => local(new Date(r.loggedAtMs)) <= day)
  const points = rows.filter((r) => local(new Date(r.loggedAtMs)) >= shift(1 - period)).reverse()
  const last = rows[0],
    change = points.length > 1 ? +(last.kg - points[0].kg).toFixed(2) : null
  const trend =
    change === null
      ? ""
      : `<b class="trend" title="${esc(t("Change within the selected period"))}">${change ? icon(change > 0 ? "up" : "down", 15) : ""}${change > 0 ? "+" : ""}${number(change)} kg</b>`
  return `<section class="card">${head("weight", t("Body weight"), "", segments({ 7: t("7D"), 30: t("30D"), 90: t("90D") }, period, "period"))}
    ${last ? `<div class="value"><strong>${number(last.kg)}</strong><span>kg</span>${trend}</div>` : ""}
    ${points.length ? '<div class="chart"></div>' : empty(last ? esc(t("No measurements in this range. Last entry: {date}", { date: date(local(new Date(last.loggedAtMs))) })) : esc(t("No weight measurements yet.")))}</section>`
}
function chart() {
  const el = $(".chart:not([data-weekly-chart])")
  if (!el || !data?.weights) return
  const rows = data.weights
    .filter((r) => {
      const d = local(new Date(r.loggedAtMs))
      return d >= shift(1 - period) && d <= day
    })
    .reverse()
  el.innerHTML = `<svg aria-label="${esc(t("Weight in kilograms over {period} days", { period }))}" role="img"></svg>`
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
  el.innerHTML = `<svg aria-label="${esc(t("Weight in kilograms over {period} days", { period }))}" role="img"><defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#4ab997" stop-opacity=".28"/><stop offset="1" stop-color="#4ab997" stop-opacity=".02"/></linearGradient></defs>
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
  const total = data.total,
    n = total?.nutrition
  const parts = [
    [t("Protein"), +n?.protein, 4, "#239875"],
    [t("Carbs"), +n?.carbs, 4, "#f2a35e"],
    [t("Fat"), +n?.fat, 9, "#9b85d6"],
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
  return `<section class="card">${head("meals", t("Daily nutrition"), "gold", total?.estimated ? `<span class="badge">${esc(t("Estimated"))}</span>` : "")}
    ${
      n
        ? `<div class="ringbox"><div class="ring"><svg viewBox="0 0 120 120" stroke-width="13" fill="none" role="img" aria-label="${esc(t("Approximate energy split by macronutrient using 4, 4 and 9 kcal per gram"))}">${ring}</svg><div><strong>${number(n.kcal)}</strong>kcal</div></div>
    <div class="legend">${parts.map(([k, v, , c]) => `<div class="between"><span><i class="dot" style="background:${c}"></i>${esc(k)}</span><b>${number(v)} g</b></div>`).join("")}</div></div>`
        : empty(esc(t("No nutrition logged for this day.")))
    }</section>`
}
function meals() {
  const colors = { breakfast: "gold", lunch: "", snack: "purple", dinner: "blue" }
  const items = tab === "overview" ? data.diary.slice(0, 4) : data.diary
  return `<section class="card rows">${head("meals", t("Meal diary"), "gold", tab === "overview" ? link("meals") : "")}${
    items
      .map((r, i) => {
        const k = r.meal.type
        return `<button class="row" data-meal="${i}">${tile(k, colors[k])}<span class="grow"><b>${esc(t(k[0].toUpperCase() + k.slice(1)))}</b><small>${esc(r.meal.eatenAt.slice(11, 16))} · ${esc(r.lines.map((l) => l.name).join(", "))}</small></span><b class="amount">${number(r.total.nutrition.kcal)} <span>kcal</span></b>${icon("next", 16)}</button>`
      })
      .join("") || empty(esc(t("No meals on this day.")))
  }${tab === "meals" ? more("diary") : ""}</section>`
}
// Read-only daily workout diary rendered from core.Workout.review pages.
// workoutDiary = { status: 'loading' | 'error' | 'ready', items: core.Workout.Record[] }
const workoutKindLabels = {
  simple: "Simple workout",
  strength: "Strength workout",
  cardio: "Cardio workout",
  mixed: "Mixed workout",
}
const workoutLoadKinds = {
  external: "External load",
  bodyweight: "Bodyweight",
  added: "Added load",
  assisted: "Assisted",
}
const workoutLoadClasses = {
  external: "external",
  bodyweight: "bodyweight",
  added: "added",
  assisted: "assisted",
}
const workoutLoadKey = (kind) => String(kind ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_")
// Decimal strings are displayed as received: no floating conversion, rounding or reformatting.
const workoutDecimal = (value) => {
  const text = String(value ?? "")
  return language === "hu" ? text.replace(".", ",") : text
}
function workoutLoadTag(load) {
  if (load == null || load === "") return ""
  if (typeof load === "string" || typeof load === "number")
    return `<span class="loadTag load-other">${esc(load)}</span>`
  const rawKind = load.type ?? load.kind ?? ""
  if (!rawKind) return ""
  const normalized = workoutLoadKey(rawKind)
  const label = workoutLoadKinds[normalized]
  const kind = label ? t(label) : String(rawKind)
  const kg = load.kg ?? load.amount ?? load.value
  const unit = load.unit ?? "kg"
  const measure = kg !== "" && kg != null ? `${workoutDecimal(kg)} ${unit}` : ""
  const text = measure ? `${kind} · ${measure}` : kind
  return `<span class="loadTag load-${workoutLoadClasses[normalized] || "other"}">${esc(text)}</span>`
}
function workoutLoadTags(load) {
  const loads = Array.isArray(load) ? load : load == null || load === "" ? [] : [load]
  return loads.map(workoutLoadTag).filter(Boolean).join("")
}
function workoutMeasurementField(value, camel, snake) {
  return value ? value[camel] ?? value[snake] : undefined
}
function workoutDurationText(seconds) {
  const total = Number(seconds)
  if (!Number.isFinite(total) || total <= 0) return ""
  if (total < 60) return t("{count} s", { count: medNumber(total) })
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const parts = []
  if (hours) parts.push(t("{count} h", { count: medNumber(hours) }))
  if (minutes) parts.push(t("{count} min", { count: medNumber(minutes) }))
  if (secs) parts.push(t("{count} s", { count: medNumber(secs) }))
  return parts.join(" ")
}
function workoutMeasurements(measurements) {
  if (!measurements) return []
  const parts = []
  const duration = workoutMeasurementField(measurements, "durationSeconds", "duration_seconds")
  if (duration != null) {
    const text = workoutDurationText(duration)
    if (text) parts.push(text)
  }
  const distance = workoutMeasurementField(measurements, "distanceM", "distance_m")
  if (distance != null) parts.push(`${workoutDecimal(distance)} m`)
  const heartRate = workoutMeasurementField(measurements, "avgHeartRateBpm", "avg_heart_rate_bpm")
  if (heartRate != null) parts.push(t("{count} bpm", { count: workoutDecimal(heartRate) }))
  const calories = workoutMeasurementField(measurements, "caloriesKcal", "calories_kcal")
  if (calories != null) parts.push(`${workoutDecimal(calories)} kcal`)
  return parts
}
function workoutSetMetrics(set) {
  const item = set || {}
  const parts = []
  if (item.reps != null) parts.push(t("{count} reps", { count: medNumber(item.reps) }))
  const duration = workoutMeasurementField(item, "durationSeconds", "duration_seconds")
  if (duration != null) {
    const text = workoutDurationText(duration)
    if (text) parts.push(text)
  }
  const distance = workoutMeasurementField(item, "distanceM", "distance_m")
  if (distance != null) parts.push(`${workoutDecimal(distance)} m`)
  return parts
}
function workoutSetRow(set, index) {
  const item = set || {}
  const metrics = workoutSetMetrics(item)
  const tags = workoutLoadTags(item.load ?? item.loads)
  return `<li class="setRow">
    <span class="setOrder" aria-hidden="true">${index + 1}</span>
    <span class="setMain">
      ${metrics.length ? `<span class="setMetrics">${esc(metrics.join(" · "))}</span>` : ""}
      ${tags ? `<span class="loadTags">${tags}</span>` : ""}
    </span>
  </li>`
}
function workoutEffortRow(effort, index) {
  const item = typeof effort === "string" ? { type: "simple", name: effort } : effort || {}
  const name = item.name ?? t("Effort {count}", { count: index + 1 })
  const sets = Array.isArray(item.sets) ? item.sets : []
  const measurements = workoutMeasurements(item.measurements)
  const detail = sets.length
    ? `<ol class="setList" aria-label="${esc(t("Sets"))}">${sets.map(workoutSetRow).join("")}</ol>`
    : measurements.length
      ? `<span class="effortMeasurements">${esc(measurements.join(" · "))}</span>`
      : ""
  return `<li class="effortRow">
    <span class="effortOrder" aria-hidden="true">${index + 1}</span>
    <div class="effortMain"><b>${esc(name)}</b>${detail}</div>
  </li>`
}
function workoutEntry(record, index) {
  const entry = (record && record.workout) || record || {}
  const id = record?.id ?? index
  const kind = String(entry.kind ?? "").toLowerCase()
  const name = workoutKindLabels[kind] ? t(workoutKindLabels[kind]) : kind || t("Workout")
  const time = entry.time ?? ""
  const measurements = workoutMeasurements(entry.measurements)
  const noteText = entry.notes
  const efforts = Array.isArray(entry.efforts) ? entry.efforts : []
  return `<article class="workoutEntry" data-workout="${esc(id)}">
    <div class="workoutEntryHead">
      ${time ? `<span class="workoutTime">${esc(time)}</span>` : ""}
      <span class="grow"><b class="workoutName">${esc(name)}</b>${measurements.length ? `<small>${esc(measurements.join(" · "))}</small>` : ""}</span>
      <span class="badge workoutDone">${esc(t("Completed"))}</span>
    </div>
    ${noteText ? `<p class="workoutNote">${esc(noteText)}</p>` : ""}
    ${
      efforts.length
        ? `<ol class="workoutEfforts" aria-label="${esc(t("Efforts"))}">${efforts.map(workoutEffortRow).join("")}</ol>`
        : `<p class="fine workoutNoEfforts">${esc(t("No effort details recorded."))}</p>`
    }
  </article>`
}
function normalizeWorkoutDiary(value) {
  if (value == null) return { status: "ready", items: [] }
  if (Array.isArray(value)) return { status: "ready", items: value }
  const status = ["loading", "error", "ready"].includes(value.status) ? value.status : "ready"
  const items = Array.isArray(value.items)
    ? value.items
    : Array.isArray(value.workouts)
      ? value.workouts
      : []
  return { status, items }
}
function workoutDiarySkeleton(live = false) {
  const attrs = live
    ? `role="status" aria-label="${esc(t("Loading workouts"))}" aria-live="polite"`
    : 'aria-hidden="true"'
  const entry = (i) => `<div class="workoutSkeletonEntry" aria-hidden="true">
    <div class="workoutSkeletonHead">
      <span class="sk workoutSkTime"></span>
      <span class="grow skel-rowtext"><span class="sk" style="width:${i ? 38 : 46}%"></span><span class="sk" style="width:${i ? 24 : 28}%"></span></span>
      <span class="sk sk-badge"></span>
    </div>
    <div class="workoutSkeletonEfforts"><span class="sk sk-effort"></span><span class="sk sk-effort"></span></div>
  </div>`
  return `<section class="card rows skeleton skeleton-card workoutDiaryCard" ${attrs}>
    <div class="cardhead" aria-hidden="true"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:124px"></span></span><span class="sk sk-badge"></span></div>
    ${entry(0)}${entry(1)}
  </section>`
}
function activeWorkoutRecords(items) {
  return (items || []).filter((record) => {
    if (!record || record.retracted === true) return false
    if ("workout" in record && record.workout == null) return false
    return Boolean(record.workout || record.kind || record.efforts)
  })
}
function workoutDiaryCard(input) {
  const diary = normalizeWorkoutDiary(input)
  if (diary.status === "loading") return workoutDiarySkeleton(true)
  if (diary.status === "error")
    return `<section class="card rows workoutDiaryCard">${head("workouts", t("Workout diary"), "blue", "")}
      <div class="empty workoutError" role="alert">${esc(t("Could not load workouts."))}<button class="action" type="button" data-workout-retry>${esc(t("Try again"))}</button></div></section>`
  const items = activeWorkoutRecords(diary.items)
  const right = `<span class="badge">${esc(t("{count} completed", { count: items.length }))}</span>`
  return `<section class="card rows workoutDiaryCard">${head("workouts", t("Workout diary"), "blue", right)}
    ${items.map(workoutEntry).join("") || empty(esc(t("No completed workouts on this day.")))}</section>`
}
function workoutDiary() {
  return data.workoutDiary ? workoutDiaryCard(data.workoutDiary) : ""
}
function labs() {
  const items = tab === "overview" ? data.reports.slice(0, 4) : data.reports
  return `<section class="card rows">${head("labs", tab === "overview" ? t("Recent labs") : t("Reports"), "purple", tab === "overview" ? link("labs") : segments({ all: esc(t("All")), flags: esc(t("Flagged")) }, flagsOnly ? "flags" : "all", "filter"))}
    ${items.map((r, i) => `<button class="row" data-report="${i}">${tile("report", "purple")}<span class="grow"><b>${esc(r.laboratory)}</b><small>${date(r.collectedAt.slice(0, 10))} · ${r.count === 1 ? esc(t("{count} result", { count: r.count })) : esc(t("{count} results", { count: r.count }))}</small></span>${flagsOnly ? `<span class="badge flag">${esc(flagCount(r.observations))}</span>` : ""}${icon("next", 16)}</button>`).join("") || empty(flagsOnly ? esc(t("No flagged results.")) : esc(t("No lab reports yet.")))}
    ${tab === "labs" ? more("reports") : ""}</section>`
}
// Localize the decimal separator without rounding precise dose strings.
const medNumber = (value) => language === "hu" ? String(value).replace(".", ",") : value
const weekdayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
function weekdayName(key) {
  const index = weekdayKeys.indexOf(key)
  if (index < 0) return key
  return new Date(2026, 0, 4 + index).toLocaleDateString(locale, { weekday: "short" })
}
const medStates = { taken: "Taken", skipped: "Skipped", unlogged: "Unlogged", upcoming: "Upcoming" }
const medCategories = { medicine: "Medicine", supplement: "Supplement" }
const medSources = { prescribed: "Prescribed", self_directed: "Self-directed", unspecified: "Unspecified" }
const doseText = (dose) => (dose ? `${esc(medNumber(dose.amount))} ${esc(dose.unit)}` : "")
const medStateClass = (state) =>
  ["taken", "skipped", "unlogged", "upcoming"].includes(state) ? state : "unlogged"
function scheduleSummary(schedule) {
  const times = (schedule?.times || []).join(", ")
  if (schedule?.type === "daily") return `${t("Daily")} · ${times}`
  if (schedule?.type === "weekdays") {
    const days = (schedule.weekdays || []).map((d) => weekdayName(d)).join(", ")
    return `${t("Weekdays")} · ${days} · ${times}`
  }
  return times
}
function scheduleRow(o) {
  const state = o.state || "unlogged"
  const actual = o.actualDose ? ` · ${t("took")} ${doseText(o.actualDose)}` : ""
  return `<div class="row medRow medStatic">
    <span class="medTime">${esc(o.localTime)}</span>
    <span class="grow">
      <span class="medTitle"><b>${esc(o.name)}</b>${o.strength ? `<span class="muted medStrength">${esc(o.strength)}</span>` : ""}</span>
      <small>${doseText(o.dose)}${actual} · ${esc(t(medCategories[o.category] || "") || o.category)} · ${esc(t(medSources[o.source] || "") || o.source)}</small>
    </span>
    <span class="badge medState ${medStateClass(state)}">${esc(t(medStates[state] || "") || state)}</span>
  </div>`
}
function medicationChecklist() {
  const items = data.medicationSchedule?.items || []
  const title = day === today() ? t("Today checklist") : t("Checklist for {date}", { date: date(day) })
  return `<section class="card rows">${head("clock", title, "", `<span class="badge">${items.length} ${t("scheduled")}</span>`)}
    ${items.map(scheduleRow).join("") || empty(t("No doses scheduled for this day."))}</section>`
}
function medicationOverview() {
  const items = (data.medicationSchedule?.items || []).slice(0, 4)
  return `<section class="card rows">${head("medications", t("Medications"), "", link("medications"))}${
    items.map(scheduleRow).join("") || empty(esc(t("No doses scheduled for this day.")))
  }</section>`
}
function activeRegimens() {
  const items = (data.medications?.items || []).filter((r) => r.status === "active")
  return `<section class="card rows">${head("medications", t("Active regimens"), "", `<span class="badge">${items.length} ${t("active")}</span>`)}
    ${
      items
        .map((r) => {
          const p = r.progress || {}
          const progress =
            p.totalExpected != null
              ? `<small class="medProgressText">${t("{taken} of {total} doses taken", { taken: p.taken, total: p.totalExpected })}${p.remaining != null ? ` · ${p.remaining} ${t("remaining")}` : ""}${p.recordedAdherencePercent != null ? ` · ${esc(medNumber(p.recordedAdherencePercent))}% ${t("recorded")}` : ""}</small>`
              : ""
          const dates = r.endsOn
            ? `${date(r.startsOn)} – ${date(r.endsOn)}`
            : `${t("Started")} ${date(r.startsOn)}`
          return `<div class="row medRow medStatic">
            ${tile("medications", r.category === "supplement" ? "gold" : "")}
            <span class="grow">
              <span class="medTitle"><b>${esc(r.name)}</b><span class="badge">${esc(t(medCategories[r.category] || "") || r.category)}</span><span class="badge">${esc(t(medSources[r.source] || "") || r.source)}</span></span>
              <small>${r.strength ? `${esc(r.strength)} · ` : ""}${doseText(r.dose)}</small>
              <small>${esc(scheduleSummary(r.schedule))} · ${esc(r.timeZone)}</small>
              <small>${dates}</small>
              ${progress}
            </span>
          </div>`
        })
        .join("") || empty(t("No active regimens."))
    }</section>`
}
function medicationCourses() {
  const courses = data.medicationAdherence?.courses || []
  return `<section class="card rows">${head("target", t("Course progress"), "", `<span class="badge">${courses.length} ${t(courses.length === 1 ? "course" : "courses")}</span>`)}
    ${
      courses
        .map((c) => {
          const total = Number(c.totalExpected) || 0
          const taken = Number(c.taken) || 0
          const pct = total > 0 ? Math.min(100, Math.max(0, (taken / total) * 100)) : 0
          const recorded =
            c.recordedAdherencePercent != null ? ` · ${esc(medNumber(c.recordedAdherencePercent))}% ${t("recorded")}` : ""
          return `<div class="row medRow medStatic">
            <span class="grow">
              <span class="medTitle"><b>${esc(c.name)}</b><span class="badge">${date(c.startsOn)} – ${date(c.endsOn)}</span></span>
              <small>${t("{taken} of {total} taken", { taken, total: c.totalExpected })} · ${c.elapsedExpected} ${t("elapsed")} · ${c.remaining} ${t("remaining")}${recorded}</small>
              <div class="progress" role="progressbar" aria-label="${esc(c.name)} ${t("course progress")}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${taken}"><span style="width:${pct}%"></span></div>
              <small>${c.skipped} ${t("skipped")} · ${c.unlogged} ${t("unlogged")} · ${t("{elapsed} of {total} elapsed doses", { elapsed: c.elapsedExpected, total: c.totalExpected })}</small>
            </span>
          </div>`
        })
        .join("") || empty(t("No courses with an end date."))
    }</section>`
}
function medicationAdherence() {
  const a = data.medicationAdherence || {}
  const recorded = a.recordedAdherencePercent
  const summary =
    recorded != null
      ? `<div class="value medAdherenceValue"><strong>${esc(medNumber(recorded))}</strong><span>%</span></div><p class="fine">${t("Recorded adherence for")} ${date(a.from)} – ${date(a.to)}.</p>`
      : `<div class="empty medAdherenceEmpty">${t("No elapsed scheduled doses in")} ${date(a.from)} – ${date(a.to)}.</div>`
  const stats = [
    [t("Expected"), a.expected],
    [t("Taken"), a.taken],
    [t("Skipped"), a.skipped],
    [t("Unlogged"), a.unlogged],
  ]
  const last = a.lastIntake
  return `<section class="card">${head("streak", t("Adherence & streaks"), "", `<span class="badge">${t("30 days")}</span>`)}
    ${summary}
    <div class="medStats">${stats.map(([label, value]) => `<div class="medStat"><span>${label}</span><strong>${value ?? 0}</strong></div>`).join("")}</div>
    <div class="medStreaks">
      <div><span>${t("Current streak")}</span><strong>${a.currentStreak ?? 0}</strong> ${t(Number(a.currentStreak) === 1 ? "day" : "days")}</div>
      <div><span>${t("Longest streak")}</span><strong>${a.longestStreak ?? 0}</strong> ${t(Number(a.longestStreak) === 1 ? "day" : "days")}</div>
    </div>
    <div class="medLast">
      <h3>${t("Last intake")}</h3>
      ${last ? `<p><b>${esc(last.name)}</b> · ${doseText(last.dose)}</p><p class="fine">${esc(dateTime(last.occurredAt))}</p>` : `<p class="fine">${t("No intakes recorded yet.")}</p>`}
    </div>
  </section>`
}
function medicationCalendar() {
  const groups = new Map()
  for (const r of data.medicationHistory?.items || []) {
    if (!r.localDate) continue
    const g = groups.get(r.localDate) || { taken: 0, skipped: 0 }
    if (r.state === "taken") g.taken++
    else if (r.state === "skipped") g.skipped++
    groups.set(r.localDate, g)
  }
  const base = parseDay(day)
  const year = base.getFullYear()
  const month = base.getMonth()
  const monthLabel = base.toLocaleDateString(locale, { month: "long", year: "numeric" })
  const weekStart = language === "hu" ? 1 : 0
  const firstWeekday = (new Date(year, month, 1).getDay() + 7 - weekStart) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7
  const weekdays = Array.from({ length: 7 }, (_, i) => weekdayName(weekdayKeys[(i + weekStart) % 7]))
  let rows = ""
  for (let start = 0; start < cells; start += 7) {
    let row = ""
    for (let i = start; i < start + 7; i++) {
      const dayNum = i - firstWeekday + 1
      if (dayNum < 1 || dayNum > daysInMonth) {
        row += '<td class="calCell calEmpty" aria-hidden="true"></td>'
        continue
      }
      const key = `${year}-${pad(month + 1)}-${pad(dayNum)}`
      const g = groups.get(key)
      const selected = key === day
      const label = `${date(key)}: ${g?.taken || 0} ${t("taken")}, ${g?.skipped || 0} ${t("skipped")}`
      const marks = g
        ? `${g.taken ? `<span class="calMark taken" aria-hidden="true">✓${g.taken}</span>` : ""}${g.skipped ? `<span class="calMark skipped" aria-hidden="true">–${g.skipped}</span>` : ""}`
        : ""
      row += `<td class="calCell${selected ? " calSelected" : ""}${g ? "" : " calBlank"}"${selected ? ' aria-current="date"' : ""} aria-label="${esc(label)}"><span class="calDay">${dayNum}</span><span class="calMarks">${marks}</span></td>`
    }
    rows += `<tr>${row}</tr>`
  }
  return `<section class="card">${head("calendar", t("Intake calendar"), "", `<span class="badge">${esc(monthLabel)}</span>`)}
    <table class="calendar" aria-label="${t("Intake calendar for")} ${esc(monthLabel)}">
      <thead><tr>${weekdays.map((w) => `<th scope="col">${w}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="fine calLegend"><span class="calMark taken">✓</span> ${t("taken")} <span class="calMark skipped">–</span> ${t("skipped")} · ${t("selected day")} ${esc(date(day))}</p>
  </section>`
}
function medications() {
  return (
    medicationChecklist() +
    activeRegimens() +
    medicationCourses() +
    medicationAdherence() +
    medicationCalendar()
  )
}
// ---------------------------------------------------------------------------
// Weekly review: read-only dashboard rendering over core.Weekly.Report.
// All health calculations, comparisons, coverage and highlights come from Blood;
// this module only formats, lays out and links the structured report.
// ---------------------------------------------------------------------------
const weeklyMetricLabels = {
  averageKg: "Average recorded weight",
  weightDays: "Days with weight measurements",
  averageKcal: "Average calories per recorded day",
  averageProtein: "Average protein per recorded day",
  averageCarbs: "Average carbohydrates per recorded day",
  averageFat: "Average fat per recorded day",
  meals: "Meals recorded",
  nutritionDays: "Days with meal records",
  sessions: "Workout sessions",
  workoutDays: "Days with workouts",
  durationSeconds: "Known training duration",
  distanceM: "Recorded cardio distance",
  adherence: "Recorded adherence",
  medicationExpected: "Elapsed scheduled doses",
  medicationTaken: "Taken doses",
  medicationSkipped: "Skipped doses",
  medicationUnlogged: "Elapsed doses without a recorded outcome",
  medicationUpcoming: "Future scheduled doses",
  reports: "Laboratory reports",
  labObservations: "Laboratory observations",
  labFlagged: "Laboratory-provided flags",
  labComparableChanges: "Comparable biomarker changes",
}
const weeklyReasons = {
  unavailable: "Unavailable",
  no_data: "No data recorded",
  no_recorded_days: "No recorded meal days",
  no_measurements: "No weight measurements recorded",
  no_sessions: "No workout sessions recorded",
  no_workouts: "No workouts recorded",
  no_medications: "No medications scheduled",
  no_reports: "No laboratory reports",
  partial_duration: "Not every session has a recorded duration",
  no_distance: "No recorded cardio distance",
  zero_expected: "No elapsed scheduled doses",
  inconsistent_outcomes: "Recorded doses exceed elapsed scheduled doses",
  no_common_regimens: "No common regimens with elapsed doses",
  no_comparable_baseline: "No comparable earlier week",
  TooLarge: "Too large to summarize",
  Storage: "Storage error",
  InvalidInput: "Unavailable",
  InvalidPerson: "Profile unavailable",
}
const weeklyDomainErrorNames = {
  weight: "weight",
  meal: "nutrition",
  meals: "nutrition",
  nutrition: "nutrition",
  workout: "workouts",
  workouts: "workouts",
  medication: "medications",
  medications: "medications",
  lab: "labs",
  labs: "labs",
}
function weeklyErrors(report) {
  const out = {}
  const list = Array.isArray(report?.errors) ? report.errors : []
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue
    const dot = raw.indexOf(".")
    const prefix = dot > 0 ? raw.slice(0, dot) : ""
    const reason = dot > 0 ? raw.slice(dot + 1) : raw
    const domain = weeklyDomainErrorNames[prefix] || weeklyDomainErrorNames[raw] || prefix
    if (domain) out[domain] = reason
  }
  for (const item of Array.isArray(report?.domains) ? report.domains : []) {
    if (!item || typeof item !== "object" || !item.domain) continue
    const domain = weeklyDomainErrorNames[item.domain] || item.domain
    const status = String(item.status || "").toLowerCase()
    const healthy = ["ok", "available", "complete", "completed", "ready", "empty", "future"].includes(status)
    const reason = item.reason || (status && !healthy ? status : "")
    if (domain && reason && !healthy) out[domain] = reason
  }
  return out
}
function reasonLabel(reason) {
  if (!reason) return t("Unavailable")
  return weeklyReasons[reason] ? t(weeklyReasons[reason]) : t("Unavailable")
}
function weeklyDomainMissing(domain, errors) {
  return errors[domain] ? reasonLabel(errors[domain]) : t("Unavailable")
}
function metricMap(report) {
  const out = {}
  const metrics = report?.metrics
  if (Array.isArray(metrics)) {
    for (const metric of metrics) if (metric && metric.key) out[metric.key] = metric
  } else if (metrics && typeof metrics === "object") {
    for (const [key, value] of Object.entries(metrics)) {
      out[key] = value && typeof value === "object" ? { key, ...value } : { key, current: value }
    }
  }
  return out
}
const metricUnits = {
  averageKg: "kg",
  averageKcal: "kcal",
  averageProtein: "g",
  averageCarbs: "g",
  averageFat: "g",
  distanceM: "m",
}
function durationText(seconds) {
  const total = Number(seconds)
  if (!Number.isFinite(total) || total < 0) return ""
  if (total === 0) return t("{count} s", { count: "0" })
  return workoutDurationText(total)
}
function formatMetricValue(key, value) {
  if (!hasValue(value)) return null
  if (key === "averageKg") return `${number(value)} kg`
  if (key === "averageKcal") return `${number(value)} kcal`
  if (key === "averageProtein" || key === "averageCarbs" || key === "averageFat") return `${number(value)} g`
  if (key === "durationSeconds") return durationText(value)
  if (key === "distanceM") return `${number(value)} m`
  if (key === "adherence") return `${number(value)}%`
  return number(value)
}
function signedNumber(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ""
  if (n > 0) return `+${number(n)}`
  if (n < 0) return `−${number(Math.abs(n))}`
  return number(0)
}
function signedPercent(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ""
  return `${n > 0 ? "+" : ""}${number(n)}%`
}
function metricChange(metric) {
  if (!metric || !hasValue(metric.change)) return null
  if (!hasValue(metric.current) || !hasValue(metric.previous)) return null
  if (metric.reason) return null
  const n = Number(metric.change)
  if (!Number.isFinite(n) || n === 0) return null
  const key = metric.key
  const direction = n > 0 ? "increase" : n < 0 ? "decrease" : "same"
  const sign = n > 0 ? "+" : "−"
  let text
  if (key === "durationSeconds") text = `${sign}${durationText(Math.abs(n))}`
  else if (key === "adherence") text = t("{count} pp", { count: `${sign}${number(Math.abs(n))}` })
  else {
    const unit = metricUnits[key] || ""
    text = `${sign}${number(Math.abs(n))}${unit ? " " + unit : ""}`
  }
  const relative =
    hasValue(metric.relativePercent) && Number(metric.relativePercent) !== 0
      ? `(${signedPercent(metric.relativePercent)})`
      : ""
  return { text, relative, direction }
}
function deltaHtml(metric) {
  const change = metricChange(metric)
  if (!change) return ""
  const arrow = change.direction === "increase" ? icon("up", 14) : change.direction === "decrease" ? icon("down", 14) : ""
  return `<span class="delta ${change.direction}">${arrow}${esc(change.text)}${change.relative ? ` <span class="deltaRel">${esc(change.relative)}</span>` : ""}</span>`
}
function metricReasonText(metric) {
  if (!metric) return ""
  if (!hasValue(metric.current)) return reasonLabel(metric.reason)
  if (metric.reason) return reasonLabel(metric.reason)
  return ""
}
function overallAdherenceText(report) {
  const med = report?.medications
  if (!med) return ""
  if (med.adherencePercent != null) return `${medNumber(String(med.adherencePercent).replace("%", ""))}%`
  if (med.adherence != null) return `${number(med.adherence)}%`
  return ""
}
function metricBaselineText(metric) {
  if (!metric || !hasValue(metric.baselineCoverage) || !hasValue(metric.baselineSampleSize)) return ""
  const coverage = Number(metric.baselineCoverage) || 0
  const sample = Number(metric.baselineSampleSize) || 0
  const key = String(metric.key || "")
  const covered = (text) => `${t("Coverage")}: ${text}`
  const sampled = (text) => `${t("Sample size")}: ${text}`
  if (["averageKg", "weightDays"].includes(key))
    return `${covered(t("{count} days", { count: coverage }))} · ${sampled(t("{count} readings", { count: sample }))}`
  if (["averageKcal", "averageProtein", "averageCarbs", "averageFat", "meals", "nutritionDays"].includes(key))
    return `${covered(t("{count} days", { count: coverage }))} · ${sampled(t("{count} meals", { count: sample }))}`
  if (["sessions", "workoutDays"].includes(key))
    return `${covered(t("{count} days", { count: coverage }))} · ${sampled(t("{count} sessions recorded", { count: sample }))}`
  if (key === "durationSeconds")
    return covered(t("{known}/{total} sessions with known duration", { known: coverage, total: sample }))
  if (key === "distanceM")
    return covered(t("{known}/{total} sessions with recorded distance", { known: coverage, total: sample }))
  if (key === "adherence") {
    const parts = [
      t("Expected doses: {count}", { count: coverage }),
      t("Taken doses: {count}", { count: sample }),
    ]
    if (Number(metric.commonRegimens) > 0)
      parts.push(t("Common regimens: {count}", { count: metric.commonRegimens }))
    return parts.join(" · ")
  }
  if (key.startsWith("medication"))
    return covered(t("{count} scheduled doses · {regimens} regimens", { count: coverage, regimens: sample }))
  if (key === "reports") return covered(t("{count} reports", { count: coverage }))
  if (key === "labObservations")
    return `${covered(t("{count} reports", { count: coverage }))} · ${sampled(t("{count} observations", { count: sample }))}`
  if (key === "labFlagged")
    return t("{flagged} flagged of {observations} observations", { flagged: sample, observations: coverage })
  if (key === "labComparableChanges")
    return `${covered(t("{count} observations", { count: coverage }))} · ${sampled(t("{count} comparable changes", { count: sample }))}`
  return `${covered(number(coverage))} · ${sampled(number(sample))}`
}
function metricAdherenceContext(metric, report) {
  if (!metric || metric.key !== "adherence") return null
  const common = Number(metric.commonRegimens) || 0
  const overallValue = overallAdherenceText(report)
  if (common > 0) {
    return {
      compared: true,
      currentLabel: t("Compared adherence (common regimens)"),
      detail: t("Common regimens: {count}", { count: common }),
      overall: overallValue ? `${t("Overall recorded adherence")}: ${overallValue}` : "",
      changeLabel: t("Compared adherence (common regimens)"),
    }
  }
  if (hasValue(metric.current)) {
    return {
      compared: false,
      currentLabel: t("Overall recorded adherence"),
      detail: "",
      overall: "",
      changeLabel: "",
    }
  }
  return {
    compared: false,
    currentLabel: "",
    detail: "",
    overall: overallValue ? `${t("Overall recorded adherence")}: ${overallValue}` : "",
    changeLabel: "",
  }
}
function metricContributingText(metric, report) {
  if (!metric) return ""
  if (report?.comparison === "previous_four_weeks") {
    const count = Number(metric.contributingWeeks) || 0
    if (count <= 0) return t("No contributing weeks")
    const baseline = metricBaselineText(metric)
    return [t("{count}/4 weeks", { count }), baseline].filter(Boolean).join(" · ")
  }
  return ""
}
function metricCoverage(metric, report) {
  if (!metric) return ""
  const elapsed = Number(report?.period?.elapsedDays) || 0
  const coverage = Number(metric.coverage) || 0
  const sample = Number(metric.sampleSize) || 0
  const key = metric.key
  if (["averageKg", "weightDays"].includes(key))
    return t("{days}/{elapsed} days · {count} readings", { days: coverage, elapsed, count: sample })
  if (["averageKcal", "averageProtein", "averageCarbs", "averageFat", "nutritionDays", "meals"].includes(key))
    return t("{days}/{elapsed} days · {count} meals", { days: coverage, elapsed, count: sample })
  if (["sessions", "workoutDays"].includes(key))
    return t("{days}/{elapsed} days · {count} sessions", { days: coverage, elapsed, count: sample })
  if (key === "durationSeconds")
    return t("{known}/{total} sessions with known duration", { known: coverage, total: sample })
  if (key === "distanceM")
    return t("{known}/{total} sessions with recorded distance", { known: coverage, total: sample })
  if (key === "adherence") {
    const parts = [
      t("Expected doses: {count}", { count: coverage }),
      t("Taken doses: {count}", { count: sample }),
    ]
    if (Number(metric.commonRegimens) > 0)
      parts.push(t("Common regimens: {count}", { count: metric.commonRegimens }))
    return parts.join(" · ")
  }
  if (key.startsWith("medication"))
    return t("{count} scheduled doses · {regimens} regimens", { count: coverage, regimens: sample })
  if (key === "reports") return t("{count} reports", { count: coverage })
  if (key === "labObservations") return t("{count} observations", { count: sample })
  if (key === "labFlagged") return t("{flagged} flagged of {observations} observations", { flagged: sample, observations: coverage })
  if (key === "labComparableChanges") return t("{count} comparable changes", { count: sample })
  return coverage || sample ? `${coverage}/${sample}` : ""
}
function metricInline(metric, report) {
  if (!metric) return ""
  const current = formatMetricValue(metric.key, metric.current)
  if (!current) return `<span class="fine">${esc(metricReasonText(metric))}</span>`
  return `<span class="metricValue">${esc(current)}</span> ${deltaHtml(metric)}`
}
function metricRowComparison(metric, report) {
  const current = metric ? formatMetricValue(metric.key, metric.current) : null
  const previous = metric ? formatMetricValue(metric.key, metric.previous) : null
  return {
    current,
    previous,
    change: metric ? metricChange(metric) : null,
    coverage: metricCoverage(metric, report),
    contributing: metricContributingText(metric, report),
    reason: metricReasonText(metric),
    adherence: metricAdherenceContext(metric, report),
  }
}
function comparisonPreviousLine(metric) {
  if (!metric) return ""
  const previous = formatMetricValue(metric.key, metric.previous)
  if (previous) {
    const contributing = metricContributingText(metric, data?.weekly || {})
    return `<p class="fine weeklyCompare">${esc(t("Compared with {value}", { value: previous }))}${contributing ? ` · ${esc(contributing)}` : ""}</p>`
  }
  const reason = metricReasonText(metric)
  return reason ? `<p class="fine weeklyCompare">${esc(reason)}</p>` : ""
}
function weeklyStatusLabel(status) {
  if (status === "in_progress") return t("In progress")
  if (status === "future") return t("Future week")
  return t("Completed")
}
function weeklyDays(period) {
  const start = period?.weekStart
  if (!start) return []
  return Array.from({ length: 7 }, (_, i) => addDaysISO(start, i))
}
function weekdayShort(dateStr) {
  return civilDate(dateStr, { weekday: "short" })
}
function weekdayLong(dateStr) {
  return civilDate(dateStr, { weekday: "long" })
}
function weekdaySlot(dateStr) {
  return civilDate(dateStr, { weekday: "long", month: "short", day: "numeric" })
}
function isFutureDay(dateStr, period) {
  if (!period || !dateStr) return false
  if (period.status === "future") return true
  if (period.status === "completed") return false
  return dateStr > (period.through || period.weekEndInclusive || "")
}
function weeklyDayElapsed(dateStr, period) {
  if (!period || period.status === "future") return false
  return dateStr <= (period.through || period.weekEndInclusive || "")
}
function weeklyBack() {
  const week = currentRoute.backWeek
  if (!week) return ""
  const target = weeklyComparisonTarget(
    week,
    currentRoute.comparison,
    currentRoute.comparisonDate,
    weeklyZoneFallback ? "UTC" : browserTimeZone(),
  )
  const href = weeklyHref(week, target.comparison, target.comparisonDate)
  return `<a class="back" href="${esc(href)}">${icon("prev", 16)}${esc(t("Back to weekly review"))}</a>`
}
function weeklyDuringWeekLabel(period) {
  return formatRange(period?.weekStart || "", period?.weekEndInclusive || "")
}
let pendingWeeklyFocus = ""
function focusWeeklySection(id) {
  const target = document.getElementById(id)
  if (!target) return false
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
  const heading = target.querySelector("h2")
  if (heading) {
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
    heading.addEventListener("blur", () => heading.removeAttribute("tabindex"), { once: true })
  }
  return true
}
content.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target.closest("a[data-scroll]") : null
  if (!target) return
  if (focusWeeklySection(target.dataset.scroll)) event.preventDefault()
})
content.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target.closest("a[data-weekly-target]") : null
  if (target) pendingWeeklyFocus = target.dataset.weeklyTarget || ""
})
function chartBlock(id, spec) {
  weeklyCharts.set(id, spec)
  const hasPoints = (spec.points || []).some((p) => p.value != null && Number.isFinite(Number(p.value)))
  const headRow = `<thead><tr>${spec.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>`
  const bodyRows = (spec.tableRows || [])
    .map(
      (row) =>
        `<tr>${row
          .map((cell, i) =>
            i === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${cell && cell.html ? cell.html : esc(cell ?? "—")}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("")
  const table = `<details class="chartData"><summary>${esc(t("View data table"))}</summary><div class="tableScroll"><table class="dataTable">${headRow}<tbody>${bodyRows}</tbody></table></div></details>`
  const partialNote = spec.partialNote ? `<p class="fine chartPartialNote">${esc(spec.partialNote)}</p>` : ""
  if (!hasPoints) {
    return `<div class="chartBlock"><p class="chartSummary">${esc(spec.summary)}</p><div class="empty chartEmpty">${esc(spec.emptyText || t("No data"))}</div>${partialNote}${table}</div>`
  }
  return `<div class="chartBlock">
    <p class="chartSummary">${esc(spec.summary)}</p>
    <div class="chart weeklyChart" data-weekly-chart="${esc(id)}" role="group" aria-label="${esc(spec.title)}"></div>
    <div class="chartInteractionHelp fine">${esc(t("Focus a point to read its value."))}</div>
    ${partialNote}
    ${table}
  </div>`
}
function renderWeeklyCharts() {
  for (const el of document.querySelectorAll("[data-weekly-chart]")) {
    const spec = weeklyCharts.get(el.dataset.weeklyChart)
    if (!spec) continue
    drawWeeklyChart(el, spec)
  }
}
function drawWeeklyChart(el, spec) {
  const points = spec.points || []
  const numeric = points.map((p) => (p.value != null && Number.isFinite(Number(p.value)) ? Number(p.value) : null))
  const present = numeric.filter((v) => v !== null)
  if (!present.length) {
    el.innerHTML = ""
    return
  }
  const width = Math.max(260, Math.round(el.clientWidth || el.parentElement?.clientWidth || 520))
  const narrow = window.matchMedia("(max-width: 780px)").matches
  const height = narrow ? 164 : 196
  const left = 48
  const right = width - 14
  const top = 18
  const bottom = height - 34
  const n = points.length
  const x = (i) => (n <= 1 ? (left + right) / 2 : left + ((right - left) * i) / (n - 1))
  let low = Math.min(...present)
  let high = Math.max(...present)
  if (spec.kind === "bar") {
    low = 0
    high = high > 0 ? high * 1.12 : 1
  } else if (low === high) {
    const pad = Math.max(1, Math.abs(low) * 0.05)
    low -= pad
    high += pad
  } else {
    const pad = (high - low) * 0.12
    low -= pad
    high += pad
  }
  const y = (v) => bottom - ((v - low) / (high - low)) * (bottom - top)
  const yFormat = spec.yFormat || ((v) => number(v))
  let axes = ""
  for (let i = 0; i < 5; i++) {
    const value = low + ((high - low) * i) / 4
    const py = bottom - ((bottom - top) * i) / 4
    axes += `<text x="0" y="${py + 4}">${esc(yFormat(value))}</text><path d="M${left} ${py}H${right}" stroke="#e1e8e4" stroke-dasharray="3 4"/>`
  }
  const everyLabel = n <= 8 || width >= 520
  points.forEach((p, i) => {
    if (!everyLabel && i % 2 !== 0 && i !== n - 1) return
    const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle"
    axes += `<text text-anchor="${anchor}" x="${x(i)}" y="${height - 4}">${esc(p.shortLabel || p.label || "")}</text>`
  })
  const color = spec.color || "#15936f"
  let marks = ""
  if (spec.kind === "bar") {
    const barWidth = Math.max(8, Math.min(34, ((right - left) / Math.max(1, n)) * 0.52))
    numeric.forEach((value, i) => {
      if (value === null) return
      const py = y(value)
      const barHeight = Math.max(2, bottom - py)
      const p = points[i]
      const tip = p.tooltip || `${p.label || ""}: ${p.display || yFormat(value)}`
      const cls = p.partial ? "chartBar partial" : "chartBar"
      marks += `<rect class="${cls}" data-chart-point tabindex="0" role="img" aria-label="${esc(tip)}" x="${(x(i) - barWidth / 2).toFixed(1)}" y="${py.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="5" fill="${color}"/>`
    })
  } else {
    let segments = []
    let run = []
    numeric.forEach((value, i) => {
      if (value === null) {
        if (run.length) segments.push(run)
        run = []
      } else run.push([i, value])
    })
    if (run.length) segments.push(run)
    const d = segments
      .map((seg) => seg.map(([i, value], j) => `${j ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" "))
      .join(" ")
    marks += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
    numeric.forEach((value, i) => {
      if (value === null) return
      const p = points[i]
      const tip = p.tooltip || `${p.label || ""}: ${p.display || yFormat(value)}`
      const radius = p.partial ? 5 : 4.5
      marks += `<circle class="chartPoint${p.partial ? " partial" : ""}" data-chart-point tabindex="0" role="img" aria-label="${esc(tip)}" cx="${x(i).toFixed(1)}" cy="${y(value).toFixed(1)}" r="${radius}" fill="${p.partial ? "white" : color}" stroke="${color}" stroke-width="2"/>`
    })
  }
  el.innerHTML = `<svg role="img" aria-label="${esc(spec.title)}">${axes}${marks}</svg><output hidden></output>`
  const out = el.querySelector("output")
  for (const point of el.querySelectorAll("[data-chart-point]")) {
    const show = () => {
      out.hidden = false
      out.textContent = point.getAttribute("aria-label")
      if (point.tagName.toLowerCase() === "rect") {
        out.style.left = Math.max(72, Math.min(width - 72, Number(point.getAttribute("x")) + Number(point.getAttribute("width")) / 2)) + "px"
        out.style.top = Number(point.getAttribute("y")) + "px"
      } else {
        out.style.left = Math.max(72, Math.min(width - 72, Number(point.getAttribute("cx")))) + "px"
        out.style.top = Number(point.getAttribute("cy")) + "px"
      }
    }
    const hide = () => (out.hidden = true)
    point.addEventListener("mouseenter", show)
    point.addEventListener("focus", show)
    point.addEventListener("mouseleave", hide)
    point.addEventListener("blur", hide)
  }
}
function highlightFacts(highlight) {
  const out = {}
  for (const fact of highlight?.facts || []) {
    if (fact && fact.key) out[fact.key] = fact
  }
  return out
}
function factCount(facts, key) {
  return facts[key] && hasValue(facts[key].count) ? Number(facts[key].count) : null
}
function factValue(facts, key) {
  return facts[key] && hasValue(facts[key].value) ? Number(facts[key].value) : null
}
function highlightValue(metricKey, value) {
  if (!hasValue(value)) return ""
  return formatMetricValue(metricKey, value) ?? number(value)
}
function highlightChange(highlight) {
  const change = metricChange({
    key: highlight.metric,
    current: highlight.current,
    previous: highlight.previous,
    change: highlight.change,
    relativePercent: highlight.relativePercent,
  })
  if (!change) return ""
  return `${change.text}${change.relative ? " " + change.relative : ""}`
}
function highlightSentence(highlight, report) {
  if (!highlight || !highlight.code) return ""
  const facts = highlightFacts(highlight)
  const elapsed = Number(report?.period?.elapsedDays) || 0
  const coverage = Number(highlight.coverage) || 0
  switch (highlight.code) {
    case "medication_outcomes": {
      const expected = factCount(facts, "expected")
      const taken = factCount(facts, "taken")
      const skipped = factCount(facts, "skipped") || 0
      const unlogged = factCount(facts, "unlogged") || 0
      const upcoming = factCount(facts, "upcoming") || 0
      const started = factCount(facts, "coursesStarted") || 0
      const completed = factCount(facts, "coursesCompleted") || 0
      const commonRegimens = Number(facts.commonRegimens?.count) || 0
      let overallRate = factValue(facts, "overallAdherence")
      if (!hasValue(overallRate) && expected !== null && taken !== null && expected > 0)
        overallRate = (taken / expected) * 100
      if (!hasValue(overallRate) && commonRegimens === 0 && hasValue(highlight.current))
        overallRate = Number(highlight.current)
      const parts = []
      if (expected !== null && taken !== null) {
        parts.push(t("Medication outcomes: {taken} of {expected} elapsed scheduled doses were recorded as taken.", { taken, expected }))
      }
      if (hasValue(overallRate))
        parts.push(`${t("Overall recorded adherence")}: ${medNumber(number(overallRate))}%`)
      if (hasValue(highlight.current) && commonRegimens > 0) {
        const compared = [`${t("Compared adherence (common regimens)")}: ${highlightValue("adherence", highlight.current)}`]
        if (hasValue(highlight.previous))
          compared.push(t("Compared with {value}", { value: highlightValue("adherence", highlight.previous) }))
        const change = highlight.change !== null && highlight.change !== undefined ? highlightChange(highlight) : ""
        if (change) compared.push(change)
        parts.push(compared.join(" · "))
        parts.push(t("Common regimens: {count}", { count: commonRegimens }))
      } else if (commonRegimens > 0) {
        parts.push(t("Common regimens: {count}", { count: commonRegimens }))
      }
      if (skipped > 0 || unlogged > 0)
        parts.push(
          t("{skipped} elapsed doses were explicitly skipped and {unlogged} had no recorded outcome.", { skipped, unlogged }),
        )
      if (Number(highlight.contributingWeeks) > 1) {
        parts.push(t("Baseline includes {count} contributing weeks on the common regimens.", { count: highlight.contributingWeeks }))
        const baseline = metricBaselineText(metricMap(report)[highlight.metric])
        if (baseline) parts.push(baseline)
      }
      if (started > 0 || completed > 0)
        parts.push(t("{started} courses started and {completed} courses completed during the week.", { started, completed }))
      if (upcoming > 0) parts.push(t("{count} future scheduled doses were not counted as elapsed.", { count: upcoming }))
      return parts.join(" ")
    }
    case "weight_average_change": {
      const parts = [t("Average recorded weight was {current}, compared with {previous} ({change}).", {
        current: highlightValue("averageKg", highlight.current),
        previous: highlightValue("averageKg", highlight.previous),
        change: highlightChange(highlight),
      })]
      if (coverage > 0) parts.push(t("Recorded on {days} of {elapsed} days using one daily mean per measured day.", { days: coverage, elapsed }))
      if (Number(highlight.contributingWeeks) > 1) {
        parts.push(t("Baseline includes {count} contributing weeks.", { count: highlight.contributingWeeks }))
        const baseline = metricBaselineText(metricMap(report)[highlight.metric])
        if (baseline) parts.push(baseline)
      }
      return parts.join(" ")
    }
    case "workout_sessions_change": {
      const parts = [t("{current} workout sessions were recorded, compared with {previous}.", {
        current: number(highlight.current),
        previous: number(highlight.previous),
      })]
      if (coverage > 0) parts.push(t("Workouts were recorded on {days} of {elapsed} days.", { days: coverage, elapsed }))
      return parts.join(" ")
    }
    case "workout_duration_change": {
      const sessions = factCount(facts, "sessions")
      const known = factCount(facts, "knownDurations") ?? coverage
      return t("Known training duration was {current}, compared with {previous} ({change}); duration was known for {known} of {sessions} sessions.", {
        current: highlightValue("durationSeconds", highlight.current),
        previous: highlightValue("durationSeconds", highlight.previous),
        change: highlightChange(highlight),
        known,
        sessions,
      })
    }
    case "workout_distance_change": {
      const sessions = factCount(facts, "sessions")
      const known = factCount(facts, "knownDistances") ?? coverage
      return t("Recorded cardio distance was {current}, compared with {previous} ({change}); distance was recorded for {known} of {sessions} sessions.", {
        current: highlightValue("distanceM", highlight.current),
        previous: highlightValue("distanceM", highlight.previous),
        change: highlightChange(highlight),
        known,
        sessions,
      })
    }
    case "nutrition_kcal_change":
    case "nutrition_protein_change":
    case "nutrition_carbs_change":
    case "nutrition_fat_change": {
      const key = highlight.metric
      const nutrient =
        highlight.code === "nutrition_kcal_change"
          ? t("calories")
          : highlight.code === "nutrition_protein_change"
            ? t("protein")
            : highlight.code === "nutrition_carbs_change"
              ? t("carbohydrates")
              : t("fat")
      return t("Average recorded {nutrient} was {current} per recorded day, compared with {previous} ({change}) across {days} recorded days.", {
        nutrient,
        current: highlightValue(key, highlight.current),
        previous: highlightValue(key, highlight.previous),
        change: highlightChange(highlight),
        days: coverage,
      })
    }
    case "lab_activity": {
      const reports = factCount(facts, "reports") ?? 0
      const observations = factCount(facts, "observations") ?? 0
      const flagged = factCount(facts, "flagged") ?? 0
      const changes = factCount(facts, "comparableChanges") ?? 0
      return t("Laboratory activity: {reports} reports collected with {observations} observations, {flagged} laboratory-provided flags and {changes} comparable changes.", {
        reports,
        observations,
        flagged,
        changes,
      })
    }
    case "weekly_coverage": {
      const domains = factCount(facts, "domains") ?? (hasValue(highlight.current) ? Number(highlight.current) : 0)
      return t("Records were available in {domains} health domains this week.", { domains })
    }
    default:
      return ""
  }
}
const highlightFactLabels = {
  expected: "Elapsed scheduled doses",
  taken: "Taken doses",
  skipped: "Skipped doses",
  unlogged: "Elapsed doses without a recorded outcome",
  upcoming: "Future scheduled doses",
  commonRegimens: "Common regimens",
  coursesStarted: "Courses started",
  coursesCompleted: "Courses completed",
  overallAdherence: "Overall recorded adherence",
  days: "Days with records",
  readings: "Readings",
  meals: "Meals",
  sessions: "Sessions",
  knownDurations: "Sessions with known duration",
  knownDistances: "Sessions with recorded distance",
  reports: "Reports",
  observations: "Observations",
  flagged: "Laboratory-provided flags",
  comparableChanges: "Comparable changes",
  domains: "Domains with records",
}
function highlightFactText(key, fact) {
  const labelText = highlightFactLabels[key] ? t(highlightFactLabels[key]) : key
  if (key === "overallAdherence" && hasValue(fact.value)) return `${labelText}: ${medNumber(number(fact.value))}%`
  if (hasValue(fact.value)) return `${labelText}: ${number(fact.value)}`
  return `${labelText}: ${fact.count ?? ""}`
}
const sourceRefDomainLabels = {
  weight: "Weight",
  nutrition: "Nutrition",
  workouts: "Workouts",
  medications: "Medications",
  labs: "Laboratory",
}
const sourceRefSections = {
  weight: "weekly-weight",
  nutrition: "weekly-nutrition",
  workouts: "weekly-workouts",
  medications: "weekly-medications",
  labs: "weekly-labs",
}
function highlightSourceRef(ref, report) {
  if (!ref || typeof ref !== "object") return ""
  const domain = String(ref.domain ?? "")
  const domainLabel = sourceRefDomainLabels[domain] ? t(sourceRefDomainLabels[domain]) : domain
  const id = String(ref.id ?? "")
  const pointer = String(ref.pointer ?? "")
  const parts = [`<span class="sourceDomain">${esc(domainLabel)}</span>`, `<code>${esc(id)}</code>`, `<span class="sourcePointer">${esc(pointer)}</span>`]
  if (hasValue(ref.revision)) parts.push(`<span class="sourceRevision">${esc(t("Revision"))} ${esc(ref.revision)}</span>`)
  const week = report?.period?.weekStart || ""
  let action = ""
  if (domain === "labs" && id) {
    action = `<a class="link" href="${reportHref(id, week)}" aria-label="${esc(t("Open report for {name}", { name: `${domainLabel} ${id}` }))}">${esc(t("Open report"))}</a>`
  } else if (sourceRefSections[domain]) {
    const base = week ? `#weekly/${encodeURIComponent(week)}` : "#weekly"
    action = `<a class="link" href="${base}" data-scroll="${sourceRefSections[domain]}" aria-label="${esc(t("Details for {domain}", { domain: domainLabel }))}">${esc(t("Details"))}</a>`
  }
  return `<li>${parts.join(" ")}${action ? " " + action : ""}</li>`
}
function highlightEvidence(highlight, report) {
  const rows = []
  if (highlight.metric) rows.push([t("Metric"), weeklyMetricLabels[highlight.metric] ? t(weeklyMetricLabels[highlight.metric]) : highlight.metric])
  if (hasValue(highlight.current)) rows.push([t("Current"), highlightValue(highlight.metric, highlight.current)])
  if (hasValue(highlight.previous)) rows.push([t("Comparison"), highlightValue(highlight.metric, highlight.previous)])
  if (hasValue(highlight.change)) rows.push([t("Change"), highlightChange(highlight)])
  if (Number(highlight.contributingWeeks) > 0) rows.push([t("Contributing weeks"), String(highlight.contributingWeeks)])
  if (hasValue(highlight.coverage)) rows.push([t("Coverage"), String(highlight.coverage)])
  if (hasValue(highlight.sampleSize)) rows.push([t("Sample size"), String(highlight.sampleSize)])
  for (const fact of highlight.facts || []) {
    if (fact && fact.key) rows.push([highlightFactLabels[fact.key] ? t(highlightFactLabels[fact.key]) : fact.key, highlightFactText(fact.key, fact).split(": ").slice(1).join(": ")])
  }
  const rowHtml = rows
    .map(([labelText, value]) => `<div><dt>${esc(labelText)}</dt><dd>${esc(value)}</dd></div>`)
    .join("")
  const pointerHtml = highlight.metricPointer
    ? `<div><dt>${esc(t("Metric pointer"))}</dt><dd><code>${esc(highlight.metricPointer)}</code></dd></div>`
    : ""
  const refs = Array.isArray(highlight.sourceRefs) ? highlight.sourceRefs : []
  const refsHtml = refs.length
    ? `<div class="evidenceSources"><dt>${esc(t("Source references"))}</dt><dd><ul class="sourceRefs">${refs
        .map((ref) => highlightSourceRef(ref, report))
        .filter(Boolean)
        .join("")}</ul></dd></div>`
    : ""
  if (!rowHtml && !pointerHtml && !refsHtml) return ""
  return `<details class="evidence"><summary>${esc(t("Evidence"))}</summary><dl class="evidenceList">${rowHtml}${pointerHtml}${refsHtml}</dl></details>`
}
const highlightDirectionIcon = (direction) =>
  direction === "increase" ? icon("up", 15) : direction === "decrease" ? icon("down", 15) : icon("target", 15)
function weeklyHighlights(report) {
  const highlights = Array.isArray(report.highlights) ? [...report.highlights] : []
  highlights.sort((a, b) => Number(a.priority || 0) - Number(b.priority || 0))
  return `<section class="card weeklyHighlights" id="weekly-highlights" aria-labelledby="weeklyHighlightsTitle">
    ${head("target", `<span id="weeklyHighlightsTitle">${esc(t("Highlights"))}</span>`, "", highlights.length ? `<span class="badge">${highlights.length}</span>` : "")}
    ${
      highlights.length
        ? `<ol class="highlightList">${highlights
            .map((highlight) => {
              const sentence = highlightSentence(highlight, report)
              if (!sentence) return ""
              return `<li class="highlightItem" data-highlight-code="${esc(highlight.code || "")}">
                <span class="highlightIcon ${esc(highlight.direction || "same")}" aria-hidden="true">${highlightDirectionIcon(highlight.direction)}</span>
                <div class="grow"><p>${esc(sentence)}</p>${highlightEvidence(highlight, report)}</div>
              </li>`
            })
            .join("")}</ol>`
        : empty(esc(t("No notable changes to highlight for this period.")))
    }
  </section>`
}
function weeklyMasthead(report) {
  const period = report.period || {}
  const status = period.status || "completed"
  const range = formatRange(period.weekStart, period.weekEndInclusive)
  const elapsed = Number(period.elapsedDays) || 0
  const comparison = report.comparison || "previous_week"
  const comparisonDate = currentRoute.comparisonDate || ""
  const weekStart = period.weekStart || ""
  const prevWeek = weekStart ? addDaysISO(weekStart, -7) : ""
  const nextWeek = weekStart ? addDaysISO(weekStart, 7) : ""
  const prevDisabled = !prevWeek || prevWeek < WEEK_MIN
  const nextDisabled = !nextWeek || nextWeek > WEEK_MAX || status !== "completed"
  const currentDisabled = status === "in_progress" && !currentRoute.week
  const earlierWeek = previousWeekStart(weekStart)
  const selectedDisabled = !earlierWeek
  const comparisonDateValid = comparison === "selected_week" && validComparisonDate(comparisonDate, weekStart)
  const selectedDateValue = comparisonDateValid ? comparisonDate : earlierWeek || ""
  const comparisonMax = earlierWeek ? addDaysISO(weekStart, -1) : WEEK_MIN
  const compareChoices = {
    previous_week: t("Previous week"),
    previous_four_weeks: t("Previous 4 weeks"),
    selected_week: t("Selected week"),
  }
  const meta = []
  if (status === "in_progress") meta.push(t("{elapsed} of 7 days elapsed", { elapsed }))
  meta.push(t("Time zone: {zone}", { zone: period.timeZone || "UTC" }))
  const partialNote =
    status === "in_progress" ? `<p class="fine">${esc(t("In-progress weeks are compared over the same elapsed weekdays by default."))}</p>` : ""
  return `<section class="card weeklyMasthead" aria-labelledby="weeklyTitle">
    <div class="weeklyMastheadTop">
      <div>
        <p class="kicker">${esc(t("Weekly review"))}</p>
        <h2 id="weeklyTitle" tabindex="-1">${esc(range)}</h2>
        <p class="weeklyMeta"><span class="badge status-${esc(status)}">${esc(weeklyStatusLabel(status))}</span>${meta.map((m) => `<span class="fine">${esc(m)}</span>`).join("")}</p>
      </div>
      <div class="weeklyWeekNav">
        <button type="button" class="iconButton" data-weekly-prev="1" aria-label="${esc(t("Previous week"))}" title="${esc(t("Previous week"))}"${prevDisabled ? " disabled" : ""}>${icon("prev")}</button>
        <label class="weekInput"><span>${esc(t("Select week"))}</span><input type="date" data-week-date value="${esc(weekStart)}" min="${WEEK_MIN}" max="${addDaysISO(WEEK_MAX, 6)}" aria-label="${esc(t("Select week"))}"></label>
        <button type="button" class="iconButton" data-weekly-next="1" aria-label="${esc(t("Next week"))}" title="${esc(t("Next week"))}"${nextDisabled ? " disabled" : ""}>${icon("next")}</button>
        <button type="button" class="action smallAction" data-weekly-current="1"${currentDisabled ? " disabled" : ""}>${esc(t("Return to current week"))}</button>
      </div>
    </div>
    <div class="weeklyCompareControls">
      <span class="label">${esc(t("Compare with"))}</span>
      <div class="segments">${Object.entries(compareChoices)
        .map(([value, label]) => {
          const disabled = value === "selected_week" && selectedDisabled
          const title = disabled ? ` title="${esc(t("No comparable earlier week"))}"` : ""
          return `<button type="button" data-weekly-comparison="${value}" aria-pressed="${value === comparison}"${disabled ? " disabled" : ""}${title}>${esc(label)}</button>`
        })
        .join("")}</div>
      ${
        comparison === "selected_week"
          ? `<label class="weekInput compareDate"><span>${esc(t("Comparison week"))}</span><input type="date" data-comparison-date value="${esc(selectedDateValue)}" min="${WEEK_MIN}" max="${comparisonMax}" aria-label="${esc(t("Comparison week"))}"></label>`
          : ""
      }
    </div>
    ${partialNote}
    <p class="sr-only" id="weeklyAnnounce" role="status">${esc(t("Showing week {range}, {status}.", { range, status: weeklyStatusLabel(status) }))}</p>
  </section>`
}
function weeklyGlance(report, metrics, errors) {
  const rows = [
    { key: "averageKg", icon: "weight", label: t("Weight"), color: "", target: "weekly-weight", tabHref: "#weight" },
    { key: "averageKcal", icon: "meals", label: t("Nutrition"), color: "gold", target: "weekly-nutrition", tabHref: "#meals" },
    { key: "sessions", icon: "workouts", label: t("Workouts"), color: "blue", target: "weekly-workouts", tabHref: "#overview" },
    { key: "adherence", icon: "medications", label: t("Medications"), color: "", target: "weekly-medications", tabHref: "#medications" },
    { key: "reports", icon: "labs", label: t("Laboratory"), color: "purple", target: "weekly-labs", tabHref: "#labs" },
  ]
  const domainByKey = {
    averageKg: "weight",
    averageKcal: "nutrition",
    sessions: "workouts",
    adherence: "medications",
    reports: "labs",
  }
  return `<section class="card rows weeklyGlance" id="weekly-glance" aria-labelledby="weeklyGlanceTitle">
    ${head("overview", `<span id="weeklyGlanceTitle">${esc(t("At a glance"))}</span>`, "", `<span class="badge">${esc(t("Selected week"))}</span>`)}
    <div class="glanceHeader" aria-hidden="true"><span>${esc(t("Domain"))}</span><span>${esc(t("Current"))}</span><span>${esc(t("Comparison"))}</span><span>${esc(t("Change"))}</span><span>${esc(t("Coverage"))}</span></div>
    ${rows
      .map((row) => {
        const metric = metrics[row.key]
        const info = metricRowComparison(metric, report)
        const adherence = info.adherence
        const domain = domainByKey[row.key]
        const domainError = errors[domain] ? reasonLabel(errors[domain]) : ""
        const missing = info.current ? "" : domainError || metricReasonText(metric) || t("Not recorded")
        const changeCell = info.change
          ? `<span class="delta ${info.change.direction}">${info.change.direction === "increase" ? icon("up", 14) : info.change.direction === "decrease" ? icon("down", 14) : ""}${esc(info.change.text)}${info.change.relative ? ` <span class="deltaRel">${esc(info.change.relative)}</span>` : ""}</span>${adherence?.compared && adherence.changeLabel ? `<span class="fine">${esc(adherence.changeLabel)}</span>` : ""}`
          : domainError && !info.current
            ? `<span class="fine">${esc(domainError)}</span>`
            : metricReasonText(metric)
              ? `<span class="fine">${esc(metricReasonText(metric))}</span>`
              : `<span class="fine">${esc(t("No change shown"))}</span>`
        const coverage = [info.coverage, info.contributing].filter(Boolean).join(" · ")
        const adherenceNotes = [adherence?.detail, adherence?.overall].filter(Boolean).join(" · ")
        const currentHtml = info.current
          ? `<b>${esc(info.current)}</b>${adherence?.currentLabel ? `<span class="fine">${esc(adherence.currentLabel)}</span>` : ""}${adherenceNotes ? `<span class="fine">${esc(adherenceNotes)}</span>` : ""}`
          : `<span class="fine">${esc(missing)}</span>`
        return `<div class="glanceRow">
          <span class="glanceDomain">${tile(row.icon, row.color)}<span>${esc(row.label)}</span></span>
          <span class="glanceCell" data-label="${esc(t("Current"))}">${currentHtml}</span>
          <span class="glanceCell" data-label="${esc(t("Comparison"))}">${info.previous ? esc(info.previous) : `<span class="fine">${esc(t("Unavailable"))}</span>`}</span>
          <span class="glanceCell" data-label="${esc(t("Change"))}">${changeCell}</span>
          <span class="glanceCell glanceCoverage" data-label="${esc(t("Coverage"))}">${coverage ? esc(coverage) : `<span class="fine">—</span>`}</span>
          <button type="button" class="link glanceLink" data-scroll="${row.target}" aria-label="${esc(t("Details for {domain}", { domain: row.label }))}">${esc(t("Details"))} ${icon("arrow", 15)}</button>
        </div>`
      })
      .join("")}
  </section>`
}
function weeklyUnavailableCard(iconName, title, color, sectionId, message) {
  return `<section class="card weeklySection" id="${sectionId}" aria-labelledby="${sectionId}Title">
    ${head(iconName, `<span id="${sectionId}Title">${esc(title)}</span>`, color, "")}
    <div class="empty sectionError" role="status">${esc(message)}<button type="button" class="action" data-weekly-retry="1">${esc(t("Try again"))}</button></div>
  </section>`
}
function weeklyBaselineWarning(domain, errors) {
  if (!errors[domain]) return ""
  const message = t("Some comparison data for this section was unavailable ({reason}).", { reason: reasonLabel(errors[domain]) })
  return `<p class="notice" role="status">${esc(message)}</p>`
}
function weeklyTrendWarnings(report) {
  const list = Array.isArray(report?.trendErrors) ? report.trendErrors : []
  const reasons = []
  for (const raw of list) {
    if (typeof raw !== "string" || !raw) continue
    const dot = raw.indexOf(".")
    const reason = dot > 0 ? raw.slice(dot + 1) : raw
    const labelText = reasonLabel(reason)
    if (!reasons.includes(labelText)) reasons.push(labelText)
  }
  return reasons
    .map((reason) => {
      const message = t("Some comparison data for this section was unavailable ({reason}).", { reason })
      return `<p class="notice" role="status">${esc(message)}</p>`
    })
    .join("")
}
function dailyMeanMap(list) {
  const out = {}
  for (const item of list || []) if (item && item.date) out[item.date] = item
  return out
}
function weeklyWeight(report, metrics, errors) {
  const weight = report.weight
  if (!weight) return weeklyUnavailableCard("weight", t("Weight"), "", "weekly-weight", t("Weight summary is unavailable for this week: {reason}", { reason: weeklyDomainMissing("weight", errors) }))
  const period = report.period || {}
  const elapsed = Number(period.elapsedDays) || 0
  const metric = metrics.averageKg
  const days = weeklyDays(period)
  const dailyMap = dailyMeanMap(weight.daily)
  const weightPoints = days.map((date) => {
    const entry = dailyMap[date]
    const future = isFutureDay(date, period)
    const value = entry && hasValue(entry.averageKg) ? entry.averageKg : null
    const count = entry ? Number(entry.count) : 0
    const display = value !== null ? `${number(value)} kg (${count === 1 ? t("{count} reading", { count }) : t("{count} readings", { count })})` : future ? t("Future day") : t("No measurement")
    return {
      label: `${weekdayShort(date)} ${date.slice(8)}`,
      shortLabel: `${weekdayShort(date)}`,
      fullLabel: date,
      value,
      display,
      tooltip: `${weekdaySlot(date)} · ${display}`,
      tooltipLabel: display,
    }
  })
  const first = weight.first,
    last = weight.last,
    low = weight.lowest,
    high = weight.highest
  const readingMeta = (reading) =>
    reading
      ? `<span class="measureMeta">${esc(date(zonedDate(reading.loggedAtMs, period.timeZone)))} ${esc(zonedTime(reading.loggedAtMs, period.timeZone))}</span>`
      : ""
  const changeText =
    weight.changeKg === null || weight.changeKg === undefined
      ? t("Not available")
      : `${signedNumber(weight.changeKg)} kg`
  const chart = chartBlock("weight-daily", {
    title: t("Daily average weight in kilograms, Monday through Sunday"),
    summary: t("Daily average recorded weight for {range}. Each measured day shows the mean of its readings; days without measurements are gaps.", {
      range: formatRange(period.weekStart, period.weekEndInclusive),
    }),
    emptyText: t("No daily weight data for this week."),
    columns: [t("Day"), t("Average weight"), t("Readings")],
    tableRows: days.map((date, i) => [weekdaySlot(date), weightPoints[i].display, dailyMap[date] ? String(dailyMap[date].count) : t("Not recorded")]),
    points: weightPoints,
    kind: "line",
    color: "#15936f",
    yFormat: (v) => number(v),
  })
  const emptyWeek = weight.count === 0
  return `<section class="card weeklySection" id="weekly-weight" aria-labelledby="weekly-weightTitle">
    ${head("weight", `<span id="weekly-weightTitle">${esc(t("Weight"))}</span>`, "", `<span class="badge">${esc(t("{days}/{elapsed} days · {count} readings", { days: weight.days, elapsed, count: weight.count }))}</span>`)}
    ${weeklyBaselineWarning("weight", errors)}
    ${
      emptyWeek
        ? `${empty(esc(t("No weight measurements recorded this week.")))}<p class="fine weeklyNote">${esc(t("Weekly averages use the mean of each measured day's readings, so days with more readings do not dominate. Weight measurements alone do not establish changes in body composition."))}</p>`
        : `<div class="weeklyHero">
            <div><p class="kicker">${esc(t("Average recorded weight"))}</p><div class="value"><strong>${number(weight.averageKg)}</strong><span>kg</span>${deltaHtml(metric)}</div>
            ${comparisonPreviousLine(metric)}</div>
          </div>
          <div class="metricGrid">
            <div class="metricBox"><span>${esc(t("First measurement"))}</span><b>${first ? `${number(first.kg)} kg` : t("Not available")}</b>${first ? `<small>${readingMeta(first)}</small>` : ""}</div>
            <div class="metricBox"><span>${esc(t("Last measurement"))}</span><b>${last ? `${number(last.kg)} kg` : t("Not available")}</b>${last ? `<small>${readingMeta(last)}</small>` : ""}</div>
            <div class="metricBox"><span>${esc(t("First-to-last change"))}</span><b>${esc(changeText)}</b><small>${esc(t("Requires at least two readings"))}</small></div>
            <div class="metricBox"><span>${esc(t("Lowest reading"))}</span><b>${low ? `${number(low.kg)} kg` : t("Not available")}</b>${low ? `<small>${readingMeta(low)}</small>` : ""}</div>
            <div class="metricBox"><span>${esc(t("Highest reading"))}</span><b>${high ? `${number(high.kg)} kg` : t("Not available")}</b>${high ? `<small>${readingMeta(high)}</small>` : ""}</div>
            <div class="metricBox"><span>${esc(t("Measured days"))}</span><b>${weight.days}/${elapsed}</b><small>${esc(t("{count} readings", { count: weight.count }))}</small></div>
          </div>
          <p class="fine weeklyNote">${esc(t("Weekly average uses one mean per measured day; first, last, lowest and highest use raw readings ordered by time. Weight measurements alone do not establish changes in body composition."))}</p>
          ${chart}`
    }
  </section>`
}
function weeklyNutrition(report, metrics, errors) {
  const nutrition = report.nutrition
  if (!nutrition)
    return weeklyUnavailableCard("meals", t("Nutrition"), "gold", "weekly-nutrition", t("Nutrition summary is unavailable for this week: {reason}", { reason: weeklyDomainMissing("nutrition", errors) }))
  const period = report.period || {}
  const elapsed = Number(period.elapsedDays) || Number(nutrition.elapsedDays) || 0
  const metric = metrics.averageKcal
  const total = nutrition.total
  const totalNutrition = total?.nutrition
  const emptyWeek = Number(nutrition.meals) === 0
  const days = weeklyDays(period)
  const dailyMap = dailyMeanMap(nutrition.daily)
  const dayPoint = (date, field) => {
    const entry = dailyMap[date]
    const future = isFutureDay(date, period)
    const value = entry && hasValue(entry[field]) ? Number(entry[field]) : null
    const meals = entry ? Number(entry.meals) || 0 : 0
    const display =
      value !== null
        ? field === "kcal"
          ? `${number(value)} kcal (${meals === 1 ? t("{count} meal", { count: meals }) : t("{count} meals", { count: meals })})`
          : `${number(value)} g (${meals === 1 ? t("{count} meal", { count: meals }) : t("{count} meals", { count: meals })})`
        : future
          ? t("Future day")
          : meals > 0
            ? t("Not recorded")
            : t("No meals recorded")
    return {
      label: `${weekdayShort(date)} ${date.slice(8)}`,
      shortLabel: weekdayShort(date),
      fullLabel: date,
      value,
      display,
      tooltip: `${weekdaySlot(date)} · ${display}`,
      partial: meals > 0 && value === null,
    }
  }
  const kcalPoints = days.map((date) => dayPoint(date, "kcal"))
  const proteinPoints = days.map((date) => dayPoint(date, "protein"))
  const kcalChart = chartBlock("nutrition-kcal", {
    title: t("Daily recorded calories, Monday through Sunday"),
    summary: t("Daily recorded calories for {range}. Days without meal records are gaps, not zero.", {
      range: formatRange(period.weekStart, period.weekEndInclusive),
    }),
    emptyText: t("No daily calorie data for this week."),
    columns: [t("Day"), t("Calories"), t("Meals")],
    tableRows: days.map((date) => {
      const entry = dailyMap[date]
      const p = kcalPoints[days.indexOf(date)]
      return [`${weekdaySlot(date)}`, p.display, entry ? String(entry.meals ?? 0) : t("Not recorded")]
    }),
    points: kcalPoints,
    kind: "bar",
    color: "#c9792e",
    yFormat: (v) => number(v),
  })
  const proteinChart = chartBlock("nutrition-protein", {
    title: t("Daily recorded protein in grams, Monday through Sunday"),
    summary: t("Daily recorded protein for {range}. Days without meal records are gaps, not zero.", {
      range: formatRange(period.weekStart, period.weekEndInclusive),
    }),
    emptyText: t("No daily protein data for this week."),
    columns: [t("Day"), t("Protein"), t("Meals")],
    tableRows: days.map((date) => {
      const entry = dailyMap[date]
      const p = proteinPoints[days.indexOf(date)]
      return [`${weekdaySlot(date)}`, p.display, entry ? String(entry.meals ?? 0) : t("Not recorded")]
    }),
    points: proteinPoints,
    kind: "bar",
    color: "#4f7ab5",
    yFormat: (v) => number(v),
  })
  const avgRows = [
    ["averageProtein", t("Protein"), metrics.averageProtein],
    ["averageCarbs", t("Carbohydrates"), metrics.averageCarbs],
    ["averageFat", t("Fat"), metrics.averageFat],
  ]
  const macros = nutrition.macros
  const macroRow = (labelText, percent, color) =>
    hasValue(percent)
      ? `<div class="macroRow"><span class="macroLabel"><i class="dot" style="background:${color}"></i>${esc(labelText)}</span><span class="macroBar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, Number(percent) || 0))}%;background:${color}"></span></span><b>${esc(medNumber(number(percent)))}%</b></div>`
      : ""
  const optionalNutrients = [
    ["fiber", t("Fiber")],
    ["sugar", t("Sugar")],
    ["saturatedFat", t("Saturated fat")],
    ["salt", t("Salt")],
  ]
  const dayLinks = days
    .map((date) => {
      if (!weeklyDayElapsed(date, period)) return `<span class="dayLink disabled" aria-disabled="true">${esc(weekdayShort(date))} ${esc(date.slice(8))}<small>${esc(t("Future day"))}</small></span>`
      const entry = dailyMap[date]
      const count = entry ? Number(entry.meals) || 0 : 0
      const detail = count > 0 ? (count === 1 ? t("{count} meal", { count }) : t("{count} meals", { count })) : t("Open diary")
      return `<a class="dayLink" href="${dayHref("meals", date, period.weekStart)}" aria-label="${esc(t("Open meal diary for {date}", { date: weekdaySlot(date) }))}">${esc(weekdayShort(date))} ${esc(date.slice(8))}<small>${esc(detail)}</small></a>`
    })
    .join("")
  const frequencies = Array.isArray(nutrition.frequencies) ? nutrition.frequencies.slice(0, 8) : []
  return `<section class="card weeklySection" id="weekly-nutrition" aria-labelledby="weekly-nutritionTitle">
    ${head("meals", `<span id="weekly-nutritionTitle">${esc(t("Nutrition"))}</span>`, "gold", `<span class="badge">${esc(t("{meals} meals · {days}/{elapsed} days", { meals: nutrition.meals, days: nutrition.days, elapsed }))}</span>`)}
    ${weeklyBaselineWarning("nutrition", errors)}
    ${
      emptyWeek
        ? `${empty(esc(t("No meal records this week.")))}<p class="fine weeklyNote">${esc(t("Unlogged days are treated as unknown, not as zero calories. A day with one recorded meal is not assumed to represent a complete day of eating."))}</p>${chartBlock("nutrition-kcal", {
            title: t("Daily recorded calories, Monday through Sunday"),
            summary: t("Daily recorded calories for {range}. Days without meal records are gaps, not zero.", { range: formatRange(period.weekStart, period.weekEndInclusive) }),
            emptyText: t("No daily calorie data for this week."),
            columns: [t("Day"), t("Calories"), t("Meals")],
            tableRows: days.map((date) => [weekdaySlot(date), t("Not recorded"), "0"]),
            points: kcalPoints,
            kind: "bar",
            color: "#c9792e",
            yFormat: (v) => number(v),
          })}`
        : `<div class="weeklyHero">
            <div><p class="kicker">${esc(t("Average recorded calories per recorded day"))}</p><div class="value"><strong>${number(nutrition.averageKcal)}</strong><span>kcal</span>${deltaHtml(metric)}</div>${comparisonPreviousLine(metric)}${nutrition.estimated ? `<span class="badge">${esc(t("Estimated"))}</span>` : ""}</div>
          </div>
          <p class="fine weeklyNote">${esc(t("Averages use recorded days as the denominator; unlogged days are unknown and are not treated as zero calories. A day with one recorded meal is not assumed to be complete."))}</p>
          <div class="metricGrid">
            <div class="metricBox"><span>${esc(t("Weekly recorded calories"))}</span><b>${totalNutrition && hasValue(totalNutrition.kcal) ? `${number(totalNutrition.kcal)} kcal` : t("Not available")}</b><small>${total?.estimated ? esc(t("Includes estimated values")) : ""}</small></div>
            <div class="metricBox"><span>${esc(t("Days with meal records"))}</span><b>${nutrition.days}/${elapsed}</b><small>${esc(t("{count} meals", { count: nutrition.meals }))}</small></div>
            <div class="metricBox"><span>${esc(t("Average across elapsed days"))}</span><b>${hasValue(nutrition.calendarAverageKcal) ? `${number(nutrition.calendarAverageKcal)} kcal` : t("Unavailable")}</b><small>${esc(hasValue(nutrition.calendarAverageKcal) ? t("Every elapsed day has meal records") : t("Not every elapsed day has meal records"))}</small></div>
            <div class="metricBox"><span>${esc(t("Weekly recorded protein"))}</span><b>${totalNutrition && hasValue(totalNutrition.protein) ? `${number(totalNutrition.protein)} g` : t("Not available")}</b></div>
            <div class="metricBox"><span>${esc(t("Weekly recorded carbohydrates"))}</span><b>${totalNutrition && hasValue(totalNutrition.carbs) ? `${number(totalNutrition.carbs)} g` : t("Not available")}</b></div>
            <div class="metricBox"><span>${esc(t("Weekly recorded fat"))}</span><b>${totalNutrition && hasValue(totalNutrition.fat) ? `${number(totalNutrition.fat)} g` : t("Not available")}</b></div>
          </div>
          <div class="subSection">
            <h3>${esc(t("Averages per recorded day"))}</h3>
            <div class="nutrientLines">${avgRows
              .map(([key, labelText, m]) => {
                const value = m ? formatMetricValue(key, m.current) : null
                return `<div class="between nutrientLine"><span>${esc(labelText)}</span><span class="nutrientValue">${value ? `<b>${esc(value)}</b>` : `<span class="fine">${esc(m ? metricReasonText(m) : t("Unavailable"))}</span>`} ${deltaHtml(m)}</span></div>`
              })
              .join("")}</div>
            <p class="fine">${esc(t("All per-day averages share the number of recorded days as the denominator."))}</p>
          </div>
          <div class="subSection">
            <h3>${esc(t("Optional recorded nutrients"))}</h3>
            <div class="chipRow">${optionalNutrients
              .map(([key, labelText]) => `<span class="chip"><span>${esc(labelText)}</span><b>${totalNutrition && hasValue(totalNutrition[key]) ? `${number(totalNutrition[key])} g` : esc(t("Not recorded"))}</b></span>`)
              .join("")}</div>
          </div>
          <div class="subSection">
            <h3>${esc(t("Approximate macronutrient distribution"))}${macros?.approximate ? ` <span class="badge">${esc(t("Approximate"))}</span>` : ""}</h3>
            ${macros ? `<div class="macroList">${macroRow(t("Protein"), macros.proteinPercent, "#239875")}${macroRow(t("Carbohydrates"), macros.carbsPercent, "#f2a35e")}${macroRow(t("Fat"), macros.fatPercent, "#9b85d6")}</div>` : `<p class="fine">${esc(t("Macronutrient distribution is unavailable."))}</p>`}
            <p class="fine">${esc(t("Approximate energy split using 4, 4 and 9 kcal per gram; reported calories are not used as the denominator."))}</p>
          </div>
          <div class="subSection">
            <h3>${esc(t("Daily charts"))}</h3>
            ${kcalChart}
            ${proteinChart}
          </div>
          <div class="subSection">
            <h3>${esc(t("Meal diary by day"))}</h3>
            <div class="dayLinks">${dayLinks}</div>
          </div>
          <div class="subSection">
            <h3>${esc(t("Most frequently recorded foods and meals"))}</h3>
            ${
              frequencies.length
                ? `<ol class="frequencyList">${frequencies
                    .map(
                      (item) =>
                        `<li><span class="grow">${esc(item.name)}</span><span class="fine">${esc(item.stream === "recipe" ? t("Recipe") : t("Ingredient"))}</span><b>${item.meals === 1 ? esc(t("{count} meal", { count: item.meals })) : esc(t("{count} meals", { count: item.meals }))}</b><small>${item.days === 1 ? esc(t("{count} day", { count: item.days })) : esc(t("{count} days", { count: item.days }))}</small></li>`,
                    )
                    .join("")}</ol>`
                : `<p class="fine">${esc(t("No repeated foods or meals recorded."))}</p>`
            }
          </div>`
    }
  </section>`
}
function weeklyWorkouts(report, metrics, errors) {
  const workouts = report.workouts
  if (!workouts)
    return weeklyUnavailableCard("workouts", t("Workouts"), "blue", "weekly-workouts", t("Workout summary is unavailable for this week: {reason}", { reason: weeklyDomainMissing("workouts", errors) }))
  const period = report.period || {}
  const elapsed = Number(period.elapsedDays) || 0
  const sessionsMetric = metrics.sessions
  const emptyWeek = Number(workouts.sessions) === 0
  const kinds = workouts.kinds || {}
  const efforts = workouts.efforts || {}
  const loads = workouts.loads || {}
  const kindLabels = { simple: "Simple workout", strength: "Strength workout", cardio: "Cardio workout", mixed: "Mixed workout" }
  const effortLabels = { simple: "Simple effort", strength: "Strength effort", cardio: "Cardio effort" }
  const loadLabels = { bodyweight: "Bodyweight", external: "External load", added: "Added load", assisted: "Assisted" }
  const countList = (map, labels) =>
    Object.entries(map)
      .filter(([, count]) => Number(count) > 0)
      .map(([key, count]) => `<span class="chip"><span>${esc(t(labels[key] || key))}</span><b>${number(count)}</b></span>`)
      .join("")
  const dayMap = dailyMeanMap(workouts.daily)
  const timelineMap = {}
  for (const dayEntry of workouts.timeline || []) if (dayEntry?.date) timelineMap[dayEntry.date] = dayEntry.sessions || []
  const days = weeklyDays(period)
  const timelineRows = days
    .map((date) => {
      const future = isFutureDay(date, period)
      const daySummary = dayMap[date]
      const sessions = timelineMap[date] || []
      if (future)
        return `<div class="timelineDay future"><span class="timelineDate">${esc(weekdayShort(date))} ${esc(date.slice(8))}</span><span class="fine">${esc(t("Future day"))}</span></div>`
      if (!sessions.length && !(daySummary && Number(daySummary.sessions) > 0))
        return `<div class="timelineDay"><span class="timelineDate">${esc(weekdayShort(date))} ${esc(date.slice(8))}</span><span class="fine">${esc(t("No workout recorded"))}</span><a class="link" href="${dayHref("workouts", date, period.weekStart)}" aria-label="${esc(t("Open workout diary for {date}", { date: weekdaySlot(date) }))}">${esc(t("Open diary"))}</a></div>`
      const sessionHtml = sessions
        .map((session) => {
          const kindLabel = t(kindLabels[session.kind] || "Workout")
          const meta = []
          if (session.time) meta.push(session.time)
          if (hasValue(session.durationSeconds)) meta.push(durationText(session.durationSeconds))
          else meta.push(t("Duration not recorded"))
          if (hasValue(session.distanceM)) meta.push(`${number(session.distanceM)} m`)
          if (Number(session.sets) > 0) meta.push(t("{count} sets", { count: session.sets }))
          if (Number(session.setsWithReps) > 0) meta.push(t("{reps} reps in {sets}/{totalSets} sets", { reps: session.reps, sets: session.setsWithReps, totalSets: session.sets }))
          return `<div class="timelineSession"><b>${esc(kindLabel)}</b><small>${esc(meta.join(" · "))}</small></div>`
        })
        .join("")
      return `<div class="timelineDay"><span class="timelineDate">${esc(weekdayShort(date))} ${esc(date.slice(8))}</span><div class="timelineSessions grow">${sessionHtml}</div><a class="link" href="${dayHref("workouts", date, period.weekStart)}" aria-label="${esc(t("Open workout diary for {date}", { date: weekdaySlot(date) }))}">${esc(t("Open diary"))}</a></div>`
    })
    .join("")
  const frequencyList = Array.isArray(workouts.frequencies) ? workouts.frequencies.slice(0, 8) : []
  const durationMetric = metrics.durationSeconds
  const distanceMetric = metrics.distanceM
  return `<section class="card weeklySection" id="weekly-workouts" aria-labelledby="weekly-workoutsTitle">
    ${head("workouts", `<span id="weekly-workoutsTitle">${esc(t("Workouts"))}</span>`, "blue", `<span class="badge">${esc(t("{sessions} sessions · {days}/{elapsed} days", { sessions: workouts.sessions, days: workouts.days, elapsed }))}</span>`)}
    ${weeklyBaselineWarning("workouts", errors)}
    ${
      emptyWeek
        ? `${empty(esc(t("No workout sessions recorded this week.")))}<p class="fine weeklyNote">${esc(t("A day without a recorded workout is described as not recorded, not as a rest day."))}</p>`
        : `<div class="weeklyHero"><div><p class="kicker">${esc(t("Completed workout sessions"))}</p><div class="value"><strong>${number(workouts.sessions)}</strong>${deltaHtml(sessionsMetric)}</div>${comparisonPreviousLine(sessionsMetric)}</div></div>
          <p class="fine weeklyNote">${esc(t("A day without a recorded workout is described as not recorded, not as a rest day. Missing duration is never treated as zero."))}</p>
          <div class="metricGrid">
            <div class="metricBox"><span>${esc(t("Distinct workout days"))}</span><b>${workouts.days}/${elapsed}</b></div>
            <div class="metricBox"><span>${esc(t("Known training duration"))}</span><b>${hasValue(workouts.durationSeconds) ? esc(durationText(workouts.durationSeconds)) : esc(t("Not recorded"))}</b><small>${esc(t("{known}/{total} sessions with known duration", { known: workouts.knownDurations, total: workouts.sessions }))} ${deltaHtml(durationMetric)}</small></div>
            <div class="metricBox"><span>${esc(t("Average known session duration"))}</span><b>${hasValue(workouts.averageDurationSeconds) ? esc(durationText(workouts.averageDurationSeconds)) : esc(t("Not recorded"))}</b><small>${esc(t("Divides by sessions with a recorded duration only"))}</small></div>
            <div class="metricBox"><span>${esc(t("Recorded cardio distance"))}</span><b>${hasValue(workouts.distanceM) ? `${number(workouts.distanceM)} m` : esc(t("Not recorded"))}</b><small>${esc(t("{known}/{total} sessions with recorded distance", { known: workouts.knownDistances, total: workouts.sessions }))} ${deltaHtml(distanceMetric)}</small></div>
            <div class="metricBox"><span>${esc(t("Strength sets"))}</span><b>${number(workouts.sets)}</b><small>${esc(t("{reps} known reps across {sets}/{totalSets} sets", { reps: workouts.reps, sets: workouts.setsWithReps, totalSets: workouts.sets }))}</small></div>
            <div class="metricBox"><span>${esc(t("Recorded load kinds"))}</span>${Object.values(loads).some((v) => Number(v) > 0) ? `<div class="chipRow compact">${countList(loads, loadLabels)}</div>` : `<b>${esc(t("Not recorded"))}</b>`}<small>${esc(t("Load kinds are kept separate and not summed."))}</small></div>
          </div>
          <div class="subSection">
            <h3>${esc(t("Activity breakdown"))}</h3>
            <div class="chipRow">${countList(kinds, kindLabels) || `<span class="fine">${esc(t("No sessions recorded"))}</span>`}</div>
            <p class="fine">${esc(t("Sessions are counted by declared workout kind; effort types are counted separately."))}</p>
            <div class="chipRow">${countList(efforts, effortLabels)}</div>
          </div>
          <div class="subSection">
            <h3>${esc(t("Most frequently performed exercises"))}</h3>
            ${
              frequencyList.length
                ? `<ol class="frequencyList">${frequencyList
                    .map(
                      (item) =>
                        `<li><span class="grow">${esc(item.name)}</span><b>${esc(t("{count} occurrences", { count: item.occurrences }))}</b><small>${esc(t("{count} days", { count: item.days }))}</small></li>`,
                    )
                    .join("")}</ol>`
                : `<p class="fine">${esc(t("No exercise names recorded."))}</p>`
            }
            <p class="fine">${esc(t("Exercise names are grouped by exact recorded name. Personal records are not inferred because exercise names are free text."))}</p>
          </div>
          <div class="subSection">
            <h3>${esc(t("Day-by-day timeline"))}</h3>
            <div class="timelineList">${timelineRows}</div>
          </div>`
    }
  </section>`
}
function weeklyMedications(report, metrics, errors) {
  const med = report.medications
  if (!med)
    return weeklyUnavailableCard("medications", t("Medications and supplements"), "", "weekly-medications", t("Medication summary is unavailable for this week: {reason}", { reason: weeklyDomainMissing("medications", errors) }))
  const period = report.period || {}
  const metric = metrics.adherence
  const overallPercent =
    med.adherencePercent != null
      ? `${medNumber(String(med.adherencePercent).replace("%", ""))}%`
      : med.adherence != null
        ? `${number(med.adherence)}%`
        : null
  const comparedCurrent = metric ? formatMetricValue("adherence", metric.current) : null
  const comparedPrevious = metric ? formatMetricValue("adherence", metric.previous) : null
  const comparedCoverage = metric
    ? [
        hasValue(metric.coverage) ? t("Expected doses: {count}", { count: metric.coverage }) : "",
        hasValue(metric.sampleSize) ? t("Taken doses: {count}", { count: metric.sampleSize }) : "",
        hasValue(metric.commonRegimens) ? t("Common regimens: {count}", { count: metric.commonRegimens }) : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : ""
  const overallCounts = t("{taken} of {expected} elapsed scheduled doses taken", { taken: med.taken, expected: med.expected })
  const hasCommonComparison = Number(metric?.commonRegimens) > 0
  const nameById = Object.fromEntries((med.regimens || []).map((r) => [r.id, r.name]))
  const courseNames = (ids) => (ids || []).map((id) => nameById[id] || id).join(", ")
  const starts = med.coursesStarted || []
  const completes = med.coursesCompleted || []
  const regimenRows = (med.regimens || [])
    .map((reg) => {
      const progress = reg.progress || {}
      const percentText = reg.adherencePercent != null ? `${medNumber(reg.adherencePercent)}%` : reg.adherence != null ? `${medNumber(number(reg.adherence))}%` : null
      const percentValue = reg.adherence != null ? Number(reg.adherence) : reg.adherencePercent != null ? Number(String(reg.adherencePercent).replace(",", ".")) : null
      const progressText = [
        progress.totalExpected != null
          ? t("{taken} of {total} course doses taken", { taken: progress.taken, total: progress.totalExpected })
          : t("{taken} taken with no fixed course end", { taken: progress.taken }),
        progress.elapsedExpected != null
          ? t("{elapsed} elapsed doses as of this report", { elapsed: progress.elapsedExpected })
          : "",
        progress.remaining != null ? t("{remaining} remaining", { remaining: progress.remaining }) : "",
      ]
        .filter(Boolean)
        .join(" · ")
      const started = reg.startedThisWeek ? `<span class="badge">${esc(t("Started this week"))}</span>` : ""
      const completed = reg.completedThisWeek ? `<span class="badge">${esc(t("Completed this week"))}</span>` : ""
      return `<div class="regimenRow">
        <div class="regimenHead"><div class="grow"><b>${esc(reg.name)}</b>${reg.strength ? ` <span class="muted">${esc(reg.strength)}</span>` : ""}<div class="chipRow compact"><span class="badge">${esc(t(medCategories[reg.category] || "") || reg.category)}</span><span class="badge">${esc(t(medSources[reg.source] || "") || reg.source)}</span>${started}${completed}</div></div>
          <div class="regimenAdherence">${percentText ? `<b>${esc(percentText)}</b><small>${esc(t("recorded adherence"))}</small>` : `<span class="fine">${esc(reg.expected === 0 ? t("No elapsed scheduled doses") : t("Unavailable"))}</span>`}</div>
        </div>
        <p class="fine">${doseText(reg.dose)} · ${esc(scheduleSummary(reg.schedule))} · ${esc(reg.timeZone)}</p>
        <p class="fine">${reg.endsOn ? `${esc(date(reg.startsOn))} – ${esc(date(reg.endsOn))}` : `${esc(t("Started"))} ${esc(date(reg.startsOn))}`}</p>
        <div class="medStats medStatsCompact">
          <div class="medStat"><span>${esc(t("Elapsed scheduled doses"))}</span><strong>${reg.expected}</strong></div>
          <div class="medStat"><span>${esc(t("Taken"))}</span><strong>${reg.taken}</strong></div>
          <div class="medStat"><span>${esc(t("Skipped"))}</span><strong>${reg.skipped}</strong></div>
          <div class="medStat"><span>${esc(t("No recorded outcome"))}</span><strong>${reg.unlogged}</strong></div>
        </div>
        ${progressText ? `<p class="fine">${esc(progressText)}</p>` : ""}
        ${percentValue != null ? `<div class="progress" role="progressbar" aria-label="${esc(t("Recorded adherence"))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0, Math.min(100, percentValue))}"><span style="width:${Math.max(0, Math.min(100, percentValue))}%"></span></div>` : ""}
        ${Number(reg.upcoming) > 0 ? `<p class="fine">${esc(t("{count} future scheduled doses on this regimen are not counted as elapsed.", { count: reg.upcoming }))}${Number(reg.upcomingTaken) > 0 || Number(reg.upcomingSkipped) > 0 ? ` ${esc(t("{taken} taken and {skipped} skipped outcomes were recorded early on future-scheduled doses.", { taken: reg.upcomingTaken, skipped: reg.upcomingSkipped }))}` : ""}</p>` : ""}
      </div>`
    })
    .join("")
  const standalone = Array.isArray(med.standalone)
    ? med.standalone.filter((item) => item && typeof item === "object" && (item.name || item.id))
    : []
  const standaloneRows = standalone
    .map((item) => {
      const category = item.category ? t(medCategories[item.category] || "") || item.category : ""
      const dose = item.dose ? doseText(item.dose) : ""
      const meta = [dose, category].filter(Boolean).join(" · ")
      const revision = item.revision != null ? `<span class="badge">${esc(t("Revision"))} ${esc(item.revision)}</span>` : ""
      const id = item.id ? ` <code>${esc(item.id)}</code>` : ""
      const dayLink = item.date
        ? ` <a class="link" href="${dayHref("medications", item.date, period.weekStart)}" aria-label="${esc(t("Open diary"))}">${esc(t("Open diary"))}</a>`
        : ""
      return `<div class="regimenRow" data-standalone-id="${esc(item.id || "")}">
        <div class="regimenHead"><div class="grow"><b>${esc(item.name || item.id || "")}</b><div class="chipRow compact"><span class="badge">${esc(t("Taken"))}</span>${category ? `<span class="badge">${esc(category)}</span>` : ""}</div></div>
          <span class="fine">${item.date ? esc(date(item.date)) : ""}</span></div>
        ${meta ? `<p class="fine">${esc(meta)}</p>` : ""}
        ${revision || id ? `<p class="fine">${revision}${id}${dayLink}</p>` : dayLink ? `<p class="fine">${dayLink.trim()}</p>` : ""}
      </div>`
    })
    .join("")
  return `<section class="card weeklySection" id="weekly-medications" aria-labelledby="weekly-medicationsTitle">
    ${head("medications", `<span id="weekly-medicationsTitle">${esc(t("Medications and supplements"))}</span>`, "", `<span class="badge">${esc(t("{expected} elapsed · {taken} taken", { expected: med.expected, taken: med.taken }))}</span>`)}
    ${weeklyBaselineWarning("medications", errors)}
    <div class="weeklyHero"><div><p class="kicker">${esc(t("Overall recorded adherence"))}</p><div class="value">${overallPercent != null ? `<strong>${esc(medNumber(String(overallPercent).replace("%", "")))}</strong><span>%</span>` : `<span class="fine">${esc(med.expected === 0 ? t("No elapsed scheduled doses") : t("Unavailable"))}</span>`}</div><p class="fine weeklyCompare">${esc(overallCounts)}</p></div></div>
    ${
      hasCommonComparison
        ? `<div class="metricGrid medicationCompare">
      <div class="metricBox">
        <span>${esc(t("Compared adherence (common regimens)"))}</span>
        <b>${comparedCurrent ? esc(comparedCurrent) : esc(metricReasonText(metric) || t("Unavailable"))}</b>
        <small>${deltaHtml(metric)} ${comparedPrevious ? esc(t("Compared with {value}", { value: comparedPrevious })) : ""}${!comparedCurrent && metricReasonText(metric) ? esc(metricReasonText(metric)) : ""}</small>
        <small>${esc(comparedCoverage || t("Unavailable"))}</small>
      </div>
    </div>`
        : ""
    }
    <p class="fine weeklyNote">${esc(t("Recorded adherence is taken doses divided by elapsed scheduled doses. Unrecorded doses are not called missed, and future scheduled doses are never counted as overdue or elapsed."))}</p>
    <div class="medStats">
      <div class="medStat"><span>${esc(t("Elapsed scheduled doses"))}</span><strong>${med.expected}</strong></div>
      <div class="medStat"><span>${esc(t("Taken"))}</span><strong>${med.taken}</strong></div>
      <div class="medStat"><span>${esc(t("Skipped"))}</span><strong>${med.skipped}</strong></div>
      <div class="medStat"><span>${esc(t("No recorded outcome"))}</span><strong>${med.unlogged}</strong></div>
    </div>
    <p class="fine">${esc(t("Future scheduled doses: {count}. These are not counted as elapsed or overdue.", { count: med.upcoming }))}${
      Number(med.upcomingTaken) > 0 || Number(med.upcomingSkipped) > 0 || Number(med.upcomingUnlogged) > 0
        ? ` ${esc(t("Early outcomes on future-scheduled doses: {taken} taken, {skipped} skipped, {unlogged} unlogged.", { taken: med.upcomingTaken, skipped: med.upcomingSkipped, unlogged: med.upcomingUnlogged }))}`
        : ""
    }</p>
    ${
      starts.length || completes.length
        ? `<div class="subSection"><h3>${esc(t("Courses started or completed this week"))}</h3><div class="chipRow">${starts.length ? `<span class="chip"><span>${esc(t("Started"))}</span><b>${esc(courseNames(starts))}</b></span>` : ""}${completes.length ? `<span class="chip"><span>${esc(t("Completed"))}</span><b>${esc(courseNames(completes))}</b></span>` : ""}</div></div>`
        : ""
    }
    <div class="subSection">
      <h3>${esc(t("Per-regimen breakdown"))}</h3>
      ${regimenRows || `<p class="fine">${esc(t("No regimens recorded."))}</p>`}
      <p class="fine">${esc(t("Course progress is evaluated as of this report's cutoff, using the regimen's own time zone and effective-dated schedule."))}</p>
    </div>
    ${
      standalone.length
        ? `<div class="subSection" id="weekly-standalone">
            <h3>${esc(t("Standalone intakes"))} <span class="badge">${esc(t("{count} taken", { count: standalone.length }))}</span></h3>
            ${standaloneRows}
          </div>`
        : ""
    }
  </section>`
}
function printedTimestamp(value) {
  const text = String(value ?? "")
  const match = text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})?/)
  if (!match) return text
  const offset = match[3] ? ` (${match[3]})` : ""
  return `${date(match[1])} · ${match[2]}${offset}`
}
function weeklyLabs(report, metrics, errors) {
  const labs = report.labs
  if (!labs)
    return weeklyUnavailableCard("labs", t("Laboratory activity"), "purple", "weekly-labs", t("Laboratory summary is unavailable for this week: {reason}", { reason: weeklyDomainMissing("labs", errors) }))
  const period = report.period || {}
  if (Number(labs.count) === 0) {
    return `<section class="card weeklySection weeklyLabs compact" id="weekly-labs" aria-labelledby="weekly-labsTitle">
      ${head("labs", `<span id="weekly-labsTitle">${esc(t("Laboratory activity"))}</span>`, "purple", "")}
      <p class="fine">${esc(t("No laboratory reports collected during this week."))}</p>
    </section>`
  }
  const comparisonMode = currentRoute?.comparison || report.comparison || "previous_week"
  const comparisonDate =
    currentRoute?.comparisonDate ||
    (comparisonMode === "selected_week" ? report.comparisonPeriods?.[0]?.weekStart || "" : "")
  const observationTrendLink = (observation, reportId) => {
    const biomarker = nonBlankString(observation?.biomarker) ? observation.biomarker : ""
    if (!biomarker) return ""
    const label = observation.label || humanizeBiomarker(biomarker) || biomarker
    const href = trendHref(biomarker, reportId, period.weekStart, comparisonMode, comparisonDate)
    return `<a class="link weeklyObsTrend" href="${esc(href)}" aria-label="${esc(`${t("View trend")} — ${label}`)}">${esc(t("View trend"))}</a>`
  }
  const reportRows = (labs.reports || [])
    .map((rep) => {
      const observations = Array.isArray(rep.observations) ? rep.observations : []
      const flaggedObs = observations.filter((o) => o.flagged || (o.interpretation && o.interpretation !== "normal"))
      const flagList = flaggedObs.length
        ? `<ul class="flagList">${flaggedObs
            .slice(0, 4)
            .map((o) => `<li>${esc(o.label)}${o.interpretation ? ` · <b>${esc(t(o.interpretation))}</b>` : ""}</li>`)
            .join("")}</ul>`
        : ""
      const observationItems = observations
        .map((o) => {
          const info = measurementInfo({ observation: o })
          const label = o.label || humanizeBiomarker(o.biomarker) || o.id || ""
          const unit = info.unit ? ` ${esc(info.unit)}` : ""
          const flag = o.interpretation ? ` · <b>${esc(t(o.interpretation))}</b>` : ""
          const trend = observationTrendLink(o, rep.reportId)
          return `<li class="weeklyObservation"${nonBlankString(o.biomarker) ? ` data-biomarker="${esc(o.biomarker)}"` : ""}><span class="weeklyObservationMain"><b>${esc(label)}</b>${flag} <small>${esc(info.text)}${unit}</small></span>${trend}</li>`
        })
        .join("")
      const observationsDetail = observations.length
        ? `<details class="evidence weeklyObservations"><summary>${esc(t("Laboratory observations"))} <span class="badge">${esc(t("{count} observations", { count: observations.length }))}</span></summary><ul class="weeklyObservationList">${observationItems}</ul></details>`
        : ""
      return `<div class="labWeeklyRow">
        <div class="between"><b>${esc(rep.laboratory)}</b><span class="badge">${rep.count === 1 ? esc(t("{count} result", { count: rep.count })) : esc(t("{count} results", { count: rep.count }))}${Number(rep.flagged) > 0 ? ` · ${esc(t("{count} flagged", { count: rep.flagged }))}` : ""}</span></div>
        <p class="fine">${esc(printedTimestamp(rep.collectedAt))}${rep.documentRef ? ` · ${esc(t("Source document: {ref}", { ref: rep.documentRef }))}` : ""}</p>
        ${flagList}
        ${observationsDetail}
        <a class="link" href="${reportHref(rep.reportId, period.weekStart)}" aria-label="${esc(t("Open report for {name}", { name: rep.laboratory }))}">${esc(t("Open report"))} ${icon("arrow", 15)}</a>
      </div>`
    })
    .join("")
  const changeRows = (labs.changes || [])
    .map((change) => {
      const unit = change.unit ? ` ${esc(change.unit)}` : ""
      const current = `${date(change.currentDate)} · ${esc(medNumber(String(change.currentAmount)))}${unit}`
      const previous = `${date(change.previousDate)} · ${esc(medNumber(String(change.previousAmount)))}${unit}`
      const comparison = t("{current} vs {previous}", { current: `${current}`, previous: `${previous}` })
      const currentReport = (labs.reports || []).find((rep) => rep.reportId === change.currentReportId)
      const currentObservation = (currentReport?.observations || []).find((o) => o.id === change.currentObservationId)
      const label = currentObservation?.label || humanizeBiomarker(change.biomarker) || change.biomarker
      const trend = nonBlankString(change.biomarker)
        ? `<a class="link" href="${esc(trendHref(change.biomarker, change.currentReportId, period.weekStart, comparisonMode, comparisonDate))}" aria-label="${esc(`${t("View trend")} — ${label}`)}">${esc(t("View trend"))}</a>`
        : ""
      return `<div class="between labChangeRow"><span><b>${esc(label)}</b><small>${comparison}</small></span><span class="changeValue"><b>${esc(medNumber(String(change.difference)))}</b>${unit}<a class="link" href="${reportHref(change.currentReportId, period.weekStart)}" aria-label="${esc(t("Open report for {name}", { name: label }))}">${esc(t("Open report"))}</a>${trend}</span></div>`
    })
    .join("")
  return `<section class="card weeklySection" id="weekly-labs" aria-labelledby="weekly-labsTitle">
    ${head("labs", `<span id="weekly-labsTitle">${esc(t("Laboratory activity"))}</span>`, "purple", `<span class="badge">${esc(t("{reports} reports · {observations} observations", { reports: labs.count, observations: labs.observations }))}</span>`)}
    ${weeklyBaselineWarning("labs", errors)}
    <div class="metricGrid metricGridCompact">
      <div class="metricBox"><span>${esc(t("Reports collected"))}</span><b>${labs.count}</b>${deltaHtml(metrics.reports)}</div>
      <div class="metricBox"><span>${esc(t("Observations"))}</span><b>${labs.observations}</b></div>
      <div class="metricBox"><span>${esc(t("Laboratory-provided flags"))}</span><b>${labs.flagged}</b></div>
      <div class="metricBox"><span>${esc(t("Comparable biomarker changes"))}</span><b>${(labs.changes || []).length}</b></div>
    </div>
    <p class="fine weeklyNote">${esc(t("Flags come only from laboratory-provided interpretations; OpenHealth does not add clinical interpretations or diagnoses."))}</p>
    <div class="subSection"><h3>${esc(t("Reports"))}</h3>${reportRows}</div>
    ${
      changeRows
        ? `<div class="subSection"><h3>${esc(t("Latest comparable changes"))}</h3>${changeRows}<p class="fine">${esc(t("Changes compare current plain-quantity observations with the same biomarker key and unit from the nearest earlier report."))}</p></div>`
        : `<p class="fine">${esc(t("No comparable biomarker changes were available this week."))}</p>`
    }
  </section>`
}
function weeklyCalendar(report, errors) {
  const period = report.period || {}
  const days = weeklyDays(period)
  const calendarDays = {}
  for (const entry of Array.isArray(report.calendar) ? report.calendar : []) {
    if (entry && entry.date) calendarDays[entry.date] = entry
  }
  const weightMap = dailyMeanMap(report.weight?.daily)
  const nutritionMap = dailyMeanMap(report.nutrition?.daily)
  const workoutMap = dailyMeanMap(report.workouts?.daily)
  const medicationMap = dailyMeanMap(report.medications?.daily)
  const labMap = {}
  for (const rep of report.labs?.reports || []) {
    if (!rep?.date) continue
    if (!labMap[rep.date]) labMap[rep.date] = []
    labMap[rep.date].push(rep)
  }
  const allowedStates = ["recorded", "partial", "none", "unknown", "unlogged", "scheduled", "future", "unavailable"]
  const glyphs = {
    recorded: "✓",
    partial: "◐",
    none: "–",
    unknown: "?",
    unlogged: "○",
    scheduled: "◷",
    future: "·",
    unavailable: "!",
  }
  const stateNames = {
    recorded: t("Recorded"),
    partial: t("Partial information"),
    none: t("Not recorded"),
    unknown: t("Unknown"),
    unlogged: t("Unlogged"),
    scheduled: t("Scheduled"),
    future: t("Future day"),
    unavailable: t("Unavailable"),
  }
  const rowDefs = [
    {
      key: "weight",
      field: "weight",
      label: t("Weight measurements"),
      unavailable: t("Weight data unavailable"),
      detail(date) {
        const entry = weightMap[date]
        const count = entry ? Number(entry.count) || 0 : 0
        if (count > 0) return count === 1 ? t("{count} measurement", { count }) : t("{count} measurements", { count })
        return t("No measurement recorded")
      },
      href(date) {
        return dayHref("weight", date, period.weekStart)
      },
    },
    {
      key: "meals",
      field: "nutrition",
      label: t("Meal records"),
      unavailable: t("Nutrition data unavailable"),
      detail(date) {
        const entry = nutritionMap[date]
        const meals = entry ? Number(entry.meals) || 0 : 0
        if (meals > 0) return meals === 1 ? t("{count} meal recorded", { count: meals }) : t("{count} meals recorded", { count: meals })
        return t("No meal records")
      },
      href(date) {
        return dayHref("meals", date, period.weekStart)
      },
    },
    {
      key: "workouts",
      field: "workouts",
      label: t("Workouts"),
      unavailable: t("Workout data unavailable"),
      detail(date) {
        const entry = workoutMap[date]
        const sessions = entry ? Number(entry.sessions) || 0 : 0
        if (sessions > 0) {
          const partial = Number(entry.knownDurations) < sessions
          return partial
            ? t("{count} sessions, duration missing for some", { count: sessions })
            : sessions === 1
              ? t("{count} session recorded", { count: sessions })
              : t("{count} sessions recorded", { count: sessions })
        }
        return t("No workout recorded")
      },
      href(date) {
        return dayHref("workouts", date, period.weekStart)
      },
    },
    {
      key: "medications",
      field: "medications",
      label: t("Medication outcomes"),
      unavailable: t("Medication data unavailable"),
      detail(date) {
        const entry = medicationMap[date]
        if (!entry) return t("No scheduled doses")
        const taken = Number(entry.taken) || 0
        const skipped = Number(entry.skipped) || 0
        const unlogged = Number(entry.unlogged) || 0
        const upcoming = Number(entry.upcoming) || 0
        const parts = []
        if (taken) parts.push(t("{count} taken", { count: taken }))
        if (skipped) parts.push(t("{count} skipped", { count: skipped }))
        if (unlogged) parts.push(t("{count} unlogged", { count: unlogged }))
        if (upcoming) parts.push(t("{count} scheduled", { count: upcoming }))
        return parts.length ? parts.join(", ") : t("No scheduled doses")
      },
      href(date) {
        return dayHref("medications", date, period.weekStart)
      },
    },
    {
      key: "labs",
      field: "labs",
      label: t("Laboratory reports"),
      unavailable: t("Laboratory data unavailable"),
      detail(date) {
        const reports = labMap[date] || []
        if (reports.length > 0)
          return reports.length === 1
            ? t("{count} report collected", { count: reports.length })
            : t("{count} reports collected", { count: reports.length })
        return t("No laboratory report collected")
      },
      href(date) {
        const reports = labMap[date] || []
        return reports.length ? reportHref(reports[0].reportId, period.weekStart) : ""
      },
    },
  ]
  const headerCells = days
    .map((date) => `<th scope="col"><span class="calWeekday">${esc(weekdayShort(date))}</span><span class="calDate">${esc(date.slice(8))}</span></th>`)
    .join("")
  const bodyRows = rowDefs
    .map((row) => {
      const cells = days
        .map((date) => {
          const rawState = calendarDays[date]?.[row.field]
          const state =
            typeof rawState === "string" && allowedStates.includes(rawState)
              ? rawState
              : isFutureDay(date, period)
                ? "future"
                : "unavailable"
          const detail = state === "unavailable" ? row.unavailable : state === "future" ? t("Future day") : row.detail(date)
          const label = `${weekdaySlot(date)} · ${row.label}: ${stateNames[state] || state}${detail ? " — " + detail : ""}`
          const inner = `<span class="actGlyph" aria-hidden="true">${glyphs[state] || "·"}</span>`
          const href = state === "unavailable" || state === "future" ? "" : row.href(date)
          if (href) {
            return `<td class="actTd"><a class="actCell state-${state}" href="${esc(href)}" aria-label="${esc(label)}">${inner}</a></td>`
          }
          return `<td class="actTd"><span class="actCell state-${state}" aria-hidden="true">${inner}</span><span class="sr-only">${esc(label)}</span></td>`
        })
        .join("")
      return `<tr><th scope="row" class="actRowHead">${esc(row.label)}</th>${cells}</tr>`
    })
    .join("")
  const legendStates = ["recorded", "partial", "none", "scheduled", "future", "unavailable"]
  const legend = legendStates
    .map((state) => `<span class="legendItem"><span class="legendGlyph state-${state}" aria-hidden="true">${glyphs[state]}</span>${esc(stateNames[state])}</span>`)
    .join("")
    .concat(
      `<span class="legendItem legendPair"><span class="legendGlyph state-unknown" aria-hidden="true">${glyphs.unknown}</span>${esc(stateNames.unknown)} <span class="legendGlyph state-unlogged" aria-hidden="true">${glyphs.unlogged}</span>${esc(stateNames.unlogged)}</span>`,
    )
  return `<section class="card weeklySection weeklyCalendarCard" id="weekly-calendar" aria-labelledby="weekly-calendarTitle">
    ${head("calendar", `<span id="weekly-calendarTitle">${esc(t("Weekly activity calendar"))}</span>`, "", `<span class="badge">${esc(t("Monday–Sunday"))}</span>`)}
    <p class="fine weeklyNote">${esc(t("A record of available data, not a judgment of whether each day was healthy. Select a day cell to open the relevant daily diary."))}</p>
    <div class="calendarScroll">
      <table class="activityCalendar" aria-label="${esc(t("Weekly activity calendar"))}">
        <caption class="sr-only">${esc(t("Weekly activity calendar from Monday to Sunday"))}</caption>
        <thead><tr><th scope="col">${esc(t("Domain"))}</th>${headerCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
    <div class="activityLegend">${legend}</div>
  </section>`
}
function weeklyHistory(report, metrics) {
  const period = report.period || {}
  const comparisonPeriods = Array.isArray(report.comparisonPeriods) ? report.comparisonPeriods : []
  const comparisonNames = {
    previous_week: t("Previous week"),
    previous_four_weeks: t("Previous 4 weeks"),
    selected_week: t("Selected week"),
  }
  const trend = Array.isArray(report.trend) ? [...report.trend].sort((a, b) => String(a.weekStart).localeCompare(String(b.weekStart))) : []
  const pointPartial = (point) =>
    point.partial === true || (point.weekStart === period.weekStart && period.status === "in_progress")
  const trendPoints = trend.map((point) => {
    const value = hasValue(point.averageKg) ? Number(point.averageKg) : null
    const partial = pointPartial(point)
    const display =
      value !== null
        ? `${number(value)} kg (${point.days === 1 ? t("{count} day", { count: point.days }) : t("{count} days", { count: point.days })}, ${point.count === 1 ? t("{count} reading", { count: point.count }) : t("{count} readings", { count: point.count })})`
        : t("No measurement recorded")
    return {
      label: date(point.weekStart, false),
      shortLabel: date(point.weekStart, false),
      fullLabel: point.weekStart,
      value,
      display,
      partial,
      tooltip: `${formatRange(point.weekStart, addDaysISO(point.weekStart, 6))} · ${display}${partial ? ` · ${t("Partial week")}` : ""}`,
    }
  })
  const anyPartial = trend.some((point) => pointPartial(point))
  const trendChart = chartBlock("weekly-weight-trend", {
    title: t("Weekly average weight trend over {count} weeks", { count: trend.length }),
    summary: t("Weekly average recorded weight for up to eight weeks ending with the selected week. Gaps are not zero."),
    emptyText: t("No weekly weight trend is available for this period."),
    partialNote: anyPartial ? t("Hollow points mark partial weeks.") : "",
    columns: [t("Week"), t("Average weight"), t("Recorded days")],
    tableRows: trend.map((point) => {
      const partial = pointPartial(point)
      return [
        `${formatRange(point.weekStart, addDaysISO(point.weekStart, 6))}${partial ? ` · ${t("Partial week")}` : ""}`,
        hasValue(point.averageKg) ? `${number(point.averageKg)} kg` : t("No measurement recorded"),
        point.days ? `${point.days} · ${point.count === 1 ? t("{count} reading", { count: point.count }) : t("{count} readings", { count: point.count })}` : "0",
      ]
    }),
    points: trendPoints,
    kind: "line",
    color: "#7862b8",
    yFormat: (v) => number(v),
  })
  const trendMetricDefs = [
    {
      key: "averageKg",
      label: t("Average weight"),
      format: (v) => `${number(v)} kg`,
      coverage: (p) => [hasValue(p.days) ? t("{count} days", { count: p.days }) : "", hasValue(p.count) ? t("{count} readings", { count: p.count }) : ""].filter(Boolean).join(" · "),
    },
    {
      key: "averageKcal",
      label: t("Average calories per recorded day"),
      format: (v) => `${number(v)} kcal`,
      coverage: (p) => (hasValue(p.nutritionDays) ? t("{count} days", { count: p.nutritionDays }) : ""),
    },
    {
      key: "averageProtein",
      label: t("Average protein per recorded day"),
      format: (v) => `${number(v)} g`,
      coverage: (p) => (hasValue(p.nutritionDays) ? t("{count} days", { count: p.nutritionDays }) : ""),
    },
    {
      key: "sessions",
      label: t("Workout sessions"),
      format: (v) => number(v),
      coverage: (p) => (hasValue(p.workoutDays) ? t("{count} days", { count: p.workoutDays }) : ""),
    },
    { key: "nutritionDays", label: t("Days with meal records"), format: (v) => number(v), coverage: () => "" },
    { key: "workoutDays", label: t("Days with workouts"), format: (v) => number(v), coverage: () => "" },
  ]
  const trendAvailable = trendMetricDefs.filter((def) => trend.some((point) => hasValue(point[def.key])))
  const trendHistory =
    trend.length && trendAvailable.length
      ? `<details class="trendHistory" data-trend-history>
          <summary>${esc(t("Weekly history for key metrics"))}</summary>
          <div class="tableScroll"><table class="dataTable weeklyTrendTable">
            <thead><tr><th scope="col">${esc(t("Week"))}</th>${trendAvailable.map((def) => `<th scope="col">${esc(def.label)}</th>`).join("")}<th scope="col">${esc(t("Status"))}</th></tr></thead>
            <tbody>${trend
              .map((point) => {
                const partial = pointPartial(point)
                const cells = trendAvailable
                  .map((def) => {
                    const value = hasValue(point[def.key]) ? def.format(point[def.key]) : t("Not recorded")
                    const coverage = def.coverage(point)
                    return `<td>${esc(value)}${coverage ? `<small>${esc(coverage)}</small>` : ""}</td>`
                  })
                  .join("")
                return `<tr><th scope="row">${esc(formatRange(point.weekStart, addDaysISO(point.weekStart, 6)))}</th>${cells}<td>${partial ? `<span class="badge">${esc(t("Partial week"))}</span>` : `<span class="fine">${esc(t("Completed"))}</span>`}</td></tr>`
              })
              .join("")}</tbody>
          </table></div>
        </details>`
      : ""
  const allMetricRows = (report.metrics || []).map((metric) => {
    const info = metricRowComparison(metric, report)
    return `<tr><th scope="row">${esc(weeklyMetricLabels[metric.key] ? t(weeklyMetricLabels[metric.key]) : metric.key)}</th><td>${info.current ? esc(info.current) : esc(metricReasonText(metric))}</td><td>${info.previous ? esc(info.previous) : `<span class="fine">${esc(t("Unavailable"))}</span>`}</td><td>${info.change ? `<span class="delta ${info.change.direction}">${esc(info.change.text)}${info.change.relative ? ` <span class="deltaRel">${esc(info.change.relative)}</span>` : ""}</span>` : `<span class="fine">${esc(metricReasonText(metric) || t("No change shown"))}</span>`}</td><td>${info.coverage ? esc(info.coverage) : "—"}${info.contributing ? `<small>${esc(info.contributing)}</small>` : ""}</td></tr>`
  })
  return `<section class="card weeklySection" id="weekly-history" aria-labelledby="weekly-historyTitle">
    ${head("clock", `<span id="weekly-historyTitle">${esc(t("Historical comparison and trend"))}</span>`, "", `<span class="badge">${esc(comparisonNames[report.comparison] || report.comparison || "")}</span>`)}
    <p class="fine weeklyNote">${esc(t("Each comparison week counts equally. In-progress weeks compare the same elapsed weekdays and medication eligibility uses the equivalent local cutoff."))}</p>
    <div class="comparisonPeriods">
      ${
        comparisonPeriods.length
          ? comparisonPeriods
              .map(
                (p) =>
                  `<div class="comparisonPeriod"><b>${esc(formatRange(p.weekStart, p.weekEndInclusive))}</b><span class="badge status-${esc(p.status || "completed")}">${esc(weeklyStatusLabel(p.status || "completed"))}</span><small>${esc(p.timeZone || period.timeZone || "UTC")}</small></div>`,
              )
              .join("")
          : `<p class="notice">${esc(t("No comparable earlier weeks are available for this week."))}</p>`
      }
    </div>
    <div class="subSection">
      <h3>${esc(t("Weight trend"))}</h3>
      ${weeklyTrendWarnings(report)}
      ${trendChart}
      ${trendHistory}
    </div>
    <details class="metricsDetail">
      <summary>${esc(t("All comparison metrics"))}</summary>
      <div class="tableScroll">
        <table class="dataTable metricsTable">
          <thead><tr><th scope="col">${esc(t("Metric"))}</th><th scope="col">${esc(t("Current"))}</th><th scope="col">${esc(t("Comparison"))}</th><th scope="col">${esc(t("Change"))}</th><th scope="col">${esc(t("Coverage"))}</th></tr></thead>
          <tbody>${allMetricRows.join("")}</tbody>
        </table>
      </div>
    </details>
  </section>`
}
function weeklyErrorCard() {
  const reason = data?.weeklyError
  const message =
    reason === "invalid"
      ? t("This week or comparison selection is outside the supported range. Choose another week or comparison.")
      : t("Unable to load the weekly review. Check the connection and try again.")
  return `<section class="card weeklyErrorCard" role="alert">
    ${head("weekly", esc(t("Weekly review")), "", "")}
    <div class="empty sectionError">${esc(message)}
      <div class="sectionActions"><button type="button" class="action" data-weekly-retry="1">${esc(t("Try again"))}</button><a class="action secondaryAction" href="#weekly">${esc(t("Return to current week"))}</a></div>
    </div>
  </section>`
}
function weeklyPage() {
  const report = data?.weekly
  if (!report) return weeklyErrorCard()
  const period = report.period || {}
  const errors = weeklyErrors(report)
  const metrics = metricMap(report)
  if (period.status === "future") {
    return `${weeklyMasthead(report)}<section class="card weeklySection"><div class="empty">${esc(t("This week is in the future. Choose a week up to the current week."))}</div></section>`
  }
  return `${weeklyMasthead(report)}${weeklyHighlights(report)}${weeklyGlance(report, metrics, errors)}${weeklyWeight(report, metrics, errors)}${weeklyNutrition(report, metrics, errors)}${weeklyWorkouts(report, metrics, errors)}${weeklyMedications(report, metrics, errors)}${weeklyLabs(report, metrics, errors)}${weeklyCalendar(report, errors)}${weeklyHistory(report, metrics)}`
}
function weeklySummary() {
  const report = data?.weekly
  if (!report) {
    return `<section class="card weeklySummaryCard" id="weekly-summary" aria-labelledby="weeklySummaryTitle">
      ${head("weekly", `<span id="weeklySummaryTitle">${esc(t("Weekly review"))}</span>`, "", `<a class="link" href="#weekly">${esc(t("Open weekly review"))} ${icon("arrow", 16)}</a>`)}
      <p class="fine">${esc(t("Weekly summary is unavailable right now."))}</p>
    </section>`
  }
  const period = report.period || {}
  const metrics = metricMap(report)
  const errors = weeklyErrors(report)
  const range = formatRange(period.weekStart, period.weekEndInclusive)
  const status = period.status || "completed"
  const weeklyWeekHref = period.weekStart ? `#weekly/${encodeURIComponent(period.weekStart)}` : "#weekly"
  const summaryRows = [
    { key: "averageKg", label: t("Weight"), icon: "weight", color: "", href: "#weight" },
    { key: "averageKcal", label: t("Nutrition"), icon: "meals", color: "gold", href: "#meals" },
    { key: "sessions", label: t("Workouts"), icon: "workouts", color: "blue", href: weeklyWeekHref, target: "weekly-workouts" },
    { key: "adherence", label: t("Medications"), icon: "medications", color: "", href: "#medications" },
    { key: "reports", label: t("Laboratory"), icon: "labs", color: "purple", href: "#labs" },
  ]
  const domainByKey = {
    averageKg: "weight",
    averageKcal: "nutrition",
    sessions: "workouts",
    adherence: "medications",
    reports: "labs",
  }
  const items = summaryRows
    .map((row) => {
      const metric = metrics[row.key]
      const info = metricRowComparison(metric, report)
      const adherence = info.adherence
      const domain = domainByKey[row.key]
      const domainError = errors[domain] ? reasonLabel(errors[domain]) : ""
      const value = info.current || domainError || metricReasonText(metric) || t("Not available")
      const change = info.change ? `<span class="delta ${info.change.direction}">${info.change.direction === "increase" ? icon("up", 12) : info.change.direction === "decrease" ? icon("down", 12) : ""}${esc(info.change.text)}${info.change.relative ? ` <span class="deltaRel">${esc(info.change.relative)}</span>` : ""}</span>` : ""
      const changeLabel = adherence?.compared && adherence.changeLabel ? `<span class="fine">${esc(adherence.changeLabel)}</span>` : ""
      const foot = change
        ? change + changeLabel
        : domainError && info.current
          ? `<span class="fine summaryError">${esc(domainError)}</span>`
          : `<span class="fine">${esc(info.previous ? t("Compared with {value}", { value: info.previous }) : t("No comparison shown"))}</span>`
      const adherenceNotes = [adherence?.detail, adherence?.overall].filter(Boolean).join(" · ")
      const adherenceContext = info.current && adherence
        ? `${adherence.currentLabel ? `<span class="fine">${esc(adherence.currentLabel)}</span>` : ""}${adherenceNotes ? `<span class="fine">${esc(adherenceNotes)}</span>` : ""}`
        : ""
      return `<a class="summaryMetric" href="${row.href}"${row.target ? ` data-weekly-target="${row.target}"` : ""}>
        <span class="summaryMetricHead">${tile(row.icon, row.color)}<span>${esc(row.label)}</span></span>
        <b>${esc(value)}</b>
        ${adherenceContext}
        <span class="summaryMetricFoot">${foot}</span>
      </a>`
    })
    .join("")
  const hasErrors = Object.keys(errors).length > 0
  const noData = !hasErrors && summaryRows.every((row) => !hasValue(metrics[row.key]?.current)) && status !== "future"
  const body =
    status === "future"
      ? `<p class="fine">${esc(t("This week has not started yet."))}</p>`
      : noData
        ? `<p class="fine">${esc(t("No health records were available for this week."))}</p>`
        : `<div class="summaryMetrics">${items}</div>`
  return `<section class="card weeklySummaryCard" id="weekly-summary" aria-labelledby="weeklySummaryTitle">
    ${head("weekly", `<span id="weeklySummaryTitle">${esc(t("Weekly review"))}</span>`, "", `<a class="link" href="#weekly">${esc(t("Open weekly review"))} ${icon("arrow", 16)}</a>`)}
    <div class="weeklySummaryMeta"><b>${esc(range)}</b><span class="badge status-${esc(status)}">${esc(weeklyStatusLabel(status))}</span><span class="fine">${esc(t("Time zone: {zone}", { zone: period.timeZone || "UTC" }))}</span></div>
    ${body}
  </section>`
}
function render() {
  let body
  if (tab === "weekly") weeklyCharts = new Map()
  const back = tab !== "weekly" && tab !== "labs" && currentRoute.backWeek ? weeklyBack() : ""
  if (tab === "overview") body = weeklySummary() + weight() + nutrition() + meals() + workoutDiary() + medicationOverview() + labs()
  if (tab === "weight")
    body =
      weight() +
      `<section class="card rows">${head("calendar", t("Measurement history"), "", "")}${
        data.weights
          .filter((r) => local(new Date(r.loggedAtMs)) <= day)
          .map(
            (r) =>
              `<div class="row between"><span>${date(local(new Date(r.loggedAtMs)))} <small>${new Date(r.loggedAtMs).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</small></span><b>${number(r.kg)} kg</b></div>`,
          )
          .join("") || empty(esc(t("No measurements by this date.")))
      }${more("weights")}</section>`
  if (tab === "meals") body = nutrition() + meals()
  if (tab === "labs") {
    if (currentRoute?.view === "trends") body = trendsOverview()
    else if (currentRoute?.view === "trend") body = trendDetail()
    else body = labTabs("reports") + labs()
  }
  if (tab === "medications") body = medications()
  if (tab === "weekly") body = weeklyPage()
  content.className = tab === "overview" ? "grid" : tab === "weekly" ? "stack weeklyPage" : "stack"
  content.innerHTML = back + body
  if (tab === "labs" && currentRoute?.view === "trends") bindTrendsOverview()
  else if (tab === "labs" && currentRoute?.view === "trend") bindTrendDetail()
  else chart()
  renderWeeklyCharts()
  if (tab === "weekly" && focusWeekly) {
    focusWeekly = false
    const titleEl = $("#weeklyTitle")
    if (titleEl) titleEl.focus({ preventScroll: true })
  }
  if (tab === "weekly" && pendingWeeklyFocus) {
    const target = pendingWeeklyFocus
    pendingWeeklyFocus = ""
    focusWeeklySection(target)
  }
}
function dashboardSkeleton(tab) {
  const header = (width, right = "") =>
    `<div class="cardhead"><span class="skel-head"><span class="sk sk-icon"></span><span class="sk sk-title" style="width:${width}px"></span></span>${right}</div>`
  const weightCard = `<section class="card skeleton skeleton-card" aria-hidden="true">
    ${header(112, '<span class="sk sk-control"></span>')}
    <div class="skel-value"><span class="sk sk-main"></span><span class="sk sk-unit"></span><span class="sk sk-trend"></span></div>
    <div class="sk sk-chart"></div>
  </section>`
  const nutritionCard = `<section class="card skeleton skeleton-card" aria-hidden="true">
    ${header(138)}
    <div class="ringbox"><span class="sk ring sk-ring"></span><div class="legend">${[72, 58, 42]
      .map(
        (width) =>
          `<div class="between"><span class="sk" style="width:${width}px"></span><span class="sk"></span></div>`,
      )
      .join("")}</div></div>
  </section>`
  const rows = (count, amount = false) => {
    const nameWidths = [36, 42, 31, 39, 34]
    const detailWidths = [72, 66, 78, 62, 70]
    return Array.from({ length: count }, (_, i) => {
      const amountHtml = amount ? '<span class="sk sk-amount"></span>' : ""
      return `<div class="row"><span class="sk skel-rowicon"></span><span class="grow skel-rowtext"><span class="sk" style="width:${nameWidths[i % 5]}%"></span><span class="sk" style="width:${detailWidths[i % 5]}%"></span></span>${amountHtml}<span class="sk sk-chevron"></span></div>`
    }).join("")
  }
  const mealsCard = `<section class="card rows skeleton skeleton-card" aria-hidden="true">
    ${header(82, tab === "overview" ? '<span class="sk sk-link"></span>' : "")}
    ${rows(tab === "overview" ? 4 : 5, true)}
  </section>`
  const labsCard = `<section class="card rows skeleton skeleton-card" aria-hidden="true">
    ${header(tab === "overview" ? 94 : 64, tab === "overview" ? '<span class="sk sk-link"></span>' : '<span class="sk sk-control"></span>')}
    ${rows(tab === "overview" ? 4 : 5, false)}
  </section>`
  const medicationsCard = `<section class="card rows skeleton skeleton-card" aria-hidden="true">
    ${header(104, '<span class="sk sk-link"></span>')}
    ${rows(2, false)}
  </section>`
  const historyCard = `<section class="card rows skeleton skeleton-card" aria-hidden="true">
    ${header(168)}
    ${Array.from(
      { length: 5 },
      (_, i) =>
        `<div class="row between"><span class="grow skel-rowtext"><span class="sk" style="width:${[118, 132, 124, 108, 128][i]}px;max-width:64%"></span><span class="sk" style="width:46px"></span></span><span class="sk sk-measure"></span></div>`,
    ).join("")}
  </section>`
  const weeklySummarySkeleton = `<section class="card weeklySummaryCard skeleton skeleton-card" aria-hidden="true">
    ${header(132, '<span class="sk sk-link"></span>')}
    <div class="skel-rowtext"><span class="sk sk-line" style="max-width:320px"></span><span class="sk sk-line short"></span></div>
    <div class="summaryMetrics">${Array.from({ length: 5 }, () => '<span class="sk sk-summaryMetric"></span>').join("")}</div>
  </section>`
  if (tab === "weekly") {
    const sectionSkeleton = (rows = 3) => `<section class="card skeleton skeleton-card" aria-hidden="true">
      ${header(148, '<span class="sk sk-badge"></span>')}
      <div class="skel-rowtext"><span class="sk sk-line"></span><span class="sk sk-line short"></span></div>
      <div class="metricGrid">${Array.from({ length: rows }, () => '<span class="sk sk-stat"></span>').join("")}</div>
    </section>`
    return `<section class="card weeklyMasthead skeleton skeleton-card" aria-hidden="true">${header(120, '<span class="sk sk-control"></span>')}<div class="skel-rowtext"><span class="sk sk-line" style="max-width:280px"></span><span class="sk sk-line short"></span></div></section>` + sectionSkeleton(2) + sectionSkeleton(3) + sectionSkeleton(3)
  }
  if (tab === "medications") {
    const medRows = (count) =>
      Array.from({ length: count }, (_, i) => {
        const heading = [42, 36, 48][i % 3]
        const detail = [64, 56, 70][i % 3]
        return `<div class="row medStatic"><span class="sk skel-rowicon"></span><span class="grow skel-rowtext"><span class="sk" style="width:${heading}%"></span><span class="sk" style="width:${detail}%"></span></span><span class="sk sk-badge"></span></div>`
      }).join("")
    return (
      `<section class="card rows skeleton skeleton-card" aria-hidden="true">${header(138)}${medRows(3)}</section>` +
      `<section class="card rows skeleton skeleton-card" aria-hidden="true">${header(126)}${medRows(2)}</section>` +
      `<section class="card skeleton skeleton-card" aria-hidden="true">${header(132)}
        <div class="skel-rowtext"><span class="sk sk-line"></span><span class="sk sk-line short"></span></div>
        <div class="sk sk-progress"></div>
        <div class="skel-rowtext medSkeletonGap"><span class="sk sk-line"></span><span class="sk sk-line short"></span></div>
        <div class="sk sk-progress"></div>
      </section>` +
      `<section class="card skeleton skeleton-card" aria-hidden="true">${header(162)}
        <div class="skel-value"><span class="sk sk-main"></span><span class="sk sk-unit"></span></div>
        <div class="medStats">${[0, 1, 2, 3].map(() => '<span class="sk sk-stat"></span>').join("")}</div>
      </section>` +
      `<section class="card skeleton skeleton-card" aria-hidden="true">${header(120)}<div class="sk sk-cal"></div></section>`
    )
  }
  if (tab === "overview") return weeklySummarySkeleton + weightCard + nutritionCard + mealsCard + workoutDiarySkeleton() + medicationsCard + labsCard
  if (tab === "weight") return weightCard + historyCard
  if (tab === "meals") return nutritionCard + mealsCard
  return labsCard
}
function reportSkeleton() {
  const rowWidths = [
    [58, 40],
    [48, 34],
    [64, 44],
    [54, 38],
    [50, 36],
    [62, 42],
  ]
  const rows = Array.from({ length: 6 }, (_, i) => {
    const [label, section] = rowWidths[i]
    const badge = i % 3 === 0 ? '<span class="sk sk-badge"></span>' : ""
    const range =
      i % 2 === 0
        ? `<div class="range skel-range"><span class="sk" style="width:${(i / 2) % 2 ? 48 : 62}%"></span><span class="sk" style="width:${i % 4 === 0 ? 39 : 31}%"></span></div>`
        : ""
    return `<div class="row"><span class="grow skel-rowtext"><span class="sk" style="width:${label}%"></span><span class="sk" style="width:${section}%"></span></span><span class="sk sk-reportValue"></span>${badge}${range}</div>`
  }).join("")
  return `<div class="reportSkeleton skeleton" role="status" aria-label="${esc(t("Loading report"))}" aria-live="polite">
    <div aria-hidden="true">
      <span class="sk sk-reportSummary"></span>
      <span class="sk sk-reportInput"></span>
      <div class="reportRows">${rows}</div>
    </div>
  </div>`
}
function mealDetail(r) {
  const n = r.total.nutrition
  open(
    t("Meal breakdown"),
    `<p>${esc(r.meal.eatenAt.slice(11, 16))} · ${number(n.kcal)} kcal${r.total.estimated ? ` · ${esc(t("Estimated"))}` : ""}</p>
  ${r.lines.map((l) => `<div class="row"><span class="grow">${esc(l.name)}${l.grams != null ? `<small>${number(l.grams)} g</small>` : ""}</span><b>${number(l.total.nutrition.kcal)} kcal</b></div>`).join("")}
  <h3>${esc(t("Nutrients"))}</h3>${Object.entries(n)
    .filter(([k]) => k !== "kcal")
    .map(
      ([k, v]) =>
        `<div class="between"><span>${esc(t(k === "saturatedFat" || k === "saturated_fat" ? "Saturated fat" : k[0].toUpperCase() + k.slice(1)))}</span><b>${number(v)} g</b></div>`,
    )
    .join("")}`,
  )
}
function renderReport(report, routeReportId = "") {
  const reportKey = routeReportId || report.reportId || ""
  const observations = report.observations || []
  const count =
    observations.length === 1
      ? t("{count} result", { count: observations.length })
      : t("{count} results", { count: observations.length })
  $("h1").textContent = report.laboratory
  document.title = report.laboratory + " · OpenHealth"
  $("#subtitle").textContent = `${date(report.collectedAt.slice(0, 10))} · ${count} · ${flagCount(observations)}`
  content.className = "stack"
  content.innerHTML = `${labTabs("reports")}${currentRoute.backWeek ? weeklyBack() : backLink()}<section class="card reportPage"><input type="search" id="reportFilter" aria-label="${esc(t("Filter results"))}" placeholder="${esc(t("Filter results"))}"><div id="results"></div></section>`
  const filter = $("#reportFilter")
  const results = $("#results")
  const savedFilter = reportState.filters.get(reportKey) ?? (reportState.id === reportKey ? reportState.filter : "")
  filter.value = savedFilter || ""
  const draw = () => {
    const q = filter.value.trim().toLowerCase()
    results.innerHTML =
      observations
        .filter((o) =>
          [o.source.label, o.biomarker, o.loinc, o.interpretation, t(o.interpretation || "")].join(" ").toLowerCase().includes(q),
        )
        .map((o) => {
          const ranges = (o.referenceRanges || []).map(rangeHtml).join("")
          const trendLink = o.biomarker
            ? `<div class="obsLinks"><a class="link obsTrendLink" data-biomarker="${esc(o.biomarker)}" data-trend-from-report="${esc(reportKey)}" href="${trendHref(o.biomarker, reportKey, currentRoute.backWeek || "", currentRoute.comparison, currentRoute.comparisonDate)}">${esc(t("View trend"))}${icon("arrow", 14)}</a></div>`
            : ""
          return `<div class="row"><span class="grow"><b>${esc(o.source.label)}</b><small>${esc(o.source.section)}</small></span><b>${esc(o.source.value)} ${esc(o.source.unit ?? o.value?.unit)}</b>${o.interpretation ? `<span class="badge ${flagged(o) ? "flag" : ""}">${esc(t(o.interpretation))}</span>` : ""}${ranges ? `<div class="range">${ranges}</div>` : ""}${o.notes ? `<div class="range">${esc(o.notes)}</div>` : ""}${trendLink}</div>`
        })
        .join("") || empty(esc(t("No matching results.")))
  }
  filter.oninput = () => {
    reportState.filters.set(reportKey, filter.value)
    draw()
  }
  draw()
  if (reportState.id === reportKey && reportState.restore) {
    const y = reportState.scroll
    reportState.restore = false
    window.scrollTo(0, y)
  }
}
async function toggleFavorite(button) {
  const biomarker = button?.dataset?.biomarker
  if (!biomarker) return
  const current = button.getAttribute("aria-pressed") === "true"
  const favorite = !current
  const origin = currentRoute
    ? {
        tab: currentRoute.tab,
        view: currentRoute.view,
        reportId: currentRoute.reportId,
        biomarker: currentRoute.biomarker,
      }
    : null
  const stillSameRoute = () => {
    if (!origin || !currentRoute) return false
    if (currentRoute.tab !== origin.tab || currentRoute.view !== origin.view) return false
    if (origin.tab === "labs" && origin.view === "trends") return true
    if (origin.tab === "labs" && origin.view === "trend") {
      return origin.biomarker === biomarker && currentRoute.biomarker === origin.biomarker
    }
    return currentRoute.reportId === origin.reportId
  }
  trendState.error = ""
  const apply = (value, error) => {
    if (!stillSameRoute()) return
    if (currentRoute.tab === "labs" && currentRoute.view === "trends") {
      for (const s of data?.biomarkers || []) {
        if (s.biomarker === biomarker) s.favorite = value
      }
      if (!connected) trendState.previewFavorites.set(biomarker, value)
      trendState.error = error || ""
      refreshTrendRows()
    } else if (currentRoute.tab === "labs" && currentRoute.view === "trend" && currentRoute.biomarker === biomarker) {
      if (data?.trend?.summary) data.trend.summary.favorite = value
      if (!connected) trendState.previewFavorites.set(biomarker, value)
      trendState.error = error || ""
      repaintTrendDetail()
    }
  }
  button.disabled = true
  if (!connected) {
    apply(favorite, "")
    return
  }
  try {
    const res = await fetch("/api/lab-favorite", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-OpenHealth": "write" },
      body: JSON.stringify({ biomarker, favorite }),
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
    })
    if (!nativeHost && authExpired(res)) {
      showScreen("expired")
      return
    }
    if (!res.ok) throw Error()
    let body = null
    try {
      body = await res.json()
    } catch {}
    const value = typeof body?.favorite === "boolean" ? body.favorite : favorite
    clearQueries()
    apply(value, "")
  } catch {
    if (!stillSameRoute()) return
    apply(current, t("Could not update favorites. Try again."))
  }
}
content.onclick = async (e) => {
  const button = e.target.closest("button")
  if (!button) return
  const a = button.dataset
  if (button.classList.contains("favorite-toggle")) return toggleFavorite(button)
  if (a.range && currentRoute?.tab === "labs" && currentRoute.view === "trend") {
    const view = trendView(currentRoute.biomarker)
    view.range = a.range
    view.error = ""
    trendState.error = ""
    return repaintTrendDetail()
  }
  if ("applyCustom" in a && currentRoute?.tab === "labs" && currentRoute.view === "trend") {
    const view = trendView(currentRoute.biomarker)
    view.range = "custom"
    view.from = document.getElementById("customFrom")?.value || ""
    view.to = document.getElementById("customTo")?.value || ""
    view.error = ""
    trendState.error = ""
    return repaintTrendDetail()
  }
  if ("trendRetry" in a) return load()
  const weeklyZone = weeklyZoneFallback ? "UTC" : browserTimeZone()
  if ("weeklyPrev" in a || "weeklyNext" in a) {
    if (button.disabled) return
    const report = data?.weekly
    const start = report?.period?.weekStart
    if (!start) return
    const target = addDaysISO(start, "weeklyPrev" in a ? -7 : 7)
    if (!target || target < WEEK_MIN || target > WEEK_MAX) return
    focusWeekly = true
    location.hash = weeklyNavHref(target, currentRoute.comparison, currentRoute.comparisonDate, weeklyZone)
    return
  }
  if ("weeklyCurrent" in a) {
    if (button.disabled) return
    focusWeekly = true
    location.hash = weeklyNavHref("", currentRoute.comparison, currentRoute.comparisonDate, weeklyZone)
    return
  }
  if ("weeklyComparison" in a) {
    if (button.disabled) return
    const mode = a.weeklyComparison
    const report = data?.weekly
    const period = report?.period || {}
    const selectedWeek = period.weekStart || (currentRoute.week ? mondayOf(currentRoute.week) : "")
    const target = weeklyComparisonTarget(selectedWeek, mode, currentRoute.comparisonDate, weeklyZone)
    if (target.comparison !== mode) return
    focusWeekly = true
    location.hash = weeklyHref(currentRoute.week || "", target.comparison, target.comparisonDate)
    return
  }
  if ("weeklyRetry" in a) {
    clearQueries()
    focusWeekly = true
    return load()
  }
  if ("scroll" in a) {
    const target = document.getElementById(a.scroll)
    if (!target) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
    const heading = target.querySelector("h2")
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
      heading.addEventListener("blur", () => heading.removeAttribute("tabindex"), { once: true })
    }
    return
  }
  if (a.period) {
    period = Number(a.period)
    return load()
  }
  if (a.filter) {
    flagsOnly = a.filter === "flags"
    return load()
  }
  if (a.meal) return mealDetail(data.diary[a.meal])
  if (a.report) {
    const report = data.reports[a.report]
    if (report) location.hash = reportHref(report.reportId)
    return
  }
  if ("retry" in a || "workoutRetry" in a) return load()
  if (a.more) {
    const key = a.more,
      id = loading
    button.disabled = true
    try {
      const p = await page(key, data[key + "Cursor"])
      if (id !== loading) return
      data = { ...data, [key]: [...data[key], ...p.items], [key + "Cursor"]: p.nextCursor }
      render()
    } catch {
      button.disabled = false
      button.textContent = t("Retry loading more")
    }
  }
}
content.onchange = (e) => {
  const input = e.target
  if (!(input instanceof HTMLInputElement)) return
  const weeklyZone = weeklyZoneFallback ? "UTC" : browserTimeZone()
  const invalidRange = t("This week or comparison selection is outside the supported range. Choose another week or comparison.")
  if (input.matches("[data-week-date]")) {
    const week = isValidISODate(input.value) ? mondayOf(input.value) : ""
    if (!week || week < WEEK_MIN || week > WEEK_MAX) {
      input.setCustomValidity(invalidRange)
      input.reportValidity()
      return
    }
    input.setCustomValidity("")
    focusWeekly = true
    location.hash = weeklyNavHref(week, currentRoute.comparison, currentRoute.comparisonDate, weeklyZone)
  } else if (input.matches("[data-comparison-date]")) {
    const report = data?.weekly
    const selectedWeek =
      report?.period?.weekStart ||
      (currentRoute.week ? mondayOf(currentRoute.week) : mondayOf(todayInZone(weeklyZone)))
    if (!validComparisonDate(input.value, selectedWeek)) {
      input.setCustomValidity(invalidRange)
      input.reportValidity()
      return
    }
    input.setCustomValidity("")
    focusWeekly = true
    location.hash = weeklyHref(currentRoute.week || "", "selected_week", input.value)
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
let refreshing = false
$("#refresh").onclick = async () => {
  if (refreshing || session !== "active") return
  refreshing = true
  try {
    clearQueries()
    await load()
  } finally {
    refreshing = false
  }
}
$("#profile").onclick = () => {
  if (!nativeHost) {
    const signOut =
      authMode === "openhealth"
        ? `<button class="action" type="button" data-auth="logout">${esc(t("Sign out"))}</button><p class="authError" id="logoutError" role="alert" hidden></p>`
        : `<a class="action" href="${logoutUrl}">${esc(t("Sign out"))}</a>`
    open(
      t("Account"),
      `<p>${esc(t("Signed in as"))}</p><div class="authEmail"><span>${esc(t("Verified email"))}</span><strong>${esc(accountEmail)}</strong></div>
      <p>${esc(t("Showing the workspace linked to this verified account. This dashboard is read-only."))}</p>
      <p>${esc(t("Use Refresh after logging new data."))}</p>${signOut}`,
    )
    languagePicker($("#detail"), false)
    return
  }
  open(
    t("Data source"),
    connected
      ? `<p>${esc(t("Showing the profile selected on the OpenHealth server. This dashboard is read-only."))}</p><p>${esc(t("Use Refresh after logging new data."))}</p>`
      : `<p>${esc(t("Sample data is active. These examples are fictional."))}</p><p>${t("To view your records, restart the Blood app with <code>OPENHEALTH_DB</code> set to your database path and <code>OPENHEALTH_PERSON</code> set to your MCP person ID.")}</p>`,
  )
  languagePicker($("#detail"), false)
}
$(".dialogHead button").innerHTML = icon("close")
$(".dialogHead button").onclick = () => dialog.close()
window.onhashchange = () => {
  if (session !== "active") return
  captureViewState()
  currentRoute = null
  window.scrollTo(0, 0)
  load()
}
window.onresize = () => {
  chart()
  drawTrendChart()
  renderWeeklyCharts()
}
auth.addEventListener("submit", (event) => {
  const form = event.target
  if (!form.matches("form[data-auth-form]")) return
  event.preventDefault()
  if (authBusy) return
  if (form.dataset.authForm === "email") submitEmail()
  else if (form.dataset.authForm === "verify") submitCode()
})
auth.addEventListener("input", (event) => {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  if (input.id === "auth-email") pendingEmail = input.value
  else if (input.id === "auth-code") {
    const clean = input.value.replace(/\D/g, "").slice(0, 6)
    if (clean !== input.value) input.value = clean
    codeDraft = clean
  }
})
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-auth]") : null
  if (!button || button.disabled) return
  const action = button.dataset.auth
  if (action === "resend") resendCode()
  else if (action === "change-email") changeEmail()
  else if (action === "logout") logout(button)
  else if (action === "register") register()
  else if (action === "retry") checkAccount()
  else if (action === "signin-again") signInAgain()
})
window.addEventListener("pageshow", (event) => {
  if (event.persisted) checkAccount()
})
setLanguage(/^hu\b/i.test(navigator.language) ? "hu" : "en")
checkAccount()
