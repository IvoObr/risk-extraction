import type { DisclosureFixture } from "./fixture.js";

/**
 * Fixture 4: a Disclosure the provider answers with an envelope this core
 * cannot read, exercising retry-then-fail.
 *
 * The text is sound — the failure under test is the provider's output, not the
 * input. Nothing about this passage is unreadable; a model simply returned
 * something that is not an envelope.
 */
const text = [
  "Note 9 — Liquidity",
  "",
  "As of 30 June 2025 the Group reported total debt of $1,180.0 million against adjusted EBITDA of $240.0 million for the trailing twelve months.",
  "",
  "Interest expense for the period was $74.0 million. Management expects leverage to decline over the remainder of the fiscal year.",
].join("\n");

/**
 * The envelope the mock answers with, for this fixture and for any Disclosure
 * `failures.malformedEnvelopeFor` names.
 *
 * It fails tier one on both counts a provider realistically fails it on: an
 * envelope version this core does not speak, and `measures` that is not a list
 * at all. Being rejected at tier one is the point — no item of it is reachable,
 * so there is nothing to quarantine and nothing to keep.
 */
export const MALFORMED_ENVELOPE: unknown = {
  schemaVersion: "1.0",
  measures: { "total-debt": 1180 },
};

export const malformedEnvelope: DisclosureFixture = {
  disclosure: {
    id: "disc-malformed-envelope",
    title: "Provider returns a malformed envelope (H1 2025)",
    text,
    arrivedAs: "fixture",
    createdAt: "2025-06-30T00:00:00.000Z",
  },
  envelope: MALFORMED_ENVELOPE,
};
