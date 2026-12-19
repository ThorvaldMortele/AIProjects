import { createRng, dailyRng } from "@ship/daily";
import { describe, expect, it } from "vitest";
import { CITIES } from "../src/cities";
import { LANDMARKS } from "../src/landmarks";
import { fair, generateChain, LIMITS, MAX_QUESTIONS, rulesFor } from "../src/chain";
import { distanceKm, formatDistance, spread } from "../src/geo";

const DAYS = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10));

describe("cities", () => {
  it("has unique names and sane coordinates", () => {
    const names = new Set(CITIES.map((c) => `${c.name}|${c.country}`));
    expect(names.size).toBe(CITIES.length);
    for (const c of CITIES) {
      expect(Math.abs(c.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.lon)).toBeLessThanOrEqual(180);
    }
  });
});

describe("landmarks", () => {
  it("has unique names, sane coordinates and at most one per place", () => {
    expect(new Set(LANDMARKS.map((l) => l.name)).size).toBe(LANDMARKS.length);
    for (const l of LANDMARKS) {
      expect(Math.abs(l.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(l.lon)).toBeLessThanOrEqual(180);
    }
    for (let a = 0; a < LANDMARKS.length; a++) {
      for (let b = a + 1; b < LANDMARKS.length; b++) {
        expect(distanceKm(LANDMARKS[a]!, LANDMARKS[b]!), `${LANDMARKS[a]!.name} and ${LANDMARKS[b]!.name}`).toBeGreaterThan(100);
      }
    }
  });

  it("has enough famous ones to start with", () => {
    expect(LANDMARKS.filter((l) => l.tier === 1).length).toBeGreaterThanOrEqual(30);
  });
});

describe("geo", () => {
  it("measures known distances", () => {
    const london = { lat: 51.51, lon: -0.13 };
    const paris = { lat: 48.86, lon: 2.35 };
    const newYork = { lat: 40.71, lon: -74.01 };
    expect(distanceKm(london, paris)).toBeGreaterThan(330);
    expect(distanceKm(london, paris)).toBeLessThan(350);
    expect(distanceKm(london, newYork)).toBeGreaterThan(5540);
    expect(distanceKm(london, newYork)).toBeLessThan(5600);
  });

  it("rounds to 10 in either unit", () => {
    expect(formatDistance(4747, "km", "en-US")).toBe("4,750 km");
    expect(formatDistance(1609.344, "mi", "en-US")).toBe("1,000 mi");
    expect(formatDistance(2, "km", "en-US")).toBe("10 km");
  });

  it("finds the middle of points", () => {
    const { center, radius } = spread([
      { lat: 0, lon: -10 },
      { lat: 0, lon: 10 },
    ]);
    expect(center.lat).toBeCloseTo(0);
    expect(center.lon).toBeCloseTo(0);
    expect(radius).toBeCloseTo((10 * Math.PI) / 180);
  });
});

describe("chain", () => {
  it("is the same for everyone on the same day", () => {
    expect(generateChain(dailyRng("closer", "2026-12-19"))).toEqual(generateChain(dailyRng("closer", "2026-12-19")));
    expect(generateChain(dailyRng("closer", "2026-12-19"))).not.toEqual(generateChain(dailyRng("closer", "2026-12-20")));
  });

  it.each([
    ["normal", CITIES],
    ["hard", CITIES],
    ["tourist", LANDMARKS],
  ] as const)("links answers into a trip and keeps every %s question fair", (mode, places) => {
    for (const day of DAYS) {
      const chain = generateChain(dailyRng(`closer-${mode}`, day), mode, MAX_QUESTIONS, places);
      expect(chain).toHaveLength(MAX_QUESTIONS);
      const anchors = new Set<number>();
      chain.forEach((q, i) => {
        expect(fair(q)).toBe(true);
        expect(q.km[q.answer]).toBeLessThan(q.km[1 - q.answer]!);
        expect(new Set([q.anchor, ...q.options]).size).toBe(3);
        expect(anchors.has(q.anchor)).toBe(false);
        anchors.add(q.anchor);
        const next = chain[i + 1];
        if (next) expect(next.anchor).toBe(q.options[q.answer]);
      });
    }
  });

  it("starts easy with famous cities and gets harder", () => {
    let early = 0;
    let earlyTotal = 0;
    let late = 0;
    let lateTotal = 0;
    let visible = 0;
    for (const day of DAYS) {
      const chain = generateChain(dailyRng("closer", day));
      chain.forEach((q, i) => {
        const ratio = Math.max(...q.km) / Math.min(...q.km);
        const cities = [q.anchor, ...q.options].map((c) => CITIES[c]!);
        if (spread(cities).radius <= LIMITS.maxViewRadius) visible++;
        if (i < 3) {
          earlyTotal++;
          if (ratio >= rulesFor(i).lo && q.options.every((o) => CITIES[o]!.tier === 1)) early++;
        }
        if (i >= 25) {
          lateTotal++;
          if (ratio <= rulesFor(i).hi) late++;
        }
      });
    }
    // The fallbacks may bend the curve now and then, but nearly always it holds.
    expect(early / earlyTotal).toBeGreaterThan(0.95);
    expect(late / lateTotal).toBeGreaterThan(0.8);
    expect(visible / (DAYS.length * MAX_QUESTIONS)).toBeGreaterThan(0.98);
  });

  it("makes hard mode harder from the first question", () => {
    let earlyRatio = 0;
    let earlyCount = 0;
    let lateTight = 0;
    let lateCount = 0;
    let obscure = 0;
    let options = 0;
    for (const day of DAYS) {
      const normal = generateChain(dailyRng("closer", day), "normal");
      const hard = generateChain(dailyRng("closer-hard", day), "hard");
      expect(hard).not.toEqual(normal);
      hard.forEach((q, i) => {
        const ratio = Math.max(...q.km) / Math.min(...q.km);
        if (i < 3) {
          earlyCount++;
          earlyRatio += ratio;
        }
        if (i >= 15) {
          lateCount++;
          if (ratio <= rulesFor(i, "hard").hi) lateTight++;
        }
        if (i < 10) {
          options += 2;
          obscure += q.options.filter((o) => CITIES[o]!.tier > 1).length;
        }
      });
    }
    expect(earlyRatio / earlyCount).toBeLessThan(1.9); // normal starts at 2 or more
    expect(lateTight / lateCount).toBeGreaterThan(0.8);
    expect(obscure / options).toBeGreaterThan(0.5); // mostly tier 2 and 3 cities early on
  });

  it("practice chains from any seed work too", () => {
    for (let seed = 0; seed < 30; seed++) {
      expect(generateChain(createRng(`practice:${seed}`))).toHaveLength(MAX_QUESTIONS);
    }
  });
});

describe("tourist chain", () => {
  it("starts with world-famous landmarks", () => {
    let famous = 0;
    let options = 0;
    for (const day of DAYS) {
      generateChain(dailyRng("closer-tourist", day), "tourist", MAX_QUESTIONS, LANDMARKS)
        .slice(0, 6)
        .forEach((q) => {
          options += 2;
          famous += q.options.filter((o) => LANDMARKS[o]!.tier === 1).length;
        });
    }
    expect(famous / options).toBeGreaterThan(0.95);
  });
});
