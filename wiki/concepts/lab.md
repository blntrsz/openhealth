# Laboratory reports

A report groups observations from one collection time. An observation preserves a reported result and its context. A biomarker key identifies comparable measurements across reports. Choose separate keys when specimen or reporting method makes the results incomparable.

These are implemented OpenHealth conventions. See the [service](../../openhealth/packages/core/lab/service.blood), [report types](../../openhealth/packages/core/lab/report.blood), [validation rules](../../openhealth/packages/core/lab/rules.blood) and [MCP examples](../../README.md#lab-tools). The design draws on [FHIR DiagnosticReport.result](https://hl7.org/fhir/R4/diagnosticreport-definitions.html#DiagnosticReport.result) and [Observation](https://hl7.org/fhir/R4/observation.html); it implements a local format.

## Accepted limitations

The project owner accepted these limits for the current local version on 2026-12-24:

- **PDF extraction:** The agent extracts the results and checks them against the original before calling [`lab.log`](../../README.md#lab-tools). The server accepts structured data and does not read or store PDFs.
- **Terminology and units:** OpenHealth does not automatically map labels to biomarkers or LOINC codes, normalize units, or convert values. Preserve the printed result and leave uncertain mappings unset. Confirm comparability before combining results in a history.
- **Privacy and access:** The [local SQLite database](../../README.md#run) is unencrypted. The server has no authentication or per-person authorization. Anyone with server access can read or change records for any `personId`. Restrict access to the server and database, keep personal reports out of Git, and use synthetic data for tests. Retraction retains the original results.

## BR-002: Import a reviewed report

- Supply a person, laboratory, external report ID and RFC 3339 collection time with offset. A validation time, if supplied, must be at least as late. Resolve uncertain times before importing. Keep source context in notes.
- Each observation has a unique ID within the report, a source label and source value. Preserve source spelling and precision. Quantities use decimal strings and an optional comparator and unit. Other forms are `{"type":"coded","code":"negative"}`, `{"type":"text","text":"see note"}` and `{"type":"absent","reason":"not performed"}`.
- Each range belongs to its observation and uses its unit. Record reference, therapeutic and interpretation bands separately. Omitted bounds, inclusivity and flags remain unspecified. OpenHealth does not infer a clinical interpretation.
- A biomarker key is optional. Unmapped rows remain searchable by label. Use stable keys for comparable results and preserve method, specimen, origin and LOINC when known. A link names a different row in the same report via `target` and a kind: `derived_from`, `component_of` or `equivalent_representation`. The caller verifies terminology and units.
- The entire report must validate before writing. Limits are 1–500 rows and 512 KiB after encoding. Replaying the same original report returns its original receipt. Changing the content under the same person, laboratory and external ID returns a conflict.

## BR-003: Preserve revisions and collection order

The [SQLite layer](../../openhealth/packages/core/lab/sqlite.blood) appends one event per revision. Recording or correcting a report stores its complete state. Retraction stores a tombstone. The unique stream revision lets one of two concurrent changes succeed. After a conflict, read the current report before attempting a new edit.

Corrections replace one complete observation, preserving its ID and the report's collection time. Provide a reason and the current revision. Retraction hides the report from all active views and preserves the entire event history. Retrying an original import cannot undo a correction or retraction.

Latest and history use collection time, with original event ID breaking ties. For example, importing a January report after a February report leaves February first. A cursor resumes after the last returned report. Matching rows in one report stay together. Results reflect corrections visible when read.

**Verification:** [Domain tests](../../openhealth/packages/core/lab/report_tests.blood) and [MCP tests](../../openhealth/apps/mcp/server_tests.blood).

[Wiki index](../index.md)
