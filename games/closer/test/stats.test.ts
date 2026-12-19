import { describe, expect, it } from "vitest";
import { density, median, percentBetter, playersIn } from "../src/stats";

const dist = [
  { score: 0, players: 4 },
  { score: 3, players: 3 },
  { score: 7, players: 2 },
  { score: 12, players: 1 },
];

describe("stats", () => {
  it("counts the players", () => {
    expect(playersIn(dist)).toBe(10);
  });

  it("compares against the other players only", () => {
    // Streak 7 with the player counted in: 7 below out of 9 others.
    expect(percentBetter(dist, 7, true)).toBe(77);
    // The same score before the player's own submit landed: 7 of 10.
    expect(percentBetter(dist, 7, false)).toBe(70);
    expect(percentBetter(dist, 12, true)).toBe(100);
    expect(percentBetter(dist, 0, true)).toBe(0);
  });

  it("has nobody to compare with when alone", () => {
    expect(percentBetter([{ score: 5, players: 1 }], 5, true)).toBeNull();
    expect(percentBetter([], 5, false)).toBeNull();
  });

  it("finds the median", () => {
    expect(median(dist)).toBe(3);
    expect(median([{ score: 9, players: 1 }])).toBe(9);
    expect(median([])).toBeNull();
  });

  it("draws a curve that peaks where most players are and stays above zero", () => {
    const curve = density(dist, 0, 13);
    expect(curve).toHaveLength(121);
    const peak = curve.reduce((a, b) => (b.y > a.y ? b : a));
    expect(peak.x).toBeLessThan(3);
    expect(curve.every((p) => p.y >= 0)).toBe(true);
  });
});
