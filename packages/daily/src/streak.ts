import { addDays, dayKey, type DayKey } from "./day";
import { readJson, writeJson } from "./storage";

export interface StreakState {
  /** Days in a row played, up to today or yesterday. 0 once the streak is broken. */
  current: number;
  best: number;
  /** Total days ever played. */
  played: number;
  lastDay: DayKey | null;
}

const EMPTY: StreakState = { current: 0, best: 0, played: 0, lastDay: null };

const streakKey = (game: string) => `ship:${game}:streak`;
const resultKey = (game: string, day: DayKey) => `ship:${game}:result:${day}`;

/** Streak as it stands today. A streak whose last day is before yesterday shows as 0. */
export function getStreak(game: string, today: DayKey = dayKey()): StreakState {
  const saved = readJson<StreakState>(streakKey(game), EMPTY);
  const alive = saved.lastDay === today || saved.lastDay === addDays(today, -1);
  return { ...saved, current: alive ? saved.current : 0 };
}

/** Count today as played. Calling it twice on the same day changes nothing. */
export function recordPlay(game: string, today: DayKey = dayKey()): StreakState {
  const saved = readJson<StreakState>(streakKey(game), EMPTY);
  if (saved.lastDay === today) return saved;
  const current = saved.lastDay === addDays(today, -1) ? saved.current + 1 : 1;
  const next: StreakState = {
    current,
    best: Math.max(saved.best, current),
    played: saved.played + 1,
    lastDay: today,
  };
  writeJson(streakKey(game), next);
  return next;
}

export function hasPlayedToday(game: string, today: DayKey = dayKey()): boolean {
  return readJson<StreakState>(streakKey(game), EMPTY).lastDay === today;
}

/** Keep today's result so a reload shows the finished screen instead of a fresh puzzle. */
export function saveResult<T>(game: string, day: DayKey, result: T): void {
  writeJson(resultKey(game, day), result);
}

export function loadResult<T>(game: string, day: DayKey): T | null {
  return readJson<T | null>(resultKey(game, day), null);
}
