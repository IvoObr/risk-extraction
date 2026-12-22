# Web review pane

Status: ready-for-agent
Blocked by: 04, 05, 14
Estimate: 1h

## Goal

Measures, Covenants and Findings, with correct and supply controls wired to the Correction endpoint. Rejected items are not rendered; see 'Cut from scope' in the spec.

## Acceptance criteria

- Correcting a value posts a `replace` and the view updates.
- An indeterminate Finding renders as a prompt naming the missing Measure.
- Supplying that Measure posts a `supply` and the Finding resolves to a real verdict on screen.
- A Finding shows the policy and threshold behind it.
- Covenants are displayed, with the README explaining why no rule consumes them.
