# Weekly health review requirements

[Original request](../../raw/weekly-health-review.txt) · Supplied 2026-12-30 · Proposal defaults still require owner approval; implementation documented 2026-12-31, integrated update 2027-01-01

The [preserved request](../../raw/weekly-health-review.txt) proposes a read-only Weekly Health Review that composes existing records into a weekly report with week navigation, domain metrics, a calendar, deterministic highlights, historical comparisons, a read-only MCP tool and English/Hungarian dashboard views. It asks for adherence to existing weight, meal, workout, medication and laboratory rules, plus tests, documentation and checks.

The raw text is the original preserved source, checked for personal identifiers, credentials and secrets and kept unchanged. The request itself identifies proposed assumptions needing owner approval, including Monday–Sunday weeks, the same-day weight aggregation rule and threshold choices. Those defaults (and PBR-001–PBR-011) are not approved business rules merely because an implementation branch exists.

The implementation is documented in [Weekly health review](../concepts/weekly-health-review.md#implementation-2026-12-31) on published branch `weekly-health-review` (PR #13): a read-only shared weekly service with calendar and domain states, bounded evidence references and partial trend flags, MCP tool, cloud view and dashboard (script, styles, labels, sample report and browser suites). It is integrated with main's biomarker trends (weekly lab comparability and trend links on every keyed observation) and reports standalone medication/supplement intakes separately outside adherence. Proposal defaults remain pending owner approval; no merge into main is claimed.

Affected pages: [Weekly health review](../concepts/weekly-health-review.md), [Weight](../concepts/weight.md), [Meals](../concepts/meal.md), [Workout diary](../concepts/workout.md), [Medications](../concepts/medication.md), [Laboratory reports](../concepts/lab.md), [Cloud tenancy](../concepts/cloud-tenancy.md), [Database operations](../concepts/database.md), [the root README](../../README.md), [cloud README](../../openhealth/cloud/README.md) and the [wiki index](../index.md).

[Wiki index](../index.md)
