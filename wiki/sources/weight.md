# Weight requirements

[Original request](../../raw/weight.md) · Project owner · 2026-12-24

The first domain tracks a person's current body weight. The request specifies four operations: log a measurement, correct a previous entry, get the latest value and list history in cursor-based pages of 100. It calls for SQLite event sourcing and a vertical slice in core.

The request leaves units, person identifiers and correction ordering open. [Weight](../concepts/weight.md) documents the current choices and tests.

[Wiki index](../index.md)
