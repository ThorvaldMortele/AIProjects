/** What changed between two polls, so the overlay knows which animation to play. */
import { tierIndex } from "./icons";
import { currentStreak, type Session } from "./session";
import type { TeamSnapshot } from "./team";

export interface Frame {
  session: Session;
  team: TeamSnapshot;
}

export type OverlayEvent =
  | { kind: "win" | "loss"; delta: number | null }
  | { kind: "streak"; streak: number }
  | { kind: "rankup" | "rankdown"; tier: string | null; division: string | null }
  | { kind: "change" };

/** No events across a new session or a team switch: those start from a clean slate. */
export function detectEvents(prev: Frame | null, next: Frame, streakFrom: number): OverlayEvent[] {
  if (!prev || prev.session.teamId !== next.session.teamId || prev.session.startedAt !== next.session.startedAt) {
    return [];
  }
  const events: OverlayEvent[] = [];
  const before = prev.session.wins + prev.session.losses;
  const after = next.session.wins + next.session.losses;
  const ratingDelta =
    prev.session.rating !== null && next.session.rating !== null ? next.session.rating - prev.session.rating : null;

  const last = next.session.games.at(-1);
  if (after > before && last) {
    events.push({ kind: last.win ? "win" : "loss", delta: ratingDelta || null });
    const streak = currentStreak(next.session);
    if (streak >= streakFrom && streak > currentStreak(prev.session)) events.push({ kind: "streak", streak });
  } else if (ratingDelta) {
    events.push({ kind: "change" });
  }

  const tierBefore = tierIndex(prev.team.tier);
  const tierAfter = tierIndex(next.team.tier);
  const divisionMoved = tierAfter === tierBefore && prev.team.divisionName !== next.team.divisionName;
  if (tierAfter >= 0 && (tierAfter !== tierBefore || divisionMoved)) {
    const up = tierAfter > tierBefore || (divisionMoved && (ratingDelta ?? 0) >= 0);
    events.push({ kind: up ? "rankup" : "rankdown", tier: next.team.tier, division: next.team.divisionName });
  }
  return events;
}
