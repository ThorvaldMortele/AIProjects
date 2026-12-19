/** Route rules that need no game state, unchanged from the original. */
import { CONT_KEYS, ROUTES, type Country, type RouteKey } from "./data";

export const has = (x: Country, c: string): boolean => (x.c as string[]).includes(c);
export const adj = (a: Country, b: Country): boolean => a.nb.includes(b.iso) || b.nb.includes(a.iso);

/** Longest border chain through the given countries. */
export function longest(cs: Country[]): number {
  let best = 0;
  const n = cs.length;
  const used: boolean[] = [];
  const dfs = (l: number, d: number): void => {
    if (d > best) best = d;
    for (let j = 0; j < n; j++)
      if (!used[j] && adj(cs[l]!, cs[j]!)) {
        used[j] = true;
        dfs(j, d + 1);
        used[j] = false;
      }
  };
  for (let i = 0; i < n; i++) {
    used[i] = true;
    dfs(i, 1);
    used[i] = false;
  }
  return best;
}

export const oneCont = (cs: Country[]): boolean => CONT_KEYS.some((k) => cs.every((x) => has(x, k)));

export function threeConts(cs: Country[]): boolean {
  const [a, b, c] = cs;
  if (!a || !b || !c) return false;
  for (const x of a.c) for (const y of b.c) for (const z of c.c) if (x !== y && y !== z && x !== z) return true;
  return false;
}

export function matches(k: RouteKey, cs: Country[]): boolean {
  if (cs.length !== ROUTES[k][1]) return false;
  switch (k) {
    case "lone":
      return true;
    case "nb":
      return adj(cs[0]!, cs[1]!);
    case "isl2":
      return cs.every((x) => x.isl);
    case "land2":
      return cs.every((x) => x.ll);
    case "ch3":
      return longest(cs) === 3;
    case "mix3":
      return threeConts(cs);
    default:
      return oneCont(cs);
  }
}

/** Every non-empty subset of up to 4 items. */
export function subsets<T>(a: T[]): T[][] {
  const out: T[][] = [];
  const n = a.length;
  for (let m = 1; m < 1 << n; m++) {
    const s: T[] = [];
    for (let i = 0; i < n; i++) if ((m >> i) & 1) s.push(a[i]!);
    if (s.length <= 4) out.push(s);
  }
  return out;
}
