const DEFAULT_LANGUAGE = "en";
const SUPPORTED_LANGUAGES = new Set(["en", "hu"]);

export function normalizeLanguage(language) {
  return typeof language === "string" && SUPPORTED_LANGUAGES.has(language)
    ? language
    : DEFAULT_LANGUAGE;
}

// Hungarian human-readable descriptions. Schema keys, tool names, enum values and
// structured data remain unchanged. Unknown descriptions fall back to English.
const HU_DESCRIPTIONS = {
  "Chosen local weekdays.": "A hét kiválasztott napjai helyi idő szerint.",
  "Correct or retract a medication record using its current revision. Omit replacement to retract and preserve history. Identical requestId retries return the original receipt.": "Gyógyszerszedési bejegyzés javítása vagy visszavonása az aktuális verzió alapján. Visszavonáshoz hagyd ki a replacement mezőt. Az előzmények megmaradnak. Azonos requestId esetén az eredeti visszaigazolást kapod.",
  "Create a medication regimen plan or replace an existing plan by id and revision. Identical requestId retries return the original receipt.": "Szedési terv létrehozása vagy cseréje az id és revision alapján. Azonos requestId esetén az eredeti visszaigazolást kapod.",
  "Current revision for optimistic concurrency.": "Aktuális verzió az egyidejű módosítások ellenőrzéséhez.",
  "Dose unit such as mg, g, mL, tablet or capsule.": "Az adag egysége, például mg, g, mL, tabletta vagy kapszula.",
  "Existing regimen revision. Supply with id to replace a plan, or omit both to create one.": "A meglévő terv verziója. Cseréhez add meg az id mezővel együtt, új tervhez mindkettőt hagyd ki.",
  "Explicit supported IANA time zone identifier such as UTC or America/New_York.": "Támogatott IANA-időzóna azonosítója, például UTC vagy America/New_York.",
  "First included local date in YYYY-MM-DD format.": "Az első érintett helyi dátum YYYY-MM-DD formátumban.",
  "Include retracted records when true. Defaults to false.": "Ha true, a visszavont bejegyzéseket is tartalmazza. Alapérték: false.",
  "Inclusive end local date in YYYY-MM-DD format.": "Helyi záródátum YYYY-MM-DD formátumban, a megadott napot is beleértve.",
  "Independent source: prescribed, self_directed or unspecified.": "A kategóriától független eredet: prescribed, self_directed vagy unspecified.",
  "List inclusive local-date scheduled occurrences with taken, skipped, unlogged or upcoming state.": "Az ütemezett adagok listája a helyi kezdő- és zárónapot is beleértve, taken, skipped, unlogged vagy upcoming állapottal.",
  "List medication records newest first with optional local-date, regimen and retraction filters. Pass nextCursor as cursor for the next page.": "Bejegyzések a legfrissebbel kezdve, helyi dátum, terv és visszavonás szerint szűrhetők. A következő oldalhoz add át a nextCursor értékét cursor paraméterként.",
  "List medication regimen plans with status and course progress. Optional status filter defaults to all.": "Szedési tervek listája állapottal és a kúra előrehaladásával. Az állapotszűrő alapértéke all.",
  "Mark a scheduled medication occurrence as explicitly skipped. Identical requestId retries return the original receipt.": "Ütemezett adag megjelölése szándékosan kihagyottként. Azonos requestId esetén az eredeti visszaigazolást kapod.",
  "Maximum records per page (1-100). Defaults to 100.": "Az oldalankénti bejegyzések felső határa (1–100). Alapérték: 100.",
  "One to eight distinct local times in 24-hour HH:MM format.": "Egy–nyolc különböző helyi időpont 24 órás HH:MM formátumban.",
  "Optional inclusive end date. Omit to end on the current local date in the regimen time zone.": "Nem kötelező zárónap, amely még a terv része. Ha kihagyod, a terv a saját időzónája szerinti mai nappal ér véget.",
  "Optional inclusive end local date in YYYY-MM-DD format.": "Nem kötelező helyi záródátum YYYY-MM-DD formátumban, a megadott napot is beleértve.",
  "Optional inclusive start local date in YYYY-MM-DD format.": "Nem kötelező helyi kezdődátum YYYY-MM-DD formátumban, a megadott napot is beleértve.",
  "Optional last included local date in YYYY-MM-DD format.": "Az utolsó érintett helyi dátum YYYY-MM-DD formátumban. Nem kötelező.",
  "Optional reason for the correction or retraction.": "A javítás vagy visszavonás indoka. Nem kötelező.",
  "Optional regimen status filter. Defaults to all.": "Nem kötelező szűrő a terv állapotára. Alapérték: all.",
  "Optional strength text such as 500 mg.": "A hatáserősség szöveges megadása, például 500 mg. Nem kötelező.",
  "Plan or intake category: medicine or supplement.": "A terv vagy a bevétel kategóriája: medicine vagy supplement.",
  "Positive dose amount as a number or exact decimal string.": "Pozitív adagmennyiség számként vagy pontos tizedes törtként, szöveges formában.",
  "RFC 3339 timestamp with offset. Required for taken; omit for skipped.": "RFC 3339 szerinti időbélyeg időzóna-eltolással. A taken állapothoz kötelező, skipped esetén hagyd ki.",
  "Record a taken intake for an existing scheduled occurrence or as a standalone intake. Supply exactly one of occurrenceId or standalone; dose may override the planned dose only with occurrenceId. Identical requestId retries return the original receipt.": "Bevétel rögzítése ütemezett adaghoz vagy önállóan. Az occurrenceId és a standalone közül pontosan egyet adj meg. A dose csak occurrenceId mellett írhatja felül a tervezett adagot. Azonos requestId esetén az eredeti visszaigazolást kapod.",
  "Record identifier returned by a previous intake or correction write.": "Egy korábbi bevétel vagy javítás rögzítésekor kapott bejegyzésazonosító.",
  "Regimen identifier returned by medication_set_regimen.": "A medication_set_regimen által visszaadott tervazonosító.",
  "Regimen plan name.": "A szedési terv neve.",
  "Replacement state: taken or skipped.": "Új állapot: taken vagy skipped.",
  "Set an inclusive end date for a regimen using its current revision. Omit endsOn to end on the current local date in the regimen time zone. Identical requestId retries return the original receipt.": "A terv utolsó napjának beállítása az aktuális verzió alapján. Ha kihagyod az endsOn mezőt, a terv a saját időzónája szerinti mai nappal ér véget. Azonos requestId esetén az eredeti visszaigazolást kapod.",
  "Stable scheduled occurrence identifier in <regimenId>:<YYYY-MM-DD>:<HH:MM> format.": "Az ütemezett adag állandó azonosítója <regimenId>:<YYYY-MM-DD>:<HH:MM> formátumban.",
  "Standalone intake name.": "Az önállóan rögzített bevétel neve.",
  "Summarize recorded adherence, streaks and course progress over an inclusive local-date range. Unlogged elapsed occurrences remain unknown.": "A rögzített tervkövetés, a sorozatok és a kúrák előrehaladásának összesítése a helyi kezdő- és zárónapot is beleértve. A már esedékes, de nem naplózott adagok kimenetele ismeretlen marad.",
  "When the intake occurred, as an RFC 3339 timestamp with an explicit offset.": "A bevétel időpontja RFC 3339 szerinti időbélyegként, kifejezett időzóna-eltolással.",
  "Amount in grams.": "Mennyiség grammban.",
  "Amount in kilograms.": "Mennyiség kilogrammban.",
  "Archive a recipe using its current revision, preserving history. Requires a replay requestId.": "Recept archiválása az aktuális revízióval, az előzmények megőrzésével. Újrajátszási requestId szükséges.",
  "Archive an ingredient using its current revision, preserving history. Requires a replay requestId.": "Összetevő archiválása az aktuális revízióval, az előzmények megőrzésével. Újrajátszási requestId szükséges.",
  "Calculate meal lines and nutrient totals without saving the meal. Use the same meal input shape as meal.log.": "Számítsd ki az étkezés egyes tételeinek tápértékét és a tápanyagok összmennyiségét az étkezés mentése nélkül. Az étkezés adatait a meal.log bemeneti formátumában add meg.",
  "Carbohydrate in grams per 100 g of edible ingredient.": "Szénhidrát grammban 100 g ehető összetevőre.",
  "Correct a measurement by id. Supply the replacement kg, not a delta.": "Javíts ki egy mérést az id alapján. A kg mezőben az új értéket add meg, ne a különbséget.",
  "Create a reusable ingredient with nutrients per 100 g, provenance, optional portions and density. Identical requestId retries replay the original receipt.": "Hozz létre egy újra felhasználható összetevőt. Add meg a 100 g-ra vetített tápértékeket és az adatok forrását, valamint igény szerint az adagokat és a sűrűséget. Ha ugyanazzal a requestId értékkel ismétled meg a kérést, az eredeti visszaigazolást kapod vissza.",
  "Create a reusable recipe from ingredient components and a yield. Quantities for ingredients use grams, kilograms, milliliters, liters or declared portions. Identical requestId retries replay the original receipt.": "Hozz létre egy újra felhasználható receptet az összetevők és a hozam megadásával. Az összetevők mennyiségét grammban, kilogrammban, milliliterben, literben vagy előre megadott adagokban add meg. Ha ugyanazzal a requestId értékkel ismétled meg a kérést, az eredeti visszaigazolást kapod vissza.",
  "Current record revision for optimistic concurrency.": "A rekord aktuális revíziója az optimista konkurenciakezeléshez.",
  "Edible grams in one portion.": "Egy adag ehető részének tömege grammban.",
  "Energy in kilocalories per 100 g of edible ingredient.": "Energia kilokalóriában 100 g ehető összetevőre.",
  "Exact signed decimal using a dot, no exponent.": "Pontos előjeles tizedes szám ponttal, kitevő nélkül.",
  "Exclusive end local date in YYYY-MM-DD format.": "Helyi záródátum YYYY-MM-DD formátumban. A zárónap már nem tartozik bele az időszakba.",
  "Fat in grams per 100 g of edible ingredient.": "Zsír grammban 100 g ehető összetevőre.",
  "Find all observations for an exact biomarker key, grouped by report, newest first.": "Keresd meg egy pontos biomarkerkulcs összes megfigyelését, laborlelet szerint csoportosítva, a legfrissebbel kezdve.",
  "Find stored observations by label, biomarker key or LOINC substring, grouped by report.": "Keresd meg a tárolt megfigyeléseket címke, biomarkerkulcs vagy LOINC-részlet alapján, laborlelet szerint csoportosítva.",
  "Fraction of the recipe batch, such as 1/2 or 0.5.": "A recepttétel hányada, például 1/2 vagy 0.5.",
  "Get the newest corrected measurement, or null if none exists.": "A legújabb javított mérés lekérése, vagy null, ha nincs ilyen.",
  "Get the newest report entry for a biomarker including all matching rows, or null.": "Kérd le a biomarker legfrissebb laborlelet-bejegyzését az összes egyező sorral együtt. Ha nincs ilyen bejegyzés, a visszatérési érték null.",
  "Human-readable portion name such as slice or cup.": "Emberi olvasásra szánt adagnév, például szelet vagy csésze.",
  "Human-readable serving name such as bowl or slice.": "Ember számára olvasható tálalási név, például tál vagy szelet.",
  "Id of a portion declared on the ingredient.": "Az összetevőn megadott adag azonosítója.",
  "Id of a serving declared in the recipe yield.": "A recept hozamában megadott tálalási adag azonosítója.",
  "Inclusive start local date in YYYY-MM-DD format.": "Helyi kezdő dátum, a kezdőnapot is beleértve, YYYY-MM-DD formátumban.",
  "Ingredient components in the recipe.": "A recept összetevői.",
  "Ingredient id consumed directly.": "Közvetlenül fogyasztott összetevő azonosítója.",
  "Ingredient id referenced by this recipe component.": "Az összetevő azonosítója, amelyre ez a receptkomponens hivatkozik.",
  "Ingredient name.": "Összetevő neve.",
  "Ingredients and recipes consumed in this meal.": "Az ebben az étkezésben fogyasztott összetevők és receptek.",
  "List active report summaries newest collection first. Pass nextCursor as cursor.": "Listázd az aktív laborleletek összefoglalóit a mintavétel időpontja szerint, a legfrissebbel kezdve. A nextCursor értékét add át cursor paraméterként.",
  "List meals newest first. from is inclusive and to is exclusive; both are local YYYY-MM-DD days. Optionally filter by meal type and pass nextCursor as cursor for the next page.": "Étkezések listázása legújabb elöl. A from inkluzív, a to exkluzív; mindkettő helyi YYYY-MM-DD formátumú nap. Opcionálisan szűrhetsz étkezéstípus szerint, és a következő oldalhoz add át a nextCursor-t cursor paraméterként.",
  "List observations explicitly flagged by the laboratory, grouped by report.": "Listázd a laboratórium által kifejezetten megjelölt megfigyeléseket, laborlelet szerint csoportosítva.",
  "List up to 100 measurements newest first. Pass nextCursor as cursor for the next page.": "Legfeljebb 100 mérés listázása legújabb elöl. A következő oldalhoz add át a nextCursor-t cursor paraméterként.",
  "Log current body weight in kilograms. Returns id, kg and loggedAtMs (Unix milliseconds).": "Rögzíti az aktuális testsúlyt kilogrammban. A visszaadott mezők: id, kg és loggedAtMs (Unix-idő ezredmásodpercben).",
  "Maximum number of items per page (1-100).": "Egy oldalon lévő elemek maximális száma (1-100).",
  "Maximum number of meals per page (1-100).": "Maximális étkezésszám oldalanként (1-100).",
  "Meal type: breakfast, lunch, dinner, or snack.": "Az étkezés típusa: breakfast, lunch, dinner vagy snack.",
  "Number of portions.": "Adagok száma.",
  "Number of servings represented by this yield portion.": "Az e hozamadag által képviselt tálalási adagok száma.",
  "Number of yield portions.": "Hozamadagok száma.",
  "Only the flag printed by the laboratory.": "Csak a laboratórium által a leleten feltüntetett jelölés.",
  "Opaque nextCursor returned by the previous page.": "Az előző oldal által visszaadott átlátszatlan nextCursor.",
  "Optional alternate names or search aliases.": "Opcionális alternatív nevek vagy keresési aliasok.",
  "Optional brand name.": "Opcionális márkanév.",
  "Optional density in grams per milliliter for volume-to-mass conversion.": "Opcionális sűrűség gramm per milliliter egységben a térfogatról tömegre történő átváltáshoz.",
  "Optional dietary fiber in grams per 100 g.": "Opcionális élelmi rost grammban 100 g-ra.",
  "Optional grouping: mealType or day.": "Opcionális csoportosítás: mealType vagy day.",
  "Optional household portions with gram weights.": "Opcionális háztartási adagok grammban megadott súlyokkal.",
  "Optional ingredient revision; omit for the current revision.": "Opcionális összetevő-revízió; hagyd ki az aktuális revíziónál.",
  "Optional meal type filter.": "Opcionális étkezéstípus-szűrő.",
  "Optional named serving portions produced by the recipe.": "A recept által előállított opcionális, elnevezett tálalási adagok.",
  "Optional provenance note such as a product or label reference.": "Opcionális származási megjegyzés, például termék- vagy címkehivatkozás.",
  "Optional recipe revision; omit for the current revision.": "Opcionális receptrevízió; hagyd ki az aktuális revíziónál.",
  "Optional salt in grams per 100 g.": "Opcionális só grammban 100 g-ra.",
  "Optional saturated fat in grams per 100 g.": "Opcionális telített zsír grammban 100 g-ra.",
  "Optional specific revision to read; omit for the current revision.": "Opcionális konkrét revízió az olvasáshoz; hagyd el az aktuális revízióhoz.",
  "Optional sugar in grams per 100 g.": "Opcionális cukor grammban 100 g-ra.",
  "Optional total edible yield in grams.": "Opcionális teljes ehető hozam grammban.",
  "Portion id, unique within the ingredient.": "Adagazonosító, az összetevőn belül egyedi.",
  "Protein in grams per 100 g of edible ingredient.": "Fehérje grammban 100 g ehető összetevőre.",
  "Provenance of the nutrition data: llm_estimate, product_label, food_database, or user_provided.": "A tápértékadatok származása: llm_estimate, product_label, food_database vagy user_provided.",
  "Read a meal and its current revision, or a specific revision when provided.": "Egy étkezés és az aktuális revíziója olvasása, vagy megadott esetben egy adott revízióé.",
  "Read a recipe and its current revision, or a specific revision when provided.": "Egy recept és az aktuális revíziója olvasása, vagy megadott esetben egy adott revízióé.",
  "Read an active report and its current revision.": "Olvass be egy aktív laborleletet és annak aktuális revízióját.",
  "Read an ingredient and its current revision, or a specific revision when provided.": "Egy összetevő és az aktuális revíziója olvasása, vagy megadott esetben egy adott revízióé.",
  "Recipe id consumed as part of the meal.": "Az étkezés részeként fogyasztott recept azonosítója.",
  "Recipe name.": "Recept neve.",
  "Record identifier.": "Rekordazonosító.",
  "Record one meal atomically. Use RFC 3339 eatenAt with an offset, tagged ingredients or recipes, and requestId as the replay key. Identical retries return the original receipt.": "Rögzíts egy étkezést egyetlen atomi művelettel. Az eatenAt mezőben adj meg egy időzóna-eltolást tartalmazó RFC 3339 szerinti időbélyeget. Használj címkézett összetevőket vagy recepteket, az ismételt kérések azonosítására pedig a requestId értékét. Azonos kérés megismétlésekor az eredeti visszaigazolást kapod vissza.",
  "Record one reviewed report atomically. Use RFC 3339 timestamps. Identical retries return the original receipt.": "Rögzíts atomikusan egy áttekintett laborleletet. Használj RFC 3339 időbélyegeket. Azonos újrapróbálkozások esetén az eredeti visszaigazolást kapod vissza.",
  "Remove a report from active views, preserving its event history. Requires the current revision.": "Távolíts el egy laborleletet az aktív nézetekből úgy, hogy az eseményelőzményei megmaradjanak. Ehhez az aktuális revízió szükséges.",
  "Replace a complete ingredient using the current revision. Give a new requestId for each distinct write.": "Teljes összetevő cseréje az aktuális revízió használatával. Minden különböző íráshoz adj meg új requestId-t.",
  "Replace a complete meal by id using its current revision. Give a new requestId for each distinct write.": "Teljes étkezés cseréje id alapján az aktuális revízió használatával. Minden különböző íráshoz adj meg új requestId-t.",
  "Replace a complete observation by its existing id. Use the current report revision and give a reason.": "Cserélj le egy teljes megfigyelést a meglévő azonosítója alapján. Használd az aktuális laborlelet-revíziót, és adj meg indokot.",
  "Replace a complete recipe using the current revision. Give a new requestId for each distinct write.": "Teljes recept cseréje az aktuális revízió használatával. Minden különböző íráshoz adj meg új requestId-t.",
  "Required replay key. Identical retries return the original receipt.": "Kötelező kulcs az ismételt kérések azonosításához. Azonos kérés megismétlésekor az eredeti visszaigazolást kapod vissza.",
  "Retract a meal from active views using its current revision, preserving event history. Requires a replay requestId.": "Étkezés visszavonása az aktív nézetekből az aktuális revízióval, az eseményelőzmények megőrzésével. Újrajátszási requestId szükséges.",
  "Search ingredients by name, aliases or brand. The query may be empty to match all. Pass nextCursor as cursor for the next page.": "Összetevők keresése név, aliasok vagy márka szerint. A lekérdezés lehet üres, hogy mindenre illeszkedjen. A következő oldalhoz add át a nextCursor-t cursor paraméterként.",
  "Search recipes by name. The query may be empty to match all. Pass nextCursor as cursor for the next page.": "Receptek keresése név szerint. A lekérdezés lehet üres, hogy mindenre illeszkedjen. A következő oldalhoz add át a nextCursor-t cursor paraméterként.",
  "Search text. May be empty to list all records.": "Keresési szöveg. Az összes adat listázásához üres is lehet.",
  "Serving id, unique within the recipe yield.": "Tálalási adag azonosítója, egyedi a recept hozamán belül.",
  "Stable lab report identifier; unique per laboratory and person.": "Stabil laborlelet-azonosító; laboratóriumonként és személyenként egyedi.",
  "Stable row identifier within this report.": "Stabil sorazonosító ezen a laborleleten belül.",
  "Stable specimen- and method-specific key. Omit for unmapped tests.": "Stabil, mintára és módszerre jellemző kulcs. Nem leképezett vizsgálatoknál hagyd ki.",
  "Summarize nutrients over the half-open local date range from inclusive to exclusive. Optionally group by mealType or day.": "Tápanyagok összegzése a félig nyílt helyi dátumtartományban: from inkluzív, to exkluzív. Opcionálisan csoportosíts mealType vagy day szerint.",
  "Volume in liters.": "Térfogat literben.",
  "Volume in milliliters.": "Térfogat milliliterben.",
  "When the meal was eaten as an RFC 3339 timestamp with an offset.": "Az étkezés időpontja RFC 3339 időbélyegként, eltolással.",
  "Whether density is estimated rather than measured.": "A sűrűség becsült, nem mért érték-e.",
  "Whether grams is estimated rather than measured.": "Azt jelzi, hogy a grammban megadott tömeg becsült, nem pedig mért érték-e.",
  "Whether the yield is estimated rather than measured.": "A hozam becsült, nem mért érték-e.",
  "Added load in kilograms on a bodyweight movement.": "Testsúlygyakorlathoz hozzáadott terhelés kilogrammban.",
  "Assisted load in kilograms that reduces resistance.": "Az ellenállást csökkentő támogató terhelés kilogrammban.",
  "Average heart rate in beats per minute.": "Átlagos pulzusszám percenkénti ütésben.",
  "Bodyweight load without added or external resistance.": "Testsúlyterhelés külső vagy hozzáadott ellenállás nélkül.",
  "Energy in kilocalories.": "Energia kilokalóriában.",
  "External load in kilograms.": "Külső terhelés kilogrammban.",
  "Include retracted workouts when true. Defaults to true.": "Ha true, a visszavont edzéseket is tartalmazza. Alapérték: true.",
  "List active workouts for one local day in recorded order. Pass nextCursor as cursor for the next page.": "Aktív edzések listázása egy helyi napra a rögzítés sorrendjében. A következő oldalhoz add át a nextCursor értékét cursor paraméterként.",
  "List workout revisions newest first with optional id and retraction filters. Pass nextCursor as cursor for the next page.": "Edzésrevíziók listázása a legfrissebbel kezdve, opcionális azonosító- és visszavonásszűrővel. A következő oldalhoz add át a nextCursor értékét cursor paraméterként.",
  "Maximum workouts per page (1-100). Defaults to 25.": "Az edzések maximális száma oldalanként (1–100). Alapérték: 25.",
  "Name of the exercise or activity.": "A gyakorlat vagy tevékenység neve.",
  "Optional local time in 24-hour HH:MM or HH:MM:SS format.": "Opcionális helyi időpont 24 órás HH:MM vagy HH:MM:SS formátumban.",
  "Optional notes preserved as recorded.": "Opcionális, változtatás nélkül megőrzött megjegyzések.",
  "Optional positive distance in meters.": "Opcionális pozitív távolság méterben.",
  "Optional positive duration in seconds.": "Opcionális pozitív időtartam másodpercben.",
  "Optional positive repetition count.": "Opcionális pozitív ismétlésszám.",
  "Ordered efforts (1-100).": "Sorrendben megadott erőfeszítések (1–100).",
  "Positive load in kilograms. Required unless load type is bodyweight.": "Pozitív terhelés kilogrammban. A bodyweight típus kivételével kötelező.",
  "Record one completed workout. Use requestId as the replay key. Identical retries return the original receipt.": "Rögzíts egy befejezett edzést. Az ismételt kérések azonosítására használd a requestId értékét. Azonos kérés megismétlésekor az eredeti visszaigazolást kapod vissza.",
  "Replace a workout using its current revision. Give a new requestId for each distinct write.": "Teljes edzés cseréje az aktuális revízió használatával. Minden különböző íráshoz adj meg új requestId-t.",
  "Retract a workout using its current revision and preserve its event history. Identical requestId retries return the original receipt.": "Edzés visszavonása az aktuális revízióval, az eseményelőzmények megőrzésével. Azonos requestId esetén az eredeti visszaigazolást kapod vissza.",
  "Strength sets in submitted order (1-100).": "Erőnléti sorozatok a megadott sorrendben (1–100).",
  "Workout identifier returned by record_workout.": "A record_workout által visszaadott edzésazonosító.",
  "Workout kind: simple, strength, cardio or mixed. Mixed requires at least two effort types.": "Edzés típusa: simple, strength, cardio vagy mixed. A mixed legalább két erőfeszítéstípust igényel.",
  "Workout local date in YYYY-MM-DD format.": "Az edzés helyi dátuma YYYY-MM-DD formátumban.",
};

const TOOL_ERRORS = {
  en: {
    InvalidPerson: "Provide a nonblank personId without surrounding whitespace.",
    InvalidWeight: "kg must be positive and finite.",
    InvalidInput: "Invalid input. Check identifiers and fields against the tool schema.",
    InvalidTime: "Use RFC 3339 timestamps with an offset, or YYYY-MM-DD dates with from before to.",
    InvalidDecimal: "Expected an exact decimal string with a dot and no exponent.",
    InvalidRange: "Invalid reference range.",
    InvalidObservation: "Check observation ids, values and flags.",
    InvalidLink: "Links must reference a different row in the same report.",
    InvalidNutrition: "Check nutritional values per 100 g.",
    InvalidQuantity: "Provide a positive quantity in a supported unit.",
    MissingDensity: "Volume needs ingredient density in g/ml. Otherwise use grams.",
    MissingYield: "Provide finished recipe weight or use a defined serving or batch fraction.",
    UnknownPortion: "Unknown portion for this revision.",
    Overflow: "Quantity exceeds decimal calculation limits.",
    TooLarge: "Request exceeds size, observation, date span or result limits.",
    NotFound: "No matching record, regimen, occurrence or report was found for this person.",
    Conflict: "Conflicting write, active outcome or stale revision. Review the current data before retrying.",
    InvalidCursor: "Invalid cursor for this person or record stream.",
    Storage: "Database operation failed.",
    InvalidDate: "Use valid YYYY-MM-DD dates within supported bounds, with start not after end.",
    InvalidTimeZone: "Use an explicit supported IANA time zone identifier.",
    InvalidDose: "Provide a positive dose amount and a nonblank dose unit.",
    InvalidSchedule: "Provide 1 to 8 unique HH:MM times and valid schedule weekdays, start and end dates.",
    InvalidOccurrence: "Invalid occurrenceId. Use <regimenId>:<YYYY-MM-DD>:<HH:MM>.",
  },
  hu: {
    InvalidPerson: "Adj meg egy nem üres personId értéket, amelynek sem az elején, sem a végén nincs térközkarakter.",
    InvalidWeight: "A kg értékének pozitív, véges számnak kell lennie.",
    InvalidInput: "Érvénytelen bemenet. Ellenőrizd az azonosítókat és a mezőket az eszköz sémája alapján.",
    InvalidTime: "Használj eltolással ellátott RFC 3339 időbélyegeket, vagy YYYY-MM-DD dátumokat, ahol a from korábbi, mint a to.",
    InvalidDecimal: "Pontos tizedes karakterláncot vártunk, ponttal és kitevő nélkül.",
    InvalidRange: "Érvénytelen referenciatartomány.",
    InvalidObservation: "Ellenőrizd a megfigyelésazonosítókat, értékeket és jelzőket.",
    InvalidLink: "A hivatkozásoknak egy másik sorra kell mutatniuk ugyanabban a laborleletben.",
    InvalidNutrition: "Ellenőrizd a tápértékeket 100 g-ra vonatkozóan.",
    InvalidQuantity: "Adj meg pozitív mennyiséget támogatott mértékegységben.",
    MissingDensity: "A térfogathoz az összetevő g/ml-ben megadott sűrűsége szükséges. Egyébként használj grammot.",
    MissingYield: "Add meg az elkészült étel tömegét, vagy használj egy előre meghatározott adagot vagy a teljes elkészült mennyiség egy hányadát.",
    UnknownPortion: "Ismeretlen adag ehhez a revízióhoz.",
    Overflow: "A mennyiség meghaladja a tizedes számítási korlátokat.",
    TooLarge: "A kérés túllépi a méretre, a megfigyelések számára, az időszakra vagy a találatok számára vonatkozó korlátot.",
    NotFound: "Ennél a személynél nem található a keresett bejegyzés, szedési terv, ütemezett adag vagy lelet.",
    Conflict: "Ütköző módosítás, aktív eredmény vagy elavult verzió. Újrapróbálkozás előtt ellenőrizd az aktuális adatokat.",
    InvalidCursor: "Érvénytelen lapozási azonosító ehhez a személyhez vagy adatsorhoz.",
    Storage: "Az adatbázis-művelet sikertelen.",
    InvalidDate: "Adj meg érvényes dátumokat YYYY-MM-DD formátumban a támogatott tartományon belül. A kezdőnap nem lehet későbbi a zárónapnál.",
    InvalidTimeZone: "Adj meg egy támogatott IANA-időzóna-azonosítót.",
    InvalidDose: "Adj meg pozitív adagmennyiséget és nem üres mértékegységet.",
    InvalidSchedule: "Adj meg 1–8 különböző időpontot HH:MM formátumban, érvényes napokat, kezdő- és záródátumot.",
    InvalidOccurrence: "Érvénytelen occurrenceId. A formátum: <regimenId>:<YYYY-MM-DD>:<HH:MM>.",
  },
};

const WORKOUT_TOOLS = new Set([
  "record_workout", "correct_workout", "retract_workout", "list_workouts", "workout_history",
]);

const WORKOUT_ERRORS = {
  en: {
    InvalidInput: "Invalid workout input. Check identifiers and fields against the tool schema.",
    InvalidDay: "Use a valid YYYY-MM-DD local workout day.",
    InvalidTime: "Use 24-hour HH:MM or HH:MM:SS local time.",
    InvalidMeasurement: "Measurement values must be positive where required.",
    InvalidEffort: "Check the workout kind and efforts, including at least one effort and mixed types.",
    InvalidLoad: "Use bodyweight without kg, or external, added or assisted with positive kg.",
    InvalidCursor: "Invalid cursor for this person or workout list.",
    TooLarge: "Workout request exceeds size, effort, set or result limits.",
    NotFound: "Workout not found for this person.",
    Conflict: "Conflicting workout write or stale revision. Review current data before retrying.",
    Storage: "Workout database operation failed.",
  },
  hu: {
    InvalidInput: "Érvénytelen edzésbemenet. Ellenőrizd az azonosítókat és a mezőket az eszköz sémája alapján.",
    InvalidDay: "Használj érvényes YYYY-MM-DD formátumú helyi edzésnapot.",
    InvalidTime: "Használj 24 órás HH:MM vagy HH:MM:SS formátumú helyi időpontot.",
    InvalidMeasurement: "A mérési értékeknek a kötelező esetekben pozitívnak kell lenniük.",
    InvalidEffort: "Ellenőrizd az edzés típusát és erőfeszítéseit, beleértve legalább egy erőfeszítést és a mixed típusokat.",
    InvalidLoad: "A bodyweight típushoz ne adj meg kg értéket; az external, added vagy assisted típushoz pozitív kg szükséges.",
    InvalidCursor: "Érvénytelen kurzor ehhez a személyhez vagy edzéslistához.",
    TooLarge: "Az edzéskérés túllépi a méretre, erőfeszítésre, sorozatra vagy találatokra vonatkozó korlátot.",
    NotFound: "Nem található edzés ehhez a személyhez.",
    Conflict: "Ütköző edzésmódosítás vagy elavult revízió. Újrapróbálkozás előtt ellenőrizd az aktuális adatokat.",
    Storage: "Az edzésadatbázis-művelet sikertelen.",
  },
};

const RPC_ERRORS = {
  en: {
    parseError: "Parse error",
    invalidRequest: "Invalid Request",
    invalidParams: "Invalid params",
    methodNotFound: "Method not found",
    toolExecutionFailed: "Tool execution failed.",
  },
  hu: {
    parseError: "Értelmezési hiba",
    invalidRequest: "Érvénytelen kérés",
    invalidParams: "Érvénytelen paraméterek",
    methodNotFound: "A metódus nem található",
    toolExecutionFailed: "Az eszköz végrehajtása sikertelen.",
  },
};

export function translateDescription(text, language = DEFAULT_LANGUAGE) {
  if (normalizeLanguage(language) !== "hu" || typeof text !== "string") return text;
  return HU_DESCRIPTIONS[text] ?? text;
}

export function localizeToolSchemas(toolSchemas, language = DEFAULT_LANGUAGE) {
  if (normalizeLanguage(language) !== "hu") return toolSchemas;

  const localize = (value) => {
    if (Array.isArray(value)) return value.map(localize);
    if (value === null || typeof value !== "object") return value;
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      result[key] =
        key === "description" && typeof child === "string"
          ? translateDescription(child, "hu")
          : localize(child);
    }
    return result;
  };

  return localize(toolSchemas);
}

export function toolErrorMessage(code, language = DEFAULT_LANGUAGE, toolName) {
  const lang = normalizeLanguage(language);
  if (
    typeof toolName === "string" &&
    WORKOUT_TOOLS.has(toolName) &&
    typeof code === "string" &&
    Object.prototype.hasOwnProperty.call(WORKOUT_ERRORS[lang], code)
  ) {
    return WORKOUT_ERRORS[lang][code];
  }
  const messages = TOOL_ERRORS[lang];
  if (typeof code === "string" && Object.prototype.hasOwnProperty.call(messages, code)) {
    return messages[code];
  }
  return lang === "hu" ? `Az eszköz futtatása sikertelen: ${code}` : `Tool failed: ${code}`;
}

export function rpcErrorMessage(key, language = DEFAULT_LANGUAGE) {
  const lang = normalizeLanguage(language);
  return RPC_ERRORS[lang][key] ?? RPC_ERRORS[DEFAULT_LANGUAGE][key] ?? key;
}
