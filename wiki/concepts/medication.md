# Medications

The [owner's request](../sources/medication.md) covers ongoing medicine and vitamin habits and time-limited prescriptions. A **regimen** describes a plan. An **intake** records what a person reports taking. A **scheduled dose** is one expected occurrence of a regimen. A **course** is a regimen with a defined end.

The following implementation rules come from the requested plan. They describe tracking only. OpenHealth does not choose a dose or infer prescription instructions.

## BR-001: Expected doses

Use the regimen's local calendar and time zone. Include the start and end dates. An omitted end leaves the regimen open. Each listed time on each matching day produces one occurrence. A supplement may be prescribed and a medicine may be self-directed. Category and source do not determine duration.

Example: a synthetic course at 08:00 and 20:00 on January 1–7 has 14 occurrences and none on January 8. A Monday, Wednesday and Friday vitamin habit has no Saturday expectation.

## BR-002: Outcomes

Each scheduled occurrence has at most one current outcome: taken or explicitly skipped. An elapsed occurrence with no report is unlogged. Silence gives no evidence about consumption. Keep the actual time and quantity of an intake, including when they differ from the plan. A person may record a standalone intake without creating a schedule.

## BR-003: History and retries

Preserve past expectations when a schedule changes or ends. Corrections and retractions retain the original record. Retrying an identical write with the same request ID returns its receipt. Reject conflicting reuse and stale edits. Keep records private to the selected person; [cloud tenancy](cloud-tenancy.md) governs remote identity.

## BR-004: Recorded adherence

For a period, count elapsed scheduled occurrences recorded as taken and divide by all elapsed scheduled occurrences. Show skipped and unlogged counts separately. Exclude future occurrences and standalone intakes. With no elapsed expectations there is no percentage to report.

Example: four elapsed doses with two taken, one skipped and one unlogged give 50% recorded adherence. A separate unscheduled intake leaves that ratio unchanged.

## Implementation and limits

The [calendar rules](../../openhealth/packages/core/medication/timezone.blood) use a bounded set of zones and modern rules for 2007–2099. They do not reproduce all historical changes. A repeated local time uses its first occurrence; a nonexistent time shifts forward by the gap. See [calendar tests](../../openhealth/packages/core/medication/timezone_tests.blood). Streaks cover the requested period only.
