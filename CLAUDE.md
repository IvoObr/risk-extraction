# Risk Extraction

## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles unchanged (`needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. Both are created
lazily by `/domain-modeling` as terms and decisions get resolved — if they don't
exist yet, proceed silently rather than scaffolding them.

## Current work

Underwriting workbench. Read these before implementing any ticket:

- `.scratch/underwriting-workbench/spec.md` — design, API surface, and what was cut
- `GLOSSARY.md` — canonical terms; use these names in code, not the brief's synonyms
- `docs/adr/` — five decisions, all load-bearing; don't contradict one silently

Scope is held at ~6.5h deliberately, below the full design's ~13h. Don't add cut
material back: `## Cut from scope` in the spec lists it, and the README documents it.

### TDD seams

Tests first for tickets 04, 05, 06 and 08 — pure logic whose acceptance criteria are
already phrased as assertions. Implement directly for 01, 02, 03, 10, 11, 13, 17 and
18, writing the tests a ticket asks for alongside the code.
