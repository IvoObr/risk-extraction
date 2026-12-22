# Repositories

Status: ready-for-agent
Blocked by: 02
Estimate: 0.5h

## Goal

Repository interfaces for Disclosures, Extractions and the Correction log, with in-memory implementations seeded from the fixture corpus.

## Acceptance criteria

- Persistence sits behind an interface that a durable store could satisfy unchanged.
- The Correction log is append-only; nothing in the interface permits editing a past entry.
- Fixture Disclosures are present at boot.
- The restart caveat is noted for the README.
