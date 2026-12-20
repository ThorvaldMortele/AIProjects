/**
 * Ranked duels data, read through the api Worker's GET /geoguessr/team and /geoguessr/solo routes.
 * GeoGuessr sends no CORS headers, so the browser can't ask it directly.
 * Solo comes in the team shape: the player is the only member and teamId is their user id.
 */
import { config } from "@ship/daily";

export type Mode = "standardDuels" | "noMoveDuels" | "nmpzDuels";

export const MODES: readonly { key: Mode; label: string }[] = [
  { key: "standardDuels", label: "Moving" },
  { key: "noMoveDuels", label: "No Move" },
  { key: "nmpzDuels", label: "NMPZ" },
];

export type ModeRatings = Record<Mode, number | null>;

export interface Member {
  userId: string | null;
  nick: string | null;
  countryCode: string | null;
  /** Profile picture path on GeoGuessr's image server, e.g. "pin/<hash>.png". Missing from older API versions. */
  avatar?: string | null;
}

/** The player's GeoGuessr profile picture, served by GeoGuessr. */
export function avatarUrl(path: string): string {
  return `https://www.geoguessr.com/images/resize:fit:128:0/gravity:ce/plain/${path}`;
}

export interface TeamSnapshot {
  teamId: string;
  teamName: string | null;
  /** Null while the team is still in placement games. */
  rating: number | null;
  divisionName: string | null;
  tier: string | null;
  gameModeRatings: ModeRatings;
  /** Up to 10 results, newest first (true = win). */
  latestGames: boolean[];
  /** Null in solo: GeoGuessr doesn't give a solo game count. */
  gamesPlayed: number | null;
  members: Member[];
}

export type FetchResult =
  | { ok: true; team: TeamSnapshot }
  | { ok: false; reason: "offline" | "no-team" | "no-player" | "error"; message: string };

/** Accepts a profile link (https://www.geoguessr.com/user/<id>, any language prefix) or a bare id. */
export function parseUserId(input: string): string | null {
  const match = /(?:^|[^0-9a-f])([0-9a-f]{24})(?![0-9a-f])/i.exec(input.trim());
  return match ? match[1]!.toLowerCase() : null;
}

/**
 * Your team with `b` (or your best team without it), or with `solo` your own solo duels.
 * Never throws: every failure comes back as { ok: false }.
 */
export async function fetchRanked(
  solo: boolean,
  a: string,
  b: string | null,
  apiUrl: string = config.apiUrl,
): Promise<FetchResult> {
  const base = apiUrl.replace(/\/+$/, "");
  if (!base) return { ok: false, reason: "offline", message: "No API set in ship.config.json" };
  const params = new URLSearchParams({ a });
  if (b && !solo) params.set("b", b);
  try {
    const res = await fetch(`${base}/geoguessr/${solo ? "solo" : "team"}?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => null)) as (TeamSnapshot & { error?: string }) | null;
    if (res.status === 404) {
      if (body?.error === "no ranked team") return { ok: false, reason: "no-team", message: "No ranked team found for these players" };
      if (body?.error === "no player") return { ok: false, reason: "no-player", message: "No GeoGuessr player with that ID" };
      return { ok: false, reason: "error", message: "The API is missing this GeoGuessr route: deploy api/" };
    }
    if (!res.ok || !body || typeof body.teamId !== "string") {
      return { ok: false, reason: "error", message: body?.error ?? `API answered ${res.status}` };
    }
    return { ok: true, team: body };
  } catch {
    return { ok: false, reason: "error", message: "Couldn't reach the API" };
  }
}

export function teamLabel(team: Pick<TeamSnapshot, "teamName" | "members">): string {
  const nicks = team.members.map((m) => m.nick).filter(Boolean);
  return team.teamName || nicks.join(" & ") || (team.members.length === 1 ? "You" : "Your team");
}
