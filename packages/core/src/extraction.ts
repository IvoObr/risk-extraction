import { z } from "zod";

import { EvidenceClaimSchema, EvidenceSchema } from "./evidence.js";
import { MeasureKindSchema, MeasureSchema, MeasureValueSchema, PeriodSchema } from "./measure.js";

/** The envelope contract this core speaks; a provider announcing another is unusable. */
export const ENVELOPE_SCHEMA_VERSION = 1;

/**
 * Tier one of ADR 0004: the envelope, validated structurally only. Its items
 * are `unknown` here on purpose — one malformed sibling must not discard the
 * rest, so items are validated one at a time below.
 *
 * The object is loose rather than strict so that a fixture can carry item kinds
 * this core does not read yet without the envelope being rejected; `covenants`
 * is optional because a provider that found none may omit the key entirely.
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
 * The financial quantities a Covenant can bind. An enum rather than free text
 * so the review pane can label one and a future rule can match one: a borrower
 * disclosing an obligation over a subject this core does not model has that
 * item quarantined by tier two, which is the honest outcome — the alternative
 * is a Covenant nothing downstream can read.
 */
export const COVENANT_SUBJECTS = ["net-leverage-ratio", "interest-coverage-ratio"] as const;

export const CovenantSubjectSchema = z.enum(COVENANT_SUBJECTS);
export type CovenantSubject = z.infer<typeof CovenantSubjectSchema>;

/** Which side of the threshold compliance lies on: a ceiling or a floor. */
export const COVENANT_COMPARATORS = ["at-most", "at-least"] as const;

export const CovenantComparatorSchema = z.enum(COVENANT_COMPARATORS);
export type CovenantComparator = z.infer<typeof CovenantComparatorSchema>;

/** How often compliance with the obligation is tested. */
export const TEST_FREQUENCIES = ["quarterly", "semi-annually", "annually"] as const;

export const TestFrequencySchema = z.enum(TEST_FREQUENCIES);
export type TestFrequency = z.infer<typeof TestFrequencySchema>;

/**
 * A Covenant as a provider states it: no id, and always with Evidence, for the
 * same reason a Measure needs one — a provider has no standing to assert an
 * obligation no passage supports. As with a Measure, what it states is a claim:
 * the pipeline is what checks the Disclosure against it.
 *
 * The threshold is a bare ratio multiple (4.5 reads as 4.50x), not a
 * `MeasureValue`: the quantities a Covenant binds are ratios of Measures rather
 * than sums of money, so there is no currency or magnitude to carry. The
 * comparator, not the subject, says which side of it compliance lies on.
 */
export const ExtractedCovenantItemSchema = z.strictObject({
  subject: CovenantSubjectSchema,
  comparator: CovenantComparatorSchema,
  threshold: z.number().finite(),
  testedEvery: TestFrequencySchema,
  evidence: EvidenceClaimSchema,
});

export type ExtractedCovenantItem = z.infer<typeof ExtractedCovenantItemSchema>;

/**
 * A Covenant as it appears in an Extraction: the item a provider stated plus
 * the id minted for it, so a reviewer can refer to it the way they refer to a
 * Measure.
 *
 * It carries its Evidence directly rather than a Provenance: ADR 0005's two
 * shapes exist because an underwriter can supply a Measure, and there is no
 * corresponding path by which an underwriter asserts a Covenant.
 */
export const CovenantSchema = ExtractedCovenantItemSchema.extend({
  id: z.string().min(1),
  // Verified Evidence, not the claim the provider stated: a Covenant on an
  // Extraction has been through the same check a Measure's citation has.
  evidence: EvidenceSchema,
});

export type Covenant = z.infer<typeof CovenantSchema>;

/**
 * Tier two of ADR 0004. A rejection carries its reason rather than throwing, so
 * the pipeline can keep the items that passed and retain the rejection as a
 * `QuarantinedItem` below. Not throwing is also why an item rejection can never
 * trigger a retry.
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

export const validateCovenantItem = (raw: unknown): ItemValidation<ExtractedCovenantItem> =>
  validateItem(ExtractedCovenantItemSchema, raw);

/**
 * What a quarantined item can be. One list carries both kinds rather than one
 * list per kind: a reviewer reads "what did the model get wrong", not "what did
 * it get wrong about covenants", and a third kind of item would be a value here
 * rather than a fourth field on the Extraction.
 */
export const QUARANTINED_ITEM_KINDS = ["measure", "covenant"] as const;

export const QuarantinedItemKindSchema = z.enum(QUARANTINED_ITEM_KINDS);
export type QuarantinedItemKind = z.infer<typeof QuarantinedItemKindSchema>;

/**
 * An item tier two rejected: kept beside the Extraction rather than discarded
 * silently (ADR 0004), carrying why it was rejected and the id its position
 * would have minted.
 *
 * It holds no value. The point of a rejection is that nothing here can be
 * trusted to be a Measure, so repairing or half-reading it is exactly what ADR
 * 0004 refuses; `reason` is what a reviewer acts on, and the raw item stays in
 * the provider's output where it belongs.
 */
export const QuarantinedItemSchema = z.strictObject({
  id: z.string().min(1),
  itemKind: QuarantinedItemKindSchema,
  reason: z.string().min(1),
});

export type QuarantinedItem = z.infer<typeof QuarantinedItemSchema>;

/**
 * Ids are minted when the Extraction is created, not by the provider, and are
 * derived from the Extraction and the item's position in it: stable for the
 * life of the Extraction, which is what a Correction targeting an item needs.
 */
export const measureItemId = (extractionId: string, index: number): string =>
  `${extractionId}-m${String(index + 1)}`;

/**
 * The same scheme for a Covenant, distinguishable by its prefix, and keyed on
 * the Covenant's own position in the envelope rather than a running count over
 * both kinds — so a quarantined sibling of either kind shifts nothing.
 */
export const covenantItemId = (extractionId: string, index: number): string =>
  `${extractionId}-c${String(index + 1)}`;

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
  covenants: z.array(CovenantSchema),
  /**
   * Items tier two rejected, Measures and Covenants alike. Always present,
   * empty when nothing was rejected: an absent field and an empty one would say
   * the same thing and a client would have to handle both.
   */
  quarantined: z.array(QuarantinedItemSchema),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
