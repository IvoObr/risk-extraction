import type { DisclosureFixture } from "./fixture.js";
import { spanOf } from "./fixture.js";

/**
 * Fixture 1: a clean debt-schedule footnote. Everything the rules need is
 * stated plainly and every citation is sound, so this is the fixture against
 * which "it works" is demonstrated.
 *
 * Numbers appear in one canonical form, millions of US dollars: unit
 * normalisation was cut from scope, so no fixture mixes units.
 *
 * The text also states two covenants, a leverage ceiling and a coverage floor,
 * each cited from the sentence that states it.
 */
const text = [
  "Note 7 — Debt and capital resources",
  "",
  "As of 31 December 2024 the Company had total debt of $420.0 million, comprising a $250.0 million senior secured term loan B maturing in 2029 and $170.0 million of 6.25% senior unsecured notes due 2031.",
  "",
  "Adjusted EBITDA for the fiscal year ended 31 December 2024 was $96.4 million, and interest expense for the same period was $31.5 million.",
  "",
  "The credit agreement requires the Company to maintain a net leverage ratio of not more than 4.50x, tested quarterly, and a minimum interest coverage ratio of 2.50x, also tested quarterly. The Company was in compliance with both covenants at the balance sheet date.",
].join("\n");

export const cleanDebtSchedule: DisclosureFixture = {
  disclosure: {
    id: "disc-clean-debt-schedule",
    title: "Clean debt-schedule footnote (FY2024)",
    text,
    arrivedAs: "fixture",
    createdAt: "2024-12-31T00:00:00.000Z",
  },
  envelope: {
    schemaVersion: 1,
    measures: [
      {
        kind: "total-debt",
        period: "FY2024",
        value: { amount: 420, unit: "usd-millions" },
        evidence: spanOf(text, "total debt of $420.0 million"),
      },
      {
        kind: "ebitda",
        period: "FY2024",
        value: { amount: 96.4, unit: "usd-millions" },
        evidence: spanOf(
          text,
          "Adjusted EBITDA for the fiscal year ended 31 December 2024 was $96.4 million",
        ),
      },
      {
        kind: "interest-expense",
        period: "FY2024",
        value: { amount: 31.5, unit: "usd-millions" },
        evidence: spanOf(text, "interest expense for the same period was $31.5 million"),
      },
    ],
    covenants: [
      {
        subject: "net-leverage-ratio",
        comparator: "at-most",
        threshold: 4.5,
        testedEvery: "quarterly",
        evidence: spanOf(text, "net leverage ratio of not more than 4.50x, tested quarterly"),
      },
      {
        subject: "interest-coverage-ratio",
        comparator: "at-least",
        threshold: 2.5,
        testedEvery: "quarterly",
        evidence: spanOf(
          text,
          "minimum interest coverage ratio of 2.50x, also tested quarterly",
        ),
      },
    ],
  },
};
