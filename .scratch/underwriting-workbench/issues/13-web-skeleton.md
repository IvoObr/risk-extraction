# Web skeleton

Status: ready-for-agent
Blocked by: 02
Estimate: 0.5h

## Goal

Vite, React, Tailwind, and the fetch hook exposing an explicit `idle | loading | success | error` union.

## Acceptance criteria

- Responses are parsed with the `core` schemas client-side.
- Every state in the union is renderable; none is implicit.
- An API error surfaces its envelope message rather than a generic failure.
- No data-fetching library is a dependency.
