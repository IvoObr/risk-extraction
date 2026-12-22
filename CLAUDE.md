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

Tests first for the pure logic — the rule engine, the Correction reducer, Evidence
verification — whose acceptance criteria are already phrased as assertions.
Implement directly for the skeleton, schemas, persistence, API wiring, web app and
docs, writing the tests a ticket asks for alongside the code.

Two test seams only: unit tests on that pure logic, everything else through the API
seam in-process. Don't add a third suite against the extraction pipeline.
