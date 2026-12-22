import { z } from "zod";

import { MeasureKindSchema, PeriodSchema } from "./measure.js";
import { PolicyRefSchema, RuleIdSchema, ThresholdSchema } from "./risk-policy.js";

/**
 * A Measure a rule needed, named by what identifies it to an underwriter: its
 * kind and its period. An indeterminate Finding names the ones it could not
 * find in exactly this shape, which is also what a `supply` Correction targets —
 * so the prompt the review interface raises is the request the underwriter
 * answers.
 */
export const MeasureRefSchema = z.strictObject({
  kind: MeasureKindSchema,
  period: PeriodSchema,
});

export type MeasureRef = z.infer<typeof MeasureRefSchema>;

/**
 * A Measure a rule actually consumed, recorded so a Finding can say not just
 * what the verdict is but what it rests on: `drawnFrom` is the Provenance of the
 * Measure, so a verdict resting on a figure an underwriter supplied can be
 * marked as such without re-reading the Extraction.
 */
export const FindingInputSchema = z.strictObject({
  measureId: z.string().min(1),
  kind: MeasureKindSchema,
  period: PeriodSchema,
  amount: z.number().finite(),
  drawnFrom: z.enum(["disclosure", "underwriter"]),
});

export type FindingInput = z.infer<typeof FindingInputSchema>;

const findingBase = {
  ruleId: RuleIdSchema,
  /** The period the rule was evaluated over; every input is drawn from it. */
  period: PeriodSchema,
  /** Which policy was in force — a Finding is self-justifying (ADR 0002). */
  policy: PolicyRefSchema,
  /** The threshold that produced this verdict, carried verbatim. */
  threshold: ThresholdSchema,
  /** The Measures the rule consumed, and where each came from. */
  inputs: z.array(FindingInputSchema),
};

/**
 * A Finding: the verdict of one rule evaluated against one Extraction's
 * Measures under one Risk Policy (GLOSSARY).
 *
 * Three outcomes, not a boolean (ADR 0003). Compliant and in-breach carry the
 * ratio the rule computed; indeterminate carries no ratio at all — it could not
 * compute one — and instead names the Measures it needed and could not find.
 * The shapes are a discriminated union so that reading a ratio off a verdict
 * that has none does not type-check.
 */
export const FindingSchema = z.discriminatedUnion("verdict", [
  z.strictObject({ ...findingBase, verdict: z.literal("compliant"), ratio: z.number().finite() }),
  z.strictObject({ ...findingBase, verdict: z.literal("in-breach"), ratio: z.number().finite() }),
  z.strictObject({
    ...findingBase,
    verdict: z.literal("indeterminate"),
    missing: z.array(MeasureRefSchema).nonempty(),
  }),
]);

export type Finding = z.infer<typeof FindingSchema>;

export type IndeterminateFinding = Extract<Finding, { verdict: "indeterminate" }>;
export type ConcludedFinding = Extract<Finding, { ratio: number }>;

/** True when the verdict rests on a figure an underwriter supplied, not the filing. */
export const restsOnSuppliedMeasure = (finding: Finding): boolean =>
  finding.inputs.some((input) => input.drawnFrom === "underwriter");
