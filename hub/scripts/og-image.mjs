/**
 * Draws public/og.jpg: the preview chat apps and social sites show for a link to the hub.
 * Three game covers on the shared dark look, under the collection name from ship.config.json.
 *
 *   node hub/scripts/og-image.mjs      (from the repo root, on Windows for the same font)
 *
 * sharp comes with wrangler, so there is nothing extra to install.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const { name } = JSON.parse(readFileSync(here("../../ship.config.json"), "utf8"));

const W = 1200;
const H = 630;
const CARD = { w: 352, h: 330, top: 236, left: 48, gap: 24, radius: 18 };
// Each cover is cut to the card's shape; `cut` is the part of the source to keep.
const covers = [
  { file: "../../games/closer/public/og.png", cut: { left: 503, top: 0, width: 672, height: 630 } },
  { file: "../../games/atlas/itch-marketing/cover/cover-1260x1000.png", cut: { left: 97, top: 0, width: 1066, height: 1000 } },
  { file: "../../games/passport/itch-marketing/cover@2x.png", cut: { left: 97, top: 0, width: 1066, height: 1000 } },
];
const titles = ["Flightdle", "Statlas", "Visa Versa"];
const esc = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const x = (i) => CARD.left + i * (CARD.w + CARD.gap);
const FONT = `font-family="Segoe UI" font-weight="700"`;

const round = Buffer.from(`<svg width="${CARD.w}" height="${CARD.h}"><rect width="${CARD.w}" height="${CARD.h}" rx="${CARD.radius}"/></svg>`);
const cards = await Promise.all(
  covers.map(async ({ file, cut }, i) => ({
    left: x(i),
    top: CARD.top,
    input: await sharp(await sharp(here(file)).extract(cut).resize(CARD.w, CARD.h).ensureAlpha().toBuffer())
      .composite([{ input: round, blend: "dest-in" }])
      .png()
      .toBuffer(),
  })),
);
const words = Buffer.from(`<svg width="${W}" height="${H}">
  <text x="48" y="124" ${FONT} font-size="84" letter-spacing="-2" fill="#eceef1">${esc(name)}</text>
  <text x="52" y="184" font-family="Segoe UI" font-size="33" fill="#9aa1ab">Free browser games. Nothing to install.</text>
  ${titles.map((t, i) => `<rect x="${x(i) + 0.75}" y="${CARD.top + 0.75}" width="${CARD.w - 1.5}" height="${CARD.h - 1.5}" rx="${CARD.radius}" fill="none" stroke="#2e333c" stroke-width="1.5"/>
  <text x="${x(i) + CARD.w / 2}" y="602" ${FONT} font-size="24" text-anchor="middle" fill="#ffc83d">${t}</text>`).join("")}
</svg>`);

const { size } = await sharp({ create: { width: W, height: H, channels: 3, background: "#101216" } })
  .composite([...cards, { input: words, left: 0, top: 0 }])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile(here("../public/og.jpg"));
console.log(`og.jpg: ${W}×${H}, ${Math.round(size / 1024)} KB`);
