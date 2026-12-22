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

const satisfies = (threshold: Threshold, ratio: number): boolean =>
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

  const common = { ruleId: rule.id, period, policy: policyRef(policy), threshold };
  const found = (kind: MeasureKind) =>
    measures.find((measure) => measure.kind === kind && measure.period === period);

  const numerator = found(rule.numerator);
  const denominator = found(rule.denominator);

  // A denominator of zero is reported the same way as an absent one: the rule
  // has nothing to divide by either way, so it cannot reach a conclusion, and
  // the useful response is the same prompt for a figure it can use.
  const numeratorMissing = numerator === undefined;
  const denominatorMissing = denominator === undefined || denominator.value.amount === 0;

  if (numeratorMissing || denominatorMissing) {
    const numeratorRef: MeasureRef = { kind: rule.numerator, period };
    const denominatorRef: MeasureRef = { kind: rule.denominator, period };

    return {
      ...common,
      verdict: "indeterminate",
      inputs: [numerator, denominator].filter((present) => present !== undefined).map(inputFor),
      missing: numeratorMissing
        ? denominatorMissing
          ? [numeratorRef, denominatorRef]
          : [numeratorRef]
        : [denominatorRef],
    };
  }

  const ratio = numerator.value.amount / denominator.value.amount;

  return {
    ...common,
    verdict: satisfies(threshold, ratio) ? "compliant" : "in-breach",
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
