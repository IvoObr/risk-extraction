# Correction reducer

Status: ready-for-agent
Blocked by: 02
Estimate: 0.75h

## Goal

The Correction union (`replace`, `supply`) and the reducer folding a Correction log over a base Extraction to produce the view.

## Acceptance criteria

- `replace` targets an item id; `supply` targets a Measure kind and period.
- The base Extraction is never mutated; the view is derived.
- A supplied Measure appears in the view with underwriter provenance.
- Replaying the same log twice yields an identical view.
