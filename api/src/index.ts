/**
 * Shared API for every release.
 *
 *   POST /play     { game, day, player, event?, ref? }         -> 204
 *   POST /submit   { game, day, player, score, name?, data? }  -> 204
 *   GET  /board    ?game&day&order=desc|asc&limit=10&player[&dist=1] -> { day, top, total, rank[, dist] }
 *   GET  /stats    ?game[&from=YYYY-MM-DD]                      -> daily players, where they came from, day-7 retention
 *   GET  /geoguessr/team ?a=<userId>[&b=<userId>]               -> ranked team duels snapshot (private overlay only)
 *   GET  /geoguessr/solo ?a=<userId>                            -> ranked solo duels snapshot, same shape (private overlay only)
 *
 * Bodies are read as text and parsed as JSON, so clients can send
 * text/plain and skip the CORS preflight.
 */

export interface Env {
  DB: D1Database;
  /** For AI releases such as Patch Notes Writer. Set with `npx wrangler secret put ANTHROPIC_API_KEY`. */
  ANTHROPIC_API_KEY?: string;
}

const CORS: Record<string, string> = {
  // Open to any origin: every release has its own subdomain and the data is anonymous.
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-max-age": "86400",
};

const GAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLAYER = /^[A-Za-z0-9-]{8,64}$/;
const EVENT = /^[a-z][a-z0-9_-]{0,23}$/;
const REF = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const MAX_BODY = 4096;
const MAX_DATA = 2048;
/** Most sources /stats returns. */
const MAX_SOURCES = 50;
/** Most distinct scores /board?dist=1 returns. */
const MAX_DIST = 500;
const GEO_USER = /^[0-9a-f]{24}$/;
const GEO_TEAMS = "https://www.geoguessr.com/api/v4/ranked-team-duels";
const GEO_SOLO = "https://www.geoguessr.com/api/v4/ranked-system/progress";
const GEO_USERS = "https://www.geoguessr.com/api/v3/users";

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    try {
      const route = `${request.method} ${url.pathname.replace(/\/+$/, "") || "/"}`;
      switch (route) {
        case "POST /play":
          return await play(request, env);
        case "POST /submit":
          return await submitScore(request, env);
        case "GET /board":
          return await board(url, env);
        case "GET /stats":
          return await stats(url, env);
        case "GET /geoguessr/team":
          return await geoguessrTeam(url);
        case "GET /geoguessr/solo":
          return await geoguessrSolo(url);
        case "GET /":
          return json({ ok: true, service: "ship-api" });
        default:
          return json({ error: "not found" }, 404);
      }
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "internal error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

// ---------- routes ----------

async function play(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  const game = need(body.game, GAME, "game");
  const day = checkDay(need(body.day, DAY, "day"));
  const player = need(body.player, PLAYER, "player");
  const event = body.event === undefined ? "play" : need(body.event, EVENT, "event");
  // Nice to have: an odd source must never cost us the play itself.
  const ref = event === "play" && typeof body.ref === "string" && REF.test(body.ref) ? body.ref : null;

  await env.DB.prepare(
    "INSERT OR IGNORE INTO plays (game, day, player, event, created_at, ref) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
  )
    .bind(game, day, player, event, Date.now(), ref)
    .run();
  return empty();
}

async function submitScore(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  const game = need(body.game, GAME, "game");
  const day = checkDay(need(body.day, DAY, "day"));
  const player = need(body.player, PLAYER, "player");

  const score = body.score;
  if (typeof score !== "number" || !Number.isFinite(score) || Math.abs(score) > 1e12) {
    throw new HttpError(400, "score must be a finite number");
  }

  let name: string | null = null;
  if (body.name !== undefined && body.name !== null) {
    if (typeof body.name !== "string") throw new HttpError(400, "name must be text");
    name = body.name.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 24) || null;
    // Names are shown to everyone: no links.
    if (name && /https?:|:\/\/|www\./i.test(name)) name = null;
  }

  let data: string | null = null;
  if (body.data !== undefined && body.data !== null) {
    data = JSON.stringify(body.data);
    if (data.length > MAX_DATA) throw new HttpError(413, `data is over ${MAX_DATA} characters`);
  }

  await env.DB.prepare(
    "INSERT INTO submissions (game, day, player, score, name, data, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
  )
    .bind(game, day, player, score, name, data, Date.now())
    .run();
  return empty();
}

async function board(url: URL, env: Env): Promise<Response> {
  const q = url.searchParams;
  const game = need(q.get("game"), GAME, "game");
  const day = need(q.get("day") ?? todayUtc(), DAY, "day");
  const asc = q.get("order") === "asc";
  const limit = clampInt(q.get("limit"), 1, 100, 10);
  const player = q.get("player");
  const withDist = q.get("dist") === "1";

  // Whitelisted fragments only; never user input in SQL text.
  const agg = asc ? "MIN" : "MAX";
  const dir = asc ? "ASC" : "DESC";
  const better = asc ? "<" : ">";
  // The name is the one the player sent last that day (null included, so clearing it works).
  const best = `WITH best AS (
      SELECT player, ${agg}(score) AS score, MIN(created_at) AS first_at,
        (SELECT s2.name FROM submissions s2
         WHERE s2.game = ?1 AND s2.day = ?2 AND s2.player = submissions.player
         ORDER BY s2.id DESC LIMIT 1) AS name
      FROM submissions WHERE game = ?1 AND day = ?2 GROUP BY player
    )`;

  const statements = [
    env.DB.prepare(`${best} SELECT player, name, score FROM best ORDER BY score ${dir}, first_at ASC LIMIT ?3`).bind(
      game,
      day,
      limit,
    ),
    env.DB.prepare(`${best} SELECT COUNT(*) AS total FROM best`).bind(game, day),
  ];
  const withRank = player !== null && PLAYER.test(player);
  if (withRank) {
    statements.push(
      env.DB.prepare(
        // Same tie-break as the list: equal scores rank by who submitted first.
        `${best}, me AS (SELECT score, first_at FROM best WHERE player = ?3)
         SELECT (SELECT score FROM me) AS mine,
                (SELECT COUNT(*) FROM best, me
                 WHERE best.score ${better} me.score OR (best.score = me.score AND best.first_at < me.first_at)) AS ahead`,
      ).bind(game, day, player),
    );
  }
  if (withDist) {
    // How many players have each best score: the data for a "better than X% of players" chart.
    // Exact scores, capped, so it suits integer scores best.
    statements.push(
      env.DB.prepare(`${best} SELECT score, COUNT(*) AS players FROM best GROUP BY score ORDER BY score ASC LIMIT ${MAX_DIST}`).bind(
        game,
        day,
      ),
    );
  }

  const results = await env.DB.batch(statements);
  const [topRes, totalRes] = results;
  const rankRes = withRank ? results[2] : undefined;
  const distRes = withDist ? results[withRank ? 3 : 2] : undefined;
  const top = (topRes?.results ?? []) as { player: string; name: string | null; score: number }[];
  const total = Number((totalRes?.results?.[0] as { total?: number } | undefined)?.total ?? 0);
  const rankRow = rankRes?.results?.[0] as { mine: number | null; ahead: number } | undefined;
  const rank = withRank && rankRow && rankRow.mine !== null ? rankRow.ahead + 1 : null;
  const dist = distRes ? ((distRes.results ?? []) as { score: number; players: number }[]) : undefined;

  // No caching: a player who just submitted must see their own score straight away.
  return json({ day, top, total, rank, ...(dist ? { dist } : {}) }, 200, { "cache-control": "no-store" });
}

/**
 * Players per day (opened, started, finished), where new players came from, and the day-7 check
 * from the weekend plan:
 * of the players who first played in the first three days (from `from`,
 * default the first day with any play), how many came back on a later
 * day within the following week.
 *
 * A player counts under the source of their first visit ever, so coming back directly doesn't
 * hide the post that brought them. With `from`, only players whose first visit was that day or later.
 */
async function stats(url: URL, env: Env): Promise<Response> {
  const game = need(url.searchParams.get("game"), GAME, "game");
  const fromParam = url.searchParams.get("from");
  const from = fromParam === null ? null : need(fromParam, DAY, "from");

  const [daysRes, retentionRes, sourcesRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT day,
              COUNT(DISTINCT player) AS players,
              COUNT(DISTINCT CASE WHEN event = 'start' THEN player END) AS starters,
              COUNT(DISTINCT CASE WHEN event = 'finish' THEN player END) AS finishers
       FROM plays WHERE game = ?1 GROUP BY day ORDER BY day`,
    ).bind(game),
    env.DB.prepare(
      `WITH first AS (
         SELECT player, MIN(day) AS first_day FROM plays WHERE game = ?1 GROUP BY player
       ),
       start AS (SELECT COALESCE(?2, (SELECT MIN(first_day) FROM first)) AS d),
       cohort AS (
         SELECT f.player, f.first_day FROM first f, start
         WHERE f.first_day >= start.d AND f.first_day <= date(start.d, '+2 days')
       )
       SELECT (SELECT d FROM start) AS start,
              (SELECT COUNT(*) FROM cohort) AS cohort,
              (SELECT COUNT(*) FROM cohort c, start WHERE EXISTS (
                 SELECT 1 FROM plays p
                 WHERE p.game = ?1 AND p.player = c.player
                   AND p.day > c.first_day AND p.day <= date(start.d, '+9 days')
              )) AS returned`,
    ).bind(game, from),
    env.DB.prepare(
      `WITH visits AS (
         SELECT player, day, ref, ROW_NUMBER() OVER (PARTITION BY player ORDER BY day, created_at) AS n
         FROM plays WHERE game = ?1 AND event = 'play'
       ),
       did AS (
         SELECT player, MAX(event = 'start') AS started, MAX(event = 'finish') AS finished
         FROM plays WHERE game = ?1 GROUP BY player
       )
       SELECT v.ref AS source, COUNT(*) AS players, SUM(d.started) AS starters, SUM(d.finished) AS finishers
       FROM visits v JOIN did d ON d.player = v.player
       WHERE v.n = 1 AND v.ref IS NOT NULL AND (?2 IS NULL OR v.day >= ?2)
       GROUP BY v.ref ORDER BY players DESC, source LIMIT ${MAX_SOURCES}`,
    ).bind(game, from),
  ]);

  const days = daysRes?.results ?? [];
  const r = (retentionRes?.results?.[0] ?? { start: null, cohort: 0, returned: 0 }) as {
    start: string | null;
    cohort: number;
    returned: number;
  };
  const rate = r.cohort > 0 ? r.returned / r.cohort : null;

  return json({
    game,
    days,
    sources: sourcesRes?.results ?? [],
    retention: {
      start: r.start,
      cohort: r.cohort,
      returned: r.returned,
      rate,
      passes: rate !== null && rate >= 0.2,
      rule: "At least 20% of players from the first three days came back within the following week.",
    },
  });
}

/**
 * Ranked team duels rating for games/GeoguessrOverlay, a private stream tool
 * (CLAUDE.md rule 10: never call this from a public release). GeoGuessr sends no
 * CORS headers, so the overlay can't ask it directly from the browser.
 *
 * Fixed upstream URLs, validated ids and a trimmed reply: not a general GeoGuessr proxy.
 * With only `a`, it follows that player's highest-rated current team.
 */
async function geoguessrTeam(url: URL): Promise<Response> {
  const a = need(url.searchParams.get("a")?.toLowerCase(), GEO_USER, "a");
  const rawB = url.searchParams.get("b");
  const b = rawB ? need(rawB.toLowerCase(), GEO_USER, "b") : null;
  if (b === a) throw new HttpError(400, "a and b must be two different players");

  const upstream = b ? `${GEO_TEAMS}/teams/?userId=${a}&userId=${b}` : `${GEO_TEAMS}/best/${a}`;
  const res = await geoGet(upstream, 10);
  // 204: these two players have no ranked team together.
  if (res.status === 204 || res.status === 404) throw new HttpError(404, "no ranked team");
  if (!res.ok) throw new HttpError(502, `GeoGuessr answered ${res.status}`);

  const body = (await res.json().catch(() => null)) as (GeoTeam & { currentBestTeam?: GeoTeam | null }) | null;
  const team = b ? body : body?.currentBestTeam;
  if (!team || typeof team.teamId !== "string") throw new HttpError(404, "no ranked team");
  return json(trimTeam(team), 200, { "cache-control": "no-store" });
}

/**
 * Ranked solo duels for the same overlay, in the team reply's shape with the player as the only
 * member (teamId is the user id). GeoGuessr's solo data has no game count, so gamesPlayed is null.
 * Its ranked endpoint answers even for ids that don't exist; the profile is what says 404.
 */
async function geoguessrSolo(url: URL): Promise<Response> {
  const a = need(url.searchParams.get("a")?.toLowerCase(), GEO_USER, "a");
  const [progress, profile] = await Promise.all([
    geoGet(`${GEO_SOLO}/${a}`, 10),
    // Name and picture rarely change. The overlay works without them, so a failure here is fine.
    geoGet(`${GEO_USERS}/${a}`, 300).catch(() => null),
  ]);
  if (profile?.status === 404) throw new HttpError(404, "no player");
  if (!progress.ok) throw new HttpError(502, `GeoGuessr answered ${progress.status}`);

  type Solo = Omit<GeoTeam, "teamId" | "teamName" | "gamesPlayed" | "members">;
  const body = (await progress.json().catch(() => null)) as Solo | null;
  if (!body || typeof body !== "object") throw new HttpError(502, "GeoGuessr sent no ranked data");
  const user = profile?.ok
    ? ((await profile.json().catch(() => null)) as { nick?: unknown; countryCode?: unknown; pin?: { url?: unknown } } | null)
    : null;
  const team = trimTeam({
    teamId: a,
    teamName: null,
    rating: body.rating,
    divisionName: body.divisionName,
    tier: body.tier,
    gameModeRatings: body.gameModeRatings,
    latestGames: body.latestGames,
    gamesPlayed: null,
    members: [{ userId: a, nick: user?.nick, countryCode: user?.countryCode, avatar: user?.pin?.url }],
  });
  return json(team, 200, { "cache-control": "no-store" });
}

/** GET from GeoGuessr's API. Cloudflare caches the answer for `cacheTtl` seconds. */
async function geoGet(upstream: string, cacheTtl: number): Promise<Response> {
  try {
    return await fetch(upstream, {
      headers: { accept: "application/json", "user-agent": "ship-api/1.0 (private stream overlay)" },
      signal: AbortSignal.timeout(8000),
      // Overlays polling the same player or team share one upstream call. 10 s is shorter than the
      // overlay's 15-second check, so every check gets an answer fetched since the last one.
      cf: { cacheTtl, cacheEverything: true },
    });
  } catch {
    throw new HttpError(502, "GeoGuessr did not answer");
  }
}

interface GeoTeam {
  teamId: string;
  teamName?: unknown;
  rating?: unknown;
  divisionName?: unknown;
  tier?: unknown;
  gameModeRatings?: Record<string, unknown> | null;
  latestGames?: unknown;
  gamesPlayed?: unknown;
  members?: unknown;
}

function trimTeam(t: GeoTeam) {
  const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 64) : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  // Profile picture path on GeoGuessr's image server, e.g. "pin/<hash>.png".
  const image = (v: unknown) =>
    typeof v === "string" && v.length <= 128 && /^[a-z0-9_-]+(\/[a-z0-9_-]+)*\.(png|webp|jpe?g|gif)$/i.test(v) ? v : null;
  const modes = t.gameModeRatings ?? {};
  const members = Array.isArray(t.members) ? (t.members as (Record<string, unknown> | null)[]) : [];
  return {
    teamId: t.teamId.slice(0, 64),
    teamName: text(t.teamName),
    rating: num(t.rating),
    divisionName: text(t.divisionName),
    tier: text(t.tier),
    gameModeRatings: {
      standardDuels: num(modes.standardDuels),
      noMoveDuels: num(modes.noMoveDuels),
      nmpzDuels: num(modes.nmpzDuels),
    },
    // Newest first, as GeoGuessr sends it.
    latestGames: Array.isArray(t.latestGames)
      ? t.latestGames.filter((g): g is boolean => typeof g === "boolean").slice(0, 10)
      : [],
    gamesPlayed: num(t.gamesPlayed),
    members: members.slice(0, 2).map((m) => ({
      userId: text(m?.userId),
      nick: text(m?.nick),
      countryCode: text(m?.countryCode),
      avatar: image(m?.avatar),
    })),
  };
}

// ---------- helpers ----------

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "body too large");
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // fall through
  }
  throw new HttpError(400, "body must be a JSON object");
}

function need(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new HttpError(400, `invalid ${field}`);
  return value;
}

/** Only accept yesterday, today or tomorrow (UTC), so nobody can fill old or future boards. */
function checkDay(day: string): string {
  const now = Date.now();
  const allowed = [-1, 0, 1].map((offset) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10));
  if (!allowed.includes(day)) throw new HttpError(400, "day must be yesterday, today or tomorrow (UTC)");
  return day;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function clampInt(raw: string | null, min: number, max: number, fallback: number): number {
  const n = raw === null ? NaN : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS, ...extra },
  });
}

function empty(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
