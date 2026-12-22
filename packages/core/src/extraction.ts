import { z } from "zod";

import { EvidenceClaimSchema } from "./evidence.js";
import { MeasureKindSchema, MeasureSchema, MeasureValueSchema, PeriodSchema } from "./measure.js";

/** The envelope contract this core speaks; a provider announcing another is unusable. */
export const ENVELOPE_SCHEMA_VERSION = 1;

/**
 * Tier one of ADR 0004: the envelope, validated structurally only. Its items
 * are `unknown` here on purpose — one malformed sibling must not discard the
 * rest, so items are validated one at a time below.
 *
 * The object is loose rather than strict so that a fixture can carry item kinds
 * this ticket does not read yet (`covenants`, ticket 04) without the envelope
 * being rejected.
 */
export const ExtractionEnvelopeSchema = z.looseObject({
  schemaVersion: z.literal(ENVELOPE_SCHEMA_VERSION),
  measures: z.array(z.unknown()),
  covenants: z.array(z.unknown()).optional(),
});

export type ExtractionEnvelope = z.infer<typeof ExtractionEnvelopeSchema>;

export const parseEnvelope = (raw: unknown) => ExtractionEnvelopeSchema.safeParse(raw);

/**
 * A Measure as a provider states it: no id, because ids are minted at
 * extraction time, and always with Evidence, because a provider has no standing
 * to assert a figure no passage supports (ADR 0005). The Evidence is a claim:
 * the provider states the quote and where it sits, and the pipeline is what
 * decides whether the Disclosure bears that out.
 */
export const ExtractedMeasureItemSchema = z.strictObject({
  kind: MeasureKindSchema,
  period: PeriodSchema,
  value: MeasureValueSchema,
  evidence: EvidenceClaimSchema,
});

export type ExtractedMeasureItem = z.infer<typeof ExtractedMeasureItemSchema>;

/**
 * Tier two of ADR 0004. A rejection carries its reason rather than throwing, so
 * the pipeline can keep the items that passed. Ticket 08 is what retains the
 * rejections on the Extraction as quarantined items; here they are the reason a
 * run keeps going.
 */
export type ItemValidation<TItem> =
  | { readonly ok: true; readonly item: TItem }
  | { readonly ok: false; readonly reason: string };

const describeFailure = (error: z.ZodError): string =>
  error.issues
    .map((issue) => {
      const path = issue.path.join(".");
      return path === "" ? issue.message : `${path}: ${issue.message}`;
    })
    .join("; ");

/** Validates one item against a schema, reporting why rather than throwing. */
export const validateItem = <TItem>(
  schema: z.ZodType<TItem>,
  raw: unknown,
): ItemValidation<TItem> => {
  const parsed = schema.safeParse(raw);

  return parsed.success
    ? { ok: true, item: parsed.data }
    : { ok: false, reason: describeFailure(parsed.error) };
};

export const validateMeasureItem = (raw: unknown): ItemValidation<ExtractedMeasureItem> =>
  validateItem(ExtractedMeasureItemSchema, raw);

/**
 * Ids are minted when the Extraction is created, not by the provider, and are
 * derived from the Extraction and the item's position in it: stable for the
 * life of the Extraction, which is what a Correction targeting an item needs.
 */
export const measureItemId = (extractionId: string, index: number): string =>
  `${extractionId}-m${String(index + 1)}`;

/**
 * An Extraction: the schema-valid result of one run of the pipeline over one
 * Disclosure, a shape distinct from the envelope it was built from. Immutable
 * (ADR 0001) — Corrections are appended elsewhere and reduced over this.
 */
export const ExtractionSchema = z.strictObject({
  id: z.string().min(1),
  disclosureId: z.string().min(1),
  createdAt: z.iso.datetime(),
  provider: z.strictObject({
    name: z.string().min(1),
  }),
  measures: z.array(MeasureSchema),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
