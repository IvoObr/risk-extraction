/**
 * Placeholder export for the workspace skeleton (ticket 01).
 *
 * `apps/api` and `apps/web` both import this to prove the workspace wiring
 * typechecks and runs. It carries no domain meaning; the schemas, Risk
 * Policies, rule engine, Correction reducer, Evidence verification and
 * extraction pipeline that belong in this package arrive in later tickets.
 */
export const WORKBENCH_CORE = {
  package: "@workbench/core",
  describes: "underwriting workbench",
} as const;
