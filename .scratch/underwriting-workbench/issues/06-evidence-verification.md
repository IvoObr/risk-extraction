# Evidence verification

Status: ready-for-agent
Blocked by: 02
Estimate: 0.75h

## Goal

Verify Evidence against its Disclosure: assert the text at the offsets equals the quote, relocate by search on mismatch, and mark unverified when the quote is absent entirely.

## Acceptance criteria

- Matching offsets verify without modification.
- Wrong offsets with a findable quote are corrected to the located span and verified.
- A quote absent from the Disclosure yields unverified Evidence, and the item is kept rather than dropped.
- Multiple occurrences of a quote resolve deterministically.
