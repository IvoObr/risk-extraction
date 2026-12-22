# 01: Workspace skeleton

**What to build:** Nothing an underwriter can see: this is the prefactor every other ticket is blocked on. A three-workspace project — domain core, API service, web app — that installs, typechecks, tests and runs from a clean clone.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `npm install` succeeds from a clean clone with no native build step
- [ ] `npm test` runs and passes
- [ ] The API service and the web app each import a symbol from the domain core and typecheck
- [ ] One command starts both the API service and the web app
