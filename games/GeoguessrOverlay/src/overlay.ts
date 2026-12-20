/**
 * The OBS browser source: polls the team's (or in solo, your) rating and shows the change since the session started.
 * The session lives in this browser's localStorage, so it survives OBS restarts and scene switches.
 * Double-click it (OBS: right-click the source > Interact) or press R to start a new session.
 *
 * In the builder's preview (preview=1 or demo=1) it also takes new settings and
 * "play a win / loss / rank up" requests from the builder page through postMessage.
 */
import { readJson, writeJson } from "@ship/daily";
import { detectEvents, type Frame, type OverlayEvent } from "./events";
import { esc } from "./html";
import { badgeSvg, flameSvg, tierColor, tierIndex, TIERS } from "./icons";
import { readOptions, type OverlayOptions } from "./options";
import {
  currentStreak,
  formatDelta,
  modeDelta,
  sessionDelta,
  startSession,
  updateSession,
  type Session,
} from "./session";
import { avatarUrl, fetchRanked, MODES, teamLabel, type Member, type TeamSnapshot } from "./team";

type Rgb = [number, number, number];

interface Note {
  text: string;
  color?: string;
}

export function startOverlay(root: HTMLElement, initial: OverlayOptions): void {
  // index.html sets these before the first paint; repeated here in case that script didn't run.
  document.documentElement.classList.add("overlay");
  if (window.top !== window) document.documentElement.classList.add("framed");

  let options = initial;
  const a = options.a;
  if (!options.demo && !a) {
    root.innerHTML = `<div class="ov-card"><p class="ov-note">Make your overlay URL on <a href="/">the builder page</a>.</p></div>`;
    return;
  }

  const theme = getComputedStyle(document.documentElement);
  const colors = {
    surface: parseHex(theme.getPropertyValue("--surface")) ?? ([26, 29, 35] as Rgb),
    border: parseHex(theme.getPropertyValue("--border")) ?? ([46, 51, 60] as Rgb),
  };

  const key = options.solo
    ? `geoguessr-overlay:session:solo-${a ?? "demo"}`
    : `geoguessr-overlay:session:${[a ?? "demo", options.b ?? "best"].sort().join("-")}`;
  const saved = options.demo || options.preview ? null : readJson<Frame | null>(key, null);
  let frame: Frame | null = options.demo ? demoFrame(options.solo) : saved?.session?.version === 1 && saved.team ? saved : null;
  let error: string | null = null;
  let note: Note | null = null;
  let lastHtml = "";
  let lastValues = new Map<string, string>();
  /** A preview that played a fake game stops taking real data, so the fake game stays on screen. */
  let simulated = false;

  const save = () => {
    if (!options.demo && !options.preview && frame) writeJson(key, frame);
  };

  function paint(prev: Frame | null = null, events: OverlayEvent[] = []): void {
    const html = frame
      ? view(frame, options, colors, error, note)
      : `<div class="ov-card"><p class="ov-note">${esc(error ?? "Loading\u2026")}</p></div>`;
    if (html === lastHtml && events.length === 0) return;
    root.innerHTML = html;
    lastHtml = html;
    fallBackOnBrokenImages(root);
    if (options.animations && frame) animate(root, prev, frame, events, lastValues);
    lastValues = readValues(root);
  }

  let noteTimer: number | undefined;
  function showNote(next: Note, ms: number): void {
    note = next;
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => {
      note = null;
      paint();
    }, ms);
  }

  /** Move to a new frame, working out what happened for the animations. */
  function advance(next: Frame): void {
    const prev = frame;
    frame = next;
    const events = prev ? detectEvents(prev, next, options.streakFrom) : [];
    const rank = events.find((e) => e.kind === "rankup" || e.kind === "rankdown");
    if (rank && "tier" in rank) {
      const label = rank.division ?? rank.tier ?? "";
      showNote(
        { text: `${rank.kind === "rankup" ? "Rank up" : "Rank down"} \u00b7 ${label}`, color: tierColor(rank.tier) ?? undefined },
        5000,
      );
    }
    paint(prev, events);
  }

  const tick = async () => {
    if (a && !options.demo && !simulated) {
      const result = await fetchRanked(options.solo, a, options.b);
      if (result.ok && !simulated) {
        const session = updateSession(frame?.session ?? null, result.team, Date.now(), options.gapHours * 3_600_000);
        error = null;
        advance({ session, team: result.team });
        save();
      } else if (!result.ok) {
        // Keep showing the last known numbers; a dot marks them as stale.
        error = result.message;
        paint();
      }
    }
    window.setTimeout(() => void tick(), options.everySeconds * 1000);
  };

  const reset = () => {
    if (!frame || options.demo) return;
    frame = { session: startSession(frame.team, Date.now()), team: frame.team };
    save();
    lastValues = new Map();
    showNote({ text: "New session" }, 2500);
    paint();
  };
  root.addEventListener("dblclick", reset);
  window.addEventListener("keydown", (event) => {
    if (event.key === "r" || event.key === "R") reset();
  });

  /** Preview only: a made-up game, so the builder can show the animations. */
  function simulate(kind: "win" | "loss" | "rankup"): void {
    if (!frame) return;
    simulated = true;
    const t = frame.team;
    const win = kind !== "loss";
    const step = kind === "rankup" ? 25 : 10 + Math.floor(Math.random() * 10); // cosmetic only
    const delta = win ? step : -step;
    const tier = kind === "rankup" ? TIERS[(tierIndex(t.tier) + 1) % TIERS.length]! : t.tier;
    const team: TeamSnapshot = {
      ...t,
      tier,
      divisionName: kind === "rankup" ? tier : t.divisionName,
      rating: (t.rating ?? 1000) + delta,
      gamesPlayed: t.gamesPlayed === null ? null : t.gamesPlayed + 1,
      latestGames: [win, ...t.latestGames].slice(0, 10),
      gameModeRatings: { ...t.gameModeRatings, standardDuels: (t.gameModeRatings.standardDuels ?? 1000) + delta },
    };
    advance({ session: updateSession(frame.session, team, Date.now(), Number.POSITIVE_INFINITY), team });
  }

  if (options.preview || options.demo) {
    window.addEventListener("message", (event: MessageEvent) => {
      if (event.origin !== location.origin) return;
      const data = event.data as { type?: unknown; query?: unknown; kind?: unknown } | null;
      if (data?.type === "options" && typeof data.query === "string") {
        const next = readOptions(new URLSearchParams(data.query));
        // Who is shown and where the data comes from stay as loaded; the builder reloads the preview for those.
        options = { ...next, solo: options.solo, a: options.a, b: options.b, preview: options.preview, demo: options.demo };
        lastValues = new Map(); // a settings change is not news: no pops
        paint();
      } else if (data?.type === "simulate" && (data.kind === "win" || data.kind === "loss" || data.kind === "rankup")) {
        simulate(data.kind);
      }
    });
  }

  paint();
  void tick();
}

// ---------------------------------------------------------------- view

function view(frame: Frame, o: OverlayOptions, colors: { surface: Rgb; border: Rgb }, error: string | null, note: Note | null): string {
  const { session, team } = frame;
  const tierHex = tierColor(team.tier);
  const alpha = o.bgOpacity / 100;
  const bg = (o.bgColor ? parseHex(o.bgColor) : null) ?? colors.surface;
  const style = [
    `--ov-bg: rgba(${bg.join(",")}, ${alpha})`,
    `--ov-border: rgba(${colors.border.join(",")}, ${alpha})`,
    `--ov-rank: ${o.rankColor ? `#${o.rankColor}` : (tierHex ?? "var(--accent)")}`,
    `--ov-rating: ${o.ratingColor ? `#${o.ratingColor}` : (tierHex ?? "var(--text)")}`,
  ].join("; ");
  const classes = ["ov-card", alpha === 0 && "ov-plain", alpha < 0.5 && "ov-shadow", o.animations && "ov-anim"];

  const rows: string[] = [];
  const delta = sessionDelta(session);

  const header = [
    o.showName ? `<span class="ov-name">${esc(teamLabel(team))}</span>` : "",
    o.showDivision
      ? `<span class="ov-division" data-k="division" data-v="${esc(team.divisionName ?? "")}">${esc(team.divisionName ?? "Placement")}</span>`
      : "",
  ].join("");
  if (header) rows.push(`<div class="ov-team">${header}</div>`);

  const streak = currentStreak(session);
  rows.push(`
    <div class="ov-main">
      <span class="ov-rating" data-k="rating" data-v="${session.rating ?? ""}">${session.rating ?? "\u2014"}</span>
      <span class="ov-delta ${deltaClass(delta)}" data-k="delta" data-v="${delta ?? ""}">${delta === null ? "Placement" : formatDelta(delta)}</span>
      ${
        o.showStreak && streak >= o.streakFrom
          ? `<span class="ov-flame" data-k="streak" data-v="${streak}" title="${streak} wins in a row">${flameSvg()}<span>${streak}</span></span>`
          : ""
      }
    </div>`);

  const played = session.wins + session.losses;
  const record: string[] = [];
  if (o.showRecord) {
    record.push(`<span class="up">${session.wins}W</span>`, `<span class="down">${session.losses}L</span>`);
    if (o.showWinRate && played > 0) record.push(`<span class="ov-muted">${Math.round((session.wins / played) * 100)}%</span>`);
  }
  if (o.showStart && session.startRating !== null) record.push(`<span class="ov-muted">from ${session.startRating}</span>`);
  if (record.length) rows.push(`<div class="ov-record" data-k="record" data-v="${session.wins}-${session.losses}">${record.join("")}</div>`);

  if (o.showGames && session.games.length > 0) {
    const games = session.games.slice(-o.gamesCount).map((g) => {
      const cls = g.win ? "up" : "down";
      if (o.gamesStyle === "dots") return `<span class="ov-dot ${cls}" title="${g.win ? "Win" : "Loss"}"></span>`;
      if (o.gamesStyle === "letters") return `<span class="ov-game ${cls}">${g.win ? "W" : "L"}</span>`;
      return `<span class="ov-game ${cls}">${g.delta === null || g.delta === 0 ? (g.win ? "W" : "L") : formatDelta(g.delta)}</span>`;
    });
    rows.push(`<div class="ov-games ov-games-${o.gamesStyle}">${games.join("")}</div>`);
  }

  if (o.showModes) {
    const modes = MODES.filter(({ key }) => session.modes[key] !== null).map(({ key, label }) => {
      const d = o.modesDelta ? modeDelta(session, key) : null;
      return `<span class="ov-mode" data-k="mode-${key}" data-v="${session.modes[key]}"><span class="ov-muted">${label}</span> ${session.modes[key]}${d ? ` <span class="${deltaClass(d)}">${formatDelta(d)}</span>` : ""}</span>`;
    });
    if (modes.length > 0) rows.push(`<div class="ov-modes">${modes.join("")}</div>`);
  }

  if (note) {
    rows.push(`<div class="ov-banner"${note.color ? ` style="color: ${note.color}"` : ""}>${esc(note.text)}</div>`);
  }

  return `
    <div class="${classes.filter(Boolean).join(" ")}" style="${style}">
      ${iconHtml(o, team)}
      <div class="ov-body">${rows.join("")}</div>
      ${error ? `<span class="ov-stale" title="${esc(error)}"></span>` : ""}
    </div>`;
}

function iconHtml(o: OverlayOptions, team: TeamSnapshot): string {
  if (o.icon === "none") return "";
  if (o.icon === "rank") return `<div class="ov-icon" data-k="tier" data-v="${esc(team.tier ?? "")}">${badgeSvg(team.tier)}</div>`;
  const me = team.members.find((m) => m.userId && m.userId === o.a) ?? team.members[0];
  const mate = team.members.find((m) => m !== me);
  const people = o.icon === "team" && mate ? [me, mate] : [me];
  return `<div class="ov-icon ov-avatars ov-avatars-${people.length}">${people.map(avatarHtml).join("")}</div>`;
}

function avatarHtml(member: Member | undefined): string {
  const initial = esc((member?.nick ?? "?").slice(0, 1).toUpperCase());
  if (!member?.avatar) return `<span class="ov-avatar ov-avatar-empty">${initial}</span>`;
  return `<img class="ov-avatar" src="${esc(avatarUrl(member.avatar))}" alt="" referrerpolicy="no-referrer" data-initial="${initial}" />`;
}

function fallBackOnBrokenImages(root: HTMLElement): void {
  for (const img of root.querySelectorAll<HTMLImageElement>("img.ov-avatar")) {
    img.addEventListener("error", () => {
      const span = Object.assign(document.createElement("span"), {
        className: "ov-avatar ov-avatar-empty",
        textContent: img.dataset.initial ?? "?",
      });
      img.replaceWith(span);
    });
  }
}

function deltaClass(delta: number | null): string {
  return delta === null || delta === 0 ? "even" : delta > 0 ? "up" : "down";
}

// ---------------------------------------------------------------- animations

function readValues(root: HTMLElement): Map<string, string> {
  const values = new Map<string, string>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-k]")) values.set(el.dataset.k!, el.dataset.v ?? "");
  return values;
}

function animate(root: HTMLElement, prev: Frame | null, next: Frame, events: OverlayEvent[], before: Map<string, string>): void {
  const card = root.querySelector<HTMLElement>(".ov-card");
  if (!card) return;

  // Any value that changed gets a small pop.
  for (const el of root.querySelectorAll<HTMLElement>("[data-k]")) {
    const k = el.dataset.k!;
    if (before.has(k) && before.get(k) !== (el.dataset.v ?? "") && k !== "rating") el.classList.add("ov-pop");
  }

  const ratingEl = root.querySelector<HTMLElement>(".ov-rating");
  const from = prev?.session.rating ?? null;
  const to = next.session.rating;
  if (ratingEl && from !== null && to !== null && from !== to) countTo(ratingEl, from, to);

  for (const event of events) {
    if (event.kind === "win" || event.kind === "loss") {
      card.classList.add(event.kind === "win" ? "ov-win" : "ov-loss");
      // Starts right of the rating row (delta and flame), so it never covers them.
      const rowEnd = root.querySelector<HTMLElement>(".ov-main > :last-child");
      if (event.delta) floatText(card, rowEnd, formatDelta(event.delta), event.kind === "win" ? "up" : "down");
      root.querySelector(".ov-games > :last-child")?.classList.add("ov-new");
    } else if (event.kind === "streak") {
      root.querySelector(".ov-flame")?.classList.add("ov-burst");
    } else if (event.kind === "rankup" || event.kind === "rankdown") {
      root.querySelector(".ov-icon")?.classList.add(event.kind === "rankup" ? "ov-rankup" : "ov-rankdown");
    } else if (event.kind === "change") {
      ratingEl?.classList.add("ov-pop");
    }
  }
}

/** Count the rating from its old value to the new one. */
function countTo(el: HTMLElement, from: number, to: number): void {
  const start = performance.now();
  const duration = 1100;
  el.textContent = String(from);
  el.classList.add("ov-counting");
  const step = (now: number) => {
    if (!el.isConnected) return;
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = String(Math.round(from + (to - from) * eased));
    if (t < 1) requestAnimationFrame(step);
    else el.classList.remove("ov-counting");
  };
  requestAnimationFrame(step);
}

/** "+18" rising from the rating and fading out. */
function floatText(card: HTMLElement, anchor: HTMLElement | null, text: string, tone: "up" | "down"): void {
  const el = Object.assign(document.createElement("span"), { className: `ov-float ${tone}`, textContent: text });
  const cardBox = card.getBoundingClientRect();
  const box = anchor?.getBoundingClientRect();
  el.style.left = `${box ? box.right - cardBox.left + 10 : 16}px`;
  el.style.top = `${box ? box.top - cardBox.top : 16}px`;
  card.append(el);
  window.setTimeout(() => el.remove(), 2000);
}

// ---------------------------------------------------------------- helpers

function parseHex(value: string): Rgb | null {
  const hex = value.trim().replace(/^#/, "");
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

function demoFrame(solo: boolean): Frame {
  const deltas = [16, 14, -12, 18, -13, 15, 9];
  const you = { userId: null, nick: "You", countryCode: null, avatar: null };
  const team: TeamSnapshot = {
    teamId: "demo",
    teamName: solo ? null : "You & Teammate",
    rating: 1289,
    divisionName: "Gold",
    tier: "Gold",
    gameModeRatings: { standardDuels: 1301, noMoveDuels: 1262, nmpzDuels: 1275 },
    latestGames: deltas.map((d) => d > 0).reverse(),
    gamesPlayed: solo ? null : 140,
    members: solo ? [you] : [you, { userId: null, nick: "Teammate", countryCode: null, avatar: null }],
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
}
