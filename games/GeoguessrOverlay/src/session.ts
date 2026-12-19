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
  };

  // Placement games just ended: the first rating becomes the starting point.
  if (next.startRating === null && team.rating !== null) next.startRating = team.rating;
  if (next.ratingAtLastGame === null) next.ratingAtLastGame = team.rating;
  for (const { key } of MODES) {
    if (next.startModes[key] === null) next.startModes[key] = team.gameModeRatings[key];
  }

  const newGames = prev.gamesPlayed !== null && team.gamesPlayed !== null ? team.gamesPlayed - prev.gamesPlayed : 0;
  if (newGames > 0) {
    const known = Math.min(newGames, team.latestGames.length);
    const delta =
      newGames === 1 && team.rating !== null && next.ratingAtLastGame !== null
        ? team.rating - next.ratingAtLastGame
        : null;
    // latestGames is newest first; the session list is oldest first.
    for (let i = known - 1; i >= 0; i--) {
      const win = team.latestGames[i]!;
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
