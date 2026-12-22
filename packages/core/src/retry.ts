import { InvalidEnvelopeError, ProviderUnavailableError } from "./extraction-provider.js";

/**
 * The retry policy for the extraction boundary: a fixed number of attempts at a
 * fixed delay, and nothing else.
 *
 * Exponential backoff, jitter, a total deadline and early-stop on a repeated
 * deterministic failure are **deliberately absent**. They are a recorded cut
 * (spec, "Cut from scope": "Retry sophistication"), not an oversight — a reader
 * looking for them here is looking at the increment the README names as next.
 */
export interface RetryPolicy {
  /** Total attempts, including the first. Three, per the spec. */
  readonly attempts: number;
  /** The same delay between every attempt. Not a base for a backoff curve. */
  readonly delayMs: number;
  /**
   * How the delay is taken. Injected so the suite can record the delays rather
   * than sleep them, and so nothing in the tests waits on a real timer.
   */
  readonly wait?: (ms: number) => Promise<void>;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = { attempts: 3, delayMs: 200 };

export const sleep = (ms: number): Promise<void> =>
  ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));

/**
 * What may be retried: a provider that could not answer, and a provider that
 * answered with an envelope this core cannot read. Both carry `transient`.
 *
 * Item-level rejections are not in this set and cannot be: they do not throw at
 * all (ADR 0004), so a quarantined Measure can never cost an extra attempt.
 */
export const isTransient = (error: unknown): boolean =>
  (error instanceof ProviderUnavailableError || error instanceof InvalidEnvelopeError) &&
  error.transient;
