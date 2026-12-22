import { describe, expect, it } from "vitest";

import { verifyEvidence } from "./evidence.js";

const TEXT = "Total debt of $420.0 million was outstanding at year end.";

describe("verifyEvidence", () => {
  it("marks Evidence whose offsets hold its quote as verified", () => {
    const evidence = verifyEvidence(
      { quote: "$420.0 million", startOffset: 14, endOffset: 28 },
      TEXT,
    );

    expect(evidence.verification).toEqual({ verified: true });
  });
});

describe("verifyEvidence, mismatch", () => {
  it("marks Evidence whose offsets hold other text as unverified, saying so", () => {
    const evidence = verifyEvidence(
      { quote: "$640.0 million", startOffset: 14, endOffset: 28 },
      TEXT,
    );

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "quote-not-at-offsets",
    });
  });
});

describe("verifyEvidence, offsets outside the Disclosure", () => {
  it("does not throw, and says the range is not in the source", () => {
    const verify = () =>
      verifyEvidence({ quote: "$420.0 million", startOffset: 4_000, endOffset: 4_014 }, TEXT);

    expect(verify).not.toThrow();
    expect(verify().verification).toEqual({
      verified: false,
      reason: "offsets-outside-disclosure",
    });
  });

  it("treats a range running past the end of the Disclosure as outside it", () => {
    const evidence = verifyEvidence(
      { quote: "year end.", startOffset: TEXT.length - 9, endOffset: TEXT.length + 40 },
      TEXT,
    );

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "offsets-outside-disclosure",
    });
  });
});

describe("verifyEvidence, impossible ranges", () => {
  it("rejects a range that ends before it starts", () => {
    const evidence = verifyEvidence({ quote: "debt", startOffset: 28, endOffset: 14 }, TEXT);

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "offsets-outside-disclosure",
    });
  });

  it("rejects an empty range", () => {
    const evidence = verifyEvidence({ quote: "debt", startOffset: 6, endOffset: 6 }, TEXT);

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "offsets-outside-disclosure",
    });
  });

  it("verifies against an empty Disclosure without throwing", () => {
    const evidence = verifyEvidence({ quote: "debt", startOffset: 0, endOffset: 4 }, "");

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "offsets-outside-disclosure",
    });
  });
});

describe("verifyEvidence does not relocate a misplaced quote", () => {
  // Evidence relocation is cut from scope (spec, Cut from scope): a quote that
  // IS in the Disclosure, just not where the claim puts it, stays unverified.
  it("leaves a quote present elsewhere in the Disclosure unverified", () => {
    const quote = "Total debt";

    expect(TEXT).toContain(quote);

    const evidence = verifyEvidence({ quote, startOffset: 30, endOffset: 40 }, TEXT);

    expect(evidence.verification).toEqual({
      verified: false,
      reason: "quote-not-at-offsets",
    });
  });

  it("keeps the offsets it was given rather than correcting them", () => {
    const evidence = verifyEvidence({ quote: "Total debt", startOffset: 30, endOffset: 40 }, TEXT);

    expect(evidence.startOffset).toBe(30);
    expect(evidence.endOffset).toBe(40);
    expect(evidence.quote).toBe("Total debt");
  });
});
