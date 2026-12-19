import { describe, expect, it } from "vitest";
import { ALL, cc, CONTRACT, ROUTES } from "../src/data";
import { adj, longest, matches, subsets, threeConts } from "../src/rules";

describe("country table", () => {
  it("has all 197 countries with symmetric land borders", () => {
    expect(ALL).toHaveLength(197);
    for (const iso of ALL) for (const n of cc(iso).nb) expect(cc(n).nb, `${n} should border ${iso}`).toContain(iso);
  });
  it("ranks every stat 1 to 197 without gaps", () => {
    for (const s of ["pop", "area", "gdp", "age"] as const) {
      const ranks = ALL.map((i) => cc(i).rk[s]).sort((a, b) => a - b);
      expect(ranks).toEqual(Array.from({ length: 197 }, (_, i) => i + 1));
    }
  });
  it("only uses known routes in contracts", () => {
    for (const ante of CONTRACT) for (const round of ante) for (const k of round) expect(ROUTES[k]).toBeDefined();
  });
});

describe("routes", () => {
  const c = (...isos: string[]) => isos.map(cc);
  it("matches the tutorial's examples", () => {
    expect(matches("lone", c("RU"))).toBe(true);
    expect(matches("b2", c("CN", "IN"))).toBe(true);
    // Russia and Kazakhstan: a wombo combo of Neighbours and Bloc of 2.
    expect(matches("nb", c("RU", "KZ"))).toBe(true);
    expect(matches("b2", c("RU", "KZ"))).toBe(true);
    expect(matches("b3", c("JP", "IS", "SG"))).toBe(false);
  });
  it("checks islands, landlocked pairs and world tours", () => {
    expect(matches("isl2", c("JP", "IS"))).toBe(true);
    expect(matches("isl2", c("JP", "FR"))).toBe(false);
    expect(matches("land2", c("AT", "CH"))).toBe(true);
    expect(matches("mix3", c("FR", "JP", "BR"))).toBe(true);
    expect(threeConts(c("FR", "DE", "BR"))).toBe(false);
  });
  it("finds border chains", () => {
    expect(adj(cc("FR"), cc("DE"))).toBe(true);
    expect(longest(c("FR", "DE", "PL"))).toBe(3);
    expect(matches("ch3", c("PL", "FR", "DE"))).toBe(true);
    expect(matches("ch3", c("FR", "DE", "JP"))).toBe(false);
  });
  it("needs the exact card count", () => {
    expect(matches("lone", c("RU", "KZ"))).toBe(false);
    expect(subsets([1, 2, 3, 4, 5]).every((s) => s.length >= 1 && s.length <= 4)).toBe(true);
    expect(subsets([1, 2, 3, 4, 5])).toHaveLength(30);
  });
});
