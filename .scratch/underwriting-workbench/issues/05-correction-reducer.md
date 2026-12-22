# Correction reducer

Status: ready-for-agent
Blocked by: 02

## Goal

The Correction union (`replace`, `flag`, `supply`) and the reducer folding a Correction log over a base Extraction to produce the view.

## Acceptance criteria

- `replace` and `flag` target an item id; `supply` targets a Measure kind and period.
- The base Extraction is never mutated; the view is derived.
- A supplied Measure appears in the view with underwriter provenance.
- A flagged item remains visible, marked, rather than being removed.
- Replaying the same log twice yields an identical view.
