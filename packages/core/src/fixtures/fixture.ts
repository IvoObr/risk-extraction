import type { Disclosure } from "../disclosure.js";

/**
 * One seeded Disclosure and the envelope the mock provider answers with for it.
 *
 * One fixture per file, registered in `index.ts`: the corpus is chosen
 * adversarially (a clean footnote, an absent EBITDA, a quote absent from its
 * source, a malformed envelope) and each case is added as a file rather than by
 * editing a sibling.
 *
 * `envelope` is deliberately `unknown`. A fixture exercising envelope
 * validation has to be able to carry something the envelope schema rejects.
 */
export interface DisclosureFixture {
  readonly disclosure: Disclosure;
  readonly envelope: unknown;
}

/**
 * The character span a quote occupies in a Disclosure, as Evidence records it.
 *
 * Fixtures whose citations are meant to be sound use this, so their offsets
 * cannot drift when the text is edited. A fixture whose citation is meant to be
 * unsound writes its offsets by hand instead — that is the point of it.
 */
export const spanOf = (text: string, quote: string) => {
  const startOffset = text.indexOf(quote);

  if (startOffset === -1) {
    throw new Error(`Fixture quote is not present in its Disclosure: ${quote}`);
  }

  return { quote, startOffset, endOffset: startOffset + quote.length };
};
