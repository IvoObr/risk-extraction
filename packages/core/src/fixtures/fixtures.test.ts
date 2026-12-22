import { describe, expect, it } from "vitest";

import { parseEnvelope, validateMeasureItem } from "../extraction.js";

import { disclosureFixtures } from "./index.js";
import { cleanDebtSchedule } from "./clean-debt-schedule.js";
import { ebitdaNeverStated } from "./ebitda-never-stated.js";

describe("the fixture corpus", () => {
  it("gives every seeded Disclosure a distinct id", () => {
    const ids = disclosureFixtures.map((fixture) => fixture.disclosure.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

// Fixture 1 is the clean case: a sound envelope, sound items, and citations
// whose offsets really do point at their quote. Ticket 03 is what checks that
// last property at runtime; here it is asserted of the fixture itself, so the
// case that is meant to verify cannot rot into one that does not.
describe("the clean debt-schedule footnote", () => {
  const { disclosure, envelope } = cleanDebtSchedule;

  it("is a structurally valid envelope", () => {
    expect(parseEnvelope(envelope).success).toBe(true);
  });

  it("states total debt, EBITDA and interest expense, each item valid on its own", () => {
    const parsed = parseEnvelope(envelope);

    if (!parsed.success) {
      throw new Error("expected a valid envelope");
    }

    const items = parsed.data.measures.map((item) => validateMeasureItem(item));

    expect(items.every((item) => item.ok)).toBe(true);
    expect(items.map((item) => (item.ok ? item.item.kind : item.reason))).toEqual([
      "total-debt",
      "ebitda",
      "interest-expense",
    ]);
  });

  it("cites quotes that its Disclosure really says at the offsets given", () => {
    const parsed = parseEnvelope(envelope);

    if (!parsed.success) {
      throw new Error("expected a valid envelope");
    }

    for (const raw of parsed.data.measures) {
      const item = validateMeasureItem(raw);

      if (!item.ok) {
        throw new Error(`expected a valid item: ${item.reason}`);
      }

      const { quote, startOffset, endOffset } = item.item.evidence;

      expect(disclosure.text.slice(startOffset, endOffset)).toBe(quote);
    }
  });
});

/**
 * Fixture 2 is the indeterminate case: everything the leverage rule needs
 * except EBITDA, which the text never states. Asserting the absence here is
 * what stops an edit to the prose from quietly turning the case that drives an
 * indeterminate verdict into one that does not.
 */
describe("the disclosure that never states EBITDA", () => {
  const { disclosure, envelope } = ebitdaNeverStated;

  it("never states EBITDA in its text", () => {
    expect(disclosure.text.toLowerCase()).not.toContain("ebitda");
  });

  it("states total debt and interest expense, and no EBITDA, each item valid on its own", () => {
    const parsed = parseEnvelope(envelope);

    if (!parsed.success) {
      throw new Error("expected a valid envelope");
    }

    const items = parsed.data.measures.map((item) => validateMeasureItem(item));

    expect(items.map((item) => (item.ok ? item.item.kind : item.reason))).toEqual([
      "total-debt",
      "interest-expense",
    ]);
  });

  it("cites quotes that its Disclosure really says at the offsets given", () => {
    const parsed = parseEnvelope(envelope);

    if (!parsed.success) {
      throw new Error("expected a valid envelope");
    }

    for (const raw of parsed.data.measures) {
      const item = validateMeasureItem(raw);

      if (!item.ok) {
        throw new Error(`expected a valid item: ${item.reason}`);
      }

      const { quote, startOffset, endOffset } = item.item.evidence;

      expect(disclosure.text.slice(startOffset, endOffset)).toBe(quote);
    }
  });
});
