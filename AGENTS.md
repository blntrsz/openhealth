# OpenHealth

- [openhealth/](openhealth/) is a native Blood monorepo. Its [workspace](openhealth/workspace.blood) groups executable entry points in `apps/*` and libraries in `packages/*` into a modular monolith. Follow the [workspace guide](openhealth/AGENTS.md).
- [wiki/](wiki/index.md) is a Karpathy-style LLM wiki for domain knowledge and business rules. Maintain it as a connected set of Markdown pages across sessions.

## Development

Read the installed `blood` skill before editing Blood. From `openhealth/`, run `blood test` while iterating, then `blood check`, `blood lint` and `blood build openhealth.main` before finishing. Use `blood run openhealth.main` to launch the MCP app.

Before changing domain behavior, consult the wiki index and relevant rules. Update affected pages and tests together. If code and a documented rule disagree, flag the discrepancy for review; current behavior alone cannot establish business intent.

## Wiki workflow

1. **Ingest:** Preserve original, approved source material in [wiki/raw/](wiki/raw/). Keep sources unchanged. Cite a file and section or a stable external URL for each claim. Exclude patient-identifying information, credentials and secrets.
2. **Synthesize:** Update existing pages first. Use [domain/](wiki/domain/) for concepts and [rules/](wiki/rules/) for decisions. Link related pages both ways with relative Markdown links. Distinguish confirmed facts from proposals and open questions. Record conflicting evidence with both citations.
3. **Query:** Start at [the index](wiki/index.md), follow links and cite supporting sources in answers. Save reusable findings to the relevant pages. Ask for clarification when evidence is insufficient to settle a rule.
4. **Maintain:** List new pages in the index and append a dated summary with links to [the log](wiki/log.md). After edits, check links, orphan pages, duplicate concepts, contradictions and rules missing sources or test coverage.
