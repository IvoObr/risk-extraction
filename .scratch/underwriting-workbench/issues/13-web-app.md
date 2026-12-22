# Web app

Status: ready-for-agent
Blocked by: 02, 11
Estimate: 1.1h

## Goal

The entire frontend as one component: Vite, React, Tailwind, a fetch hook exposing an explicit `idle | loading | success | error` union, the disclosure picker and paste box, and the review surface with correct and supply controls.

## Acceptance criteria

- A fixture can be selected or arbitrary text pasted, and extraction triggered.
- Every state in the request union is renderable; a forced provider failure shows its error envelope message with a retry affordance.
- Measures, Covenants and Findings are displayed, each extracted item showing its Evidence quote and verified state.
- A supplied Measure shows no quote and says why.
- Correcting a value posts a `replace` and the view updates.
- An indeterminate Finding renders as a prompt naming the missing Measure; supplying it posts a `supply` and the Finding resolves on screen.
- A Finding shows the policy and threshold behind it.
- Responses are parsed with the `core` schemas client-side. No data-fetching library.
