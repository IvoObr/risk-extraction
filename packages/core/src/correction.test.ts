import { describe, expect, it } from "vitest";

import type { Correction, ReplaceCorrection } from "./correction.js";
import { reduceCorrections, suppliedMeasureId } from "./correction.js";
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
const extracted = (
  kind: MeasureKind,
  amount: number,
  index: number,
): Measure => ({
  id: `ext-000001-m${String(index)}`,
  kind,
  period: "FY2024",
  value: { amount, unit: "usd-millions" },
  provenance: {
    drawnFrom: "disclosure",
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
  measures: [
    extracted("total-debt", 380, 1),
    extracted("interest-expense", 24, 2),
  ],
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
    expect(ebitda?.provenance).toEqual({
      drawnFrom: "underwriter",
      suppliedBy: "underwriter",
    });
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

    expect(
      view.measures.filter((measure) => measure.kind === "ebitda"),
    ).toEqual([
      expect.objectContaining({
        id: "corr-000002-m",
        value: { amount: 88, unit: "usd-millions" },
      }),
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
      cause: {
        kind: "measures-absent",
        missing: [{ kind: "ebitda", period: "FY2024" }],
      },
    });
  });

  it("reaches a real verdict once the missing Measure is supplied", () => {
    // 380 over 95 is 4.00x — under veritas-standard-v1's 4.50x ceiling.
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);

    expect(leverageOf(view.measures)).toMatchObject({
      verdict: "compliant",
      ratio: 4,
    });
  });

  it("marks a verdict reached on a supplied figure as resting on one", () => {
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);

    expect(restsOnSuppliedMeasure(leverageOf(view.measures))).toBe(true);
    expect(restsOnSuppliedMeasure(leverageOf(baseExtraction().measures))).toBe(
      false,
    );
  });

  it("reaches a breach rather than a pass when the supplied figure is low enough", () => {
    // 380 over 80 is 4.75x — the same rule, the same policy, the other side of
    // the ceiling: supplying a figure does not mean supplying a good verdict.
    const view = reduceCorrections(baseExtraction(), [supplyEbitda(80)]);

    expect(leverageOf(view.measures)).toMatchObject({
      verdict: "in-breach",
      ratio: 4.75,
    });
  });
});

const replaceTotalDebt = (amount: number, id = "corr-000010"): ReplaceCorrection => ({
  id,
  extractionId: "ext-000001",
  recordedAt: "2025-01-03T00:00:00.000Z",
  kind: "replace",
  targetId: "ext-000001-m1",
  value: { amount, unit: "usd-millions" },
  correctedBy: "underwriter",
});

describe("reducing a replace Correction over an Extraction", () => {
  it("replaces the value of the Measure whose id matches, keeping its Provenance", () => {
    const view = reduceCorrections(baseExtraction(), [replaceTotalDebt(410)]);
    const debt = view.measures.find(
      (measure) => measure.id === "ext-000001-m1",
    );

    expect(debt?.value).toEqual({ amount: 410, unit: "usd-millions" });
    // ADR 0005: the model's claim and the Evidence that supports it stay on the
    // item. The underwriter disagreed with the figure, not with where it was
    // drawn from, and the original figure is still in the base Extraction.
    expect(debt?.provenance).toEqual(baseExtraction().measures[0]?.provenance);
  });

  it("leaves the base Extraction holding the figure the model produced", () => {
    const base = baseExtraction();

    reduceCorrections(base, [replaceTotalDebt(410)]);

    expect(base).toEqual(baseExtraction());
  });

  it("leaves every other Measure, and the order they are read in, alone", () => {
    const view = reduceCorrections(baseExtraction(), [replaceTotalDebt(410)]);

    expect(view.measures.map((measure) => measure.id)).toEqual([
      "ext-000001-m1",
      "ext-000001-m2",
    ]);
    expect(view.measures[1]).toEqual(baseExtraction().measures[1]);
  });

  it("holds the latest judgement when two Corrections replace the same item", () => {
    const view = reduceCorrections(baseExtraction(), [
      replaceTotalDebt(410, "corr-000010"),
      replaceTotalDebt(395, "corr-000011"),
    ]);

    // The log is append-only, so a Correction that was itself wrong is answered
    // by recording another over it, never by editing or dropping the first.
    expect(view.measures[0]?.value).toEqual({
      amount: 395,
      unit: "usd-millions",
    });
  });

  it("changes nothing when the id it names is not in the Extraction", () => {
    // The reduction is total over any log. Rejecting such a Correction before
    // it reaches the log is the service's job, answered as 422.
    const stray: Correction = {
      ...replaceTotalDebt(410),
      targetId: "ext-000001-m9",
    };

    expect(reduceCorrections(baseExtraction(), [stray])).toEqual(
      baseExtraction(),
    );
  });

  it("replaces a figure an earlier Correction supplied, by the id that supply minted", () => {
    const view = reduceCorrections(baseExtraction(), [
      supplyEbitda(95),
      { ...replaceTotalDebt(88), targetId: suppliedMeasureId("corr-000001") },
    ]);
    const ebitda = view.measures.find((measure) => measure.kind === "ebitda");

    // A supplied Measure has an id like any other, so correcting one is the
    // same path — and it keeps the underwriter Provenance that says no passage
    // supports it.
    expect(ebitda?.value).toEqual({ amount: 88, unit: "usd-millions" });
    expect(ebitda?.provenance).toEqual({
      drawnFrom: "underwriter",
      suppliedBy: "underwriter",
    });
  });
});

/**
 * The point of a `replace`, stated as the behaviour an underwriter sees: a
 * figure the model read wrong is overridden and the verdict follows it.
 */
describe("a replace Correction against a rule that already reached a verdict", () => {
  const leverageOf = (measures: readonly Measure[]) =>
    evaluate(VERITAS_STANDARD_V1, measures).find(
      (candidate) => candidate.ruleId === "leverage",
    );

  it("moves the verdict with the corrected figure, and says it still rests on the disclosure", () => {
    // 380 over 95 is 4.00x and compliant; correcting the debt to 450 makes it
    // 4.74x, past veritas-standard-v1's 4.50x ceiling.
    const supplied = reduceCorrections(baseExtraction(), [supplyEbitda(95)]);

    expect(leverageOf(supplied.measures)).toMatchObject({
      verdict: "compliant",
      ratio: 4,
    });

    const corrected = reduceCorrections(baseExtraction(), [
      supplyEbitda(95),
      replaceTotalDebt(450),
    ]);

    expect(leverageOf(corrected.measures)).toMatchObject({
      verdict: "in-breach",
    });
  });
});
