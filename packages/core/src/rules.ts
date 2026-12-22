import type { Finding, FindingInput, MeasureRef } from "./finding.js";
import type { Measure, MeasureKind, Period } from "./measure.js";
import type { RiskPolicy, RuleId, Threshold } from "./risk-policy.js";
import { policyRef } from "./risk-policy.js";

/**
 * A rule, as data: a ratio of two Measure kinds. The numbers it is judged
 * against are not here — they arrive with the Risk Policy (ADR 0002), so the
 * same rule run under two policies gives two verdicts over identical Measures.
 */
export interface Rule {
  readonly id: RuleId;
  readonly label: string;
  readonly numerator: MeasureKind;
  readonly denominator: MeasureKind;
}

export const LEVERAGE_RULE: Rule = {
  id: "leverage",
  label: "Leverage (Debt-to-EBITDA)",
  numerator: "total-debt",
  denominator: "ebitda",
};

export const INTEREST_COVERAGE_RULE: Rule = {
  id: "interest-coverage",
  label: "Interest coverage (EBITDA over interest expense)",
  numerator: "ebitda",
  denominator: "interest-expense",
};

/** Keyed by rule id, so looking a policy's threshold up never fails. */
export const RULES: Record<RuleId, Rule> = {
  leverage: LEVERAGE_RULE,
  "interest-coverage": INTEREST_COVERAGE_RULE,
};

/** What one rule evaluation is a function of: a policy, some Measures, a period. */
export interface EvaluationInput {
  readonly policy: RiskPolicy;
  readonly measures: readonly Measure[];
  readonly period: Period;
}

const inputFor = (measure: Measure): FindingInput => ({
  measureId: measure.id,
  kind: measure.kind,
  period: measure.period,
  amount: measure.value.amount,
  drawnFrom: measure.provenance.drawnFrom,
});

/** Whether a computed ratio sits on the compliant side of the policy's threshold. */
const isWithinThreshold = (threshold: Threshold, ratio: number): boolean =>
  threshold.bound === "maximum" ? ratio <= threshold.limit : ratio >= threshold.limit;

/**
 * Evaluates one rule over the Measures it is given.
 *
 * A read, and nothing else: it stores nothing, mutates nothing and reads no
 * clock, so asking twice gives the same answer. The Measures are an argument
 * rather than an Extraction, so the same call serves the base Extraction and
 * the view a Correction log reduces to.
 */
export const evaluateRule = (rule: Rule, { policy, measures, period }: EvaluationInput): Finding => {
  const threshold = policy.thresholds.find((candidate) => candidate.ruleId === rule.id);

  if (threshold === undefined) {
    throw new Error(`Risk Policy '${policy.name}' sets no threshold for rule '${rule.id}'`);
  }

  const head = { ruleId: rule.id, period, policy: policyRef(policy), threshold };
  const found = (kind: MeasureKind) =>
    measures.find((measure) => measure.kind === kind && measure.period === period);

  const numerator = found(rule.numerator);
  const denominator = found(rule.denominator);

  const numeratorRef: MeasureRef = { kind: rule.numerator, period };
  const denominatorRef: MeasureRef = { kind: rule.denominator, period };

  // Absent Measures first, and named: that is the cause an underwriter can
  // answer, and a Measure stated for some other period is absent for this one.
  if (numerator === undefined || denominator === undefined) {
    return {
      ...head,
      verdict: "indeterminate",
      inputs: [numerator, denominator].filter((present) => present !== undefined).map(inputFor),
      cause: {
        kind: "measures-absent",
        missing:
          numerator === undefined
            ? denominator === undefined
              ? [numeratorRef, denominatorRef]
              : [numeratorRef]
            : [denominatorRef],
      },
    };
  }

  // A stated zero is indeterminate for the same reason — there is nothing to
  // divide by — but not for the same cause, and the Finding says which. Folding
  // it into `missing` had the screen claim the Disclosure does not state a
  // Measure the Extraction is holding, and offer to supply a figure already
  // there.
  if (denominator.value.amount === 0) {
    return {
      ...head,
      verdict: "indeterminate",
      inputs: [inputFor(numerator), inputFor(denominator)],
      cause: { kind: "zero-denominator", denominator: denominatorRef },
    };
  }

  const ratio = numerator.value.amount / denominator.value.amount;

  return {
    ...head,
    verdict: isWithinThreshold(threshold, ratio) ? "compliant" : "in-breach",
    inputs: [inputFor(numerator), inputFor(denominator)],
    ratio,
  };
};

/** The periods the Measures speak to, most recent label first. */
const periodsOf = (measures: readonly Measure[]): readonly Period[] =>
  [...new Set(measures.map((measure) => measure.period))].sort((a, b) => b.localeCompare(a));

/**
 * Evaluates every rule the policy sets a threshold for, over every period the
 * Measures speak to. The Measures are the whole input: ticket 06 passes the
 * view a Correction log reduces to, and nothing here has to change.
 */
export const evaluate = (policy: RiskPolicy, measures: readonly Measure[]): readonly Finding[] =>
  periodsOf(measures).flatMap((period) =>
    policy.thresholds.map((threshold) =>
      evaluateRule(RULES[threshold.ruleId], { policy, measures, period }),
    ),
  );
