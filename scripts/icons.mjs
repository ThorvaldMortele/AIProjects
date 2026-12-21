#!/usr/bin/env node
/**
 * Make the home-screen icons a web manifest and iPhones need, from public/favicon.svg.
 *
 *   node scripts/icons.mjs <slug> <background hex> [scale]
 *
 *   node scripts/icons.mjs closer "#101216" 1
 *   node scripts/icons.mjs atlas "#0b3d4a" 0.78
 *
 * Writes apple-touch-icon.png (180), icon-192.png and icon-512.png to games/<slug>/public. The
 * background fills the whole square, because phones cut their own shape out of it; `scale` (default
 * 0.8) is how much of the square the favicon takes, so the cut never touches the drawing.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [slug, background, scale = "0.8"] = process.argv.slice(2);
if (!slug || !/^#[0-9a-f]{6}$/i.test(background ?? "")) {
  console.error('Usage: node scripts/icons.mjs <slug> "#rrggbb" [scale]');
  process.exit(1);
}
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "games", slug, "public");
const svg = readFileSync(join(dir, "favicon.svg"));

for (const [name, size] of [
  ["apple-touch-icon.png", 180],
  ["icon-192.png", 192],
  ["icon-512.png", 512],
]) {
  const inner = Math.round(size * Number(scale));
  const art = await sharp(svg, { density: 1200 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: art, gravity: "centre" }])
    .flatten({ background })
    .png({ palette: true, compressionLevel: 9 })
    .toFile(join(dir, name));
  console.log(`games/${slug}/public/${name}`);
}
