import type { Correction, Disclosure, Extraction } from "@workbench/core";
import { fixtureDisclosures } from "@workbench/core";

/**
 * Persistence: module-level maps, no repository interface (spec, "Persistence").
 * State lives for the life of the process and is lost with it; the README names
 * the repository seam as the first thing this would grow.
 *
 * The seeded fixtures are present from the start, so `GET /disclosures` answers
 * with the corpus plus anything created since.
 */
const disclosures = new Map<string, Disclosure>(
  fixtureDisclosures().map((disclosure) => [disclosure.id, disclosure]),
);

const extractions = new Map<string, Extraction>();

export const listDisclosures = (): readonly Disclosure[] => [...disclosures.values()];

export const findDisclosure = (id: string): Disclosure | undefined => disclosures.get(id);

export const saveDisclosure = (disclosure: Disclosure): Disclosure => {
  disclosures.set(disclosure.id, disclosure);

  return disclosure;
};

export const findExtraction = (id: string): Extraction | undefined => extractions.get(id);

/** Extractions are immutable (ADR 0001): stored once, never written over. */
export const saveExtraction = (extraction: Extraction): Extraction => {
  extractions.set(extraction.id, extraction);

  return extraction;
};

/**
 * The Correction log, keyed by the Extraction each judgement was recorded
 * against. Append-only (ADR 0001): there is deliberately no way from here to
 * remove a Correction or to write over one, because the pairing of what the
 * model claimed with what the underwriter decided is the audit trail, and an
 * entry that can be edited is not one.
 */
const corrections = new Map<string, Correction[]>();

/** The log for one Extraction, in the order it was recorded. */
export const listCorrections = (extractionId: string): readonly Correction[] =>
  corrections.get(extractionId) ?? [];

export const appendCorrection = (correction: Correction): Correction => {
  const log = corrections.get(correction.extractionId) ?? [];

  log.push(correction);
  corrections.set(correction.extractionId, log);

  return correction;
};
