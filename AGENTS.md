# OpenHealth

- [openhealth/](openhealth/) is a native Blood monorepo. Its [workspace](openhealth/workspace.blood) groups executable entry points in `apps/*` and libraries in `packages/*` into a modular monolith. Follow the [workspace guide](openhealth/AGENTS.md).
- [wiki/](wiki/index.md) is a Karpathy-style LLM wiki for domain knowledge and business rules. Maintain it as a connected set of Markdown pages across sessions.

## Development

Read the installed `blood` skill before editing Blood. From `openhealth/`, run `blood test` while iterating, then `blood check`, `blood lint` and `blood build openhealth.mcp.main` before finishing. Use `blood run openhealth.mcp.main` to launch the MCP app.

Before changing domain behavior, consult the wiki index and relevant rules. Update affected pages and tests together. If code and a documented rule disagree, flag the discrepancy for review; current behavior alone cannot establish business intent.

## Wiki workflow

1. **Ingest:** Preserve original, approved material in [raw/](raw/). Keep sources unchanged. Exclude patient-identifying information, credentials and secrets. Create a [source summary](wiki/sources/) with provenance, date, a link to the original and links to affected pages.
2. **Synthesize:** Maintain [concept pages](wiki/concepts/) and add entity pages under `wiki/entities/` as needed. Keep each topic's definition, business rules, synthetic examples and open questions together. Update existing pages first. Link related pages both ways with relative Markdown links.
3. **Record decisions:** Give rules stable IDs such as BR-001 within the relevant page. Document scope, conditions, outcome, exceptions and boundary cases. Cite sources, distinguish confirmed decisions from proposals, and record conflicts with both citations. Link superseded decisions to replacements. Link implementation and tests or identify coverage gaps.
4. **Query:** Start at [the index](wiki/index.md), follow links and cite supporting sources in answers. Save reusable findings to the relevant pages. Ask for clarification when evidence is insufficient to settle a rule.
5. **Maintain:** List pages in the index with a one-line summary. Append dated entries to [the log](wiki/log.md) using `## [YYYY-MM-DD] action | Title`. Check links, orphan pages, duplicate concepts, contradictions and missing evidence or test coverage.
