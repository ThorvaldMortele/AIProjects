/**
 * A stream session: the team's rating when it started, plus every game seen since.
 * Pure functions, so they can be tested without a browser.
 */
import { MODES, type ModeRatings, type TeamSnapshot } from "./team";

export interface SessionGame {
  win: boolean;
  /** Rating change for this game; null when several games landed between two polls. */
  delta: number | null;
}

export interface Session {
  version: 1;
  teamId: string;
  startedAt: number;
  /** Session start or the last game seen. A long gap after this starts a new session. */
  lastActivityAt: number;
  startRating: number | null;
  startModes: ModeRatings;
  rating: number | null;
  modes: ModeRatings;
  /** Rating right after the last game seen, for per-game deltas. */
  ratingAtLastGame: number | null;
  gamesPlayed: number | null;
  wins: number;
  losses: number;
  /** Most recent last, capped at MAX_GAMES. */
  games: SessionGame[];
  /** latestGames from the last poll (newest first), to count solo games. Missing in older saves. */
  latestGames?: boolean[];
}

export const MAX_GAMES = 20;

export function startSession(team: TeamSnapshot, now: number): Session {
  return {
    version: 1,
    teamId: team.teamId,
    startedAt: now,
    lastActivityAt: now,
    startRating: team.rating,
    startModes: { ...team.gameModeRatings },
    rating: team.rating,
    modes: { ...team.gameModeRatings },
    ratingAtLastGame: team.rating,
    gamesPlayed: team.gamesPlayed,
    wins: 0,
    losses: 0,
    games: [],
    latestGames: [...team.latestGames],
  };
}

/**
 * Fold a fresh snapshot into the session. Starts a new session when there is none,
 * the team changed, or nothing happened for `gapMs`.
 */
export function updateSession(prev: Session | null, team: TeamSnapshot, now: number, gapMs: number): Session {
  if (!prev || prev.version !== 1 || prev.teamId !== team.teamId || now - prev.lastActivityAt > gapMs) {
    return startSession(team, now);
  }

  const next: Session = {
    ...prev,
    rating: team.rating,
    modes: { ...team.gameModeRatings },
    gamesPlayed: team.gamesPlayed ?? prev.gamesPlayed,
    startModes: { ...prev.startModes },
    games: [...prev.games],
    latestGames: [...team.latestGames],
  };

  // Placement games just ended: the first rating becomes the starting point.
  if (next.startRating === null && team.rating !== null) next.startRating = team.rating;
  if (next.ratingAtLastGame === null) next.ratingAtLastGame = team.rating;
  for (const { key } of MODES) {
    if (next.startModes[key] === null) next.startModes[key] = team.gameModeRatings[key];
  }

  const counted = prev.gamesPlayed !== null && team.gamesPlayed !== null;
  const newGames = counted ? team.gamesPlayed! - prev.gamesPlayed! : uncountedNewGames(prev, team);
  if (newGames > 0) {
    const delta =
      newGames === 1 && team.rating !== null && next.ratingAtLastGame !== null
        ? team.rating - next.ratingAtLastGame
        : null;
    // latestGames is newest first; the session list is oldest first. Without a game count
    // (solo), one game's result comes from the rating, which can update a poll before the list.
    const results = !counted && newGames === 1 && delta ? [delta > 0] : team.latestGames.slice(0, newGames);
    for (let i = results.length - 1; i >= 0; i--) {
      const win = results[i]!;
      next.games.push({ win, delta });
      if (win) next.wins++;
      else next.losses++;
    }
    next.games = next.games.slice(-MAX_GAMES);
    next.ratingAtLastGame = team.rating;
    next.lastActivityAt = now;
  }
  return next;
}

/**
 * New games when GeoGuessr gives no game count (solo duels). A rating change means a game ended,
 * and how far the last-10 list moved says how many. The list never counts a game on its own:
 * it can update a poll after the rating, and that would count the game twice.
 * Only during placement games, with no rating yet, does the list decide.
 */
function uncountedNewGames(prev: Session, team: TeamSnapshot): number {
  const shift = listShift(prev.latestGames ?? [], team.latestGames);
  if (team.rating === null) return prev.rating === null ? shift : 0; // rating gone (new season): no game
  return team.rating !== prev.rating ? Math.max(1, shift) : 0;
}

/**
 * How many results were put in front of `prev` to make `next` (both newest first, up to 10 long).
 * 0 when nothing changed.
 */
export function listShift(prev: readonly boolean[], next: readonly boolean[]): number {
  if (prev.length === next.length && prev.every((win, i) => win === next[i])) return 0;
  for (let k = 1; k <= next.length; k++) {
    if (next.slice(k).every((win, i) => i >= prev.length || win === prev[i])) return k;
  }
  return 0;
}

/** Wins in a row at the end of the session. */
export function currentStreak(session: Session): number {
  let n = 0;
  for (let i = session.games.length - 1; i >= 0 && session.games[i]!.win; i--) n++;
  return n;
}

/** Rating change since the session started, or null while unrated. */
export function sessionDelta(session: Session): number | null {
  return session.rating !== null && session.startRating !== null ? session.rating - session.startRating : null;
}

export function modeDelta(session: Session, key: keyof ModeRatings): number | null {
  const now = session.modes[key];
  const start = session.startModes[key];
  return now !== null && start !== null ? now - start : null;
}

/** "+12", "−8" (true minus sign) or "±0". */
export function formatDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `\u2212${Math.abs(delta)}`;
  return "\u00b10";
}
