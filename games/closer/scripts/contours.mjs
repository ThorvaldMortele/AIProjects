/**
 * Draws src/contours.svg: a seamless tile of topographic contour lines, used (very faintly)
 * as the page background. The shape is a sum of waves whose periods divide the tile, so the
 * lines meet up across the tile edges. Pure maths, no map data.
 *
 * Run it from the repo root when the pattern should change:
 *   npm install --prefix <some temp folder> d3-contour@4
 *   node games/closer/scripts/contours.mjs <that folder>/node_modules/d3-contour/dist/d3-contour.mjs
 */
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [d3ContourPath] = process.argv.slice(2);
if (!d3ContourPath) throw new Error("Pass the path of d3-contour/dist/d3-contour.mjs");
const { contours } = await import(pathToFileURL(d3ContourPath).href);

const TILE = 560; // px
const CELL = 8; // px per grid step
const PAD = 6; // grid steps past each edge, so the contour closing lines fall outside the tile
const N = TILE / CELL + 2 * PAD;

// [x frequency, y frequency, amplitude, phase], whole numbers of waves per tile.
const WAVES = [
  [1, 0, 1, 0.3],
  [0, 1, 1, 1.9],
  [1, 1, 0.8, 4.1],
  [1, -1, 0.7, 2.2],
  [2, 1, 0.45, 0.7],
  [1, 2, 0.45, 5.3],
  [3, -1, 0.25, 3.6],
  [2, -3, 0.2, 1.1],
];

const values = new Float64Array(N * N);
for (let j = 0; j < N; j++) {
  for (let i = 0; i < N; i++) {
    const x = ((i - PAD) * CELL) / TILE;
    const y = ((j - PAD) * CELL) / TILE;
    let v = 0;
    for (const [fx, fy, a, p] of WAVES) v += a * Math.sin(2 * Math.PI * (fx * x + fy * y) + p);
    values[j * N + i] = v;
  }
}

const levels = Array.from({ length: 13 }, (_, k) => -3 + k * 0.5);
// A ring as a compact path: whole pixels, relative steps, and no points in the middle of a straight run.
function ringPath(ring) {
  const pts = ring.map(([x, y]) => [Math.round((x - PAD) * CELL), Math.round((y - PAD) * CELL)]);
  const kept = pts.filter((p, i) => {
    const a = pts[i - 1];
    const b = pts[i + 1];
    return !a || !b || (b[0] - a[0]) * (p[1] - a[1]) !== (b[1] - a[1]) * (p[0] - a[0]);
  });
  const steps = kept.slice(1).map((p, i) => `${p[0] - kept[i][0]} ${p[1] - kept[i][1]}`);
  return `M${kept[0][0]} ${kept[0][1]}l${steps.join(" ").replace(/ -/g, "-")}z`;
}

const paths = contours()
  .size([N, N])
  .thresholds(levels)(values)
  .map((shape) => shape.coordinates.flat().map(ringPath).join(""))
  .filter(Boolean);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE} ${TILE}" width="${TILE}" height="${TILE}"><g fill="none" stroke="#000" stroke-width="1">${paths
  .map((d) => `<path d="${d}"/>`)
  .join("")}</g></svg>`;
writeFileSync(new URL("../src/contours.svg", import.meta.url), svg);
console.log(`contours.svg: ${paths.length} levels, ${svg.length} bytes`);
