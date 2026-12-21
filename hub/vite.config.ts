import { defineConfig, type Plugin } from "vite";
import ship from "../ship.config.json" with { type: "json" };
import releasesJson from "./src/releases.json" with { type: "json" };
import { esc, listed, render } from "./src/render.ts";
import type { Release } from "@ship/daily";

const releases = releasesJson as Release[];
const home = `${ship.hubUrl.replace(/\/+$/, "")}/`;
const link = (r: Release) => r.url ?? ship.urlPattern.replaceAll("{slug}", r.slug);

const title = `${ship.name}: free browser games and tools`;
const names = (kind: Release["kind"]) => listed(releases).filter((r) => r.kind === kind).map((r) => r.title);
const description = `Free games and tools by ${ship.name}: ${[...names("game"), ...names("tool")].join(", ")}.`;

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: ship.name, url: home, description },
    {
      "@type": "ItemList",
      itemListElement: listed(releases).map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.title, url: link(r) })),
    },
  ],
};

/**
 * Fills index.html from ship.config.json and releases.json, and writes robots.txt and sitemap.xml,
 * so the hub's address and list live in one place.
 */
function prerender(): Plugin {
  const fill: Record<string, string> = {
    __TITLE__: esc(title),
    __DESCRIPTION__: esc(description),
    __NAME__: esc(ship.name),
    __HOME__: esc(home),
    "<!--json-ld-->": `<script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</script>`,
    "<!--app-->": render({ name: ship.name, releases, link }),
  };
  return {
    name: "hub-prerender",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => Object.entries(fill).reduce((page, [mark, value]) => page.replaceAll(mark, () => value), html),
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\n\nSitemap: ${home}sitemap.xml\n` });
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${esc(home)}</loc>\n  </url>\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig({ plugins: [prerender()] });
