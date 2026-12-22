import type { DisclosureFixture } from "./fixture.js";
import { spanOf } from "./fixture.js";

/**
 * Fixture 2: a disclosure that states its debt and its interest burden and
 * never states EBITDA.
 *
 * Both rules need EBITDA — leverage divides by it, interest coverage divides
 * into it — so neither can reach a verdict from this text alone. That is the
 * case ADR 0003 exists for: the honest answer is indeterminate naming the
 * Measure that is missing, not a borrower reported compliant because nothing
 * contradicted it.
 *
 * The prose talks about earnings in words a reader would recognise as
 * EBITDA-adjacent — operating performance, cash generation — without ever
 * stating the figure. That is deliberate: the extraction has material to be
 * tempted by and correctly declines to guess, which is what makes the fixture
 * adversarial rather than merely short.
 */
const text = [
  "Note 11 — Capital structure and liquidity",
  "",
  "At 31 December 2024 total debt stood at $380.0 million, comprising a $230.0 million revolving facility drawn in full and $150.0 million of 5.75% senior notes due 2030.",
  "",
  "Cash interest expense for the fiscal year ended 31 December 2024 was $24.0 million, reflecting the full-year effect of the November 2023 refinancing.",
  "",
  "Management continues to focus on operating performance and cash generation. The Company does not present a non-GAAP earnings measure in this note; refer to the Operating and Financial Review for a discussion of segment profitability.",
].join("\n");

export const ebitdaNeverStated: DisclosureFixture = {
  disclosure: {
    id: "disc-ebitda-never-stated",
    title: "Capital structure with no stated earnings measure (FY2024)",
    text,
    arrivedAs: "fixture",
    createdAt: "2024-12-31T00:00:00.000Z",
  },
  // Two Measures, both soundly cited. The envelope is not malformed and no item
  // is rejected: the gap is in the disclosure, not in the extraction, and the
  // workbench has to be able to tell those two apart.
  envelope: {
    schemaVersion: 1,
    measures: [
      {
        kind: "total-debt",
        period: "FY2024",
        value: { amount: 380, unit: "usd-millions" },
        evidence: spanOf(text, "total debt stood at $380.0 million"),
      },
      {
        kind: "interest-expense",
        period: "FY2024",
        value: { amount: 24, unit: "usd-millions" },
        evidence: spanOf(
          text,
          "Cash interest expense for the fiscal year ended 31 December 2024 was $24.0 million",
        ),
      },
    ],
    covenants: [],
  },
};
