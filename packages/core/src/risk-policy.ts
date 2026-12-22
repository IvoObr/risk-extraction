import { z } from "zod";

/**
 * The rules this core knows how to evaluate. A Risk Policy names the rules it
 * runs by setting a threshold for each, so the enum is the vocabulary the
 * policy and the Findings share.
 *
 * Covenants are extracted, validated and displayed but no rule consumes them
 * (spec, "Domain decisions"), so there is no covenant rule here.
 */
export const RULE_IDS = ["leverage", "interest-coverage"] as const;

export const RuleIdSchema = z.enum(RULE_IDS);
export type RuleId = z.infer<typeof RuleIdSchema>;

/**
 * One threshold of a Risk Policy: which rule it governs, which side of the
 * limit is acceptable, and the limit itself. A Finding carries the threshold
 * that produced it verbatim (ADR 0002), which is why the bound travels with the
 * number rather than being implied by the rule's code.
 */
export const ThresholdSchema = z.strictObject({
  ruleId: RuleIdSchema,
  bound: z.enum(["maximum", "minimum"]),
  limit: z.number().finite().positive(),
});

export type Threshold = z.infer<typeof ThresholdSchema>;

/**
 * A Risk Policy: a named, versioned set of thresholds that an evaluation is run
 * against (GLOSSARY). It is data, passed into evaluation rather than read from
 * module scope — ADR 0002 — so the rule engine can be run over identical
 * Measures under differing thresholds.
 *
 * The thresholds are a list rather than a map keyed by rule, so a policy that
 * declines to run a rule simply omits its threshold.
 */
export const RiskPolicySchema = z.strictObject({
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().min(1),
  thresholds: z.array(ThresholdSchema).nonempty(),
});

export type RiskPolicy = z.infer<typeof RiskPolicySchema>;

/** The policy a Finding records: enough to say which thresholds were in force. */
export const PolicyRefSchema = z.strictObject({
  name: z.string().min(1),
  version: z.string().min(1),
});

export type PolicyRef = z.infer<typeof PolicyRefSchema>;

export const policyRef = (policy: RiskPolicy): PolicyRef => ({
  name: policy.name,
  version: policy.version,
});

/**
 * The one policy that ships. A second policy was cut from scope and lives in
 * the rule tests instead, defined inline, which is where the claim that
 * differing thresholds yield differing verdicts is proved (ADR 0002).
 */
export const VERITAS_STANDARD_V1: RiskPolicy = {
  name: "veritas-standard-v1",
  version: "1.0.0",
  description:
    "Veritas standard underwriting thresholds: leverage of no more than 4.50x and interest coverage of at least 2.50x.",
  thresholds: [
    { ruleId: "leverage", bound: "maximum", limit: 4.5 },
    { ruleId: "interest-coverage", bound: "minimum", limit: 2.5 },
  ],
};

export const riskPolicies: readonly RiskPolicy[] = [VERITAS_STANDARD_V1];

export const findRiskPolicy = (name: string): RiskPolicy | undefined =>
  riskPolicies.find((policy) => policy.name === name);
