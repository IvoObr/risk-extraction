import type {
  ExtractionProvider,
  ExtractionProviderConfig,
  ExtractionRequest,
} from "./extraction-provider.js";
import { ProviderUnavailableError } from "./extraction-provider.js";
import { MALFORMED_ENVELOPE, fixtureEnvelopeFor } from "./fixtures/index.js";
import { sleep } from "./retry.js";
import { seededLatencyMs } from "./seeded-random.js";

export const FIXTURE_PROVIDER_NAME = "fixture-mock";

/**
 * What the API runs with unless told otherwise: slow enough that the loading
 * state on the web screen is real rather than theoretical, and seeded, so the
 * same Disclosure takes the same time on every run. Tests pass a zero range.
 */
export const DEFAULT_PROVIDER_CONFIG: ExtractionProviderConfig = {
  seed: 1,
  latencyMs: { min: 450, max: 1_200 },
};

/** `"*"` names every Disclosure; otherwise the list names them one by one. */
const targets = (ids: readonly string[] | undefined, disclosureId: string): boolean =>
  ids !== undefined && (ids.includes("*") || ids.includes(disclosureId));

/**
 * The fixture-backed mock, the one `ExtractionProvider` that ships. A seeded
 * Disclosure is answered with the envelope its fixture file declares, verbatim,
 * including an envelope the pipeline will reject; pasted text is answered by
 * the pattern scan below.
 *
 * No network, no paid API, and latency and failures are a function of the seed
 * and the config alone.
 */
export const createFixtureExtractionProvider = (
  config: ExtractionProviderConfig = DEFAULT_PROVIDER_CONFIG,
): ExtractionProvider => ({
  name: FIXTURE_PROVIDER_NAME,

  async extract({ disclosure, attempt }: ExtractionRequest): Promise<unknown> {
    // Keyed on the Disclosure and the attempt, so a retry draws its own
    // latency and the whole run replays from the seed alone.
    const wait = config.wait ?? sleep;

    await wait(seededLatencyMs(config.seed, `${disclosure.id}:${attempt}`, config.latencyMs));

    if (targets(config.failures?.unavailableFor, disclosure.id)) {
      throw new ProviderUnavailableError(
        FIXTURE_PROVIDER_NAME,
        `Provider was configured to be unavailable for '${disclosure.id}'`,
      );
    }

    // Answered on every attempt, not just the first: the failure is
    // deterministic, so the retries see it too and the run fails out. Nothing
    // here stops early on noticing that — early-stop is a recorded cut.
    if (targets(config.failures?.malformedEnvelopeFor, disclosure.id)) {
      return MALFORMED_ENVELOPE;
    }

    return fixtureEnvelopeFor(disclosure.id) ?? scanPastedText(disclosure.text);
  },
});

/**
 * The mock's stand-in for a model, used only for text an underwriter pasted:
 * a keyword-and-figure scan that cites the span it matched. It is not an
 * extraction engine and is not meant to be — it exists so the paste path
 * produces real Measures with real, checkable Evidence rather than nothing.
 *
 * It states no figure it cannot cite and invents no period: text stating no
 * year yields no Measures rather than a guessed one.
 */
const AMOUNT = String.raw`\$\s?([\d,]+(?:\.\d+)?)\s*(billion|million|bn|m)\b`;

const PATTERNS = [
  { kind: "total-debt", pattern: String.raw`(?:total|net|gross)\s+debt[^.\n]{0,60}?${AMOUNT}` },
  { kind: "ebitda", pattern: String.raw`(?:adjusted\s+)?ebitda[^.\n]{0,80}?${AMOUNT}` },
  { kind: "interest-expense", pattern: String.raw`interest\s+expense[^.\n]{0,80}?${AMOUNT}` },
] as const;

const inMillions = (amount: string, magnitude: string): number => {
  const value = Number(amount.replace(/,/gu, ""));

  return magnitude === "billion" || magnitude === "bn" ? value * 1_000 : value;
};

const periodOf = (text: string): string | undefined => {
  const match = /\b(?:FY\s?)?(20\d{2})\b/u.exec(text);

  return match?.[1] === undefined ? undefined : `FY${match[1]}`;
};

const scanPastedText = (text: string): unknown => {
  const period = periodOf(text);
  const measures = [];

  if (period !== undefined) {
    for (const { kind, pattern } of PATTERNS) {
      const match = new RegExp(pattern, "iu").exec(text);
      const amount = match?.[1];
      const magnitude = match?.[2];

      if (match?.index === undefined || amount === undefined || magnitude === undefined) {
        continue;
      }

      measures.push({
        kind,
        period,
        value: { amount: inMillions(amount, magnitude), unit: "usd-millions" },
        evidence: {
          quote: match[0],
          startOffset: match.index,
          endOffset: match.index + match[0].length,
        },
      });
    }
  }

  return { schemaVersion: 1, measures };
};
