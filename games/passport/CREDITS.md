# Visa Versa (games/passport): assets and licenses

Visa Versa was first called Scrap Passport Forgery; its folder, Worker and game id keep the name `passport`, so play stats and the URL carry over.

Made for the ship-a-thon. `index.html` and `public/game.js` are the game's own HTML build, shipped unchanged apart from
the script path, a few `og:` tags and the shared play ping (`src/main.ts`). The source is not in this repo.

| Asset | Source | License |
| --- | --- | --- |
| Game code, art and sound (`public/game.js`) | Own work. All art and sound are generated in code; there are no image or audio files. | Own work |
| Rendering library, bundled into `public/game.js` | [PixiJS](https://pixijs.com) | MIT |
| Font (embedded as base64 in `index.html`) | [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) by the Braille Institute | SIL Open Font License 1.1 |
| itch.io page kit (`itch-marketing/`, v0.3.0): cover, banner, background, screenshots, page copy. `development-summary.pdf` is from the earlier Scrap Passport Forgery build | Made from the game | Own work |
