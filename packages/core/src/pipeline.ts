import type { Disclosure } from "./disclosure.js";
import { validationDetails } from "./errors.js";
import type { Extraction, ExtractionEnvelope, QuarantinedItem } from "./extraction.js";
import { measureItemId, parseEnvelope, validateMeasureItem } from "./extraction.js";
import type { ExtractionProvider } from "./extraction-provider.js";
import { InvalidEnvelopeError } from "./extraction-provider.js";
import { mintId } from "./ids.js";
import type { Measure } from "./measure.js";
import type { RetryPolicy } from "./retry.js";
import { DEFAULT_RETRY_POLICY, isTransient, sleep } from "./retry.js";

export interface RunExtractionOptions {
  readonly disclosure: Disclosure;
  readonly provider: ExtractionProvider;
  /** Injected so an Extraction's `createdAt` is a decision, not a hidden read of the clock. */
  readonly now?: () => Date;
  /** Injected so a caller can shorten the delay, or record it instead of sleeping it. */
  readonly retry?: RetryPolicy;
}

/**
 * Asks the provider for an envelope, retrying transient failures.
 *
 * Three attempts at a fixed delay (`DEFAULT_RETRY_POLICY`), and the `attempt`
 * passed to the provider is 1-based and increments, so a provider can answer a
 * retry differently. There is no exponential backoff, no jitter, no total
 * deadline and no early-stop on a repeated deterministic failure: all four were
 * cut deliberately (spec, "Cut from scope"), so their absence here is the
 * design and not an omission.
 *
 * Only `transient` errors are retried. A failure that is not transient is
 * rethrown on the first attempt, and item-level rejections never reach this
 * function at all — they do not throw.
 */
const fetchEnvelope = async (
  disclosure: Disclosure,
  provider: ExtractionProvider,
  retry: RetryPolicy,
): Promise<ExtractionEnvelope> => {
  const attempts = Math.max(1, retry.attempts);
  const wait = retry.wait ?? sleep;

  for (let attempt = 1; ; attempt += 1) {
    try {
      const raw = await provider.extract({ disclosure, attempt });
      const envelope = parseEnvelope(raw);

      if (!envelope.success) {
        throw new InvalidEnvelopeError(provider.name, validationDetails(envelope.error));
      }

      return envelope.data;
    } catch (error: unknown) {
      if (!isTransient(error) || attempt >= attempts) {
        throw error;
      }

      await wait(retry.delayMs);
    }
  }
};

/**
 * Runs the extraction pipeline once over one Disclosure.
 *
 * Two tiers, per ADR 0004: the envelope must be structurally valid or the run
 * fails, and within a valid envelope each item is validated on its own so one
 * malformed sibling does not discard the rest. Ids are minted here, at
 * extraction time, from the Extraction's id and the item's position in the
 * envelope — a position that does not shift when a sibling is dropped.
 *
 * The provider call is wrapped in the retry policy above; item-level rejections
 * are not, because they never throw.
 *
 * Seams the later tickets take up:
 * - ticket 03 verifies each Evidence against the Disclosure text here, once the
 *   item is valid and before it enters the Extraction.
 * - ticket 04 validates `envelope.covenants` alongside the measures.
 */
export const runExtraction = async ({
  disclosure,
  provider,
  now = () => new Date(),
  retry = DEFAULT_RETRY_POLICY,
}: RunExtractionOptions): Promise<Extraction> => {
  const extractionId = mintId("ext");
  const envelope = await fetchEnvelope(disclosure, provider, retry);

  const measures: Measure[] = [];
  const quarantined: QuarantinedItem[] = [];

  envelope.measures.forEach((item, index) => {
    const validated = validateMeasureItem(item);

    if (!validated.ok) {
      // Kept, not discarded, and not an error: the run goes on with the items
      // that passed and the reviewer is told what this one was rejected for.
      quarantined.push({
        id: measureItemId(extractionId, index),
        itemKind: "measure",
        reason: validated.reason,
      });

      return;
    }

    const { evidence, ...rest } = validated.item;

    measures.push({
      ...rest,
      id: measureItemId(extractionId, index),
      provenance: { source: "disclosure", evidence },
    });
  });

  return {
    id: extractionId,
    disclosureId: disclosure.id,
    createdAt: now().toISOString(),
    provider: { name: provider.name },
    measures,
    quarantined,
  };
};
