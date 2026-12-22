# Persistence

Status: ready-for-agent
Blocked by: 02
Estimate: 0.25h

## Goal

Module-level maps holding Disclosures, Extractions and the append-only Correction log, seeded from the fixture corpus. No repository interface; see 'Cut from scope'.

## Acceptance criteria

- The Correction log is only ever appended to.
- Fixture Disclosures are present at boot.
- The restart caveat and the missing repository seam are noted for the README.
