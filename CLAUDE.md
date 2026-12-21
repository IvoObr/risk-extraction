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
