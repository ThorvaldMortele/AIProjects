/**
 * Statlas: the geography roguelite. A port of the original single-file build
 * (made for the ship-a-thon weekend) onto the shared setup. The game, its
 * rules, numbers, text and look are unchanged.
 *
 * This is a run-based game, not a daily puzzle: every run is random and you
 * can play as many as you like. Around the game it uses the shared pieces:
 * the play ping, a finish ping and a score submit per run (rounds cleared),
 * spoiler-free share text and today's best runs.
 *
 * The game was first called Atlas: its folder, Worker, game id and storage keys keep that
 * name, so scores and settings carry over.
 */
import "@ship/daily/theme.css";
import "@fontsource-variable/rubik/wght.css";
import "./style.css";
import { config, embedded, moreGamesCard, ping, setup, share, shareText, type Board } from "@ship/daily";
import {
  ALL, BOON, BOSS, CN, CONT_KEYS, CONTRACT, EXP, HAZ, PCS, PER, RAR, RNAME, ROUTES, STAT_KEYS, STATS, TUT,
  cc, fmt, short, type BoonKey, type BossKey, type Cont, type Country, type HazKey, type Lesson, type PcKey, type RouteKey, type Stat,
} from "./data";
import { CG, mutedBySite, runWon, setPlaying, startSdk } from "./crazygames";
import { adj, has, matches, subsets } from "./rules";

const TITLE = "Statlas";
const GAME = "atlas";
/** True inside another page's frame (the itch.io build): links to other sites open in a new tab. */
const EMBEDDED = embedded();
/**
 * The game's home: share links point here, wherever the page was opened (see also index.html).
 * Not on CrazyGames: they don't allow links to a playable version elsewhere.
 */
const SITE = CG ? "" : "https://playstatlas.com";

// Sends a "play" ping. Never blocks, works offline. The CrazyGames build is always offline: it then
// stores and sends no player id, so it needs no privacy notice there. Their dashboard has the numbers.
const daily = setup({ game: GAME, title: TITLE, launch: "2026-12-19", url: SITE, apiUrl: CG ? "" : undefined });

// ---------------------------------------------------------------- GAME
type Phase = "title" | "blind" | "play" | "scoring" | "shop" | "lesson" | "over" | "win";
type Modal = "help" | "credits" | "end" | "lock" | null;
interface Req {
  k: RouteKey;
  done: boolean;
  pts: number | null;
  combo?: boolean;
  detour?: boolean;
}
interface State {
  ph: Phase;
  learner: boolean;
  ante: number;
  rd: number;
  money: number;
  rev: Record<string, 1>;
  seen: Record<string, 1>;
  post: string | null;
  draw: string[];
  hand: string[];
  sel: string[];
  played: string[];
  total: number;
  barrier: number;
  req: Req[];
  disc: number;
  hs: number;
  hb: number;
  stat: Stat;
  stat2: Stat | null;
  boon: BoonKey | null;
  haz: HazKey | BossKey | null;
  mc: Cont;
  mc2: Cont;
  hazOff: boolean;
  pcs: PcKey[];
  shop: { id: PcKey; sold: number }[];
  reroll: number;
  pay: { base: number; prec: number; interest: number; left: number } | null;
  log: { n: string; pts: number; lines: [string, string][] } | null;
  flash: string | null;
  pop: string | null;
  notes: boolean;
  amnesty: boolean;
  stamp: boolean;
  pardon: boolean;
  first: boolean;
  best: { n: string; d: number | null };
  toast: string | null;
  cleared: number;
  combos: number;
  detours: number;
  detRound: boolean;
  tut: number | null;
  modal: Modal;
  why: string;
  fresh: string[];
}

let muted = false,
  prefLearn = false,
  newcomer = CG;
try {
  muted = localStorage.getItem("atlas-mute") === "1";
  if (localStorage.getItem("atlas-tut")) newcomer = false;
} catch {
  /* storage blocked */
}
/** The player finished a lesson, left the tutorial or started a run: from now on, open on the menu. */
function notNew(): void {
  if (!newcomer) return;
  newcomer = false;
  try {
    localStorage.setItem("atlas-tut", "1");
  } catch {
    /* storage blocked */
  }
}
const fresh = (): State => ({
  ph: "title", learner: prefLearn, ante: 0, rd: 0, money: 4, rev: {}, seen: {}, post: null, draw: [], hand: [], sel: [], played: [],
  total: 0, barrier: 0, req: [], disc: 4, hs: 5, hb: 0, stat: "pop", stat2: null, boon: null, haz: null, mc: "AF", mc2: "AS",
  hazOff: false, pcs: [], shop: [], reroll: 2, pay: null, log: null, flash: null, pop: null, notes: false, amnesty: false,
  stamp: false, pardon: false, first: true, best: { n: "", d: null }, toast: null, cleared: 0, combos: 0, detours: 0,
  detRound: false, tut: null, modal: null, why: "", fresh: [],
});
let S: State = fresh();

const hz = () => (S.hazOff ? null : S.haz);
const T = (): Lesson | null => (S.tut != null ? TUT[S.tut]! : null);
const show = (k: keyof Lesson["show"]) => !T() || !!T()!.show[k];
const fog = () => hz() === "fog" && S.ph !== "blind";
// Runs are random on purpose: nothing here must match across players (rule 2 covers daily content only).
const shuffle = <X>(a: X[]): X[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};
const pick = <X>(a: readonly X[]): X => a[Math.floor(Math.random() * a.length)]!;
const rank = (x: Country, s: Stat) => (hz() === "brain" ? 198 - x.rk[s] : x.rk[s]);
const shown = (iso: string, s: Stat) => S.learner || !!S.rev[iso + s] || (s === S.stat && (S.boon === "guide" || S.notes));
function cardPts(x: Country): number {
  let p = rank(x, S.stat);
  if (hz() === "double" && S.stat2) p = Math.round((p + rank(x, S.stat2)) / 2);
  if (hz() === "inflation") p += 8;
  if (S.boon === "island" && x.isl) p = Math.ceil(p / 2);
  if (S.boon === "home" && has(x, S.mc)) p = Math.max(0, p - 10);
  if (hz() === "toll" && has(x, S.mc2)) p *= 2;
  return p;
}
const matchSet = (cs: Country[]) => S.req.map((r, i) => (!r.done && matches(r.k, cs) ? i : -1)).filter((i) => i >= 0);
const connects = (cs: Country[]) => {
  const pm = S.post ? cc(S.post) : null;
  return show("post") && !!pm && cs.some((x) => adj(x, pm) || x.c.some((c) => pm.c.includes(c)));
};
function routePts(ks: RouteKey[], cs: Country[]) {
  const lines: [string, string][] = [];
  const per = cs.map(cardPts);
  let sum = per.reduce((a, b) => a + b, 0);
  const border = ks.some((k) => ROUTES[k][2]);
  if (S.amnesty) {
    const m = Math.max(...per);
    sum -= m;
    lines.push(["Amnesty", "−" + m]);
  }
  if (S.stamp) {
    sum -= 15;
    lines.push(["Postage Stamp", "−15"]);
  }
  if (border && S.boon === "open") {
    sum -= 25;
    lines.push(["Open Borders", "−25"]);
  }
  if (border && hz() === "closed") {
    const a = Math.round(sum * 0.25);
    sum += a;
    lines.push(["Closed Borders", "+" + a]);
  }
  if (connects(cs)) {
    const d = S.boon === "express" ? 40 : 15;
    sum -= d;
    lines.push(["Postmark connection", "−" + d]);
  }
  return { per, sum: Math.max(0, sum), lines };
}
const detourCost = () => {
  const o = S.req.find((r) => !r.done);
  return o ? (S.pardon ? 0 : 30 * ROUTES[o.k][1] * (S.detours + 1)) : 0;
};
/** One Detour per round, unless a Pardon pays for another. */
const canDetour = () => show("detour") && (!S.detRound || S.pardon) && S.req.some((r) => !r.done) && S.total + detourCost() <= S.barrier;
function canContinue(): boolean {
  if (subsets(S.hand).some((s) => matchSet(s.map(cc)).length)) return true;
  if (S.disc > 0 && S.draw.length) return true;
  if (canDetour()) return true;
  if (S.pcs.some((id) => ["visa", "second", "pardon", "golden"].includes(id))) return true;
  // A higher barrier only helps when it makes a Detour affordable.
  if (!S.detRound && S.pcs.includes("passport")) return true;
  return false;
}

// ---------- sound and effects ----------
let AC: AudioContext | null = null;
function snd(type: string, step = 0): void {
  if (muted || mutedBySite()) return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    AC = AC || new Ctx();
    if (AC.state === "suspended") void AC.resume();
    const t = AC.currentTime;
    const N: [number, number][] =
      ({
        tick: [[620, 0.04]],
        pop: [[523 * Math.pow(1.0595, step * 2), 0.08]],
        deal: [[330, 0.03]],
        good: [[523, 0.1], [659, 0.1], [784, 0.22]],
        bad: [[196, 0.22], [147, 0.4]],
        wombo: [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.32]],
        coin: [[988, 0.06], [1319, 0.14]],
      } as Record<string, [number, number][]>)[type] || [];
    let o = 0;
    for (const [f, d] of N) {
      const os = AC.createOscillator(),
        g = AC.createGain();
      os.type = type === "bad" ? "sawtooth" : "triangle";
      os.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + o);
      g.gain.exponentialRampToValueAtTime(0.13, t + o + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + o + d);
      os.connect(g).connect(AC.destination);
      os.start(t + o);
      os.stop(t + o + d + 0.03);
      o += d * 0.85;
    }
  } catch {
    /* no audio */
  }
}
const FX = document.getElementById("fx")!;
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
function banner(t: string, sub?: string): void {
  const d = document.createElement("div");
  d.className = "banner";
  d.innerHTML = t + (sub ? `<small>${sub}</small>` : "");
  FX.appendChild(d);
  setTimeout(() => d.remove(), 1700);
}
function confetti(): void {
  if (calm()) return;
  const cols = ["#ffd84a", "#ff5a3c", "#3fd69b", "#2f8cff", "#7b47c9", "#fff"];
  for (let i = 0; i < 70; i++) {
    const s = document.createElement("i");
    s.className = "conf";
    s.style.left = Math.random() * 100 + "vw";
    s.style.background = pick(cols);
    s.style.animationDuration = 1.2 + Math.random() * 1.4 + "s";
    s.style.animationDelay = Math.random() * 0.3 + "s";
    FX.appendChild(s);
    setTimeout(() => s.remove(), 3000);
  }
}
function shake(): void {
  if (calm()) return;
  document.body.classList.remove("shake");
  void document.body.offsetWidth;
  document.body.classList.add("shake");
  const f = document.createElement("div");
  f.className = "redflash";
  FX.appendChild(f);
  setTimeout(() => f.remove(), 600);
}

// ---------- rules ----------
function newRound(): void {
  const L = T();
  S.hazOff = false;
  S.ph = "blind";
  S.pay = null;
  S.first = true;
  S.notes = false;
  S.amnesty = false;
  S.stamp = false;
  S.detRound = false;
  S.stat2 = null;
  if (L) {
    S.stat = L.stat;
    S.boon = L.boon || null;
    S.haz = L.haz || null;
    S.req = L.req.map((k) => ({ k, done: false, pts: null }));
    S.barrier = L.bar;
    return startRound();
  }
  S.stat = pick(STAT_KEYS);
  S.boon = pick(Object.keys(BOON) as BoonKey[]);
  S.haz = S.rd === 2 ? pick(Object.keys(BOSS) as BossKey[]) : pick(Object.keys(HAZ) as HazKey[]);
  S.mc = pick(CONT_KEYS);
  S.mc2 = pick(CONT_KEYS.filter((k) => k !== S.mc));
  if (S.haz === "double") S.stat2 = pick(STAT_KEYS.filter((s) => s !== S.stat));
  setReq();
}
function setReq(): void {
  const list = CONTRACT[S.ante]![S.rd]!.slice();
  if (hz() === "heavy") {
    const extra = (["b3", "lone", "b2", "nb", "mix3", "isl2"] as RouteKey[]).find((k) => !list.includes(k));
    if (extra) list.push(extra);
  }
  S.req = list.map((k) => ({ k, done: false, pts: null }));
  const cards = list.reduce((a, k) => a + ROUTES[k][1], 0);
  S.barrier = Math.round(cards * PER[S.ante]![S.rd]! * (hz() === "avalanche" ? 0.85 : 1));
}
function startRound(): void {
  const L = T();
  S.disc = L ? (L.disc ?? 0) : 5 + (S.boon === "visas" ? 2 : 0) - (hz() === "customs" ? 2 : 0);
  S.hs = 5 + S.hb + (S.boon === "suitcase" ? 2 : 0) - (hz() === "tight" ? 1 : 0);
  S.total = 0;
  S.sel = [];
  S.played = [];
  S.log = null;
  S.hand = [];
  if (L) {
    S.hand = L.hand.slice();
    S.draw = shuffle(ALL.filter((i) => !L.hand.includes(i) && !(L.draw || []).includes(i))).concat((L.draw || []).slice().reverse());
    S.fresh = S.hand.slice();
  } else {
    S.draw = shuffle(ALL.slice());
    fill();
  }
  S.ph = "play";
  if (!canContinue()) S.modal = "lock";
  snd("deal");
}
function fill(): void {
  while (S.hand.length < S.hs && S.draw.length) {
    const i = S.draw.pop()!;
    S.hand.push(i);
    S.fresh.push(i);
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm() ? ms / 4 : ms));

async function play(): Promise<void> {
  if (S.ph !== "play") return;
  const cs = S.sel.map(cc);
  const ms = matchSet(cs);
  if (!ms.length) return;
  const ks = ms.map((i) => S.req[i]!.k);
  S.ph = "scoring";
  S.played = S.sel.slice();
  S.hand = S.hand.filter((i) => !S.sel.includes(i));
  S.sel = [];
  const P = routePts(ks, cs);
  let run = 0;
  const log: NonNullable<State["log"]> = { n: ks.map((k) => ROUTES[k][0]).join(" + "), pts: 0, lines: [] };
  S.log = log;
  draw();
  await wait(380);
  for (let j = 0; j < cs.length; j++) {
    const x = cs[j]!;
    if (hz() !== "blackout") {
      S.rev[x.iso + S.stat] = 1;
      if (S.stat2) S.rev[x.iso + S.stat2] = 1;
    }
    run += P.per[j]!;
    log.pts = run;
    S.flash = x.iso;
    S.pop = "+" + P.per[j];
    snd("pop", j);
    draw();
    await wait(500);
  }
  S.flash = null;
  S.pop = null;
  for (const l of P.lines) {
    log.lines.push(l);
    log.pts = Math.max(0, log.pts + (+l[1].replace("−", "-") || 0));
    snd("tick");
    draw();
    await wait(380);
  }
  log.pts = P.sum;
  S.amnesty = false;
  S.stamp = false;
  S.first = false;
  ms.forEach((i, n) => {
    const r = S.req[i]!;
    r.done = true;
    r.pts = n ? 0 : P.sum;
    r.combo = ms.length > 1;
  });
  S.total += P.sum;
  cs.forEach((x) => (S.seen[x.iso] = 1));
  S.post = cs[cs.length - 1]!.iso;
  if (ms.length > 1) {
    S.combos++;
    S.money += 2;
    snd("wombo");
    banner("Wombo combo!", ks.map((k) => ROUTES[k][0]).join(" + ") + " · +$2");
    confetti();
  }
  if (S.total > S.barrier) {
    draw();
    await wait(300);
  } else if (S.total > S.barrier * 0.85 && S.req.some((r) => !r.done)) shake();
  draw();
  await wait(ms.length > 1 ? 1300 : 800);
  S.played = [];
  endCheck();
}
function detour(): void {
  if (S.ph !== "play" || !canDetour()) return;
  const r = S.req.find((x) => !x.done)!;
  const pen = detourCost();
  r.done = true;
  r.pts = pen;
  r.detour = true;
  S.total += pen;
  S.first = false;
  S.detRound = true;
  if (S.pardon) {
    S.pardon = false;
    S.toast = "Pardon used: free Detour";
  } else {
    S.detours++;
    S.toast = "Detour: +" + pen + " points. Next one costs more.";
  }
  snd("tick");
  endCheck();
}
function endCheck(): void {
  if (S.total > S.barrier) {
    S.ph = "over";
    S.why = `${S.total} points against a barrier of ${S.barrier}.`;
    S.log = null;
    snd("bad");
    shake();
    return draw();
  }
  if (S.req.every((r) => r.done)) {
    const L = T();
    if (L) {
      snd("good");
      confetti();
      S.ph = "lesson";
      notNew();
      return draw();
    }
    const left = S.barrier - S.total,
      pct = left / S.barrier;
    const prec = pct <= 0.1 ? 3 : pct <= 0.25 ? 2 : 1;
    const interest = Math.min(5, Math.floor(S.money / 5));
    S.pay = { base: 3 + (S.rd === 2 ? 2 : 0), prec, interest, left };
    S.money += S.pay.base + prec + interest;
    S.cleared++;
    if (S.best.d === null || left < S.best.d) S.best = { n: EXP[S.ante] + " " + RNAME[S.rd], d: left };
    snd("good");
    confetti();
    if (S.ante === 2 && S.rd === 2) S.ph = "win";
    else {
      S.ph = "shop";
      S.reroll = 2;
      stock();
    }
  } else {
    fill();
    S.ph = "play";
    S.log = null;
    if (!canContinue()) {
      S.modal = "lock";
      snd("bad");
    }
  }
  draw();
}
function discard(): void {
  if (!S.sel.length || !S.disc || S.ph !== "play") return;
  S.hand = S.hand.filter((i) => !S.sel.includes(i));
  S.sel = [];
  S.disc--;
  fill();
  snd("deal");
  if (!canContinue()) S.modal = "lock";
  draw();
}
function roll(): PcKey {
  const tot = Object.values(RAR).reduce((a, r) => a + r[1], 0);
  let x = Math.random() * tot;
  let rar = "common";
  for (const k in RAR) {
    x -= RAR[k as keyof typeof RAR][1];
    if (x < 0) {
      rar = k;
      break;
    }
  }
  return pick((Object.keys(PCS) as PcKey[]).filter((id) => PCS[id][2] === rar));
}
function stock(): void {
  const s = new Set<PcKey>();
  let g = 0;
  while (s.size < 3 && g++ < 50) s.add(roll());
  S.shop = [...s].map((id) => ({ id, sold: 0 }));
}
function next(): void {
  S.rd++;
  if (S.rd > 2) {
    S.rd = 0;
    S.ante++;
  }
  newRound();
  draw();
}
function usePc(n: number): void {
  const id = S.pcs[n];
  if (!id) return;
  const w = PCS[id][4];
  if (w === "blind" && S.ph !== "blind") return toast("Use it before the round starts.");
  if (w === "play" && S.ph !== "play") return toast("Use it during a round.");
  if (w === "early" && !(S.ph === "blind" || (S.ph === "play" && S.first))) return toast("Use it before your first route.");
  if (id === "diplomat") {
    S.hazOff = true;
    if (S.haz === "heavy" || S.haz === "avalanche") setReq();
  } else if (id === "revise") {
    const o = S.stat;
    S.stat = pick(STAT_KEYS.filter((s) => s !== o && s !== S.stat2));
  } else if (id === "visa") S.disc += 2;
  else if (id === "notes") S.notes = true;
  else if (id === "amnesty") S.amnesty = true;
  else if (id === "stamp") S.stamp = true;
  else if (id === "pardon") S.pardon = true;
  else if (id === "second") {
    S.draw = shuffle(S.draw.concat(S.hand));
    S.hand = [];
    S.sel = [];
    fill();
  } else if (id === "passport") S.barrier = Math.round(S.barrier * 1.15);
  else if (id === "golden") {
    S.hb++;
    if (S.ph === "play") {
      S.hs++;
      fill();
    }
  }
  S.pcs.splice(n, 1);
  snd("coin");
  if (S.modal === "lock" && canContinue()) S.modal = null;
  else if (S.ph === "play" && !canContinue()) S.modal = "lock"; // the postcard didn't help
  draw();
}
function toast(t: string): void {
  S.toast = t;
  draw();
}
function startRun(): void {
  daily.start();
  notNew();
  S = fresh();
  resetRunEnd();
  newRound();
}
function startTut(i: number): void {
  daily.start();
  S = fresh();
  S.tut = i;
  S.learner = !!TUT[i]!.learn || prefLearn;
  newRound();
}

// ---------- view ----------
const LOGO = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffd84a"/><g fill="none" stroke="#10232a" stroke-width="2"><circle cx="20" cy="20" r="17"/><ellipse cx="20" cy="20" rx="7" ry="17"/><path d="M3 20h34M6 11h28M6 29h28"/></g></svg>`;
const modTxt = (m: Cont, t: string) => t.replace("{C}", CN[m]);
const FL: Record<string, string> = {};
const flag = (iso: string) => (FL[iso] ? `<img src="${FL[iso]}" alt="">` : iso);
function card(iso: string, cls = "", i?: number, delay?: number): string {
  const x = cc(iso),
    f = fog();
  const k = f ? "FOG" : x.c[0]!;
  const two = !f && x.c[1];
  const sh = shown(iso, S.stat);
  const r = rank(x, S.stat);
  const seal = sh
    ? `<div class="seal"><small>${STATS[S.stat]}</small><b>#${r}</b><em>${fmt[S.stat](x[S.stat])}</em></div>`
    : `<div class="seal hid"><small>${STATS[S.stat]}</small><b>?</b><em>rank hidden</em></div>`;
  const rest = STAT_KEYS.filter((s) => s !== S.stat)
    .map((s) => {
      const v = shown(iso, s);
      const rr = rank(x, s);
      return `<li${s === S.stat2 ? ' class="s2"' : ""}><span>${short[s]}</span><i style="--w:${v ? Math.round(((198 - rr) / 197) * 100) : 0}%"></i><b>${v ? "#" + rr : "?"}</b></li>`;
    })
    .join("");
  const fr = S.fresh.includes(iso);
  const st: string[] = [];
  if (two) st.push(`--c2:var(--${x.c[1]})`);
  if (fr && delay != null) st.push(`animation-delay:${delay * 70}ms`);
  const classes = ["card", "c-" + k, two ? "c2" : "", cls, fr ? "deal" : "", S.flash === iso ? "flash" : ""].filter(Boolean).join(" ");
  const pop = S.flash === iso && S.pop ? ` data-pop="${S.pop}"` : "";
  const foot = f ? "Borders hidden" : x.isl ? "Island nation · no land borders" : (x.ll ? "Landlocked · " : "") + x.wb + " land border" + (x.wb === 1 ? "" : "s");
  return `<button class="${classes}"${st.length ? ` style="${st.join(";")}"` : ""}${pop}${i != null ? ` data-a="pick" data-i="${iso}"` : ' tabindex="-1"'} aria-label="${x.name}${sh ? ", rank " + r : ""}">
 <div class="top"><span class="flag">${flag(iso)}</span><span class="ct">${f ? "???" : x.c.map((c) => CN[c]).join("<br>")}</span></div>
 <div class="nm">${x.name}</div>${seal}<ul>${rest}</ul><div class="foot">${foot}</div></button>`;
}
function hud(): string {
  const L = T();
  return `<header class="hud"><span class="logo">${LOGO}${TITLE}</span><span class="where">${L ? "Tutorial " + (S.tut! + 1) + " of " + TUT.length + " · " + L.t : "Expedition " + (S.ante + 1) + " of 3 · " + EXP[S.ante] + " · " + RNAME[S.rd] + " round"}</span><span class="sp"></span>
 ${L ? "" : `<label class="tog"><input type="checkbox" id="learner" data-a="learn" ${S.learner ? "checked" : ""}> Learner mode</label>`}<span class="money" id="money">$${S.money}</span>
 <button class="icon" data-a="mute" aria-label="${muted ? "Sound on" : "Sound off"}" title="${muted ? "Sound on" : "Sound off"}">${muted ? "♪̸" : "♪"}</button><button class="icon" data-a="help" aria-label="How to play">?</button>
 <button class="btn ghost" data-a="endask">${L ? "Leave tutorial" : "End run"}</button></header>`;
}
function mods(): string {
  if (!S.boon && !S.haz) return "";
  const b = S.boon && BOON[S.boon],
    isB = !!S.haz && S.haz in BOSS,
    h = S.haz && (isB ? BOSS[S.haz as BossKey] : HAZ[S.haz as HazKey]);
  return `<div class="mods">${b ? `<div class="mod boon"><small>Boon</small><b>${b[0]}</b>${modTxt(S.mc, b[1])}</div>` : ""}${h ? `<div class="mod haz${S.hazOff ? " off" : ""}"><small>${isB ? "Boss hazard" : "Hazard"}</small><b>${h[0]}</b>${modTxt(S.mc2, h[1])}${S.stat2 && !S.hazOff ? " (" + STATS[S.stat] + " + " + STATS[S.stat2] + ")" : ""}</div>` : ""}</div>`;
}
function pcRow(): string {
  return S.pcs.length
    ? `<div class="pcs"><span class="lbl">Postcards</span>${S.pcs.map((id, n) => `<button class="pc" style="--r:var(--${PCS[id][2]})" data-a="usepc" data-i="${n}"><b>Use ${PCS[id][0]}</b>${PCS[id][3]}</button>`).join("")}</div>`
    : "";
}
function reqList(hl: number[]): string {
  return `<ul class="reqs">${S.req.map((r, n) => `<li class="${r.done ? "done" : hl.includes(n) ? "match" : ""}"><span class="ck">${r.done ? "✓" : ""}</span><span class="rt">${ROUTES[r.k][0]}<small>${ROUTES[r.k][3]}</small></span><span>${r.pts != null ? (r.detour ? "detour +" + r.pts : r.combo && !r.pts ? "combo" : "+" + r.pts) : ""}</span></li>`).join("")}</ul>`;
}
function meter(): string {
  const p = (S.total / S.barrier) * 100;
  return `<div class="prog"><div class="nums"><b>${S.total}</b><span>/ ${S.barrier} points</span><em>${Math.max(0, S.barrier - S.total)} to spare</em></div><div class="bar"><i class="${p > 100 ? "bust" : p > 80 ? "warn" : ""}" style="width:${Math.min(100, p)}%"></i></div></div>`;
}
function vTitle(): string {
  const demo = ["BR", "IN", "NG", "CH", "US"];
  const keep = S.stat;
  S.stat = "pop";
  const fan = demo
    .map((d) => {
      const l = S.learner;
      S.learner = true;
      const h = card(d);
      S.learner = l;
      return h;
    })
    .join("");
  S.stat = keep;
  return `<div class="center hero"><div class="mark">${LOGO}</div><h1>${TITLE}</h1><p class="tag">The geography roguelite. 197 countries, every one ranked. Complete the routes, stay under the barrier, and learn the world as you go.</p>
 <div class="fan">${fan}</div>
 <div class="menu"><button class="btn hot big2" data-a="start">Start a run</button><button class="btn gold big2" data-a="tut">Tutorial</button><button class="btn ghost" data-a="help">How to play</button><button class="btn ghost" data-a="credits">Credits</button></div>
 <label class="tog" style="justify-content:center;margin-top:10px"><input type="checkbox" id="learner0" data-a="learn" ${S.learner ? "checked" : ""}> Learner mode (show every rank)</label>
 <p class="note">Ranks use Our World in Data and REST Countries figures; a few small states use estimates. See Credits for licences.</p>
 ${CG ? "" : `<p class="note"><a class="more" href="${esc(config.hubUrl)}"${EMBEDDED ? ' target="_blank" rel="noopener"' : ""}>More from ${esc(config.name)}</a></p>`}</div>`;
}
function vBlind(): string {
  const b = [0, 1, 2]
    .map((i) => {
      const now = i === S.rd,
        done = i < S.rd;
      const list = now ? S.req.map((r) => r.k) : CONTRACT[S.ante]![i]!;
      return `<div class="blind ${now ? "now" : done ? "done" : ""}"><h3>${RNAME[i]} round</h3>
  <div class="lbl">${now ? "Census: <b style='color:#fff'>" + STATS[S.stat] + "</b>" : done ? "Cleared" : i === 2 ? "Boss round" : "Upcoming"}</div>
  ${now ? `<div><span class="big">${S.barrier}</span> <span class="lbl">point barrier</span></div>` : ""}
  <div class="lbl">${list.map((k) => ROUTES[k][0]).join(" · ")}</div>${now ? mods() : ""}</div>`;
    })
    .join("");
  return (
    hud() +
    `<div class="center" style="max-width:1000px"><h2 style="font-size:42px">Expedition ${S.ante + 1}: ${EXP[S.ante]}</h2><div class="blinds">${b}</div>
 ${pcRow()}<p></p><button class="btn hot big2" data-a="go">Start ${RNAME[S.rd]} round</button></div>`
  );
}
function vPlay(): string {
  const busy = S.ph === "scoring";
  const cs = S.sel.map(cc);
  const ms = busy ? [] : matchSet(cs);
  const L = T();
  let calc: string;
  if (S.log)
    calc = `<div class="rname big">${S.log.n}</div><div class="ptsbig tick">${S.log.pts}</div><ul class="lines">${S.log.lines.map((l) => `<li><span>${l[0]}</span><span>${l[1]}</span></li>`).join("")}</ul>`;
  else if (cs.length) {
    if (!ms.length) calc = `<div class="rname big">No match</div><div class="lbl">These ${cs.length} cards don't complete an open route.</div>`;
    else {
      const ks = ms.map((i) => S.req[i]!.k);
      const known = cs.every((x) => shown(x.iso, S.stat) && (!S.stat2 || shown(x.iso, S.stat2)));
      const P = routePts(ks, cs);
      calc = `<div class="rname big">${ks.map((k) => ROUTES[k][0]).join(" + ")}</div><div class="lbl">${ms.length > 1 ? "Wombo combo: completes " + ms.length + " routes!" : known ? "Known points" : "Some ranks are hidden"}</div><div class="ptsbig">${known ? P.sum : "?"}</div>
   <ul class="lines">${P.lines.map((l) => `<li><span>${l[0]}</span><span>${l[1]}</span></li>`).join("")}</ul>`;
    }
  } else calc = `<div class="rname big">Pick countries</div><div class="lbl">Select cards that complete one of your routes. One play can complete two.</div>`;
  const selC = S.sel.map(cc);
  const hand = S.hand
    .map((i, n) => {
      const sel = S.sel.includes(i);
      const nb = show("glow") && !fog() && !sel && selC.some((y) => adj(y, cc(i)));
      return card(i, (sel ? "sel" : "") + (nb ? " nb" : ""), 1, n);
    })
    .join("");
  const route = S.played.length
    ? S.played.map((i) => card(i, "")).join("")
    : `<div>Lower is safer: rank #1 scores 1 point.${show("glow") ? "<br>Countries that border your selection glow green." : ""}</div>`;
  const pm = S.post
    ? `<div class="mini" style="--cc:var(--${fog() ? "FOG" : cc(S.post).c[0]})"><b class="flag" style="height:34px;padding:0">${flag(S.post)}</b><small>${cc(S.post).name}</small></div>`
    : `<div class="mini" style="opacity:.4"><b>?</b><small>None yet</small></div>`;
  const left = S.req.filter((r) => !r.done);
  const dc = detourCost();
  const can = canDetour();
  const dlabel = !left.length ? "Detour" : S.detRound && !S.pardon ? "Detour used this round" : S.total + dc > S.barrier ? `Detour too costly (+${dc})` : `Detour (+${dc})`;
  const coach = L ? `<div class="coach pop"><div class="step">Lesson ${S.tut! + 1} of ${TUT.length}</div><h3>${L.t}</h3><p>${L.x}</p></div>` : "";
  return (
    hud() +
    `<div class="game"><aside class="side">
 <div class="panel"><div class="lbl">This round's census</div><div class="statname big">${STATS[S.stat]}${S.stat2 && !S.hazOff ? " + " + STATS[S.stat2] : ""}</div>${meter()}${reqList(ms)}</div>
 ${show("mods") ? mods() : ""}
 <div class="panel calc">${calc}</div>
 <div class="counts"><div><span class="big">${left.length}</span>routes left</div><div>${show("disc") ? `<span class="big">${S.disc}</span>discards` : `<span class="big">${S.hs}</span>hand size`}</div></div>
 ${show("post") ? `<div class="panel post">${pm}<div><div class="lbl" style="color:#fff;font-weight:800">Postmark</div><div class="lbl">Share a border or continent with it to take ${S.boon === "express" ? 40 : 15} points off.</div></div></div>` : ""}
 </aside><section class="tablearea">${coach}${pcRow()}<div class="route">${route}</div><div class="hand">${hand}</div>
 <div class="actions"><button class="btn blue big2" data-a="play" ${busy || !ms.length ? "disabled" : ""}>Play route${S.sel.length ? " (" + S.sel.length + ")" : ""}</button>
 ${show("disc") ? `<button class="btn hot" data-a="disc" ${busy || !S.sel.length || !S.disc ? "disabled" : ""}>Discard${S.sel.length ? " (" + S.sel.length + ")" : ""}</button>` : ""}
 <button class="btn ghost" data-a="sortc" ${busy ? "disabled" : ""}>Sort</button>
 ${show("detour") ? `<button class="btn ghost" data-a="detour" ${busy || !can ? "disabled" : ""}>${dlabel}</button>` : ""}</div>
 <div class="hint">Deck: ${S.draw.length} cards${show("detour") ? " · Detours this run: " + S.detours : ""}</div></section></div>`
  );
}
function vShop(): string {
  const p = S.pay!;
  const items = S.shop
    .map((it, n) => {
      const c = PCS[it.id];
      return `<div class="item ${c[2]} ${it.sold ? "sold" : ""}" style="--r:var(--${c[2]})"><span class="rar">${RAR[c[2]][0]}</span><h3>${c[0]}</h3><p>${c[3]}</p><span class="price">$${c[1]}</span><button class="btn hot" data-a="buy" data-i="${n}" ${it.sold || S.money < c[1] || S.pcs.length >= 3 ? "disabled" : ""}>${it.sold ? "Bought" : "Buy"}</button></div>`;
    })
    .join("");
  return (
    hud() +
    `<div class="center" style="max-width:1000px"><h2 style="font-size:42px">Round cleared</h2><p class="lbl" style="font-size:18px">${p.left} points under the barrier</p>
 <div class="payout"><span>Round $${p.base}</span><span>Precision $${p.prec}</span><span>Interest $${p.interest}</span></div>
 <p class="lbl">Precision pays $3 within 10% of the barrier, $2 within 25%, otherwise $1. Wombo combos pay $2 on the spot.</p>
 <h2 style="font-size:30px;margin-top:22px">Post office</h2><div class="rarrow" style="justify-content:center;margin-top:8px">${(Object.keys(RAR) as (keyof typeof RAR)[]).map((k) => `<span style="--r:var(--${k});color:var(--ink)">${RAR[k][0]} ${RAR[k][1]}%</span>`).join("")}</div>
 <div class="shopgrid">${items}</div>
 <div class="actions"><button class="btn ghost" data-a="reroll" ${S.money < S.reroll ? "disabled" : ""}>Reroll $${S.reroll}</button><button class="btn hot big2" data-a="next">Next round</button></div>
 <p class="lbl">Postcards held: ${S.pcs.length}/3 ${S.pcs.map((id) => PCS[id][0]).join(", ")}</p></div>`
  );
}
function vLesson(): string {
  const last = S.tut === TUT.length - 1;
  return (
    hud() +
    `<div class="center hero"><h1 style="font-size:56px">Lesson ${S.tut! + 1} complete</h1>
 <p class="tag">${last ? "Between rounds you visit the post office. Postcards come in four rarities, from Common to Legendary, and you can hold three. You're ready for a real run." : "Next: " + TUT[S.tut! + 1]!.t + "."}</p>
 <div class="menu">${last ? `<button class="btn hot big2" data-a="start">Start your first run</button>` : `<button class="btn hot big2" data-a="tutnext">Next lesson</button>`}<button class="btn ghost" data-a="title">Main menu</button></div></div>`
  );
}
function vEnd(win: boolean): string {
  return `<div class="center hero"><div class="mark">${LOGO}</div><h1 style="font-size:64px">${win ? "Expedition complete" : "Run over"}</h1>
 <p class="tag">${win ? "You crossed all three expeditions." : S.why}</p>
 <div class="payout"><span>Rounds cleared ${S.cleared}</span><span>Wombo combos ${S.combos}</span><span>Closest finish ${S.best.d === null ? "none" : S.best.d + " under"}</span><span>Ranks revealed ${Object.keys(S.rev).length}</span></div>
 <div class="menu" style="margin-top:20px"><button class="btn hot big2" data-a="start">New run</button><button class="btn gold" data-a="share">Share run</button><button class="btn ghost" data-a="title">Main menu</button></div>
 ${boardView()}${CG ? "" : moreGamesCard(GAME)}</div>`;
}
function vModal(): string {
  if (!S.modal) return "";
  if (S.modal === "help")
    return `<div class="modal" data-a="close"><div class="sheet" role="dialog" aria-modal="true" aria-label="How to play"><h2>How to play</h2>
 <p>Every card is a real country, ranked from #1 (highest in the world) to #197 in four stats. Each round scores one stat, and a card scores its rank as points. Low is good.</p>
 <h3>Win a round</h3><p>Play every route the round asks for, one play at a time. Your total must stay at or under the barrier. Go over and the run ends.</p>
 <h3>Routes</h3><table>${Object.values(ROUTES).map((r) => `<tr><td><b>${r[0]}</b></td><td>${r[3]}</td></tr>`).join("")}</table>
 <h3>Wombo combo</h3><p>If one play fits two open routes, both are completed, the points count once and you earn $2.</p>
 <h3>Discards and Detours</h3><p>Discard up to your whole hand to draw new cards. If a route is impossible, a Detour skips it for a penalty. You get one Detour per round, and each one in a run costs more than the last.</p>
 <h3>Postmark</h3><p>The last country you play is the postmark. If your next route shares a border or continent with it, 15 points come off.</p>
 <h3>Boons, hazards and the post office</h3><p>Each round has one boon and one hazard; Summit rounds have a boss hazard. Between rounds, spend money on postcards: one-use effects in four rarities. Landing close to the barrier pays more.</p>
 <h3>Stuck?</h3><p>If no route can be made, you have no discards and no affordable Detour, the run ends automatically.</p>
 <div class="actions"><button class="btn hot" data-a="close">Got it</button></div></div></div>`;
  if (S.modal === "credits")
    return `<div class="modal" data-a="close"><div class="sheet" role="dialog" aria-modal="true" aria-label="Credits"><h2>Credits</h2>
 <h3>${TITLE}</h3><p>Game design and direction by Vincent.</p>
 <h3>Country data</h3>
 <p><b>Population, median age and GDP per person (PPP)</b> from <a href="https://ourworldindata.org" target="_blank" rel="noopener">Our World in Data</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Underlying sources: UN World Population Prospects and the World Bank.</p>
 <p><b>Area, continents, land borders and landlocked status</b> from <a href="https://github.com/mledoze/countries" target="_blank" rel="noopener">mledoze/countries</a> (REST Countries), made available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License (ODbL) 1.0</a>.</p>
 <p>Rankings are derived from these sources. A few values for small or partly recognised states are estimates.</p>
 <h3>Flags</h3><p><a href="https://github.com/catamphetamine/country-flag-icons" target="_blank" rel="noopener">country-flag-icons</a>, MIT License:</p>
 <div style="font-size:12px;background:#0000000a;border-radius:10px;padding:8px 12px"><p>(The MIT License)</p><p>Copyright (c) 2020 @catamphetamine &lt;purecatamphetamine@gmail.com&gt;</p><p>Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the 'Software'), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:</p><p>The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.</p><p>THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</p></div>
 <h3>Font</h3><p><a href="https://fonts.google.com/specimen/Rubik" target="_blank" rel="noopener">Rubik</a> by Hubert and Fischer, licensed under the <a href="https://openfontlicense.org" target="_blank" rel="noopener">SIL Open Font License 1.1</a>.</p>
 <div class="actions"><button class="btn hot" data-a="close">Close</button></div></div></div>`;
  if (S.modal === "end")
    return `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-label="End run"><h2>${T() ? "Leave the tutorial?" : "End this run?"}</h2><p>${T() ? "You can come back to it from the main menu." : "Your progress in this run will be lost."}</p>
 <div class="actions"><button class="btn ghost" data-a="close">Keep playing</button><button class="btn hot" data-a="endrun">${T() ? "Leave" : "End run"}</button></div></div></div>`;
  if (S.modal === "lock")
    return `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-label="No way forward"><h2>No way forward</h2><p>None of your cards complete an open route, you have no discards left, and a Detour is ${canDetour() ? "available" : "used up or would break the barrier"}. The expedition ends here.</p>
 <div class="actions"><button class="btn hot" data-a="locked">See results</button></div></div></div>`;
  return "";
}
const app = document.getElementById("app")!;
let tt: number | undefined;
function draw(): void {
  if ((S.ph === "over" || S.ph === "win") && S.tut == null) onRunEnd();
  setPlaying((S.ph === "play" || S.ph === "scoring") && !S.modal);
  const v =
    S.ph === "title" ? vTitle() : S.ph === "blind" ? vBlind() : S.ph === "shop" ? vShop() : S.ph === "lesson" ? vLesson() : S.ph === "over" ? vEnd(false) : S.ph === "win" ? vEnd(true) : vPlay();
  // Each draw replaces the page: keep where the player scrolled the hand and side panel (narrow frames).
  const at = [".hand", ".side"].map((q) => app.querySelector(q)).map((e) => [e?.scrollLeft ?? 0, e?.scrollTop ?? 0] as const);
  app.innerHTML = v + vModal() + (S.toast ? `<div class="toast" role="status">${S.toast}</div>` : "");
  [".hand", ".side"].forEach((q, n) => app.querySelector(q)?.scrollTo(...at[n]!));
  S.fresh = [];
  bumpMoney();
  if (S.toast) {
    clearTimeout(tt);
    tt = window.setTimeout(() => {
      S.toast = null;
      draw();
    }, 2200);
  }
}
let lastMoney: number | null = null;
const bumpMoney = () => {
  const m = document.getElementById("money");
  if (m && lastMoney !== null && S.money !== lastMoney) m.classList.add("bump");
  lastMoney = S.money;
};

app.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLElement>("[data-a]");
  if (!b || (b as HTMLButtonElement).disabled) return;
  const a = b.dataset.a,
    i = b.dataset.i ?? "";
  if (a === "learn") return;
  if (a === "close") {
    if (e.target !== b && b.classList.contains("modal")) return;
    S.modal = null;
  } else if (a === "help") S.modal = "help";
  else if (a === "credits") S.modal = "credits";
  else if (a === "mute") {
    muted = !muted;
    try {
      localStorage.setItem("atlas-mute", muted ? "1" : "0");
    } catch {
      /* storage blocked */
    }
  } else if (a === "endask") S.modal = "end";
  else if (a === "endrun") {
    S.modal = null;
    if (T()) {
      notNew();
      S = fresh();
    } else {
      S.ph = "over";
      S.why = "You ended the run in expedition " + (S.ante + 1) + ", " + RNAME[S.rd] + " round.";
    }
  } else if (a === "locked") {
    S.modal = null;
    S.ph = "over";
    S.why = "Stuck in expedition " + (S.ante + 1) + ", " + RNAME[S.rd] + " round: no route, discard or affordable Detour left.";
  } else if (a === "start") startRun();
  else if (a === "tut") startTut(0);
  else if (a === "tutnext") startTut(S.tut! + 1);
  else if (a === "title") {
    S = fresh();
  } else if (a === "go") startRound();
  else if (a === "pick") {
    if (S.ph !== "play") return;
    const k = S.sel.indexOf(i);
    if (k >= 0) S.sel.splice(k, 1);
    else if (S.sel.length < 5) S.sel.push(i);
    snd("tick");
  } else if (a === "play") return void play();
  else if (a === "disc") return discard();
  else if (a === "detour") return detour();
  else if (a === "sortc") S.hand.sort((x, y) => cc(x).c[0]!.localeCompare(cc(y).c[0]!) || cc(x).name.localeCompare(cc(y).name));
  else if (a === "usepc") return usePc(+i);
  else if (a === "buy") {
    const it = S.shop[+i]!;
    const c = PCS[it.id];
    if (it.sold || S.money < c[1] || S.pcs.length >= 3) return;
    S.money -= c[1];
    S.pcs.push(it.id);
    it.sold = 1;
    snd("coin");
  } else if (a === "reroll") {
    if (S.money < S.reroll) return;
    S.money -= S.reroll;
    S.reroll++;
    stock();
    snd("deal");
  } else if (a === "next") return next();
  else if (a === "share") return void shareRun();
  draw();
});
app.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.a === "learn") {
    prefLearn = S.learner = t.checked;
    draw();
  }
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && S.modal && S.modal !== "lock") {
    S.modal = null;
    draw();
  }
});

// Flags load after the first draw; the game works without them (cards show the ISO code).
fetch(import.meta.env.BASE_URL + "flags.json")
  .then((r) => r.json() as Promise<Record<string, string>>)
  .then((m) => {
    for (const k in m) FL[k] = URL.createObjectURL(new Blob([m[k]!], { type: "image/svg+xml" }));
    draw();
  })
  .catch(() => {});

// ---------- shared setup: finish ping, score, share, board ----------
// Score: rounds cleared in the run, 0 to 9. Higher is better.
const BOARD_ORDER = "desc" as const;
let runEnded = false;
let boardData: Board | null = null;

function resetRunEnd(): void {
  runEnded = false;
  boardData = null;
}
/** Once per finished run (not the tutorial): finish ping, submit, then today's board. Never blocks the UI. */
function onRunEnd(): void {
  if (runEnded) return;
  runEnded = true;
  if (S.ph === "win") runWon();
  void ping("finish", daily.day, GAME);
  void daily.submit(S.cleared, { data: { combos: S.combos, detours: S.detours, closest: S.best.d } }).then(loadBoard);
}
async function loadBoard(): Promise<void> {
  const b = await daily.board({ order: BOARD_ORDER, limit: 5 });
  if (!b || b.total === 0) return;
  boardData = b;
  if (S.ph === "over" || S.ph === "win") draw();
}
function boardView(): string {
  const b = boardData;
  if (!b) return "";
  return `<div class="panel board"><h3>Today's best runs</h3><ol>${b.top
    .map((row) => `<li class="${row.you ? "you" : ""}"><span>${esc(row.name ?? (row.you ? "You" : "Player"))}</span><span>${row.score}/9 rounds</span></li>`)
    .join("")}</ol>${b.rank ? `<p class="lbl">Your best today is #${b.rank} of ${b.total}</p>` : ""}</div>`;
}
/** Spoiler-free: rounds cleared out of 9, one square per round. */
function shareGrid(): string {
  const rows: string[] = [];
  for (let a = 0; a < 3; a++) {
    let row = "";
    for (let r = 0; r < 3; r++) {
      const n = a * 3 + r;
      row += n < S.cleared ? "🟩" : n === S.cleared && S.ph === "over" ? "🟥" : "⬜";
    }
    rows.push(row);
  }
  return rows.join(" ");
}
async function shareRun(): Promise<void> {
  const won = S.ph === "win";
  const text = shareText({ title: TITLE, score: `${S.cleared}/9 rounds${won ? " 🏆" : ""}`, grid: shareGrid(), url: SITE });
  const outcome = await share(text);
  toast(outcome === "failed" ? "Couldn't copy, sorry" : outcome === "copied" ? "Copied to clipboard" : "Shared");
}
// ---------------------------------------------------------------- END GAME

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// CrazyGames wants new players to land in gameplay, not on a menu: open on the first lesson.
if (newcomer) startTut(0);
draw();
void startSdk();
