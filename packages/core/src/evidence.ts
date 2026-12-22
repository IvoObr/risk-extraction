import { z } from "zod";

/**
 * Evidence as a provider states it: the verbatim quote and the half-open
 * character range `[startOffset, endOffset)` it claims the quote occupies in
 * the Disclosure.
 *
 * A claim is not Evidence yet. A provider has no standing to assert that the
 * Disclosure says this — only the Disclosure text settles that — so the
 * verified state is not part of what a provider can send, and the two shapes
 * are distinct types rather than one type with an optional flag.
 */
export const EvidenceClaimSchema = z.strictObject({
  quote: z.string().min(1),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
});

export type EvidenceClaim = z.infer<typeof EvidenceClaimSchema>;

/**
 * Why a claim could not be confirmed. An unverified Evidence says which,
 * because "the Disclosure does not say that there" and "there is no there" are
 * different failures of the same claim.
 */
export const EVIDENCE_MISMATCH_REASONS = [
  "offsets-outside-disclosure",
  "quote-not-at-offsets",
] as const;

export const EvidenceMismatchReasonSchema = z.enum(EVIDENCE_MISMATCH_REASONS);
export type EvidenceMismatchReason = z.infer<typeof EvidenceMismatchReasonSchema>;

export const EvidenceVerificationSchema = z.discriminatedUnion("verified", [
  z.strictObject({ verified: z.literal(true) }),
  z.strictObject({ verified: z.literal(false), reason: EvidenceMismatchReasonSchema }),
]);

export type EvidenceVerification = z.infer<typeof EvidenceVerificationSchema>;

/**
 * Evidence: the passage of a Disclosure an item was drawn from, carrying the
 * verdict of having been checked against that Disclosure.
 */
export const EvidenceSchema = EvidenceClaimSchema.extend({
  verification: EvidenceVerificationSchema,
});

export type Evidence = z.infer<typeof EvidenceSchema>;

/**
 * Checks one Evidence claim against the Disclosure text it cites.
 *
 * Takes a claim rather than the item carrying it, so Measures and Covenants are
 * verified by the same function.
 */
export const verifyEvidence = (claim: EvidenceClaim, sourceText: string): Evidence => {
  // The range is checked before the text is read: `String.prototype.slice`
  // clamps, so a range running past the end of the Disclosure would otherwise
  // confirm a quote the Disclosure does not contain at those offsets. An
  // impossible range is answered, not thrown — a bad citation is a thing to
  // show an underwriter, not a crash.
  if (claim.endOffset > sourceText.length || claim.startOffset >= claim.endOffset) {
    return { ...claim, verification: { verified: false, reason: "offsets-outside-disclosure" } };
  }

  const verified = sourceText.slice(claim.startOffset, claim.endOffset) === claim.quote;

  return {
    ...claim,
    verification: verified
      ? { verified: true }
      : { verified: false, reason: "quote-not-at-offsets" },
  };
};
