/**
 * The OBS browser source: polls the team's rating and shows the change since the session started.
 * The session lives in this browser's localStorage, so it survives OBS restarts and scene switches.
 * Double-click it (OBS: right-click the source > Interact) or press R to start a new session.
 */
import { readJson, writeJson } from "@ship/daily";
import { esc } from "./html";
import type { OverlayOptions } from "./options";
import { formatDelta, modeDelta, sessionDelta, startSession, updateSession, type Session } from "./session";
import { fetchTeam, MODES, teamLabel, type TeamSnapshot } from "./team";

interface Saved {
  session: Session;
  team: TeamSnapshot;
}

export function startOverlay(root: HTMLElement, options: OverlayOptions): void {
  // index.html sets these before the first paint; repeated here in case that script didn't run.
  document.documentElement.classList.add("overlay");
  if (window.top !== window) document.documentElement.classList.add("framed");

  if (options.demo) {
    root.innerHTML = view(DEMO.session, DEMO.team, null, options);
    return;
  }
  if (!options.a) {
    root.innerHTML = card(options, `<p class="ov-note">Make your overlay URL on <a href="/">the builder page</a>.</p>`);
    return;
  }

  const a = options.a;
  const key = `geoguessr-overlay:session:${[a, options.b ?? "best"].sort().join("-")}`;
  const saved = options.preview ? null : readJson<Saved | null>(key, null);
  let session: Session | null = saved?.session ?? null;
  let team: TeamSnapshot | null = saved?.team ?? null;
  let error: string | null = null;
  let note: string | null = null;
  let shownRating: number | null | undefined;

  const save = () => {
    if (!options.preview && session && team) writeJson(key, { session, team } satisfies Saved);
  };

  const render = () => {
    root.innerHTML = session && team ? view(session, team, error, options, note) : card(options, `<p class="ov-note">${esc(error ?? "Loading team\u2026")}</p>`);
    // Flash when the rating moves (not on the first paint).
    if (session && shownRating !== undefined && session.rating !== shownRating) {
      root.querySelector(".ov-main")?.classList.add("ov-bump");
    }
    shownRating = session?.rating;
  };

  const tick = async () => {
    const result = await fetchTeam(a, options.b);
    if (result.ok) {
      team = result.team;
      session = updateSession(session, team, Date.now(), options.gapHours * 3_600_000);
      error = null;
      save();
    } else {
      // Keep showing the last known numbers; a dot marks them as stale.
      error = result.message;
    }
    render();
    window.setTimeout(() => void tick(), options.everySeconds * 1000);
  };

  let noteTimer: number | undefined;
  const reset = () => {
    if (!team) return;
    session = startSession(team, Date.now());
    save();
    note = "New session";
    render();
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => {
      note = null;
      render();
    }, 2500);
  };
  root.addEventListener("dblclick", reset);
  window.addEventListener("keydown", (event) => {
    if (event.key === "r" || event.key === "R") reset();
  });

  render();
  void tick();
}

function card(options: OverlayOptions, inner: string): string {
  return `<div class="ov-card${options.card ? "" : " ov-plain"}">${inner}</div>`;
}

function deltaClass(delta: number | null): string {
  return delta === null || delta === 0 ? "even" : delta > 0 ? "up" : "down";
}

function view(session: Session, team: TeamSnapshot, error: string | null, options: OverlayOptions, note: string | null = null): string {
  const delta = sessionDelta(session);
  const parts: string[] = [];

  if (options.showName) {
    parts.push(`
      <div class="ov-team">
        <span class="ov-name">${esc(teamLabel(team))}</span>
        ${team.divisionName ? `<span class="ov-division">${esc(team.divisionName)}</span>` : ""}
      </div>`);
  }

  parts.push(`
    <div class="ov-main">
      <span class="ov-rating">${session.rating ?? "\u2014"}</span>
      <span class="ov-delta ${deltaClass(delta)}">${delta === null ? "Placement" : formatDelta(delta)}</span>
    </div>`);

  const startLine = session.startRating === null ? "" : `<span class="ov-muted">from ${session.startRating}</span>`;
  if (options.showRecord) {
    const streak = currentStreak(session);
    parts.push(`
      <div class="ov-record">
        <span class="up">${session.wins}W</span>
        <span class="down">${session.losses}L</span>
        ${streak >= 3 ? `<span class="ov-muted">${streak} wins in a row</span>` : startLine}
      </div>`);
  } else if (startLine) {
    parts.push(`<div class="ov-record">${startLine}</div>`);
  }

  if (options.showGames && session.games.length > 0) {
    const games = session.games.slice(-10).map(
      (g) => `<span class="ov-game ${g.win ? "up" : "down"}">${g.delta === null || g.delta === 0 ? (g.win ? "W" : "L") : formatDelta(g.delta)}</span>`,
    );
    parts.push(`<div class="ov-games">${games.join("")}</div>`);
  }

  if (options.showModes) {
    const modes = MODES.filter(({ key }) => session.modes[key] !== null).map(({ key, label }) => {
      const d = modeDelta(session, key);
      return `<span class="ov-mode"><span class="ov-muted">${label}</span> ${session.modes[key]}${d ? ` <span class="${deltaClass(d)}">${formatDelta(d)}</span>` : ""}</span>`;
    });
    if (modes.length > 0) parts.push(`<div class="ov-modes">${modes.join("")}</div>`);
  }

  if (note) parts.push(`<div class="ov-note">${esc(note)}</div>`);
  if (error) parts.push(`<span class="ov-stale" title="${esc(error)}"></span>`);
  return card(options, parts.join(""));
}

function currentStreak(session: Session): number {
  let n = 0;
  for (let i = session.games.length - 1; i >= 0 && session.games[i]!.win; i--) n++;
  return n;
}

const DEMO: Saved = (() => {
  const deltas = [16, 14, -12, 18, -13, 15, 9];
  const team: TeamSnapshot = {
    teamId: "demo",
    teamName: "You & Teammate",
    rating: 1289,
    divisionName: "Gold",
    tier: "Gold",
    gameModeRatings: { standardDuels: 1301, noMoveDuels: 1262, nmpzDuels: 1275 },
    latestGames: deltas.map((d) => d > 0).reverse(),
    gamesPlayed: 140,
    members: [],
  };
  const session: Session = {
    ...startSession(team, 0),
    startRating: 1242,
    startModes: { standardDuels: 1270, noMoveDuels: 1262, nmpzDuels: 1259 },
    wins: deltas.filter((d) => d > 0).length,
    losses: deltas.filter((d) => d < 0).length,
    games: deltas.map((delta) => ({ win: delta > 0, delta })),
  };
  return { session, team };
})();
