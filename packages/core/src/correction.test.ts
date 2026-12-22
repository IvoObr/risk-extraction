import { describe, expect, it } from "vitest";

import type { Correction } from "./correction.js";
import { reduceCorrections } from "./correction.js";
import type { Extraction } from "./extraction.js";
import { restsOnSuppliedMeasure } from "./finding.js";
import type { Measure, MeasureKind } from "./measure.js";
import { VERITAS_STANDARD_V1 } from "./risk-policy.js";
import { evaluate } from "./rules.js";

/**
 * A base Extraction stating total debt and interest expense but never EBITDA —
 * the shape of fixture 2, written out here because the reducer is a pure
 * function of an Extraction and a log and should be exercised as one.
 */
const extracted = (kind: MeasureKind, amount: number, index: number): Measure => ({
  id: `ext-000001-m${String(index)}`,
  kind,
  period: "FY2024",
  value: { amount, unit: "usd-millions" },
  provenance: {
    source: "disclosure",
    evidence: {
      quote: `${kind} was $${String(amount)} million`,
      startOffset: 0,
      endOffset: 10,
      verification: { verified: true },
    },
  },
});

const baseExtraction = (): Extraction => ({
  id: "ext-000001",
  disclosureId: "disc-ebitda-never-stated",
  createdAt: "2025-01-01T00:00:00.000Z",
  provider: { name: "fixture-mock" },
  measures: [extracted("total-debt", 380, 1), extracted("interest-expense", 24, 2)],
  covenants: [],
  quarantined: [],
});

const supplyEbitda = (amount: number, id = "corr-000001"): Correction => ({
  id,
  extractionId: "ext-000001",
  recordedAt: "2025-01-02T00:00:00.000Z",
  kind: "supply",
  target: { kind: "ebitda", period: "FY2024" },
  value: { amount, unit: "usd-millions" },
  suppliedBy: "underwriter",
});

describe("reducing a supply Correction over an Extraction", () => {
  it("adds the supplied Measure with underwriter Provenance and no Evidence", () => {
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);
    const ebitda = view.measures.find((measure) => measure.kind === "ebitda");

    expect(ebitda?.value).toEqual({ amount: 95, unit: "usd-millions" });
    expect(ebitda?.provenance).toEqual({ source: "underwriter", suppliedBy: "underwriter" });
  });

  it("leaves the base Extraction exactly as the pipeline produced it", () => {
    const base = baseExtraction();

    reduceCorrections(base, [supplyEbitda(95)]);

    // ADR 0001: the Extraction is immutable and the view is derived from it, so
    // what the model claimed survives whatever the underwriter decided.
    expect(base).toEqual(baseExtraction());
    expect(base.measures.map((measure) => measure.kind)).toEqual([
      "total-debt",
      "interest-expense",
    ]);
  });

  it("yields an identical view when the same log is replayed over the same base", () => {
    const log = [supplyEbitda(95)];

    // Nothing in the reduction reads a clock or mints an id, so the view is a
    // function of its two arguments and of nothing else — the property an
    // append-only log depends on to be replayable.
    expect(reduceCorrections(baseExtraction(), log)).toEqual(
      reduceCorrections(baseExtraction(), log),
    );
  });

  it("holds the latest judgement when two Corrections supply the same kind and period", () => {
    const view = reduceCorrections(baseExtraction(), [
      supplyEbitda(95, "corr-000001"),
      supplyEbitda(88, "corr-000002"),
    ]);

    expect(view.measures.filter((measure) => measure.kind === "ebitda")).toEqual([
      expect.objectContaining({ id: "corr-000002-m", value: { amount: 88, unit: "usd-millions" } }),
    ]);
  });

  it("answers the base Extraction's own Measures when the log is empty", () => {
    expect(reduceCorrections(baseExtraction(), [])).toEqual(baseExtraction());
  });
});

/**
 * The point of the reducer, stated as the behaviour an underwriter sees: a
 * rule that could reach no verdict reaches one, and says what it rests on.
 */
describe("a supply Correction against the rule that could not reach a verdict", () => {
  const leverageOf = (measures: readonly Measure[]) => {
    const finding = evaluate(VERITAS_STANDARD_V1, measures).find(
      (candidate) => candidate.ruleId === "leverage",
    );

    if (finding === undefined) {
      throw new Error("No leverage Finding");
    }

    return finding;
  };

  it("is indeterminate against the base, naming the Measure it could not find", () => {
    const finding = leverageOf(baseExtraction().measures);

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      missing: [{ kind: "ebitda", period: "FY2024" }],
    });
  });

  it("reaches a real verdict once the missing Measure is supplied", () => {
    // 380 over 95 is 4.00x — under veritas-standard-v1's 4.50x ceiling.
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);

    expect(leverageOf(view.measures)).toMatchObject({ verdict: "compliant", ratio: 4 });
  });

  it("marks a verdict reached on a supplied figure as resting on one", () => {
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);

    expect(restsOnSuppliedMeasure(leverageOf(view.measures))).toBe(true);
    expect(restsOnSuppliedMeasure(leverageOf(baseExtraction().measures))).toBe(false);
  });

  it("reaches a breach rather than a pass when the supplied figure is low enough", () => {
    // 380 over 80 is 4.75x — the same rule, the same policy, the other side of
    // the ceiling: supplying a figure does not mean supplying a good verdict.
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(80)]);

    expect(leverageOf(view.measures)).toMatchObject({ verdict: "in-breach", ratio: 4.75 });
  });
});
