/**
 * Draws public/og.png: the 1200×630 preview image that chat apps and social sites show for a
 * flightdle.com link. It uses the game's own look: theme colours, the contour background, and the
 * globe drawn the way src/globe.ts draws it (same map data, same transparencies).
 *
 * Run it from the repo root when the image should change:
 *   npm install --prefix <some temp folder> @resvg/resvg-js@2
 *   node games/closer/scripts/og-image.mjs <that folder>/node_modules/@resvg/resvg-js
 * Text uses the theme's system fonts (Segoe UI and Cascadia Mono or Consolas on Windows), so
 * run it on Windows to get the same result.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import sharp from "sharp"; // comes with wrangler
import { feature } from "topojson-client";

const [resvgPath] = process.argv.slice(2);
if (!resvgPath) throw new Error("Pass the path of the @resvg/resvg-js package folder");
const { Resvg } = createRequire(import.meta.url)(resvgPath);

const here = (path) => new URL(path, import.meta.url);
const json = (path) => JSON.parse(readFileSync(path, "utf8"));

// Theme colours (packages/daily/src/theme.css).
const C = {
  bg: "#101216",
  surface: "#1a1d23",
  surface2: "#242830",
  border: "#2e333c",
  text: "#eceef1",
  muted: "#9aa1ab",
  accent: "#ffc83d",
  good: "#3ecf8e",
};
const SANS = "Segoe UI, system-ui, sans-serif";
const MONO = "Cascadia Mono, Consolas, monospace";

const W = 1200;
const H = 630;

// ---- map data, as src/globe.ts loads it

const unpack = (flat, scale) => {
  const points = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    x += flat[i];
    y += flat[i + 1];
    points.push([x / scale, y / scale]);
  }
  return points;
};
const landTopo = createRequire(import.meta.url)("world-atlas/land-110m.json");
const land = feature(landTopo, landTopo.objects.land);
const bordersData = json(here("../src/data/borders.json"));
const borders = { type: "MultiLineString", coordinates: bordersData.lines.map((l) => unpack(l, bordersData.scale)) };
const lakesData = json(here("../src/data/lakes.json"));
const lakes = { type: "MultiPolygon", coordinates: lakesData.polygons.map((p) => p.map((r) => unpack(r, lakesData.scale))) };

// ---- the scene: the pitch question, "Is Lagos closer to Paris or to Rio?", at the reveal,
// after a short trip up from Cape Town.

const P = {
  capeTown: [18.42, -33.92],
  nairobi: [36.82, -1.29],
  lagos: [3.38, 6.52],
  paris: [2.35, 48.86],
  rio: [-43.17, -22.91],
};
const km = (a, b) => Math.round((geoDistance(a, b) * 6371) / 10) * 10;
const fmt = (n) => `${n.toLocaleString("en-US")} km`;

const R = 300;
const CX = 880;
const CY = 330;
const projection = geoOrthographic().scale(R).translate([CX, CY]).rotate([4, -8]).precision(0.1);
const path = geoPath(projection);
const at = (p) => projection(p).map((n) => Math.round(n * 10) / 10);

// ---- pieces

const contours = readFileSync(here("../src/contours.svg"), "utf8").match(/<g[^>]*>([\s\S]*)<\/g>/)[1];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A label with a dark halo, as the globe draws its labels. */
function label(x, y, text, { size = 24, weight = 700, fill = C.text, family = SANS, anchor = "start" } = {}) {
  const attrs = `x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"`;
  return `<text ${attrs} fill="none" stroke="${C.bg}" stroke-width="6" stroke-linejoin="round">${esc(text)}</text>
  <text ${attrs} fill="${fill}">${esc(text)}</text>`;
}

function dot(p, color, r = 10) {
  const [x, y] = at(p);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="${C.bg}" stroke-width="3.5"/>`;
}

const leg = (a, b) => path({ type: "LineString", coordinates: [a, b] });

const lagosParis = km(P.lagos, P.paris);
const lagosRio = km(P.lagos, P.rio);
const [lx, ly] = at(P.lagos);
const [px, py] = at(P.paris);
const [rx, ry] = at(P.rio);

// The logo from src/main.ts, scaled up.
const logo = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 40})" fill="none" stroke-linecap="round">
  <circle cx="20" cy="20" r="17" fill="${C.surface2}" stroke="${C.muted}" stroke-width="1.6"/>
  <path d="M20 3c-9 5-9 29 0 34M20 3c9 5 9 29 0 34M3.5 20h33M6.5 11h27M6.5 29h27" stroke="${C.muted}" stroke-width="1" opacity="0.5"/>
  <path d="M9 27C12 12 25 7 31 14" stroke="${C.accent}" stroke-width="2.2" stroke-dasharray="0.01 4.2"/>
  <circle cx="9" cy="27" r="3.2" fill="${C.accent}" stroke="${C.bg}" stroke-width="1.5"/>
  <circle cx="31" cy="14" r="3.2" fill="${C.accent}" stroke="${C.bg}" stroke-width="1.5"/>
</g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <pattern id="contours" patternUnits="userSpaceOnUse" width="560" height="560">
    <g fill="none" stroke="${C.muted}" stroke-width="1">${contours}</g>
  </pattern>
  <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R * 1.14}">
    <stop offset="0.78" stop-color="${C.accent}" stop-opacity="0.16"/>
    <stop offset="1" stop-color="${C.accent}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="ocean" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R}" fx="${CX - R * 0.35}" fy="${CY - R * 0.4}">
    <stop offset="0" stop-color="${C.surface2}"/>
    <stop offset="1" stop-color="${C.bg}"/>
  </radialGradient>
  <radialGradient id="light" cx="0.72" cy="0" r="0.8">
    <stop offset="0" stop-color="${C.accent}" stop-opacity="0.06"/>
    <stop offset="1" stop-color="${C.accent}" stop-opacity="0"/>
  </radialGradient>
</defs>

<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${H}" fill="url(#contours)" opacity="0.09"/>
<rect width="${W}" height="${H}" fill="url(#light)"/>

<!-- globe -->
<circle cx="${CX}" cy="${CY}" r="${R * 1.14}" fill="url(#glow)"/>
<path d="${path({ type: "Sphere" })}" fill="url(#ocean)"/>
<path d="${path(geoGraticule10())}" fill="none" stroke="${C.text}" stroke-opacity="0.06" stroke-width="1"/>
<path d="${path(land)}" fill="${C.muted}" fill-opacity="0.26" stroke="${C.muted}" stroke-opacity="0.45" stroke-width="1"/>
<path d="${path(lakes)}" fill="url(#ocean)" stroke="${C.muted}" stroke-opacity="0.45" stroke-width="0.8"/>
<path d="${path(borders)}" fill="none" stroke="${C.muted}" stroke-opacity="0.4" stroke-width="0.8"/>
<path d="${path({ type: "Sphere" })}" fill="none" stroke="${C.border}" stroke-width="1.5"/>

<!-- the trip so far, then the two legs from Lagos -->
<path d="${leg(P.capeTown, P.nairobi)}${leg(P.nairobi, P.lagos)}" fill="none" stroke="${C.accent}" stroke-opacity="0.75" stroke-width="3" stroke-dasharray="9 9" stroke-linecap="round"/>
<path d="${leg(P.lagos, P.rio)}" fill="none" stroke="${C.text}" stroke-opacity="0.5" stroke-width="3.5" stroke-linecap="round"/>
<path d="${leg(P.lagos, P.paris)}" fill="none" stroke="${C.good}" stroke-width="4.5" stroke-linecap="round"/>
${dot(P.capeTown, C.accent, 7)}
${dot(P.nairobi, C.accent, 7)}
<circle cx="${lx}" cy="${ly}" r="20" fill="none" stroke="${C.accent}" stroke-opacity="0.35" stroke-width="3"/>
${dot(P.lagos, C.accent, 11)}
${dot(P.paris, C.good)}
${dot(P.rio, C.muted)}
${label(lx + 22, ly - 10, "Lagos", { size: 26 })}
${label(px + 18, py - 4, "Paris", { size: 26 })}
${label(px + 18, py + 24, fmt(lagosParis), { size: 20, fill: C.good })}
${label(rx - 18, ry - 4, "Rio de Janeiro", { size: 26, anchor: "end" })}
${label(rx - 18, ry + 24, fmt(lagosRio), { size: 20, weight: 600, fill: C.muted, anchor: "end" })}

<!-- words -->
${logo(72, 70, 64)}
<text x="150" y="98" font-family="${SANS}" font-size="20" font-weight="700" letter-spacing="4" fill="${C.muted}">THE DAILY GEOGRAPHY GAME</text>
<text x="68" y="238" font-family="${SANS}" font-size="104" font-weight="700" letter-spacing="-3" fill="${C.text}">Flightdle</text>
<text font-family="${SANS}" font-size="38" font-weight="600" fill="${C.text}">
  <tspan x="72" y="318">Is <tspan fill="${C.accent}">Lagos</tspan> closer to</tspan>
  <tspan x="72" y="366">Paris or to Rio?</tspan>
</text>
<text font-family="${SANS}" font-size="25" fill="${C.muted}">
  <tspan x="72" y="436">Every right answer flies you on.</tspan>
  <tspan x="72" y="470">One wrong turn ends the trip.</tspan>
</text>
<rect x="72" y="526" width="258" height="52" rx="26" fill="${C.surface}" stroke="${C.border}" stroke-width="1.5"/>
<text x="201" y="560" font-family="${MONO}" font-size="24" font-weight="600" text-anchor="middle" fill="${C.accent}">flightdle.com</text>
</svg>`;

const full = new Resvg(svg, {
  fitTo: { mode: "width", value: W },
  font: { loadSystemFonts: true, defaultFontFamily: "Segoe UI" },
}).render().asPng();
// A 256-colour PNG looks the same here at a quarter of the size. Some chat apps skip previews over 300 KB.
const png = await sharp(full).png({ palette: true, quality: 95, effort: 10, dither: 0.6 }).toBuffer();
writeFileSync(here("../public/og.png"), png);
console.log(`og.png: ${W}×${H}, ${Math.round(png.length / 1024)} KB · Lagos–Paris ${fmt(lagosParis)}, Lagos–Rio ${fmt(lagosRio)}`);
