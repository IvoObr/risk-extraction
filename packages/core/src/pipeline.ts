import type { Disclosure } from "./disclosure.js";
import { validationDetails } from "./errors.js";
import type { Covenant } from "./extraction.js";
import type { Extraction } from "./extraction.js";
import {
  covenantItemId,
  measureItemId,
  parseEnvelope,
  validateCovenantItem,
  validateMeasureItem,
} from "./extraction.js";
import type { ExtractionProvider } from "./extraction-provider.js";
import { InvalidEnvelopeError } from "./extraction-provider.js";
import { mintId } from "./ids.js";
import type { Measure } from "./measure.js";

export interface RunExtractionOptions {
  readonly disclosure: Disclosure;
  readonly provider: ExtractionProvider;
  /** Injected so an Extraction's `createdAt` is a decision, not a hidden read of the clock. */
  readonly now?: () => Date;
}

/**
 * Runs the extraction pipeline once over one Disclosure.
 *
 * Two tiers, per ADR 0004: the envelope must be structurally valid or the run
 * fails, and within a valid envelope each item is validated on its own so one
 * malformed sibling does not discard the rest. Ids are minted here, at
 * extraction time, from the Extraction's id and the item's position in the
 * envelope — a position that does not shift when a sibling is dropped.
 *
 * Seams the later tickets take up:
 * - ticket 08 wraps this call in the retry policy, keyed on the `transient`
 *   flag of `InvalidEnvelopeError` and `ProviderUnavailableError`, and retains
 *   the item-level rejections as quarantined items on the Extraction. A
 *   rejection never retries: it is not transient.
 * - ticket 03 verifies each Evidence against the Disclosure text here, once the
 *   item is valid and before it enters the Extraction.
 */
export const runExtraction = async ({
  disclosure,
  provider,
  now = () => new Date(),
}: RunExtractionOptions): Promise<Extraction> => {
  const extractionId = mintId("ext");
  const raw = await provider.extract({ disclosure, attempt: 1 });
  const envelope = parseEnvelope(raw);

  if (!envelope.success) {
    throw new InvalidEnvelopeError(provider.name, validationDetails(envelope.error));
  }

  const measures: Measure[] = [];
  const covenants: Covenant[] = [];

  envelope.data.measures.forEach((item, index) => {
    const validated = validateMeasureItem(item);

    if (!validated.ok) {
      // Ticket 08 retains this as a quarantined item carrying
      // `validated.reason`; until then the run keeps the items that passed.
      return;
    }

    const { evidence, ...rest } = validated.item;

    measures.push({
      ...rest,
      id: measureItemId(extractionId, index),
      provenance: { source: "disclosure", evidence },
    });
  });

  // Covenants are validated the same way and indexed separately, so a Measure
  // rejected above does not shift a Covenant's id. No rule consumes what this
  // loop produces: evaluating a Covenant's headroom is deliberately out of
  // scope (spec, "Cut from scope"), and the schema plus this loop are what a
  // later covenant rule would be written on top of.
  (envelope.data.covenants ?? []).forEach((item, index) => {
    const validated = validateCovenantItem(item);

    if (!validated.ok) {
      // As above: ticket 08 retains this carrying `validated.reason`.
      return;
    }

    covenants.push({ ...validated.item, id: covenantItemId(extractionId, index) });
  });

  return {
    id: extractionId,
    disclosureId: disclosure.id,
    createdAt: now().toISOString(),
    provider: { name: provider.name },
    measures,
    covenants,
  };
};
