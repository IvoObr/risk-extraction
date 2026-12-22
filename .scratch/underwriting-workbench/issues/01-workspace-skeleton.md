# Workspace skeleton

Status: ready-for-agent
Estimate: 0.5h

## Goal

npm workspaces with `packages/core`, `apps/api`, `apps/web`. Shared tsconfig base, Vitest at the root, working `npm test` and `npm dev` scripts.

## Acceptance criteria

- `npm install` from a clean clone succeeds with no native build step.
- `npm test` runs and passes with zero tests collected or one placeholder.
- `apps/web` and `apps/api` both import a symbol from `packages/core` and typecheck.
