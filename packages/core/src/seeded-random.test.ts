import { describe, expect, it } from "vitest";

import { seededDraw, seededLatencyMs } from "./seeded-random.js";

// The mock provider's latency and failures have to be reproducible: the same
// seed and the same run must replay identically, and a walkthrough has to be
// able to summon a slow run on demand.
describe("seeded draws", () => {
  it("replays identically for the same seed and key", () => {
    expect(seededDraw(7, "disc-fixture-1:1")).toBe(seededDraw(7, "disc-fixture-1:1"));
  });

  it("differs across seeds and across keys", () => {
    expect(seededDraw(7, "disc-fixture-1:1")).not.toBe(seededDraw(8, "disc-fixture-1:1"));
    expect(seededDraw(7, "disc-fixture-1:1")).not.toBe(seededDraw(7, "disc-fixture-1:2"));
  });

  it("draws inside the unit interval", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const draw = seededDraw(seed, "key");
      expect(draw).toBeGreaterThanOrEqual(0);
      expect(draw).toBeLessThan(1);
    }
  });
});

describe("seeded latency", () => {
  it("falls inside the configured range", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const latency = seededLatencyMs(seed, "key", { min: 300, max: 900 });
      expect(latency).toBeGreaterThanOrEqual(300);
      expect(latency).toBeLessThanOrEqual(900);
    }
  });

  it("is zero when the range is zero, so tests need not wait", () => {
    expect(seededLatencyMs(3, "key", { min: 0, max: 0 })).toBe(0);
  });

  it("replays identically for the same seed and key", () => {
    const range = { min: 300, max: 900 };
    expect(seededLatencyMs(11, "key", range)).toBe(seededLatencyMs(11, "key", range));
  });
});
