/**
 * Days are UTC calendar dates written "YYYY-MM-DD", so everyone worldwide
 * gets the same puzzle and the reset happens at 00:00 UTC (01:00 in Belgium).
 */
export type DayKey = string;

const DAY_MS = 86_400_000;

/** Today's UTC day, or the UTC day of `date`. */
export function dayKey(date: Date = new Date()): DayKey {
  return date.toISOString().slice(0, 10);
}

/** Milliseconds at UTC midnight of `day`. Throws on a malformed day. */
export function parseDay(day: DayKey): number {
  const ms = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(ms)) {
    throw new Error(`Invalid day "${day}", expected YYYY-MM-DD`);
  }
  return ms;
}

export function addDays(day: DayKey, days: number): DayKey {
  return dayKey(new Date(parseDay(day) + days * DAY_MS));
}

export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((parseDay(to) - parseDay(from)) / DAY_MS);
}

/** Puzzle number for share text: 1 on the launch day, 2 the day after, and so on. */
export function dayNumber(launch: DayKey, day: DayKey = dayKey()): number {
  return daysBetween(launch, day) + 1;
}

/** Milliseconds until the next puzzle, for a "next one in 3h 12m" countdown. */
export function msUntilNextDay(now: Date = new Date()): number {
  return parseDay(dayKey(now)) + DAY_MS - now.getTime();
}

/** "3h 12m" or "12m 05s" for countdowns. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}
