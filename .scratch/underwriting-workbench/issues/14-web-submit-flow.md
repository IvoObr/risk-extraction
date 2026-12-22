# Web submit flow

Status: ready-for-agent
Blocked by: 11, 13
Estimate: 0.75h

## Goal

Disclosure picker and paste box, triggering extraction and rendering each request state.

## Acceptance criteria

- A fixture can be selected or arbitrary text pasted.
- Latency is visible as a loading state, not a frozen screen.
- A forced provider failure renders an error state with a retry affordance.
