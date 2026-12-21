/**
 * Flightdle: is the anchor city closer to A or to B? The right answer becomes the next anchor,
 * so a run is a trip around the world. One wrong answer ends it; the score is the streak.
 * Three modes: normal for everyone, hard for geography nerds, tourist with landmarks instead of
 * cities. Each is its own daily game ("closer", "closer-hard", "closer-tourist") with its own
 * chain, board and streak.
 * Built on the daily template: setup -> play -> finish -> share/board.
 * The game was first called Closer: its folder, Worker and game ids keep that name, so scores,
 * streaks and saved progress carry over.
 */
import "@ship/daily/theme.css";
import "./style.css";
import { config, createRng, moreGamesCard, readJson, setup, writeJson, type Daily } from "@ship/daily";
import { CITIES, type City } from "./cities";
import { LANDMARKS } from "./landmarks";
import { generateChain, LIMITS, MAX_QUESTIONS, type Mode, type Question } from "./chain";
import { distanceKm, formatDistance, spread, type Unit } from "./geo";
import { Globe, type Arc, type Marker, type Pin, type Pt } from "./globe";
import { attachReadout, distributionChart, distributionTable } from "./chart";
import { median, percentBetter, playersIn } from "./stats";

const TITLE = "Flightdle";
const TAGLINE = "Pick the closer place. Every right answer flies you on; one wrong turn ends the trip.";
/** A globe with a flight route over it. Colours come from the theme (see .logo in style.css). */
const LOGO = `<svg class="logo" viewBox="0 0 40 40" aria-hidden="true">
  <circle class="ball" cx="20" cy="20" r="17"/>
  <path class="lines" d="M20 3c-9 5-9 29 0 34M20 3c9 5 9 29 0 34M3.5 20h33M6.5 11h27M6.5 29h27"/>
  <path class="route" d="M9 27C12 12 25 7 31 14"/>
  <circle class="stop" cx="9" cy="27" r="3.2"/>
  <circle class="stop" cx="31" cy="14" r="3.2"/>
</svg>`;
const LAUNCH = "2026-12-19";
/** The game's home: share links point here, wherever the page was opened (see also index.html). */
const SITE = "https://flightdle.com";

// Sends a "play" ping and seeds today's puzzle. Never blocks, works offline.
// This is normal mode; the other modes are set up only when the player picks one.
const daily = setup({ game: "closer", title: TITLE, launch: LAUNCH, url: SITE });

const MODES: Record<Mode, { label: string; places: readonly City[]; borders: boolean }> = {
  normal: { label: "Normal", places: CITIES, borders: true },
  hard: { label: "Hard", places: CITIES, borders: false }, // no country outlines to lean on
  tourist: { label: "Tourist", places: LANDMARKS, borders: true },
};
const isMode = (m: unknown): m is Mode => m === "normal" || m === "hard" || m === "tourist";

// ---------------------------------------------------------------- GAME
type Pick = 0 | 1;

interface Result {
  picks: Pick[];
  score: number;
}

interface Run {
  kind: "daily" | "practice";
  mode: Mode;
  chain: Question[];
  picks: Pick[];
  /** True from a pick until the next question (or the end screen) is shown. */
  busy: boolean;
  /** The reveal has finished and the Next button is up, so the player may leave this run. */
  settled?: boolean;
}

/** One mode's daily game: its setup, today's run and where progress is saved. */
interface Today {
  mode: Mode;
  daily: Daily;
  run: Run;
  progressKey: string;
}

const UNIT_KEY = "closer:unit";
const MODE_KEY = "closer:mode";
/** Shared by every release in the collection, so a player picks a name once. */
const NAME_KEY = "ship:name";
const NAME_MAX = 20;
const ROW = 10;

let unit: Unit = readJson<Unit | null>(UNIT_KEY, null) ?? (navigator.language === "en-US" ? "mi" : "km");
let nickname: string | null = readJson<string | null>(NAME_KEY, null);
const modeParam = new URLSearchParams(location.search).get("mode");
const storedMode = readJson<unknown>(MODE_KEY, "normal");
let mode: Mode = isMode(modeParam) ? modeParam : isMode(storedMode) ? storedMode : "normal";

const todays: Partial<Record<Mode, Today>> = {};

function today(m: Mode): Today {
  const known = todays[m];
  if (known) return known;
  const d =
    m === "normal" ? daily : setup({ game: `closer-${m}`, title: `${TITLE} ${MODES[m].label}`, launch: LAUNCH, url: `${SITE}/?mode=${m}` });
  const chain = generateChain(d.rng, m, MAX_QUESTIONS, MODES[m].places); // the same chain for everyone today
  const progressKey = `${d.game}:progress:${d.day}`;
  const picks = cleanPicks(chain, d.result<Result>()?.picks ?? readJson<unknown>(progressKey, []));
  const t: Today = { mode: m, daily: d, progressKey, run: { kind: "daily", mode: m, chain, picks, busy: false } };
  todays[m] = t;
  return t;
}

let run: Run = today(mode).run;

/** Where the player thinks each option is. Only drawn on their own screen; never saved or sent. */
let pins: [Pt | null, Pt | null] = [null, null];

/** A place in the current run: a city, or a landmark in Tourist mode. */
const city = (i: number) => MODES[run.mode].places[i]!;
/** The place's name as it reads in a sentence: "the Eiffel Tower", "Lagos". */
const called = (c: City, start = false) => (c.the ? (start ? "The " : "the ") : "") + c.name;
const pt = (i: number): Pt => [city(i).lon, city(i).lat];
const right = (r: Run, i: number) => r.picks[i] === r.chain[i]!.answer;
const score = (r: Run) => r.picks.filter((_, i) => right(r, i)).length;
const lost = (r: Run) => r.picks.some((_, i) => !right(r, i));
const over = (r: Run) => lost(r) || r.picks.length >= r.chain.length;
const current = (r: Run) => r.chain[r.picks.length]!;
const dist = (km: number) => formatDistance(km, unit);
const kmBetween = (a: Pt, b: Pt) => distanceKm({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] });

/** The cities reached so far: the first anchor, then every right answer. */
function stops(r: Run): number[] {
  const list = [r.chain[0]!.anchor];
  r.picks.forEach((_, i) => {
    if (right(r, i)) list.push(r.chain[i]!.options[r.chain[i]!.answer]);
  });
  return list;
}

function cleanPicks(chain: readonly Question[], value: unknown): Pick[] {
  if (!Array.isArray(value)) return [];
  const picks = value.filter((p): p is Pick => p === 0 || p === 1).slice(0, chain.length);
  // Keep everything up to and including the first wrong answer.
  const wrong = picks.findIndex((p, i) => p !== chain[i]!.answer);
  return wrong === -1 ? picks : picks.slice(0, wrong + 1);
}

// ---- globe scenes

let globe: Globe;

function askScene(r: Run): void {
  const q = current(r);
  const trip = stops(r);
  clearPins();
  globe.spin(false);
  globe.setTrail(trip.map(pt));
  globe.setArcs([]);
  globe.setMarkers([
    ...trip.slice(0, -1).map((c): Marker => ({ at: pt(c), label: "", kind: "stop" })),
    { at: pt(q.anchor), label: city(q.anchor).name, kind: "anchor" },
  ]);
  globe.look(pt(q.anchor), 1);
  setCoords(city(q.anchor));
  updateHint();
}

function revealArcs(q: Question, pick: Pick | undefined): Arc[] {
  return q.options.map((c, k): Arc => ({
    from: pt(q.anchor),
    to: pt(c),
    kind: k === q.answer ? "good" : k === pick ? "bad" : "plain",
    delay: 350,
    duration: 900,
    label: () => dist(q.km[k]!),
  }));
}

function revealMarkers(r: Run, q: Question, pick: Pick | undefined): Marker[] {
  const trip = stops(r);
  const anchorAt = trip.indexOf(q.anchor);
  return [
    ...trip.slice(0, anchorAt === -1 ? trip.length : anchorAt).map((c): Marker => ({ at: pt(c), label: "", kind: "stop" })),
    { at: pt(q.anchor), label: city(q.anchor).name, kind: "anchor" },
    ...q.options.map(
      (c, k): Marker => ({
        at: pt(c),
        label: city(c).name,
        kind: k === q.answer ? "good" : k === pick ? "bad" : "option",
        delay: 250 + k * 120,
      }),
    ),
  ];
}

function revealScene(r: Run, q: Question, pick: Pick): number {
  const arcs = revealArcs(q, pick);
  const trip = stops(r);
  if (pick === q.answer) trip.pop(); // the new leg is drawn as an arc, not yet as trail
  globe.setTrail(trip.map(pt));
  globe.setArcs(arcs);
  globe.setMarkers(revealMarkers(r, q, pick));
  showPins(q, true);
  // Frame the pins too, unless one is so far off that the real places would no longer fit.
  const core = [pt(q.anchor), ...q.options.map(pt)];
  const withPins = [...core, ...pins.filter((p): p is Pt => p !== null)];
  const fits = spread(withPins.map(([lon, lat]) => ({ lon, lat }))).radius <= LIMITS.maxViewRadius;
  globe.fit(fits ? withPins : core);
  updateHint();
  return Math.max(...arcs.map((a) => globe.arcTime(a)));
}

function overScene(r: Run): void {
  const trip = stops(r);
  const last = lost(r) ? r.chain[r.picks.length - 1]! : null;
  globe.setTrail(trip.map(pt));
  globe.setArcs(last ? revealArcs(last, r.picks.at(-1)) : []);
  globe.setMarkers(
    last
      ? revealMarkers(r, last, r.picks.at(-1))
      : [...trip.slice(0, -1).map((c): Marker => ({ at: pt(c), label: "", kind: "stop" })), { at: pt(trip.at(-1)!), label: city(trip.at(-1)!).name, kind: "anchor" }],
  );
  globe.fit([...trip, ...(last?.options ?? [])].map(pt));
  globe.spin(true);
  setCoords(city(trip.at(-1)!));
  updateHint();
}

// ---- pins

function onGlobeTap(at: Pt): void {
  if (run.busy || over(run)) return;
  // Fill the empty pins in order; once both are down, a tap moves the nearest one.
  const empty = pins.findIndex((p) => p === null);
  const slot = empty !== -1 ? empty : kmBetween(at, pins[0]!) <= kmBetween(at, pins[1]!) ? 0 : 1;
  pins[slot] = at;
  showPins(current(run));
  updateHint();
}

function showPins(q: Question, revealed = false): void {
  globe.setPins(
    pins.flatMap((at, k): Pin[] =>
      at
        ? [
            {
              id: String(k),
              at,
              label: `${city(q.options[k]!).name}?`,
              from: pt(q.anchor),
              note: () => `≈ ${dist(kmBetween(pt(q.anchor), at))}`,
              truth: revealed ? pt(q.options[k]!) : undefined,
            },
          ]
        : [],
    ),
  );
}

function clearPins(): void {
  pins = [null, null];
  globe.setPins([]);
}

function updateHint(): void {
  const el = app.querySelector<HTMLElement>("#hint");
  if (!el) return;
  if (run.busy || over(run)) {
    el.textContent = "";
    return;
  }
  const next = pins.findIndex((p) => p === null);
  el.textContent =
    next === -1 ? "Tap again to move the nearest pin" : `Tap the globe to pin where you think ${called(city(current(run).options[next]!))} is`;
}

// ---- panel views

function unitSwitch(): string {
  return `<div class="switch units" role="group" aria-label="Distance unit">
      <button data-unit="km" aria-pressed="${unit === "km"}">km</button>
      <button data-unit="mi" aria-pressed="${unit === "mi"}">mi</button>
    </div>`;
}

function askView(r: Run): string {
  const q = current(r);
  const anchor = city(q.anchor);
  // Each option is a boarding pass from the anchor city. The gate number is the keyboard key.
  // In Tourist the player goes on knowing the landmark: its place only shows at the reveal.
  const choice = (k: Pick) => {
    const c = city(q.options[k]);
    return `<button class="choice ticket" data-k="${k}" aria-keyshortcuts="${k + 1}">
        <span class="leg">
          <span class="pass"><span>${esc(anchor.name)} <span class="plane" aria-hidden="true">✈</span><span class="sr"> to</span></span><span class="mono" aria-hidden="true">${flightNumber(q.anchor, q.options[k])}</span></span>
          <span class="name">${esc(c.name)}</span>
          <span class="country${r.mode === "tourist" ? " later" : ""}">${esc(c.country)}</span>
          <span class="stamp" aria-hidden="true"></span>
        </span>
        <span class="stub">
          <span class="label">Gate <b class="mono">${k + 1}</b></span>
          <span class="dist mono">?</span>
          <span class="barcode" aria-hidden="true"></span>
        </span>
      </button>`;
  };
  return `
    <div class="status">
      <dl class="log">
        <div><dt>Streak</dt><dd aria-label="${score(r)}">🔥 <b id="score">${score(r)}</b></dd></div>
        <div><dt>Leg</dt><dd class="mono">${r.picks.length + 1}</dd></div>
        ${r.kind === "practice" ? `<div><dt>Mode</dt><dd class="practice">Practice</dd></div>` : ""}
      </dl>
      ${unitSwitch()}
    </div>
    <p class="ask">Is ${anchor.the ? "the " : ""}<strong>${esc(anchor.name)}</strong><span class="sr">,</span> <span class="where">${esc(anchor.country)}</span> closer to</p>
    <div class="choices">${choice(0)}<span class="or">or</span>${choice(1)}</div>
    <div class="after" id="after"></div>`;
}

function overView(r: Run): string {
  const n = score(r);
  const last = lost(r) ? r.chain[r.picks.length - 1]! : null;
  const why = last
    ? `<p class="why">${esc(called(city(last.anchor), true))} is <span data-km="${last.km[last.answer]}">${dist(last.km[last.answer])}</span> from
       ${esc(called(city(last.options[last.answer])))}, but <span data-km="${last.km[1 - last.answer]}">${dist(last.km[1 - last.answer]!)}</span>
       from ${esc(called(city(last.options[1 - last.answer]!)))}.</p>`
    : `<p class="why">You flew the whole trip. Perfect run!</p>`;
  const practice = r.kind === "practice";
  const buttons = practice
    ? `<button id="practice">Go again</button><button id="today" class="secondary">Back to today</button>`
    : `<button id="share">Share result</button><button id="practice" class="secondary">Practice run</button>`;
  const trip = stops(r);
  const flown = trip.slice(1).reduce((sum, c, i) => sum + kmBetween(pt(trip[i]!), pt(c)), 0);
  return `
    <div class="status">
      <p class="kicker">${practice ? "Practice trip" : "Today's trip"} · ${last ? "ended" : "complete"}</p>
      ${unitSwitch()}
    </div>
    <div class="summary">
      <div><span class="label">Streak</span><span class="value">🔥 ${n}</span></div>
      <div><span class="label">Distance flown</span><span class="value" data-km="${flown}">${dist(flown)}</span></div>
    </div>
    ${why}
    ${routeMap(r)}
    ${practice ? "" : `<p class="grid" aria-label="Your answers">${grid(r)}</p>`}
    <div class="row">${buttons}</div>
    ${practice ? "" : `<p class="next muted">Next departure in <span id="countdown">${daily.countdown()}</span></p>`}
    ${moreGamesCard("closer", practice ? "Play next" : "While you wait")}`;
}

/** A made-up flight number for the ticket: the same for a route every time, and cosmetic only. */
function flightNumber(from: number, to: number): string {
  return `FD ${100 + ((from * 7919 + to * 104729) % 900)}`;
}

/** The trip as a transit-map line: a dot per stop, the middle folded away on long trips. */
function routeMap(r: Run): string {
  const names = stops(r).map((c) => city(c).name);
  const hidden = names.length > 8 ? names.length - 6 : 0;
  const shown = hidden ? [...names.slice(0, 2), null, ...names.slice(-4)] : names;
  const items = shown.map((name, i) =>
    name === null
      ? `<li class="more">${hidden} more stops</li>`
      : `<li${i === shown.length - 1 ? ` class="end ${lost(r) ? "lost" : "won"}"` : ""}>${esc(name)}</li>`,
  );
  return `<div class="route"><span class="label">Your route</span><ol class="route-map">${items.join("")}</ol></div>`;
}

function grid(r: Run): string {
  const cells = r.picks.map((_, i) => (right(r, i) ? "🟩" : "🟥"));
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += ROW) rows.push(cells.slice(i, i + ROW).join(""));
  return rows.join("\n");
}

// ---- play

function pick(k: Pick): void {
  if (run.busy || over(run)) return;
  const r = run;
  const q = current(r);
  r.busy = true;
  r.picks = [...r.picks, k];
  const ok = k === q.answer;

  // Save straight away, so a reload can't undo a wrong answer.
  if (r.kind === "daily") {
    const t = today(r.mode);
    t.daily.start();
    writeJson(t.progressKey, r.picks);
    if (over(r)) onFinish(t);
  }

  const buttons = [...app.querySelectorAll<HTMLButtonElement>(".choice")];
  for (const b of buttons) b.disabled = true;
  buttons[k]?.classList.add("picked");

  const wait = revealScene(r, q, k);
  buttons.forEach((b, i) => countUp(b.querySelector(".dist")!, q.km[i]!, wait));

  window.setTimeout(() => {
    if (run !== r) return;
    for (const b of buttons) b.classList.add("revealed");
    buttons[q.answer]?.classList.add("good");
    if (!ok) buttons[k]?.classList.add("bad");
    const scoreEl = app.querySelector<HTMLElement>("#score");
    if (ok && scoreEl) {
      scoreEl.textContent = String(score(r));
      scoreEl.classList.add("bump");
    }
    if (over(r)) {
      window.setTimeout(() => {
        if (run !== r) return;
        r.busy = false;
        renderPanel();
        overScene(r);
        if (r.kind === "daily") void loadBoard(today(r.mode));
      }, 1300);
      return;
    }
    const next = city(q.options[q.answer]);
    const after = app.querySelector<HTMLElement>("#after");
    if (!after) return;
    after.innerHTML = `<button id="next"><span aria-hidden="true">✈</span> Fly on to ${esc(next.name)}</button>`;
    r.settled = true;
    const nextButton = after.querySelector<HTMLButtonElement>("#next")!;
    nextButton.focus({ preventScroll: true });
    // On short phones the button can sit just below the fold.
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    nextButton.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
    nextButton.addEventListener("click", () => {
      r.busy = false;
      r.settled = false;
      renderPanel();
      askScene(r);
    });
  }, wait + 80);
}

function countUp(el: HTMLElement, km: number, ms: number): void {
  const start = performance.now();
  const step = (now: number) => {
    const t = ms <= 0 ? 1 : Math.min(1, (now - start) / ms);
    if (t < 1) {
      el.textContent = dist(km * (1 - (1 - t) ** 3));
      requestAnimationFrame(step);
    } else {
      el.dataset.km = String(km);
      el.textContent = dist(km);
    }
  };
  requestAnimationFrame(step);
}

/** Show today's run for the current mode: playing, or finished. */
function enterToday(): void {
  const t = today(mode);
  run = t.run;
  globe.setBorders(MODES[mode].borders);
  const board = app.querySelector<HTMLElement>("#board");
  if (board) board.hidden = true;
  renderPanel();
  updateFooter();
  if (!over(run)) {
    askScene(run);
    return;
  }
  clearPins();
  overScene(run);
  if (!t.daily.result<Result>()) onFinish(t); // a wrong answer was saved but the finish wasn't
  else void loadBoard(t); // coming back after finishing today: show the board straight away
}

function startPractice(): void {
  run = { kind: "practice", mode, chain: generateChain(createRng(`closer-practice:${Date.now()}`), mode, MAX_QUESTIONS, MODES[mode].places), picks: [], busy: false };
  renderPanel();
  askScene(run);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function backToToday(): void {
  enterToday();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setMode(next: Mode): void {
  if (run.busy && !run.settled) return; // let the reveal finish first
  if (next === mode && run.kind === "daily") return;
  // Leaving a run that waits on Next: coming back shows its next question.
  run.busy = false;
  run.settled = false;
  mode = next;
  writeJson(MODE_KEY, mode);
  const url = new URL(location.href);
  if (mode !== "normal") url.searchParams.set("mode", mode);
  else url.searchParams.delete("mode");
  history.replaceState(null, "", url);
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  enterToday();
}

function setUnit(next: Unit): void {
  unit = next;
  writeJson(UNIT_KEY, unit);
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-unit]")) b.setAttribute("aria-pressed", String(b.dataset.unit === unit));
  for (const el of app.querySelectorAll<HTMLElement>("[data-km]")) el.textContent = dist(Number(el.dataset.km));
}

function onFinish(t: Today): void {
  if (t.daily.result<Result>()) return; // one finish per day, per mode
  t.daily.finish<Result>({ picks: t.run.picks, score: score(t.run) });
  updateFooter();
  // Submit first, then show the board, so the player's own score is on it.
  void t.daily.submit(score(t.run), { name: nickname ?? undefined }).then(() => loadBoard(t));
}

function shareInput(t: Today) {
  const n = score(t.run);
  return { score: `🔥 ${n}${lost(t.run) ? "" : " 🏆"}`, grid: grid(t.run) };
}

// Longest streak first.
const BOARD_ORDER = "desc" as const;
// ---------------------------------------------------------------- END GAME

const app = document.querySelector<HTMLElement>("#app")!;

function renderShell(): void {
  app.innerHTML = `
    <header>
      <div class="title-row">
        <div class="brand">
          ${LOGO}
          <div>
            <h1>${esc(TITLE)}</h1>
            <p class="edition">No. ${daily.number} · ${esc(dateLabel(daily.day))}</p>
          </div>
        </div>
        <div class="switch modes" role="group" aria-label="Difficulty">
          <button data-mode="normal" aria-pressed="${mode === "normal"}">Normal</button>
          <button data-mode="hard" aria-pressed="${mode === "hard"}">Hard</button>
          <button data-mode="tourist" aria-pressed="${mode === "tourist"}">Tourist</button>
        </div>
      </div>
      <p class="tagline">${esc(TAGLINE)}</p>
    </header>
    <div class="globe-wrap">
      <canvas id="globe" role="img" aria-label="Globe showing your trip. Tap it to pin your guesses, drag to spin it, pinch to zoom."></canvas>
      <p class="coords" id="coords" aria-hidden="true"></p>
      <div class="globe-tools" role="group" aria-label="Globe view">
        <button class="secondary" data-zoom="in" aria-label="Zoom in">+</button>
        <button class="secondary" data-zoom="out" aria-label="Zoom out">−</button>
        <button class="secondary" data-zoom="home" aria-label="Back to the question">⌖</button>
      </div>
      <p class="hint" id="hint" aria-live="polite"></p>
    </div>
    <section class="card" id="panel" aria-live="polite"></section>
    <section class="card" id="board" hidden></section>
    ${howToPlay()}
    <footer class="muted">
      <span id="days"></span>
      <a href="${esc(config.hubUrl)}">More from ${esc(config.name)}</a>
    </footer>`;

  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-mode]")) {
    b.addEventListener("click", () => setMode(b.dataset.mode as Mode));
  }
  globe = new Globe(app.querySelector<HTMLCanvasElement>("#globe")!);
  globe.onTap = onGlobeTap;
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-zoom]")) {
    b.addEventListener("click", () => {
      if (b.dataset.zoom === "in") globe.zoomBy(1.6);
      else if (b.dataset.zoom === "out") globe.zoomBy(1 / 1.6);
      else globe.recenter();
    });
  }
}

function renderPanel(): void {
  const panel = app.querySelector<HTMLElement>("#panel")!;
  panel.innerHTML = over(run) ? overView(run) : askView(run);
  panel.classList.remove("enter");
  void panel.offsetWidth; // restart the entrance animation
  panel.classList.add("enter");

  for (const b of panel.querySelectorAll<HTMLButtonElement>(".choice")) {
    b.addEventListener("click", () => pick(Number(b.dataset.k) as Pick));
  }
  for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-unit]")) {
    b.addEventListener("click", () => setUnit(b.dataset.unit as Unit));
  }
  panel.querySelector("#practice")?.addEventListener("click", startPractice);
  panel.querySelector("#today")?.addEventListener("click", backToToday);
  panel.querySelector("#share")?.addEventListener("click", async () => {
    const t = today(run.mode);
    const outcome = await t.daily.share(shareInput(t));
    toast(outcome === "failed" ? "Couldn't copy, sorry" : outcome === "copied" ? "Copied to clipboard" : "Shared");
  });
}

/** The rules, below the game. Open until the player has finished a daily run once. */
function howToPlay(): string {
  const open = daily.streak().best === 0 ? " open" : "";
  return `<details class="card how"${open}>
      <summary><h2>How to play</h2></summary>
      <ol>
        <li>You start in a city. Two boarding passes offer two other places.</li>
        <li>Pick the one that is <strong>closer</strong>, in a straight line over the globe: as the crow flies.</li>
        <li>Right, and you fly there: it becomes the city for the next question. One wrong answer ends the trip.</li>
        <li>Your score is how many legs you fly. Tap the globe to pin where you think places are; only you see the pins.</li>
      </ol>
      <p>Everyone gets the same trip each day, and a new one starts at midnight UTC.
        <strong>Normal</strong> shows country borders, <strong>Hard</strong> hides them and asks tougher pairs,
        and <strong>Tourist</strong> uses famous landmarks instead of cities. Practice runs are for fun and don't count.</p>
    </details>`;
}

/** "2026-12-19" (a UTC day) as "19 Dec". */
function dateLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The map readout in the globe's corner: where the trip is now. */
function setCoords(c: City): void {
  const el = app.querySelector<HTMLElement>("#coords");
  if (!el) return;
  const lat = `${Math.abs(c.lat).toFixed(2)}° ${c.lat >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(c.lon).toFixed(2)}° ${c.lon >= 0 ? "E" : "W"}`;
  el.innerHTML = `<span class="where">${esc(c.name)}</span><span class="mono">${lat}  ${lon}</span>`;
}

function updateFooter(): void {
  const streak = today(run.mode).daily.streak();
  const el = app.querySelector("#days");
  if (el) el.textContent = `Days in a row ${streak.current} · Best ${streak.best}`;
}

/** The "How you did today" card: percentile, curve of today's streaks, and the top 10. */
async function loadBoard(t: Today): Promise<void> {
  const board = await t.daily.board({ order: BOARD_ORDER, limit: 10, dist: true });
  const el = app.querySelector<HTMLElement>("#board"); // look it up after the await
  // Not during the last reveal, and not if the player switched mode meanwhile.
  if (!el || !board || board.total === 0 || t.run.busy || run.mode !== t.mode) return;

  const mine = score(t.run);
  const { dist, rank, total } = board;
  // An older API sends no distribution: fall back to rank, which ignores ties.
  const pct = dist ? percentBetter(dist, mine, rank !== null) : rank !== null && total > 1 ? Math.floor((100 * (total - rank)) / (total - 1)) : null;
  const mid = dist ? median(dist) : null;

  const headline =
    pct === null
      ? `<p class="first">You're the first to finish today. Come back later to see how you compare.</p>`
      : `<p class="pct"><span class="pct-label">Better than</span> <span class="hero">${pct}%</span> <span class="pct-label">of players today</span></p>`;
  const facts = [rank ? `You're #${rank} of ${total}` : "", mid !== null ? `median streak ${mid}` : ""].filter(Boolean).join(" · ");
  const chart = dist && playersIn(dist) >= 3 ? `<figure class="dist">${distributionChart(dist, mine)}</figure>${distributionTable(dist, mine)}` : "";

  const me = nickname ? `${nickname} (you)` : "You";
  const rows = board.top.map((row, i) => boardRow(i + 1, row.you ? me : (row.name ?? "Player"), row.score, row.you));
  if (rank && !board.top.some((row) => row.you)) rows.push(`<li class="gap" aria-hidden="true">⋯</li>`, boardRow(rank, me, mine, true));

  el.hidden = false;
  el.innerHTML = `
    <h2>How you did today${t.mode === "normal" ? "" : ` · ${MODES[t.mode].label}`}</h2>
    ${headline}
    ${facts ? `<p class="muted facts">${facts}</p>` : ""}
    ${chart}
    <h3>Longest trips</h3>
    <ol class="board">${rows.join("")}</ol>
    <form class="nick" id="nick">
      <label for="nick-input">Your name on the board <span class="muted">(optional, shown to everyone)</span></label>
      <div class="row">
        <input id="nick-input" maxlength="${NAME_MAX}" placeholder="Player" autocomplete="nickname" enterkeyhint="done" spellcheck="false" value="${esc(nickname ?? "")}" />
        <button type="submit" class="secondary">Save</button>
      </div>
    </form>`;
  const figure = el.querySelector<HTMLElement>("figure.dist");
  if (figure && dist) attachReadout(figure, dist, mine);
  el.querySelector<HTMLFormElement>("#nick")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = el.querySelector<HTMLInputElement>("#nick-input")!;
    void saveNickname(input.value);
  });
}

function boardRow(rank: number, name: string, streak: number, you: boolean): string {
  return `<li class="${you ? "you" : ""}"><span class="rank">${rank}.</span><span class="who">${esc(name)}</span><span class="mono">🔥 ${streak}</span></li>`;
}

/**
 * Save the nickname on this device and put it on today's boards: the API shows the name a
 * player sent last, so the finished score is sent again with it (the best score is unchanged).
 */
async function saveNickname(raw: string): Promise<void> {
  const next = raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || null;
  if (next === nickname) return;
  nickname = next;
  writeJson(NAME_KEY, nickname);
  const finished = Object.values(todays).filter((t) => t.daily.result<Result>() !== null);
  const sent = await Promise.all(finished.map((t) => t.daily.submit(score(t.run), { name: nickname ?? undefined })));
  toast(sent.some(Boolean) || finished.length === 0 ? (nickname ? `Saved as ${nickname}` : "Name removed") : "Saved here; the board is offline");
  const current = todays[run.mode];
  if (current) void loadBoard(current);
}

let toastTimer: number | undefined;
function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "toast", textContent: message });
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2000);
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Keys 1 and 2 (or the arrow keys) pick on a keyboard.
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || run.busy || over(run)) return;
  if (event.key === "1" || event.key === "ArrowLeft") pick(0);
  if (event.key === "2" || event.key === "ArrowRight") pick(1);
});

setInterval(() => {
  const el = document.querySelector("#countdown");
  if (el) el.textContent = daily.countdown();
}, 1000);

renderShell();
enterToday();
