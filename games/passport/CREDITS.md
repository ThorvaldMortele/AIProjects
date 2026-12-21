# Visa Versa (games/passport): assets and licenses

Visa Versa was first called Scrap Passport Forgery; its folder, Worker and game id keep the name `passport`, so play stats and the URL carry over.

Made for the ship-a-thon. `public/game.js` is the game's own build, shipped unchanged; its source is not in this repo.
`index.html` started as that build's page and now has its own metadata, description, favicon and font files, plus the shared
pings (`src/main.ts`).

| Asset | Source | License |
| --- | --- | --- |
| Game code, art and sound (`public/game.js`) | Own work. All art and sound are generated in code; there are no image or audio files. | Own work |
| Rendering library, bundled into `public/game.js` | [PixiJS](https://pixijs.com) | MIT |
| Font (`public/fonts/`) | [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) by the Braille Institute | SIL Open Font License 1.1 |
| Link preview (`public/og.jpg`) | Cut from the itch.io cover with `scripts/preview-image.mjs` | Own work |
| itch.io page kit (`itch-marketing/`, v0.3.0): cover, banner, background, screenshots, page copy. `development-summary.pdf` is from the earlier Scrap Passport Forgery build | Made from the game | Own work |
