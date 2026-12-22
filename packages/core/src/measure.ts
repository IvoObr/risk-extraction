import { z } from "zod";

import { EvidenceSchema } from "./evidence.js";

/**
 * The financial quantities the rules in ticket 05 consume: leverage is
 * total debt over EBITDA, interest coverage is EBITDA over interest expense.
 */
export const MEASURE_KINDS = ["total-debt", "ebitda", "interest-expense"] as const;

export const MeasureKindSchema = z.enum(MEASURE_KINDS);
export type MeasureKind = z.infer<typeof MeasureKindSchema>;

/**
 * A fiscal year (`FY2024`) or quarter (`Q3-2024`). Corrections of kind
 * `supply` target a kind and a period, so a period has to be comparable by
 * value; it is a labelled string rather than a date range.
 */
export const PeriodSchema = z.string().regex(/^(FY\d{4}|Q[1-4]-\d{4})$/u);
export type Period = z.infer<typeof PeriodSchema>;

/**
 * One canonical form, millions of US dollars. Unit normalisation was cut from
 * scope, so a Disclosure stating a figure in another unit is not converted —
 * the unit is carried explicitly rather than assumed.
 */
export const MEASURE_UNIT = "usd-millions";

export const MeasureValueSchema = z.strictObject({
  amount: z.number().finite(),
  unit: z.literal(MEASURE_UNIT),
});

export type MeasureValue = z.infer<typeof MeasureValueSchema>;

/**
 * Provenance (ADR 0005): a Measure is one of two shapes, not a value with an
 * optional Evidence field. Drawn from a Disclosure it carries the Evidence
 * that supports it; supplied by an underwriter it carries who supplied it, and
 * no passage supports it. Neither shape can be built without its half, so the
 * distinction cannot be dropped by accident downstream.
 */
export const ProvenanceSchema = z.discriminatedUnion("drawnFrom", [
  z.strictObject({
    drawnFrom: z.literal("disclosure"),
    evidence: EvidenceSchema,
  }),
  z.strictObject({
    drawnFrom: z.literal("underwriter"),
    suppliedBy: z.string().min(1),
  }),
]);

export type Provenance = z.infer<typeof ProvenanceSchema>;

export type ExtractedProvenance = Extract<Provenance, { drawnFrom: "disclosure" }>;
export type SuppliedProvenance = Extract<Provenance, { drawnFrom: "underwriter" }>;

/**
 * A Measure as it appears in an Extraction: identified, so a Correction can
 * target it, and never without its Provenance.
 */
export const MeasureSchema = z.strictObject({
  id: z.string().min(1),
  kind: MeasureKindSchema,
  period: PeriodSchema,
  value: MeasureValueSchema,
  provenance: ProvenanceSchema,
});

export type Measure = z.infer<typeof MeasureSchema>;
