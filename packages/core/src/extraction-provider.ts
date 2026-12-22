import type { Disclosure } from "./disclosure.js";
import type { LatencyRange } from "./seeded-random.js";

/**
 * The extraction boundary. One implementation ships, the fixture-backed mock;
 * the interface exists so a real model provider can be dropped in behind it.
 *
 * A provider returns the raw envelope as `unknown`: validating it is the
 * pipeline's job, not the provider's, which is what lets a provider returning
 * rubbish be handled as data rather than as a crash (ADR 0004).
 */
export interface ExtractionProvider {
  readonly name: string;
  extract(request: ExtractionRequest): Promise<unknown>;
}

/**
 * `attempt` is 1-based and is threaded through so a provider can behave
 * differently on a retry. The retry policy itself belongs to ticket 08; this
 * field is what it will drive.
 */
export interface ExtractionRequest {
  readonly disclosure: Disclosure;
  readonly attempt: number;
}

/**
 * How the mock behaves. Latency and failures are derived from `seed` plus this
 * config, never from a clock or an unseeded random, so the same configuration
 * replays the same run.
 */
export interface ExtractionProviderConfig {
  readonly seed: number;
  readonly latencyMs: LatencyRange;
  readonly failures?: ProviderFailureConfig;
}

/**
 * Failure injection, summoned by configuration rather than by chance. Ticket 08
 * owns the failure paths and the retry policy; it extends this shape (a
 * malformed envelope for a given Disclosure, a transient error on the first N
 * attempts) rather than inventing a second config.
 */
export interface ProviderFailureConfig {
  /** Disclosure ids, or `"*"`, for which the provider is unavailable. */
  readonly unavailableFor?: readonly string[];
}

/**
 * A provider that could not answer at all, as distinct from one that answered
 * with something unusable (an invalid envelope) or with one bad item. Ticket 08
 * is what retries this and maps it to 502.
 */
export class ProviderUnavailableError extends Error {
  readonly transient = true;

  constructor(
    readonly providerName: string,
    message: string,
  ) {
    super(message);
    this.name = "ProviderUnavailableError";
  }
}

/**
 * A provider that answered with an envelope this core cannot read. Retried then
 * reported by ticket 08; raised by the pipeline, not by a provider.
 */
export class InvalidEnvelopeError extends Error {
  readonly transient = true;

  constructor(
    readonly providerName: string,
    readonly details: readonly string[],
  ) {
    super(`Provider '${providerName}' returned an invalid envelope`);
    this.name = "InvalidEnvelopeError";
  }
}
