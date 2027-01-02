# OpenHealth wiki

## Concepts

- [Medications](concepts/medication.md) — vitamin habits, prescription courses, dose history and recorded adherence.

- [Cloud tenancy](concepts/cloud-tenancy.md) — deployed Worker, non-expiring browser and MCP sign-in, authorization boundaries, limits and migration gates.
- [Database operations](concepts/database.md) — cross-cutting native and hosted SQLite trust, connections, contention, rollback, backup, migration (including additive weekly indexes) and retry limits.
- [Meals](concepts/meal.md) — food portions, recipe yield, nutritional estimates and diary history.
- [Weight](concepts/weight.md) — current body weight, measurement history, corrections and pagination.
- [Laboratory reports](concepts/lab.md) — observations, ranges, corrections, history, biomarker trends and [accepted limitations](concepts/lab.md#accepted-limitations).
- [Workout diary](concepts/workout.md) — approved goals, implementation choices, verification and known nuances for entries, loads, MCP, revisions, retries, privacy and dashboard states.
- [Weekly health review](concepts/weekly-health-review.md) — read-only weekly composition rules, implementation contract (calendar, domains, evidence, comparison, fixed trend, lab report/trend links, additive weekly indexes), payload limits, code/tests and owner-approval proposals.

## Sources

- [Medication requirements](sources/medication.md) — owner request for habit tracking and fixed courses.

- [Cloud tenancy evidence](sources/cloud-tenancy.md) — Blood Wasm, Durable Objects, D1, PostgreSQL and OAuth decision evidence.
- [Meal requirements](sources/meal.md) — requested model and references for portion calculations.
- [Weight requirements](sources/weight.md) — the project owner's request for a SQLite-backed weight history.
- [Workout diary requirements](sources/workout.md) — approved scope for workouts, MCP, parity and dashboard.
- [Weekly health review requirements](sources/weekly-health-review.md) — preserved owner request for a weekly report; implementation documented 2026-12-31; proposal defaults still require approval.

[Change log](log.md) · [Wiki workflow](../AGENTS.md#wiki-workflow)
