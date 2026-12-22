/**
 * Id minting. Ids are opaque strings with a readable prefix; Extraction ids are
 * minted when the run starts and item ids are derived from them (see
 * `measureItemId`), so every item an underwriter can correct has an id that was
 * fixed at extraction time.
 */
const counters = new Map<string, number>();

export const mintId = (prefix: string): string => {
  const next = (counters.get(prefix) ?? 0) + 1;
  counters.set(prefix, next);

  return `${prefix}-${String(next).padStart(6, "0")}`;
};
