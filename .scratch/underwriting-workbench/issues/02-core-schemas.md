# Core schemas

Status: ready-for-agent
Blocked by: 01
Estimate: 0.75h

## Goal

Zod schemas for Disclosure, Evidence, Measure (as a Provenance discriminated union), Covenant, Extraction and rejected items, plus the ids minted per extracted item.

## Acceptance criteria

- A Measure is unrepresentable without either Evidence or a supplying underwriter.
- Evidence carries quote, start, end and a verified flag.
- An Extraction holds measures, covenants and rejected items as three distinct collections.
- Every Measure and Covenant has a stable id minted at extraction time.
