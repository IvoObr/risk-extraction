import { describe, expect, it } from "vitest";

import { MeasureSchema } from "./measure.js";

// Evidence on a Measure carries its verified state: a Measure cannot be
// represented from a bare claim that was never checked against its Disclosure.
const evidence = {
  quote: "total debt of $420.0 million",
  startOffset: 10,
  endOffset: 38,
  verification: { verified: true },
};

describe("a Measure", () => {
  it("is drawn from a Disclosure when it carries Evidence", () => {
    const parsed = MeasureSchema.safeParse({
      id: "ext-000001-m1",
      kind: "total-debt",
      period: "FY2024",
      value: { amount: 420, unit: "usd-millions" },
      provenance: { drawnFrom: "disclosure", evidence },
    });

    expect(parsed.success).toBe(true);
  });

  it("is supplied by an underwriter when it names who supplied it", () => {
    const parsed = MeasureSchema.safeParse({
      id: "ext-000001-m2",
      kind: "ebitda",
      period: "FY2024",
      value: { amount: 96.4, unit: "usd-millions" },
      provenance: { drawnFrom: "underwriter", suppliedBy: "a.okonkwo" },
    });

    expect(parsed.success).toBe(true);
  });

  it("cannot be represented without either Evidence or the underwriter who supplied it", () => {
    const parsed = MeasureSchema.safeParse({
      id: "ext-000001-m3",
      kind: "ebitda",
      period: "FY2024",
      value: { amount: 96.4, unit: "usd-millions" },
      provenance: { drawnFrom: "disclosure" },
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a provenance that is neither of the two shapes", () => {
    const parsed = MeasureSchema.safeParse({
      id: "ext-000001-m4",
      kind: "ebitda",
      period: "FY2024",
      value: { amount: 96.4, unit: "usd-millions" },
      provenance: { drawnFrom: "guessed", evidence },
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects a period that is not a fiscal year or quarter", () => {
    const parsed = MeasureSchema.safeParse({
      id: "ext-000001-m5",
      kind: "ebitda",
      period: "last year",
      value: { amount: 96.4, unit: "usd-millions" },
      provenance: { drawnFrom: "disclosure", evidence },
    });

    expect(parsed.success).toBe(false);
  });
});
