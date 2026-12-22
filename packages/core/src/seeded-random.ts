/**
 * Deterministic draws for the mock provider.
 *
 * The mock injects latency and failures from a seed plus config, so a test run
 * reproduces exactly and a walkthrough can summon a slow or failing run on
 * demand. Draws are keyed as well as seeded — the key is what varies between
 * one call and the next within a run — so nothing has to thread a mutable
 * generator through the pipeline.
 */

export interface LatencyRange {
  readonly min: number;
  readonly max: number;
}

/** FNV-1a over the key, mixed with the seed, as the generator's state. */
const hashKey = (seed: number, key: string): number => {
  let hash = 0x811c9dc5 ^ Math.trunc(seed);

  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
};

/** A draw in `[0, 1)`, determined entirely by the seed and the key. */
export const seededDraw = (seed: number, key: string): number => {
  // mulberry32, one step: enough spread for latency and failure injection.
  let state = (hashKey(seed, key) + 0x6d2b79f5) >>> 0;
  state = Math.imul(state ^ (state >>> 15), state | 1);
  state ^= state + Math.imul(state ^ (state >>> 7), state | 61);

  return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
};

/** A latency inside `range`, determined entirely by the seed and the key. */
export const seededLatencyMs = (seed: number, key: string, range: LatencyRange): number => {
  if (range.max <= range.min) {
    return range.min;
  }

  return Math.round(range.min + seededDraw(seed, key) * (range.max - range.min));
};
