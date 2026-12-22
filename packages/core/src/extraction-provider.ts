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
  /**
   * How the injected latency is taken. Injected so a caller can observe the
   * latency the seed produced without waiting it out — which is how the suite
   * exercises a run at the dev latency range without sleeping for seconds.
   */
  readonly wait?: (ms: number) => Promise<void>;
}

/**
 * Failure injection, summoned by configuration rather than by chance: a
 * walkthrough makes the boundary fail by configuring it, with no code change,
 * and the same configuration fails the same way on every run.
 *
 * Both fields name Disclosure ids, or `"*"` for every Disclosure. A failure a
 * configuration does not name does not happen.
 */
export interface ProviderFailureConfig {
  /** Disclosures the provider cannot answer for at all. */
  readonly unavailableFor?: readonly string[];
  /** Disclosures the provider answers for with an envelope this core cannot read. */
  readonly malformedEnvelopeFor?: readonly string[];
}

/**
 * A provider that could not answer at all, as distinct from one that answered
 * with something unusable (an invalid envelope) or with one bad item. Retried
 * by the pipeline's retry policy, and answered as 502 by the API.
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
 * reported as 502; raised by the pipeline, not by a provider.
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
