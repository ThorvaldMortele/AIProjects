import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/**
 * Two kinds of build: our own site (and itch.io), and CrazyGames (`--mode crazygames`).
 * index.html marks what belongs to playstatlas.com only with <!--site--> ... <!--/site-->.
 * The CrazyGames build drops those parts, loads their SDK, and ships only the public files it uses.
 */
function target(crazygames: boolean): Plugin {
  return {
    name: "statlas-target",
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        crazygames
          ? {
              html: html.replace(/\s*<!--site-->[\s\S]*?<!--\/site-->/g, "").replace('<html lang="en">', '<html lang="en" class="cg">'),
              tags: [{ tag: "script", attrs: { src: "https://sdk.crazygames.com/crazygames-sdk-v3.js" }, injectTo: "head" }],
            }
          : html.replace(/\s*<!--\/?site-->/g, ""),
    },
    generateBundle() {
      if (!crazygames) return;
      for (const fileName of ["flags.json", "favicon.svg"])
        this.emitFile({ type: "asset", fileName, source: readFileSync(new URL(`public/${fileName}`, import.meta.url)) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const crazygames = mode === "crazygames";
  return { plugins: [target(crazygames)], build: { copyPublicDir: !crazygames } };
});
