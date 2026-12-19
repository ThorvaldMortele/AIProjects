/**
 * Builds the small map layers the globe draws on top of world-atlas's land:
 *   src/data/lakes.json    the largest lakes, from Natural Earth 1:50m (via sane-topojson)
 *   src/data/borders.json  country borders, from Natural Earth 1:110m (via world-atlas)
 * Natural Earth is public domain; see CREDITS.md.
 *
 * The output is not GeoJSON: each line or ring is a flat list of whole numbers in
 * hundredths of a degree, [lon, lat, dLon, dLat, ...], which is a fraction of the size.
 * globe.ts decodes it.
 *
 * Run it from the repo root when the data should change:
 *   npm install --prefix <some temp folder> sane-topojson@4.0.0
 *   node games/closer/scripts/map-data.mjs <that folder>/node_modules/sane-topojson/dist/world_50m.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { geoArea } from "d3-geo";
import { feature, mesh } from "topojson-client";

const require = createRequire(import.meta.url);
const SCALE = 100; // hundredths of a degree, about 1 km: finer than the 1:50m and 1:110m sources
/** Lakes at least this big, in km². Lake Michigan is 58,000; Lake Titicaca 8,400; Lake Geneva 580. */
const MIN_LAKE_KM2 = 3000;
const EARTH_KM2 = 4 * Math.PI * 6371 ** 2;

const [lakesFile] = process.argv.slice(2);
if (!lakesFile) throw new Error("Pass the path of sane-topojson's world_50m.json");
const out = new URL("../src/data/", import.meta.url);

/** Lake points closer than this to the last one kept are dropped, in hundredths of a degree (about 10 km). */
const LAKE_STEP = 9;

function encode(points, minStep = 0) {
  const flat = [];
  let px = 0;
  let py = 0;
  let first = true;
  points.forEach(([lon, lat], i) => {
    const x = Math.round(lon * SCALE);
    const y = Math.round(lat * SCALE);
    const last = i === points.length - 1; // keeps rings closed and lines whole
    if (!first && !last && Math.hypot(x - px, y - py) < minStep) return;
    if (!first && x === px && y === py) return;
    flat.push(first ? x : x - px, first ? y : y - py);
    px = x;
    py = y;
    first = false;
  });
  return flat;
}

// ---- lakes
const world50 = JSON.parse(readFileSync(lakesFile, "utf8"));
const lakes = [];
for (const f of feature(world50, world50.objects.lakes).features) {
  const polygons = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const rings of polygons) {
    const km2 = (geoArea({ type: "Polygon", coordinates: rings }) / (4 * Math.PI)) * EARTH_KM2;
    if (km2 >= MIN_LAKE_KM2 && km2 < EARTH_KM2 / 2) lakes.push({ km2, rings: rings.map((r) => encode(r, LAKE_STEP)).filter((r) => r.length >= 8) });
  }
}
lakes.sort((a, b) => b.km2 - a.km2);
writeFileSync(new URL("lakes.json", out), JSON.stringify({ scale: SCALE, polygons: lakes.map((l) => l.rings) }));

// ---- borders between countries (the coast is already drawn by the land)
const world110 = JSON.parse(readFileSync(require.resolve("world-atlas/countries-110m.json"), "utf8"));
const borders = mesh(world110, world110.objects.countries, (a, b) => a !== b);
writeFileSync(new URL("borders.json", out), JSON.stringify({ scale: SCALE, lines: borders.coordinates.map((l) => encode(l)) }));

const size = (name) => readFileSync(new URL(name, out)).length;
console.log(`lakes: ${lakes.length} (${lakes.map((l) => Math.round(l.km2 / 1000) + "k").join(" ")}), ${size("lakes.json")} bytes`);
console.log(`borders: ${borders.coordinates.length} lines, ${size("borders.json")} bytes`);
