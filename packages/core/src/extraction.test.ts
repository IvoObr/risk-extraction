import { describe, expect, it } from "vitest";

import {
  ExtractionSchema,
  covenantItemId,
  measureItemId,
  parseEnvelope,
  validateCovenantItem,
  validateMeasureItem,
} from "./extraction.js";

const item = {
  kind: "total-debt",
  period: "FY2024",
  value: { amount: 420, unit: "usd-millions" },
  evidence: { quote: "total debt of $420.0 million", startOffset: 10, endOffset: 38 },
};

const covenant = {
  subject: "net-leverage-ratio",
  comparator: "at-most",
  threshold: 4.5,
  testedEvery: "quarterly",
  evidence: {
    quote: "net leverage ratio of not more than 4.50x, tested quarterly",
    startOffset: 40,
    endOffset: 99,
  },
};

// ADR 0004: the envelope is validated structurally, its items individually.
describe("envelope validation", () => {
  it("accepts a structurally valid envelope without judging its items", () => {
    const parsed = parseEnvelope({
      schemaVersion: 1,
      measures: [{ nonsense: true }],
    });

    expect(parsed.success).toBe(true);
  });

  it("tolerates an envelope carrying item kinds this ticket does not read", () => {
    const parsed = parseEnvelope({
      schemaVersion: 1,
      measures: [item],
      covenants: [{ anything: "at all" }],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects an envelope that is not an object", () => {
    expect(parseEnvelope("not an envelope").success).toBe(false);
  });

  it("rejects an envelope whose measures are missing or not a list", () => {
    expect(parseEnvelope({ schemaVersion: 1 }).success).toBe(false);
    expect(parseEnvelope({ schemaVersion: 1, measures: {} }).success).toBe(false);
  });

  it("rejects an envelope announcing a schema version this core does not speak", () => {
    expect(parseEnvelope({ schemaVersion: 99, measures: [] }).success).toBe(false);
  });
});

describe("item validation", () => {
  it("accepts a well-formed extracted Measure", () => {
    const result = validateMeasureItem(item);

    expect(result).toEqual({ ok: true, item });
  });

  it("rejects an ill-formed item with a reason, rather than throwing", () => {
    const result = validateMeasureItem({ ...item, value: { amount: "lots" } });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/value/u);
    }
  });

  it("rejects an item whose Evidence is missing, since a provider cannot assert a figure unsupported", () => {
    const { evidence: _evidence, ...withoutEvidence } = item;

    expect(validateMeasureItem(withoutEvidence).ok).toBe(false);
  });
});

// A Covenant is a shape distinct from a Measure: an obligation binding a
// financial quantity to a threshold, with how often compliance is tested.
describe("covenant item validation", () => {
  it("accepts a well-formed extracted Covenant", () => {
    const result = validateCovenantItem(covenant);

    expect(result).toEqual({ ok: true, item: covenant });
  });

  it("rejects a Covenant stating a threshold without the comparator that binds it", () => {
    const { comparator: _comparator, ...withoutComparator } = covenant;

    expect(validateCovenantItem(withoutComparator).ok).toBe(false);
  });

  it("rejects a Covenant that does not say how often compliance is tested", () => {
    const { testedEvery: _testedEvery, ...untested } = covenant;

    expect(validateCovenantItem(untested).ok).toBe(false);
  });

  it("rejects a Covenant whose Evidence is missing, as it does a Measure's", () => {
    const { evidence: _evidence, ...withoutEvidence } = covenant;

    expect(validateCovenantItem(withoutEvidence).ok).toBe(false);
  });

  it("quarantines a Covenant over a subject this core does not model, rather than throwing", () => {
    const result = validateCovenantItem({ ...covenant, subject: "minimum-liquidity" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/subject/u);
    }
  });

  it("does not accept a Measure as a Covenant", () => {
    expect(validateCovenantItem(item).ok).toBe(false);
    expect(validateMeasureItem(covenant).ok).toBe(false);
  });
});

describe("ids minted at extraction time", () => {
  it("derives a Measure's id from its Extraction and its position in it", () => {
    expect(measureItemId("ext-000001", 0)).toBe("ext-000001-m1");
    expect(measureItemId("ext-000001", 1)).toBe("ext-000001-m2");
  });

  it("derives a Covenant's id the same way, distinguishably from a Measure's", () => {
    expect(covenantItemId("ext-000001", 0)).toBe("ext-000001-c1");
    expect(covenantItemId("ext-000001", 1)).toBe("ext-000001-c2");
    expect(covenantItemId("ext-000001", 0)).not.toBe(measureItemId("ext-000001", 0));
  });

  it("distinguishes an Extraction from the envelope it was built from", () => {
    expect(ExtractionSchema.safeParse({ schemaVersion: 1, measures: [item] }).success).toBe(
      false,
    );
  });
});
