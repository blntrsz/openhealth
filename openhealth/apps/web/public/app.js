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
const tabs = { overview: "Overview", weight: "Weight", meals: "Meals", labs: "Lab results", medications: "Medications" }
let day = today(),
  period = 30,
  tab,
  connected,
  loading = 0,
  data,
  flagsOnly = false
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
const authHu = {
  "Sign out": "Kijelentkezés",
  "Signing out…": "Kijelentkezés folyamatban…",
  "Verified email": "Megerősített e-mail-cím",
  "Checking your access": "Hozzáférésed ellenőrzése",
  "Check your inbox": "Ellenőrizd a beérkező leveleidet",
  "Enter your code": "Add meg a kódodat",
  "If that address can sign in, we sent a six-digit code. It expires in 10 minutes. Enter it in this browser.": "Ha ezzel a címmel be lehet jelentkezni, elküldtünk egy hatjegyű kódot. 10 percig érvényes. Add meg ebben a böngészőben.",
  "Email address": "E-mail-cím",
  "Six-digit code": "Hatjegyű kód",
  "Verifying…": "Ellenőrzés…",
  "Verify and continue": "Ellenőrzés és folytatás",
  "Sending…": "Küldés…",
  "Resend code": "Kód újraküldése",
  "Use a different email": "Másik e-mail-cím használata",
  "OpenHealth account": "OpenHealth-fiók",
  "Sign in": "Bejelentkezés",
  "Enter your invited email address. We'll send a six-digit verification code.": "Add meg azt az e-mail-címedet, amelyre a meghívót kaptad. Küldünk egy hatjegyű ellenőrző kódot.",
  "Sending code…": "Kód küldése…",
  "Send sign-in code": "Bejelentkezési kód küldése",
  "We only send a code if this address can access OpenHealth.": "Csak akkor küldünk kódot, ha ezzel a címmel hozzá lehet férni az OpenHealthhez.",
  "Invitation only": "Csak meghívóval",
  "Create your workspace": "Hozd létre a munkaterületedet",
  "Your email is verified. Create your private workspace to start using OpenHealth.": "Az e-mail-címed ellenőrizve. Hozd létre a privát munkaterületedet, hogy elkezdd használni az OpenHealthet.",
  "Your email was verified by Cloudflare Access. Create your private workspace to start using OpenHealth.": "Az e-mail-címedet a Cloudflare Access ellenőrizte. Hozd létre a privát munkaterületedet, hogy elkezdd használni az OpenHealthet.",
  "Creating workspace…": "Munkaterület létrehozása…",
  "Create workspace": "Munkaterület létrehozása",
  "Not you?": "Nem te vagy?",
  "Access revoked": "Hozzáférés visszavonva",
  "Your access was revoked": "A hozzáférésed vissza lett vonva",
  "Access for this OpenHealth account has been revoked. Contact the workspace owner if you believe this is a mistake.": "Ennek az OpenHealth-fióknak a hozzáférése vissza lett vonva. Ha úgy gondolod, hogy ez tévedés, fordulj a munkaterület tulajdonosához.",
  "Access for this verified email has been revoked. Contact the workspace owner if you believe this is a mistake.": "Ennek az ellenőrzött e-mail-címnek a hozzáférése vissza lett vonva. Ha úgy gondolod, hogy ez tévedés, fordulj a munkaterület tulajdonosához.",
  "Session expired": "A munkamenet lejárt",
  "Your session has expired": "Lejárt a munkameneted",
  "Sign in again to continue to OpenHealth.": "Jelentkezz be újra, hogy folytathasd az OpenHealth használatát.",
  "Sign in again": "Jelentkezz be újra",
  "Different account?": "Másik fiók?",
  "Connection problem": "Kapcsolati probléma",
  "Couldn't check your access": "Nem sikerült ellenőrizni a hozzáférésedet",
  "Check your connection and try again. No records have been loaded.": "Ellenőrizd a kapcsolatodat, és próbáld újra. Nem töltődött be adat.",
  "Try again": "Próbáld újra",
  "Need to switch accounts?": "Másik fiókra szeretnél váltani?",
  "Couldn't create your workspace. Check your connection and try again.": "Nem sikerült létrehozni a munkaterületedet. Ellenőrizd a kapcsolatodat, és próbáld újra.",
  "Couldn't create your workspace. Please try again.": "Nem sikerült létrehozni a munkaterületedet. Próbáld újra.",
  "Enter your email address.": "Add meg az e-mail-címedet.",
  "Please wait a moment before requesting another code.": "Új kód kérése előtt várj egy kicsit.",
  "Couldn't send a code. Check your connection and try again.": "Nem sikerült elküldeni a kódot. Ellenőrizd a kapcsolatodat, és próbáld újra.",
  "Please check your inbox. Wait one minute between requests.": "Ellenőrizd a postafiókodat. Két kérés között várj egy percet.",
  "Couldn't resend the code. Check your connection and try again.": "Nem sikerült újraküldeni a kódot. Ellenőrizd a kapcsolatodat, és próbáld újra.",
  "Enter the six-digit code from your email.": "Add meg az e-mailben kapott hatjegyű kódot.",
  "That code has expired. Request a new code.": "Ez a kód lejárt. Kérj új kódot.",
  "That code is incorrect or has expired. Check the code and try again.": "A kód hibás vagy lejárt. Ellenőrizd a kódot, és próbáld újra.",
  "Too many attempts. Wait a moment and try again.": "Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.",
  "Couldn't verify the code. Check your connection and try again.": "Nem sikerült ellenőrizni a kódot. Ellenőrizd a kapcsolatodat, és próbáld újra.",
  "Please wait a moment and try again.": "Kérlek, várj egy kicsit, és próbáld újra.",
  "Couldn't sign out. Check your connection and try again.": "Nem sikerült kijelentkezni. Ellenőrizd a kapcsolatodat, és próbáld újra.",
}
const dashboardHu = {
  "Medications": "Gyógyszerek",
  "Regimens, daily schedule, intake history and adherence.": "Szedési tervek, napi időpontok, korábbi bevételek és a terv követése.",
  "Taken": "Bevéve",
  "Skipped": "Kihagyva",
  "Unlogged": "Nincs adat",
  "Upcoming": "Közelgő",
  "Medicine": "Gyógyszer",
  "Supplement": "Étrend-kiegészítő",
  "Prescribed": "Orvosi előírásra",
  "Self-directed": "Saját döntés alapján",
  "Unspecified": "Nincs megadva",
  "Daily": "Naponta",
  "Weekdays": "Kijelölt napokon",
  "Today checklist": "Mai adagok",
  "Checklist for {date}": "Adagok: {date}",
  "scheduled": "tervezett adag",
  "took": "bevett adag:",
  "No doses scheduled for this day.": "Erre a napra nincs tervezett adag.",
  "Active regimens": "Aktív szedési tervek",
  "active": "aktív",
  "{taken} of {total} doses taken": "{total} adagból {taken} bevéve",
  "remaining": "hátralévő adag",
  "recorded": "rögzítve",
  "Started": "Kezdés:",
  "No active regimens.": "Nincs aktív szedési terv.",
  "Course progress": "A kúra előrehaladása",
  "course": "kúra",
  "courses": "kúra",
  "{taken} of {total} taken": "{total} adagból {taken} bevéve",
  "elapsed": "esedékes volt",
  "course progress": "kúra előrehaladása",
  "skipped": "kihagyva",
  "unlogged": "nincs naplózva",
  "{elapsed} of {total} elapsed doses": "{total} adagból {elapsed} már esedékes volt",
  "No courses with an end date.": "Nincs megadott zárónapú kúra.",
  "Recorded adherence for": "A terv követése a napló alapján:",
  "No elapsed scheduled doses in": "Még nem volt esedékes adag ebben az időszakban:",
  "Expected": "Tervezett",
  "Adherence & streaks": "Tervkövetés és sorozatok",
  "30 days": "30 nap",
  "Current streak": "Jelenlegi sorozat",
  "Longest streak": "Leghosszabb sorozat",
  "day": "nap",
  "days": "nap",
  "Last intake": "Legutóbbi bevétel",
  "No intakes recorded yet.": "Még nincs rögzített bevétel.",
  "taken": "bevéve",
  "Intake calendar": "Bevételi naptár",
  "Intake calendar for": "Bevételi naptár:",
  "selected day": "kiválasztott nap:",
  "Sample daily supplement": "Napi étrend-kiegészítő (minta)",
  "Sample weekday tablet": "Hétköznapi tabletta (minta)",
  "Sample short course": "Rövid kúra (minta)",
  "Sample standalone supplement": "Alkalmi étrend-kiegészítő (minta)",
  "tablet": "tabletta",
  "capsule": "kapszula",
  "capsules": "kapszula",
  "Workout diary": "Edzésnapló",
  "Workout": "Edzés",
  "Simple workout": "Egyszerű edzés",
  "Strength workout": "Erőedzés",
  "Cardio workout": "Kardióedzés",
  "Mixed workout": "Vegyes edzés",
  "Sets": "Sorozatok",
  "{count} reps": "{count} ismétlés",
  "{count} h": "{count} ó",
  "{count} s": "{count} mp",
  "{count} bpm": "{count} ütés/perc",
  "{count} completed": "{count} befejezve",
  "No completed workouts on this day.": "Ezen a napon nincs befejezett edzés.",
  "Could not load workouts.": "Nem sikerült betölteni az edzéseket.",
  "Loading workouts": "Edzések betöltése",
  "Completed": "Befejezve",
  "Efforts": "Erőkifejtések",
  "Effort {count}": "Erőkifejtés {count}",
  "No effort details recorded.": "Nincs rögzített erőkifejtés.",
  "Load": "Terhelés",
  "External load": "Külső terhelés",
  "Bodyweight": "Saját testsúly",
  "Assisted": "Támogatott",
  "Added load": "Hozzáadott terhelés",
  "Machine": "Gép",
  "Resistance band": "Gumiszalag",
  "No load": "Terhelés nélkül",
  "{count} min": "{count} perc",
  "Sample morning strength": "Reggeli erőedzés (minta)",
  "Sample evening mobility": "Esti mobilitás (minta)",
  "Sample back squat": "Guggolás rúddal (minta)",
  "Sample pull-up": "Húzódzkodás (minta)",
  "Sample bench press": "Fekvenyomás (minta)",
  "Sample row machine": "Evezőgép (minta)",
  "Sample plank": "Deszka (minta)",
  "Sample assisted dip": "Támogatott tolódzkodás (minta)",
  "Sample band row": "Gumiszalagos húzás (minta)",
  "Sample stretch": "Nyújtás (minta)",
  "5 × 5 reps": "5 × 5 ismétlés",
  "3 × 8 reps": "3 × 8 ismétlés",
  "3 × 6 reps": "3 × 6 ismétlés",
  "3 × 45 s": "3 × 45 mp",
  "10 min": "10 perc",
  "Synthetic sample notes.": "Szintetikus minta megjegyzések.",

  "Greek yogurt, berries & granola": "Görög joghurt, bogyós gyümölcsök és granola",
  "Grilled chicken & rice bowl": "Rizses tál grillezett csirkével",
  "Apple & almond butter": "Alma és mandulavaj",
  "Salmon with roasted vegetables": "Lazac sült zöldségekkel",
  "Complete blood count": "Teljes vérkép",
  "Hemoglobin": "Hemoglobin",
  "Platelets": "Vérlemezkék",
  "White blood cells": "Fehérvérsejtek",
  "Lipid panel": "Lipidpanel",
  "LDL cholesterol": "LDL-koleszterin",
  "HDL cholesterol": "HDL-koleszterin",
  "Triglycerides": "Trigliceridek",
  "Metabolic panel": "Anyagcsere-panel",
  "Glucose": "Glükóz",
  "Sodium": "Nátrium",
  "Potassium": "Kálium",
  "normal": "normál",
  "high": "magas",
  "low": "alacsony",
  "abnormal": "kóros",
  "critical": "kritikus",
  "{count} flagged result": "{count} megjelölt eredmény",
  "Load more": "Továbbiak betöltése",
  "View all": "Összes megtekintése",
  "Stale request": "Elavult kérés",
  "Session expired": "A munkamenet lejárt",
  "Could not read records": "Nem sikerült beolvasni az adatokat",
  "Overview": "Áttekintés",
  "Weight": "Testsúly",
  "Meals": "Étkezések",
  "Lab results": "Laborleletek",
  "Daily nutrition, weight trends and recent lab reports.": "Napi táplálkozás, testsúlytrendek és legutóbbi laborleletek.",
  "Measurements over time, in kilograms.": "Mérések időbeli alakulása, kilogrammban.",
  "Nutrition and meals for the selected day.": "Táplálkozás és étkezések a kiválasztott napon.",
  "Reports by collection date and flags from your laboratory.": "Laborleletek a mintavétel dátuma és a laboratóriumi jelölések szerint.",
  "Today": "Ma",
  "My records": "Saját adataim",
  "Sample data": "Mintaadatok",
  "Unable to load records. Check the connection and database.": "Nem sikerült betölteni az adatokat. Ellenőrizd a kapcsolatot és az adatbázist.",
  "Try again": "Próbáld újra",
  "Reference": "Referencia",
  "Therapeutic": "Terápiás",
  "Interpretation": "Értelmezés",
  "Range": "Tartomány",
  "Low": "Alacsony",
  "High": "Magas",
  "Change within the selected period": "Változás a kiválasztott időszakon belül",
  "Body weight": "Testsúly",
  "7D": "7 nap",
  "30D": "30 nap",
  "90D": "90 nap",
  "No measurements in this range. Last entry: {date}": "Ebben a tartományban nincsenek mérések. Utolsó bejegyzés: {date}",
  "No weight measurements yet.": "Még nincsenek testsúlymérések.",
  "Weight in kilograms over {period} days": "Testsúly kilogrammban {period} nap alatt",
  "Protein": "Fehérje",
  "Carbs": "Szénhidrát",
  "Fat": "Zsír",
  "Fiber": "Rost",
  "Sugar": "Cukor",
  "Saturated fat": "Telített zsír",
  "Salt": "Só",
  "Daily nutrition": "Napi táplálkozás",
  "Estimated": "Becsült",
  "Approximate energy split by macronutrient using 4, 4 and 9 kcal per gram": "Hozzávetőleges energiafelosztás makrotápanyagok szerint, grammonként 4, 4 és 9 kcal felhasználásával",
  "No nutrition logged for this day.": "Erre a napra még nem rögzítettél tápanyagbevitelt.",
  "Breakfast": "Reggeli",
  "Lunch": "Ebéd",
  "Dinner": "Vacsora",
  "Snack": "Kisétkezés",
  "Meal diary": "Étkezési napló",
  "No meals on this day.": "Ezen a napon nincsenek étkezések.",
  "Meal breakdown": "Étkezésenkénti bontás",
  "Nutrients": "Tápanyagok",
  "Recent labs": "Legutóbbi laborleletek",
  "Reports": "Laborleletek",
  "All": "Összes",
  "Flagged": "Megjelölt",
  "{count} result": "{count} eredmény",
  "{count} results": "{count} eredmény",
  "{count} flagged": "{count} megjelölt",
  "No flagged results.": "Nincs megjelölt eredmény.",
  "No lab reports yet.": "Még nincsenek laborleletek.",
  "Measurement history": "Mérési előzmények",
  "No measurements by this date.": "Eddig a dátumig nem történt mérés.",
  "Loading report": "Laborlelet betöltése",
  "Back to lab results": "Vissza a laborleletekhez",
  "Filter results": "Eredmények szűrése",
  "No matching results.": "Nincs a feltételeknek megfelelő eredmény.",
  "Report unavailable. Refresh to check for changes.": "A laborlelet nem érhető el. Frissíts az esetleges változások ellenőrzéséhez.",
  "Retry loading more": "Továbbiak betöltésének újrapróbálása",
  "Sign out": "Kijelentkezés",
  "Account": "Fiók",
  "Signed in as": "Bejelentkezve mint",
  "Verified email": "Megerősített e-mail-cím",
  "Showing the workspace linked to this verified account. This dashboard is read-only.": "A hitelesített fiókhoz kapcsolt munkaterület látható. Ez az irányítópult csak olvasható.",
  "Use Refresh after logging new data.": "Új adatok rögzítése után használd a Frissítést.",
  "Data source": "Adatforrás",
  "Showing the profile selected on the OpenHealth server. This dashboard is read-only.": "Az OpenHealth szerveren kiválasztott profil látható. Ez az irányítópult csak olvasható.",
  "Sample data is active. These examples are fictional.": "Jelenleg mintaadatokat látsz. A példák kitaláltak.",
  "To view your records, restart the Blood app with <code>OPENHEALTH_DB</code> set to your database path and <code>OPENHEALTH_PERSON</code> set to your MCP person ID.": "Az adataid megtekintéséhez indítsd újra a Blood alkalmazást úgy, hogy az <code>OPENHEALTH_DB</code> az adatbázisod elérési útjára, az <code>OPENHEALTH_PERSON</code> pedig az MCP személyazonosítódra legyen beállítva.",
}

const hungarian = {
  ...authHu,
  ...dashboardHu,
  "Health sections": "Egészségügyi szakaszok",
  "Refresh data": "Adatok frissítése",
  "Previous day": "Előző nap",
  "Next day": "Következő nap",
  "Select date": "Válassz dátumot",
  "Close": "Bezárás",
  "Language": "Nyelv",
  "Could not save your language. Try again.": "Nem sikerült menteni a nyelvet. Próbáld újra.",
}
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
    ? `<h1><span lang="en">Choose your language</span><br><span lang="hu">Válassz nyelvet</span></h1>
       <p class="authText"><span lang="en">For the dashboard and MCP.</span><br><span lang="hu">Az irányítópulthoz és az MCP-hez.</span></p>`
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
      throw Error(t("Could not read records"))
    }
    throw Error(t("Could not read records"))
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
const reportHref = (id) => `#labs/${encodeURIComponent(id)}`
function readRoute() {
  const raw = location.hash.slice(1)
  const slash = raw.indexOf("/")
  if (slash >= 0) {
    if (raw.slice(0, slash) !== "labs") return { tab: "overview", reportId: "" }
    try {
      return { tab: "labs", reportId: decodeURIComponent(raw.slice(slash + 1)) }
    } catch {
      return { tab: "overview", reportId: "" }
    }
  }
  return { tab: Object.hasOwn(tabs, raw) ? raw : "overview", reportId: "" }
}
async function load() {
  if (session !== "active") return
  const id = ++loading
  const route = readRoute()
  tab = route.tab
  const reportId = route.reportId
  if (tab !== "labs") flagsOnly = false
  dialog.close()
  $("nav").innerHTML = Object.entries(tabs)
    .map(([k, v]) => `<a href="#${k}" ${tab === k ? 'aria-current="page"' : ""}>${icon(k)}${esc(t(v))}</a>`)
    .join("")
  $("h1").textContent = t(tabs[tab])
  document.title = t(tabs[tab]) + " · OpenHealth"
  $("#subtitle").textContent = reportId
    ? t("Loading report")
    : {
        overview: t("Daily nutrition, weight trends and recent lab reports."),
        weight: t("Measurements over time, in kilograms."),
        meals: t("Nutrition and meals for the selected day."),
        labs: t("Reports by collection date and flags from your laboratory."),
        medications: t("Regimens, daily schedule, intake history and adherence."),
      }[tab]
  $(".dates").style.display = tab === "labs" ? "none" : "flex"
  $("#picker span").textContent = (day === today() ? t("Today") + ", " : "") + date(day, day !== today())
  $("#picker input").value = day
  $("#picker input").max = today()
  $("#next").disabled = day >= today()
  content.className = tab === "overview" ? "grid" : "stack"
  content.setAttribute("aria-busy", "true")
  const keys =
    tab === "overview"
      ? Object.keys(views)
      : [{ weight: "weights", meals: "diary", labs: "reports" }[tab]]
  // Cached promises (including paginated history) settle before the next paint.
  const frame = requestAnimationFrame(() => {
    if (id !== loading) return
    content.innerHTML = reportId
      ? `${backLink()}<section class="card">${reportSkeleton()}</section>`
      : dashboardSkeleton(tab)
  })
  try {
    connected = (await api("settings")).connected
    if (id !== loading) return
    $("#profile").innerHTML = `<i>${icon("profile", 20)}</i>${connected ? esc(t("My records")) : esc(t("Sample data"))}`
    if (reportId) {
      const report = connected
        ? (await api("report", { report: reportId })).report
        : (await import("./sample.js")).sample(day, shift, t).reports.find((r) => r.reportId === reportId)
      if (id !== loading) return
      if (!report) throw Error()
      renderReport(report)
      return
    }
    const result = {}
    if (!connected) {
      Object.assign(result, (await import("./sample.js")).sample(day, shift, t))
      if (flagsOnly) result.reports = result.reports.filter((r) => r.observations.some(flagged))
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
              }
              result.workoutDiary = { status: "ready", items }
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
      content.innerHTML = `${backLink()}<section class="card">${empty(esc(t("Report unavailable. Refresh to check for changes.")))}</section>`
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
  const el = $(".chart")
  if (!el) return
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
function render() {
  let body
  if (tab === "overview") body = weight() + nutrition() + meals() + workoutDiary() + medicationOverview() + labs()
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
  if (tab === "labs") body = labs()
  if (tab === "medications") body = medications()
  content.className = tab === "overview" ? "grid" : "stack"
  content.innerHTML = body
  chart()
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
  if (tab === "overview") return weightCard + nutritionCard + mealsCard + workoutDiarySkeleton() + medicationsCard + labsCard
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
function renderReport(report) {
  const observations = report.observations || []
  const count =
    observations.length === 1
      ? t("{count} result", { count: observations.length })
      : t("{count} results", { count: observations.length })
  $("h1").textContent = report.laboratory
  document.title = report.laboratory + " · OpenHealth"
  $("#subtitle").textContent = `${date(report.collectedAt.slice(0, 10))} · ${count} · ${flagCount(observations)}`
  content.className = "stack"
  content.innerHTML = `${backLink()}<section class="card reportPage"><input type="search" id="reportFilter" aria-label="${esc(t("Filter results"))}" placeholder="${esc(t("Filter results"))}"><div id="results"></div></section>`
  const filter = $("#reportFilter")
  const results = $("#results")
  const draw = () => {
    const q = filter.value.trim().toLowerCase()
    results.innerHTML =
      observations
        .filter((o) =>
          [o.source.label, o.biomarker, o.loinc, o.interpretation, t(o.interpretation || "")].join(" ").toLowerCase().includes(q),
        )
        .map((o) => {
          const ranges = (o.referenceRanges || []).map(rangeHtml).join("")
          return `<div class="row"><span class="grow"><b>${esc(o.source.label)}</b><small>${esc(o.source.section)}</small></span><b>${esc(o.source.value)} ${esc(o.source.unit ?? o.value?.unit)}</b>${o.interpretation ? `<span class="badge ${flagged(o) ? "flag" : ""}">${esc(t(o.interpretation))}</span>` : ""}${ranges ? `<div class="range">${ranges}</div>` : ""}${o.notes ? `<div class="range">${esc(o.notes)}</div>` : ""}</div>`
        })
        .join("") || empty(esc(t("No matching results.")))
  }
  filter.oninput = draw
  draw()
}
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
  window.scrollTo(0, 0)
  load()
}
window.onresize = chart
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
