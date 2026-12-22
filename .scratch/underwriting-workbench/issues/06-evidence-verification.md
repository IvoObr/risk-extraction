# Evidence verification

Status: ready-for-agent
Blocked by: 02
Estimate: 0.3h

## Goal

Verify Evidence against its Disclosure: assert the text at the offsets equals the quote, and mark the Evidence unverified when it does not. No relocation by search; see 'Cut from scope'.

## Acceptance criteria

- Matching offsets verify without modification.
- Non-matching offsets yield unverified Evidence, and the item is kept rather than dropped.
- Offsets out of range are handled without throwing.
