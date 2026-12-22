# 01: Workspace skeleton

**What to build:** Nothing an underwriter can see: this is the prefactor every other ticket is blocked on. A three-workspace project — domain core, API service, web app — that installs, typechecks, tests and runs from a clean clone.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `npm install` succeeds from a clean clone with no native build step
- [x] `npm test` runs and passes
- [x] The API service and the web app each import a symbol from the domain core and typecheck
- [x] One command starts both the API service and the web app

## Comments

Closed on integration branch `feat/underwriting-workbench`; last commit for this ticket `3209bd0`. Reviewed on the Standards and Spec axes after all nine landed, with the findings applied in `review/fixes` (merged). Final state: 138 tests, typecheck and build clean.
