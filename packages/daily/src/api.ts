import { dayKey, type DayKey } from "./day";
import { playerId } from "./id";
import { visitSource } from "./source";

/**
 * Calls to the shared api Worker. Every function here is safe to call
 * without awaiting and never throws: if the API is unset, down or slow,
 * the game carries on and the call quietly resolves to false/null.
 */

interface ApiSettings {
  apiUrl: string;
  game: string;
}

let settings: ApiSettings | null = null;

export function configureApi(options: ApiSettings): void {
  settings = { apiUrl: options.apiUrl.replace(/\/+$/, ""), game: options.game };
}

function active(): ApiSettings | null {
  return settings && settings.apiUrl ? settings : null;
}

/**
 * POST with a text/plain body. That keeps it a "simple" CORS request,
 * so the browser sends one request instead of a preflight plus the request.
 */
async function post(path: string, body: Record<string, unknown>, game?: string): Promise<Response | null> {
  const s = active();
  if (!s) return null;
  try {
    return await fetch(`${s.apiUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ game: game ?? s.game, player: playerId(), ...body }),
      keepalive: true,
    });
  } catch {
    return null;
  }
}

/**
 * Record that this player opened, started or finished the game today. Feeds the day-7 retention check.
 * "play" also says where the visit came from (see source.ts).
 * `game` overrides the configured one: a release with two modes runs two games.
 */
export function ping(event: "play" | "start" | "finish" | (string & {}) = "play", day: DayKey = dayKey(), game?: string): Promise<void> {
  try {
    const source = event === "play" ? { ref: visitSource() } : {};
    return post("/play", { day, event, ...source }, game).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}

export interface SubmitOptions {
  day?: DayKey;
  /** Overrides the configured game. setup() always passes its own. */
  game?: string;
  /** Optional display name for the leaderboard, 24 characters max. */
  name?: string;
  /** Small extra payload (e.g. a guess position for a heatmap), 2 KB max as JSON. */
  data?: unknown;
}

/** Send a score. Resolves true when the API stored it. */
export async function submit(score: number, options: SubmitOptions = {}): Promise<boolean> {
  try {
    const res = await post(
      "/submit",
      { day: options.day ?? dayKey(), score, name: options.name, data: options.data },
      options.game,
    );
    return res?.ok ?? false;
  } catch {
    return false;
  }
}

export interface BoardEntry {
  player: string;
  name: string | null;
  score: number;
  /** True for the current player's own row. */
  you: boolean;
}

export interface Board {
  day: DayKey;
  top: BoardEntry[];
  /** Players with a score that day. */
  total: number;
  /** This player's rank (1 = best), or null if they have no score. */
  rank: number | null;
  /** With `dist: true`: how many players have each best score, lowest score first. Missing from an older API. */
  dist?: { score: number; players: number }[];
}

export interface BoardOptions {
  day?: DayKey;
  /** Overrides the configured game. setup() always passes its own. */
  game?: string;
  /** Also fetch the score distribution, e.g. for a "better than X% of players" chart. */
  dist?: boolean;
  /** "desc": higher is better (default). "asc": lower is better, e.g. strokes or km off. */
  order?: "asc" | "desc";
  limit?: number;
}

/** Today's leaderboard, or null when offline. */
export async function board(options: BoardOptions = {}): Promise<Board | null> {
  const s = active();
  if (!s) return null;
  try {
    const me = playerId();
    const params = new URLSearchParams({
      game: options.game ?? s.game,
      day: options.day ?? dayKey(),
      order: options.order ?? "desc",
      limit: String(options.limit ?? 10),
      player: me,
    });
    if (options.dist) params.set("dist", "1");
    const res = await fetch(`${s.apiUrl}/board?${params}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as Omit<Board, "top"> & { top: Omit<BoardEntry, "you">[] };
    return { ...data, top: data.top.map((row) => ({ ...row, you: row.player === me })) };
  } catch {
    return null;
  }
}
