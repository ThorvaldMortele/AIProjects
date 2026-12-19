/**
 * "How you compare" chart: a smoothed curve of today's best streaks, the part below the
 * player's streak shaded, a You marker, and a tap/hover readout with the exact count per
 * streak. A table view under it carries every number too.
 */
import { density, type Bucket } from "./stats";

const W = 320;
const H = 136;
const LEFT = 10;
const RIGHT = W - 10;
const TOP = 26;
const BASE = H - 22;

export function distributionChart(dist: readonly Bucket[], mine: number): string {
  const maxScore = Math.max(mine, ...dist.map((b) => b.score));
  const to = Math.max(5, maxScore + 1);
  const curve = density(dist, 0, to);
  const peak = Math.max(...curve.map((p) => p.y), 1e-9);
  const sx = (x: number) => LEFT + ((RIGHT - LEFT) * x) / to;
  const sy = (y: number) => BASE - ((BASE - TOP) * y) / peak;
  const line = curve.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
  const area = `${line}L${sx(to)},${BASE}L${sx(0)},${BASE}Z`;

  // Shade everything left of the player: the players they beat.
  const mineY = interpolate(curve, mine);
  const beaten = curve.filter((p) => p.x < mine);
  const beatArea = beaten.length
    ? `M${sx(0)},${BASE}${beaten.map((p) => `L${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("")}L${sx(mine).toFixed(1)},${sy(mineY).toFixed(1)}L${sx(mine).toFixed(1)},${BASE}Z`
    : "";

  const youX = sx(mine);
  const youY = sy(mineY);
  const anchor = youX < 60 ? "start" : youX > W - 60 ? "end" : "middle";
  const ticks = [...new Set([0, maxScore])]
    .map((t) => `<text class="tick" x="${sx(t)}" y="${H - 6}" text-anchor="${t === 0 ? "start" : "end"}">${t}</text>`)
    .join("");

  return `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Curve of today's best streaks, with yours at ${mine}">
      <path class="dist-area" d="${area}" />
      ${beatArea ? `<path class="dist-beat" d="${beatArea}" />` : ""}
      <path class="dist-line" d="${line}" />
      <line class="dist-base" x1="${LEFT}" x2="${RIGHT}" y1="${BASE}" y2="${BASE}" />
      <line class="dist-you" x1="${youX}" x2="${youX}" y1="${BASE}" y2="${youY}" />
      <circle class="dist-dot" cx="${youX}" cy="${youY}" r="4.5" />
      <text class="dist-label" x="${youX}" y="${Math.max(12, youY - 10)}" text-anchor="${anchor}">You · ${mine}</text>
      ${ticks}
      <text class="tick" x="${(LEFT + RIGHT) / 2}" y="${H - 6}" text-anchor="middle">streak</text>
      <line class="dist-cross" x1="0" x2="0" y1="${TOP - 8}" y2="${BASE}" visibility="hidden" />
    </svg>
    <div class="dist-tip" hidden></div>`;
}

/** Hover or tap anywhere on the plot: show the exact number of players at that streak. */
export function attachReadout(figure: HTMLElement, dist: readonly Bucket[], mine: number): void {
  const svg = figure.querySelector("svg");
  const tip = figure.querySelector<HTMLElement>(".dist-tip");
  const cross = figure.querySelector<SVGLineElement>(".dist-cross");
  if (!svg || !tip || !cross) return;
  const maxScore = Math.max(mine, ...dist.map((b) => b.score));
  const to = Math.max(5, maxScore + 1);
  const counts = new Map(dist.map((b) => [b.score, b.players]));

  const show = (event: PointerEvent) => {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    const score = Math.min(maxScore, Math.max(0, Math.round(((x - LEFT) / (RIGHT - LEFT)) * to)));
    const players = counts.get(score) ?? 0;
    const at = LEFT + ((RIGHT - LEFT) * score) / to;
    cross.setAttribute("x1", String(at));
    cross.setAttribute("x2", String(at));
    cross.setAttribute("visibility", "visible");
    tip.replaceChildren(
      Object.assign(document.createElement("strong"), { textContent: `${players} ${players === 1 ? "player" : "players"}` }),
      document.createTextNode(` streak ${score}${score === mine ? " (you)" : ""}`),
    );
    tip.hidden = false;
    const left = (at / W) * box.width;
    tip.style.left = `${Math.min(box.width - tip.offsetWidth / 2, Math.max(tip.offsetWidth / 2, left))}px`;
  };
  const hide = () => {
    tip.hidden = true;
    cross.setAttribute("visibility", "hidden");
  };
  svg.addEventListener("pointerdown", show);
  svg.addEventListener("pointermove", show);
  svg.addEventListener("pointerleave", hide);
}

/** The same numbers as a table, for screen readers and anyone who wants them exact. */
export function distributionTable(dist: readonly Bucket[], mine: number): string {
  const rows = [...dist]
    .sort((a, b) => b.score - a.score)
    .map((b) => `<tr class="${b.score === mine ? "you" : ""}"><td>${b.score}</td><td>${b.players}</td></tr>`)
    .join("");
  return `<details class="table-view"><summary>Show the numbers</summary>
      <table><thead><tr><th scope="col">Streak</th><th scope="col">Players</th></tr></thead><tbody>${rows}</tbody></table>
    </details>`;
}

function interpolate(curve: readonly { x: number; y: number }[], x: number): number {
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!;
    const b = curve[i]!;
    if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  }
  return curve.at(-1)?.y ?? 0;
}
