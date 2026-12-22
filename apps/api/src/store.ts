import type { Disclosure, Extraction } from "@workbench/core";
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
