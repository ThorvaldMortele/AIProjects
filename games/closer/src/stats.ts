/** Today's score distribution: percentile, median and a smoothed curve. No DOM, so tests can use it. */

export interface Bucket {
  score: number;
  players: number;
}

export function playersIn(dist: readonly Bucket[]): number {
  return dist.reduce((n, b) => n + b.players, 0);
}

/**
 * How many percent of the other players today have a lower best score than `mine`.
 * `includesMe` says whether the player's own score is already in `dist`.
 * Null when there is nobody else to compare with. Rounded down, so it never overstates.
 */
export function percentBetter(dist: readonly Bucket[], mine: number, includesMe: boolean): number | null {
  const others = playersIn(dist) - (includesMe ? 1 : 0);
  if (others <= 0) return null;
  const below = dist.filter((b) => b.score < mine).reduce((n, b) => n + b.players, 0);
  return below >= others ? 100 : Math.floor((100 * below) / others);
}

/** The median best score (lower middle for an even count). */
export function median(dist: readonly Bucket[]): number | null {
  return quantile(dist, 0.5);
}

/** The score at or below which a share `q` of the players sit. */
export function quantile(dist: readonly Bucket[], q: number): number | null {
  const total = playersIn(dist);
  if (total === 0) return null;
  const sorted = [...dist].sort((a, b) => a.score - b.score);
  const target = Math.max(1, Math.ceil(total * q));
  let seen = 0;
  for (const b of sorted) {
    seen += b.players;
    if (seen >= target) return b.score;
  }
  return sorted.at(-1)!.score;
}

/**
 * A smoothed density of the scores (Gaussian kernel, reflected at `from` so no
 * weight leaks below the lowest possible score). Heights are relative, not counts.
 */
export function density(dist: readonly Bucket[], from: number, to: number, steps = 120): { x: number; y: number }[] {
  const total = playersIn(dist);
  if (total === 0 || to <= from) return [];
  const mean = dist.reduce((s, b) => s + b.score * b.players, 0) / total;
  const sd = Math.sqrt(dist.reduce((s, b) => s + b.players * (b.score - mean) ** 2, 0) / total);
  const iqr = (quantile(dist, 0.75) ?? 0) - (quantile(dist, 0.25) ?? 0);
  // Silverman's robust rule (streaks are skewed, so the plain rule smooths the hump away), with a floor.
  const spread = iqr > 0 ? Math.min(sd, iqr / 1.34) : sd;
  const h = Math.max(0.75, 0.9 * spread * total ** -0.2);
  const kernel = (u: number) => Math.exp(-0.5 * u * u);
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    let y = 0;
    for (const b of dist) y += b.players * (kernel((x - b.score) / h) + kernel((x + b.score - 2 * from) / h));
    points.push({ x, y: y / (total * h) });
  }
  return points;
}
