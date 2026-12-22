import { describe, expect, it } from "vitest";

import { restsOnSuppliedMeasure } from "./finding.js";
import type { Measure, MeasureKind, Period } from "./measure.js";
import type { RiskPolicy } from "./risk-policy.js";
import { VERITAS_STANDARD_V1 } from "./risk-policy.js";
import { RULES, evaluate, evaluateRule } from "./rules.js";

/**
 * Synthetic Measures: the rules are a pure function of the figures they are
 * given, so the thresholds are exercised against numbers chosen to sit exactly
 * at and either side of each boundary rather than against a fixture that
 * happens to land somewhere in the middle.
 */
const measure = (kind: MeasureKind, amount: number, period: Period = "FY2024"): Measure => ({
  id: `m-${kind}-${period}`,
  kind,
  period,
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

const findingFor = (policy: RiskPolicy, measures: readonly Measure[], ruleId: string) => {
  const finding = evaluate(policy, measures).find((candidate) => candidate.ruleId === ruleId);

  if (finding === undefined) {
    throw new Error(`No Finding for rule '${ruleId}'`);
  }

  return finding;
};

describe("the leverage rule", () => {
  it("finds a borrower compliant below the policy's maximum", () => {
    const finding = findingFor(
      VERITAS_STANDARD_V1,
      [measure("total-debt", 449), measure("ebitda", 100)],
      "leverage",
    );

    expect(finding.verdict).toBe("compliant");
  });

  it("finds a borrower compliant exactly at the policy's maximum", () => {
    const finding = findingFor(
      VERITAS_STANDARD_V1,
      [measure("total-debt", 450), measure("ebitda", 100)],
      "leverage",
    );

    expect(finding).toMatchObject({ verdict: "compliant", ratio: 4.5 });
  });

  it("finds a borrower in breach above the policy's maximum", () => {
    const finding = findingFor(
      VERITAS_STANDARD_V1,
      [measure("total-debt", 451), measure("ebitda", 100)],
      "leverage",
    );

    expect(finding).toMatchObject({ verdict: "in-breach", ratio: 4.51 });
  });

  it("states the policy and the threshold that produced the verdict", () => {
    const finding = findingFor(
      VERITAS_STANDARD_V1,
      [measure("total-debt", 451), measure("ebitda", 100)],
      "leverage",
    );

    expect(finding.policy).toEqual({ name: "veritas-standard-v1", version: "1.0.0" });
    expect(finding.threshold).toEqual({ ruleId: "leverage", bound: "maximum", limit: 4.5 });
  });
});

describe("the interest coverage rule", () => {
  const coverage = (ebitda: number, interest: number) =>
    findingFor(
      VERITAS_STANDARD_V1,
      [measure("ebitda", ebitda), measure("interest-expense", interest)],
      "interest-coverage",
    );

  it("finds a borrower in breach below the policy's minimum", () => {
    expect(coverage(249, 100)).toMatchObject({ verdict: "in-breach", ratio: 2.49 });
  });

  it("finds a borrower compliant exactly at the policy's minimum", () => {
    expect(coverage(250, 100)).toMatchObject({ verdict: "compliant", ratio: 2.5 });
  });

  it("finds a borrower compliant above the policy's minimum", () => {
    expect(coverage(251, 100)).toMatchObject({ verdict: "compliant", ratio: 2.51 });
  });
});

/**
 * The second Risk Policy, defined inline here rather than shipped (ADR 0002):
 * identical Measures under stricter thresholds have to yield differing
 * verdicts, which is what shows the rules read the policy rather than numbers
 * of their own.
 */
const HOUSE_CONSERVATIVE: RiskPolicy = {
  name: "house-conservative",
  version: "2024.3",
  description: "A stricter policy defined in the tests: leverage 3.00x, coverage 4.00x.",
  thresholds: [
    { ruleId: "leverage", bound: "maximum", limit: 3 },
    { ruleId: "interest-coverage", bound: "minimum", limit: 4 },
  ],
};

describe("differing thresholds over identical Measures", () => {
  // Leverage 4.50x and coverage 2.50x: compliant under the shipped policy, in
  // breach under the stricter one, with not a figure changed between the runs.
  const measures = [
    measure("total-debt", 450),
    measure("ebitda", 100),
    measure("interest-expense", 40),
  ];

  it("finds the same borrower compliant under the shipped policy", () => {
    expect(evaluate(VERITAS_STANDARD_V1, measures).map((finding) => finding.verdict)).toEqual([
      "compliant",
      "compliant",
    ]);
  });

  it("finds the same borrower in breach of both rules under a stricter policy", () => {
    const findings = evaluate(HOUSE_CONSERVATIVE, measures);

    expect(findings.map((finding) => finding.verdict)).toEqual(["in-breach", "in-breach"]);
    expect(findings.map((finding) => finding.policy)).toEqual([
      { name: "house-conservative", version: "2024.3" },
      { name: "house-conservative", version: "2024.3" },
    ]);
    expect(findings.map((finding) => finding.threshold.limit)).toEqual([3, 4]);
  });

  it("computes the same ratios under either policy, differing only in the verdict", () => {
    const ratios = (policy: RiskPolicy) =>
      evaluate(policy, measures).map((finding) =>
        finding.verdict === "indeterminate" ? undefined : finding.ratio,
      );

    expect(ratios(VERITAS_STANDARD_V1)).toEqual([4.5, 2.5]);
    expect(ratios(HOUSE_CONSERVATIVE)).toEqual([4.5, 2.5]);
  });
});

describe("an Extraction with no Measures at all", () => {
  it("yields no Findings rather than compliant ones", () => {
    expect(evaluate(VERITAS_STANDARD_V1, [])).toEqual([]);
  });
});

describe("a rule whose Measures are absent", () => {
  // No EBITDA stated: neither rule can reach a verdict, and reporting either as
  // compliant would be the most damaging thing to tell an underwriter (ADR 0003).
  const withoutEbitda = [measure("total-debt", 450), measure("interest-expense", 40)];

  it("is indeterminate rather than compliant", () => {
    expect(evaluate(VERITAS_STANDARD_V1, withoutEbitda).map((finding) => finding.verdict)).toEqual([
      "indeterminate",
      "indeterminate",
    ]);
  });

  it("names the Measure it could not find, by kind and period", () => {
    const finding = findingFor(VERITAS_STANDARD_V1, withoutEbitda, "leverage");

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "measures-absent",
        missing: [{ kind: "ebitda", period: "FY2024" }],
      },
    });
  });

  it("records the Measures it did find, so the prompt is not for all of them", () => {
    const finding = findingFor(VERITAS_STANDARD_V1, withoutEbitda, "leverage");

    expect(finding.inputs.map((input) => input.kind)).toEqual(["total-debt"]);
  });

  it("names both Measures when neither is stated", () => {
    // Asked about a period directly: with no Measures at all there is no period
    // to infer, so this is the seam that answers "what about FY2024?".
    const finding = evaluateRule(RULES.leverage, {
      policy: VERITAS_STANDARD_V1,
      measures: [],
      period: "FY2024",
    });

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "measures-absent",
        missing: [
          { kind: "total-debt", period: "FY2024" },
          { kind: "ebitda", period: "FY2024" },
        ],
      },
      inputs: [],
    });
  });

  it("is indeterminate when the Measure it needs is stated for another period", () => {
    const finding = findingFor(
      VERITAS_STANDARD_V1,
      [measure("total-debt", 450), measure("ebitda", 100, "FY2023")],
      "leverage",
    );

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "measures-absent",
        missing: [{ kind: "ebitda", period: "FY2024" }],
      },
    });
  });

  it("resolves to a real verdict once the missing Measure is supplied", () => {
    const supplied: Measure = {
      id: "m-supplied",
      kind: "ebitda",
      period: "FY2024",
      value: { amount: 100, unit: "usd-millions" },
      provenance: { drawnFrom: "underwriter", suppliedBy: "underwriter" },
    };

    const finding = findingFor(VERITAS_STANDARD_V1, [...withoutEbitda, supplied], "leverage");

    expect(finding).toMatchObject({ verdict: "compliant", ratio: 4.5 });
    expect(restsOnSuppliedMeasure(finding)).toBe(true);
  });

});

/**
 * A denominator the Disclosure does state, as zero. Still indeterminate —
 * there is nothing to divide by — but nothing is absent, and a Finding that
 * said otherwise would have the screen claim the Disclosure does not state a
 * Measure the Extraction is holding.
 */
describe("a rule whose denominator is stated as zero", () => {
  const zeroEbitda = [measure("total-debt", 450), measure("ebitda", 0)];

  it("is indeterminate rather than compliant, in breach, or infinite", () => {
    const finding = findingFor(VERITAS_STANDARD_V1, zeroEbitda, "leverage");

    expect(finding.verdict).toBe("indeterminate");
  });

  it("states the zero denominator as its cause, and names no absent Measure", () => {
    const finding = findingFor(VERITAS_STANDARD_V1, zeroEbitda, "leverage");

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "zero-denominator",
        denominator: { kind: "ebitda", period: "FY2024" },
      },
    });

    if (finding.verdict === "indeterminate") {
      expect(finding.cause.kind).not.toBe("measures-absent");
    }
  });

  it("records both Measures as inputs, because it found both", () => {
    const finding = findingFor(VERITAS_STANDARD_V1, zeroEbitda, "leverage");

    expect(finding.inputs.map((input) => input.kind)).toEqual([
      "total-debt",
      "ebitda",
    ]);
  });

  it("names the absent Measure instead when one is genuinely absent too", () => {
    // Both wrong at once: EBITDA is stated as zero and interest expense is not
    // stated at all. What an underwriter can act on is the absent one.
    const finding = evaluateRule(RULES["interest-coverage"], {
      policy: VERITAS_STANDARD_V1,
      measures: [measure("ebitda", 0)],
      period: "FY2024",
    });

    expect(finding).toMatchObject({
      verdict: "indeterminate",
      cause: {
        kind: "measures-absent",
        missing: [{ kind: "interest-expense", period: "FY2024" }],
      },
    });
  });
});

describe("evaluation as a read", () => {
  const measures = [
    measure("total-debt", 420),
    measure("ebitda", 96.4),
    measure("interest-expense", 31.5),
  ];

  it("gives the same answer when asked twice, and leaves its input alone", () => {
    const before = structuredClone(measures);
    const first = evaluate(VERITAS_STANDARD_V1, measures);
    const second = evaluate(VERITAS_STANDARD_V1, measures);

    expect(second).toEqual(first);
    expect(measures).toEqual(before);
  });

  it("evaluates each period the Measures speak to, most recent first", () => {
    const findings = evaluate(VERITAS_STANDARD_V1, [
      ...measures,
      measure("total-debt", 300, "FY2023"),
      measure("ebitda", 100, "FY2023"),
    ]);

    expect(findings.map((finding) => `${finding.period}:${finding.ruleId}`)).toEqual([
      "FY2024:leverage",
      "FY2024:interest-coverage",
      "FY2023:leverage",
      "FY2023:interest-coverage",
    ]);
  });
});
