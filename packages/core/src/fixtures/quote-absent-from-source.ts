import type { DisclosureFixture } from "./fixture.js";

/**
 * Fixture 3: output citing a quote absent from its source, the case Evidence
 * verification exists for.
 *
 * The envelope below states three Measures. The first cites a passage the text
 * really contains, at the offsets it really occupies. The second quotes an
 * adjusted earnings figure the commentary never states — the text says in so
 * many words that it presents no such measure — and points at a passage that
 * says something else. The third quotes a passage that IS in the text, but at
 * offsets running off the end of it: the quote is right and the position is
 * wrong, which is exactly the case no relocation search is run for.
 *
 * All three are kept on the Extraction; two of them are kept unverified.
 *
 * The offsets are written by hand, not computed with `spanOf`, and that is the
 * point of the fixture: a quote absent from the text has no span to compute.
 * The sound citation's offsets are literal for the same reason — the file must
 * be able to say something false about its own text — so editing `text` means
 * re-deriving the numbers below. The suite asserts the verified item too, so
 * drift fails rather than passing quietly.
 */
const text = [
  "Management commentary — fourth quarter and full year 2024",
  "",
  "Total borrowings stood at $512.0 million at 31 December 2024, unchanged from the prior quarter, and the Company expects to refinance the 2026 maturities during the first half of 2025.",
  "",
  "Interest expense of $44.8 million for the year reflects the full-period effect of the 2023 refinancing. Management does not present an adjusted earnings measure in this commentary.",
].join("\n");

export const quoteAbsentFromSource: DisclosureFixture = {
  disclosure: {
    id: "disc-quote-absent-from-source",
    title: "Commentary with an unsupported citation (FY2024)",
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
        value: { amount: 512, unit: "usd-millions" },
        // Sound: text.slice(59, 99) === "Total borrowings stood at $512.0 million".
        evidence: {
          quote: "Total borrowings stood at $512.0 million",
          startOffset: 59,
          endOffset: 99,
        },
      },
      {
        kind: "ebitda",
        period: "FY2024",
        // A figure the commentary never states, cited to a passage about
        // interest expense. Unverified: the quote is not at those offsets.
        value: { amount: 138, unit: "usd-millions" },
        evidence: {
          quote: "Adjusted EBITDA for the year was $138.0 million",
          startOffset: 244,
          endOffset: 290,
        },
      },
      {
        kind: "interest-expense",
        period: "FY2024",
        // Right quote, impossible position: the Disclosure is 424 characters
        // long. Unverified: the offsets fall outside the Disclosure.
        value: { amount: 44.8, unit: "usd-millions" },
        evidence: {
          quote: "Interest expense of $44.8 million",
          startOffset: 520,
          endOffset: 553,
        },
      },
    ],
  },
};
