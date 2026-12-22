import { z } from "zod";

/**
 * Evidence: the passage of a Disclosure an item was drawn from.
 *
 * The quote is verbatim and the offsets are the half-open character range
 * `[startOffset, endOffset)` the model claims it occupies in the Disclosure
 * text. Whether the Disclosure actually says that at those offsets is a
 * separate question from whether the shape is valid: ticket 03 adds the
 * verification pass and the verified/unverified state that goes with it. The
 * offsets are carried from the start so that pass has something to check.
 */
export const EvidenceSchema = z.strictObject({
  quote: z.string().min(1),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
});

export type Evidence = z.infer<typeof EvidenceSchema>;
