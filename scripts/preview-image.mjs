#!/usr/bin/env node
/**
 * Make a release's link preview (og:image) from art it already has: a 1200×630 JPEG, the size
 * chat apps and social sites show. Kept under 300 KB, because some chat apps skip bigger images.
 *
 *   node scripts/preview-image.mjs <source image> <output .jpg> [top]
 *
 * The source is scaled to 1200 px wide; `top` is where the 630 px high cut starts (default 0).
 *
 *   node scripts/preview-image.mjs games/atlas/itch-marketing/cover/cover-1260x1000.png games/atlas/public/og.jpg 44
 *   node scripts/preview-image.mjs games/passport/itch-marketing/cover@2x.png games/passport/public/og.jpg 34
 *
 * sharp comes with wrangler, so there is nothing extra to install.
 */
import sharp from "sharp";

const W = 1200;
const H = 630;
const MAX_KB = 300;

const [source, output, top = "0"] = process.argv.slice(2);
if (!source || !output) {
  console.error("Usage: node scripts/preview-image.mjs <source image> <output .jpg> [top]");
  process.exit(1);
}

const scaled = await sharp(source).resize({ width: W }).toBuffer();
const { size } = await sharp(scaled)
  .extract({ left: 0, top: Number(top), width: W, height: H })
  .flatten({ background: "#101216" })
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(output);
const kb = Math.round(size / 1024);
console.log(`${output}: ${W}×${H}, ${kb} KB${kb > MAX_KB ? ` (over ${MAX_KB} KB: some chat apps will skip it)` : ""}`);
