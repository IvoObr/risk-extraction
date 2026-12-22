# Web review pane

Status: ready-for-agent
Blocked by: 04, 05, 14

## Goal

Measures, Covenants, rejected items and Findings, with correct, flag and supply controls wired to the Correction endpoint.

## Acceptance criteria

- Correcting a value posts a `replace` and the view updates.
- An indeterminate Finding renders as a prompt naming the missing Measure.
- Supplying that Measure posts a `supply` and the Finding resolves to a real verdict on screen.
- Rejected items are shown with their validation reason, not hidden.
- A Finding shows the policy and threshold behind it.
