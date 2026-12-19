/**
 * Today's chain of questions. Question i asks: is the anchor closer to option A or option B?
 * The right answer becomes the next anchor, so a run traces a trip around the world.
 * Everything comes from the Rng passed in, so the daily chain is the same for every player.
 */
import type { Rng } from "@ship/daily";
import { CITIES, type City } from "./cities";
import { distanceKm, spread } from "./geo";

/** A run that gets this far is perfect and ends there. */
export const MAX_QUESTIONS = 100;

export interface Question {
  /** Index into CITIES. */
  anchor: number;
  options: [number, number];
  /** Which option is closer to the anchor. */
  answer: 0 | 1;
  /** Distance from the anchor to each option. */
  km: [number, number];
}

interface Rules {
  /** Options come from tiers up to this one. */
  tier: 1 | 2 | 3;
  /** Allowed range for far / near. Low ratios are hard. */
  lo: number;
  hi: number;
  /** All three cities fit on one side of the globe (for the reveal). */
  visible: boolean;
  /** Skip options shown in the last couple of questions. */
  fresh: boolean;
}

/** Normal is for everyone; hard is for geography nerds; tourist uses landmarks instead of cities. */
export type Mode = "normal" | "hard" | "tourist";

/**
 * Difficulty curve. Normal: famous cities and obvious answers first, then lesser-known cities
 * and near ties. Hard: every city from the first question, and close calls almost at once.
 * Tourist follows the normal curve, over the landmarks list.
 */
export function rulesFor(i: number, mode: Mode = "normal"): Rules {
  const base = { visible: true, fresh: true };
  if (mode === "hard") {
    if (i < 3) return { ...base, tier: 3, lo: 1.35, hi: 2 };
    if (i < 8) return { ...base, tier: 3, lo: 1.18, hi: 1.45 };
    if (i < 15) return { ...base, tier: 3, lo: 1.1, hi: 1.25 };
    return { ...base, tier: 3, lo: LIMITS.minRatio, hi: 1.15 };
  }
  if (i < 3) return { ...base, tier: 1, lo: 2, hi: 10 };
  if (i < 6) return { ...base, tier: 1, lo: 1.5, hi: 3 };
  if (i < 10) return { ...base, tier: 2, lo: 1.3, hi: 2 };
  if (i < 15) return { ...base, tier: 2, lo: 1.2, hi: 1.6 };
  if (i < 25) return { ...base, tier: 3, lo: 1.12, hi: 1.4 };
  return { ...base, tier: 3, lo: 1.06, hi: 1.25 };
}

/** Hard limits that hold for every question, whatever the fallback. */
export const LIMITS = {
  /** far / near never below this: no coin flips. */
  minRatio: 1.05,
  /** far - near never below this, so rounded coordinates can never flip an answer. */
  minGapKm: 150,
  /** The near option is at least this far away. */
  minNearKm: 200,
  /** Every city within this angle of the view centre (radians), so the reveal shows all three. */
  maxViewRadius: (78 * Math.PI) / 180,
} as const;

const TRIES = 400;

export function generateChain(rng: Rng, mode: Mode = "normal", count = MAX_QUESTIONS, cities: readonly City[] = CITIES): Question[] {
  const byTier = (tier: number) => cities.map((c, i) => (c.tier <= tier ? i : -1)).filter((i) => i >= 0);
  const pools = { 1: byTier(1), 2: byTier(2), 3: byTier(3) };

  let anchor = rng.pick(pools[mode === "hard" ? 3 : 1]);
  const visited = new Set<number>([anchor]);
  const recent: number[] = [];
  const chain: Question[] = [];

  for (let i = 0; i < count; i++) {
    const rules = rulesFor(i, mode);
    const ladder: Rules[] = [
      rules,
      { ...rules, tier: 3, lo: Math.max(LIMITS.minRatio, rules.lo * 0.9), hi: rules.hi * 1.6 },
      { tier: 3, lo: LIMITS.minRatio, hi: Infinity, visible: true, fresh: false },
      { tier: 3, lo: LIMITS.minRatio, hi: Infinity, visible: false, fresh: false },
    ];

    let question: Question | null = null;
    for (const step of ladder) {
      question = tryRandom(rng, cities, pools[step.tier], anchor, step, visited, recent);
      if (question) break;
    }
    question ??= scan(cities, anchor, visited);
    if (!question) break; // only with a tiny custom city list

    chain.push(question);
    const next = question.options[question.answer];
    visited.add(next);
    recent.push(...question.options);
    recent.splice(0, Math.max(0, recent.length - 4));
    anchor = next;
  }
  return chain;
}

function tryRandom(
  rng: Rng,
  cities: readonly City[],
  pool: readonly number[],
  anchor: number,
  rules: Rules,
  visited: ReadonlySet<number>,
  recent: readonly number[],
): Question | null {
  const from = cities[anchor]!;
  for (let t = 0; t < TRIES; t++) {
    const a = rng.pick(pool);
    const b = rng.pick(pool);
    if (a === b || visited.has(a) || visited.has(b)) continue;
    if (rules.fresh && (recent.includes(a) || recent.includes(b))) continue;
    const q = build(cities, anchor, a, b, rng.chance(0.5));
    if (!q || !fair(q)) continue;
    const ratio = ratioOf(q);
    if (ratio < rules.lo || ratio > rules.hi) continue;
    if (rules.visible && spread([from, cities[a]!, cities[b]!]).radius > LIMITS.maxViewRadius) continue;
    return q;
  }
  return null;
}

/** Last resort: the fair pair with the lowest ratio, in a fixed order. */
function scan(cities: readonly City[], anchor: number, visited: ReadonlySet<number>): Question | null {
  let best: Question | null = null;
  for (let a = 0; a < cities.length; a++) {
    for (let b = a + 1; b < cities.length; b++) {
      if (visited.has(a) || visited.has(b)) continue;
      const q = build(cities, anchor, a, b, false);
      if (q && fair(q) && (!best || ratioOf(q) < ratioOf(best))) best = q;
    }
  }
  return best;
}

function build(cities: readonly City[], anchor: number, a: number, b: number, swap: boolean): Question | null {
  if (a === anchor || b === anchor) return null;
  const from = cities[anchor]!;
  const options: [number, number] = swap ? [b, a] : [a, b];
  const km: [number, number] = [distanceKm(from, cities[options[0]]!), distanceKm(from, cities[options[1]]!)];
  return { anchor, options, km, answer: km[0] < km[1] ? 0 : 1 };
}

function ratioOf(q: Question): number {
  return Math.max(...q.km) / Math.min(...q.km);
}

/** The rules every question must meet. Exported for tests. */
export function fair(q: Question): boolean {
  const near = Math.min(...q.km);
  const far = Math.max(...q.km);
  return near >= LIMITS.minNearKm && far - near >= LIMITS.minGapKm && far / near >= LIMITS.minRatio;
}
