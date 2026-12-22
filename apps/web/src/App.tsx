import { WORKBENCH_CORE } from "@workbench/core";

/**
 * Placeholder screen for the workspace skeleton (ticket 01). The Disclosure
 * picker, Measures, Covenants and Findings panes arrive in later tickets.
 */
export const App = () => (
  <main>
    <h1>Underwriting Workbench</h1>
    <p>
      Web app wired to <code>{WORKBENCH_CORE.package}</code>, which describes the{" "}
      {WORKBENCH_CORE.describes}.
    </p>
  </main>
);
