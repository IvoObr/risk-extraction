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

/**
 * Why a rule could reach no verdict. Two causes, not one, because they are
 * different things to tell an underwriter and ask different things of them:
 *
 * - `measures-absent` — the Disclosure does not state a Measure the rule needs.
 *   The Finding names them, and supplying one resolves it (ADR 0003).
 * - `zero-denominator` — every Measure the rule needs is there, and the one it
 *   would divide by is zero. There is still nothing to divide by, so the
 *   verdict is still indeterminate, but nothing is missing and the screen must
 *   not claim otherwise: a borrower reporting no EBITDA has reported something,
 *   and prompting for a figure "we could not find" would be a lie about a
 *   Measure the Extraction holds.
 *
 * A discriminated union rather than a reason string, so the Finding that names
 * absent Measures is the only one that can, and a reader has to handle both.
 */
export const IndeterminateCauseSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("measures-absent"),
    /** The Measures the rule needed and the Extraction does not hold. */
    missing: z.array(MeasureRefSchema).nonempty(),
  }),
  z.strictObject({
    kind: z.literal("zero-denominator"),
    /** The Measure the rule would have divided by, which the Disclosure states as zero. */
    denominator: MeasureRefSchema,
  }),
]);

export type IndeterminateCause = z.infer<typeof IndeterminateCauseSchema>;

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
 * compute one — and instead states why, which for the usual cause is the
 * Measures it needed and could not find. The shapes are a discriminated union
 * so that reading a ratio off a verdict that has none does not type-check.
 */
export const FindingSchema = z.discriminatedUnion("verdict", [
  z.strictObject({ ...findingBase, verdict: z.literal("compliant"), ratio: z.number().finite() }),
  z.strictObject({ ...findingBase, verdict: z.literal("in-breach"), ratio: z.number().finite() }),
  z.strictObject({
    ...findingBase,
    verdict: z.literal("indeterminate"),
    cause: IndeterminateCauseSchema,
  }),
]);

export type Finding = z.infer<typeof FindingSchema>;

/** True when the verdict rests on a figure an underwriter supplied, not the filing. */
export const restsOnSuppliedMeasure = (finding: Finding): boolean =>
  finding.inputs.some((input) => input.drawnFrom === "underwriter");
