# AIProjects: ship-a-thon monorepo

Small browser games and tools, built in 3-hour blocks and shipped on Cloudflare.
Every release shares one package, one backend, one look and one deploy path.

## Layout

| Path | What it is |
| --- | --- |
| `games/<slug>/` | One release each, game or tool. Vite + TypeScript, no framework. Deployed as its own Worker (static assets) at `<slug>.<domain>`. |
| `packages/daily/` | `@ship/daily`: `setup()`, seeded RNG, streaks, share text, player id, API client, `theme.css`. |
| `api/` | The only backend: one Worker + D1 (`plays`, `submissions`). Routes are listed at the top of `api/src/index.ts`. |
| `hub/` | Landing page listing every release from `hub/src/releases.json`, written into the HTML at build time (`vite.config.ts`, which also makes `robots.txt` and the sitemap). Unlisted ones show in a "Private" section only in browsers that opened the hub once with `?private=1` (`?private=0` hides them). A release with its own domain sets `url` there (and `routes` in its `wrangler.jsonc`). Optional: `next` (slugs to suggest first on its finish screen) and `desktopOnly` (not suggested on phones). |
| `scripts/new-game.mjs` | Creates `games/<slug>` from `scripts/templates/` and lists it on the hub. |
| `scripts/preview-image.mjs`, `scripts/icons.mjs` | Make a release's link preview (`og.jpg`) from existing art, and its home-screen icons from `favicon.svg`. |
| `scripts/deploy.mjs` | Deploys what changed. Run by `.github/workflows/deploy.yml` on every push to `master`. |
| `ship.config.json` | Collection name, `apiUrl`, `hubUrl`, `urlPattern`. The only place URLs live, apart from a release's own domain (see `hub/`). |

## Starting a release

- Always create it with `npm run new-game -- <slug> "<Title>" "<one-line pitch>"` (add `--tool` for a tool), then `npm install`. Never copy a folder by hand.
- Only replace the `GAME` or `TOOL` section of `src/main.ts`. Keep the flow around it: `setup()` (or `ping()` for tools), `start()` on the first move, `finish()`, share, board, and `moreGamesCard()` on the finish screen.
- Run it with `npm run dev -w games/<slug>`. Against a local API: run `npm run dev:api`, then start the game with `VITE_API_URL=http://127.0.0.1:8787` set.

## Rules

1. **Offline rule.** A release must work fully when the API is down or `apiUrl` is empty. Never wait on an API call before the player can start, and never block the UI on `submit()` or `board()`. Every API function in `@ship/daily` resolves instead of throwing; keep it that way.
2. **Daily means UTC.** Anything that must be the same for every player comes from `daily.rng`, which is seeded by game and UTC day. Never use `Math.random()` for puzzle content. It is fine for cosmetics.
3. **One finish per day** for daily games: call `daily.finish(result)` once, and put enough in `result` to redraw the finished screen after a reload.
4. **Spoiler-free sharing** through `daily.share()`: title, number, score, emoji grid, link.
5. **Shared look.** Import `@ship/daily/theme.css` first and use its CSS variables. A release's own CSS only adds layout. No new fonts or palettes per release.
6. **Mobile first.** Check at 390 px wide, keep touch targets at least 44 px, and avoid hover-only interactions.
7. **Small and fast.** No framework unless the release truly needs one. Keep the JS bundle under about 150 KB. No external scripts or trackers: the `/play` ping is the analytics.
8. **Timebox.** A release ships at the end of its 3-hour block. Cut scope, not time.
9. **No secrets in front-end code.** AI features call a purpose-built route on `api/` (for example `POST /patch-notes`) with a fixed prompt, an input size cap and an output length cap. The key is the `ANTHROPIC_API_KEY` Worker secret. Never add a generic AI proxy.
10. **No GeoGuessr API in public releases.** Their terms ban automated access. Private tools for your own streams only.
11. **Assets** must be CC0 or properly licensed. Record the source and license in the release's folder.

## API

- `POST /play {game, day, player, event, ref?}`: one row per player, day and event (`play`, `start`, `finish`, ...); duplicates are ignored. `ref` is the visit's source, sent with `play`: the link's `?ref=` or `utm_source`, else the linking site's name, else `direct`.
- `POST /submit {game, day, player, score, name?, data?}`: every score is kept; the board uses each player's best, and the name they sent last that day (names with links are dropped).
- `GET /board?game&day&order=asc|desc&limit&player[&dist=1]`: top list, total, and the player's rank; `dist=1` adds how many players have each best score (for "better than X% of players").
- `GET /stats?game[&from=YYYY-MM-DD]`: players, starters and finishers per day, `sources` (where players' first visits came from), and the day-7 retention check (20% of first-three-day players return within a week).
- `GET /geoguessr/team?a=<userId>[&b=<userId>]` and `GET /geoguessr/solo?a=<userId>`: ranked team or solo duels snapshot (same shape) for the private `games/GeoguessrOverlay` stream tool only (rule 10).
- `day` must be yesterday, today or tomorrow in UTC. `game` must match `^[a-z0-9][a-z0-9-]{0,39}$`.
- Bodies are parsed as JSON from text, so clients send `text/plain` and skip the CORS preflight.
- Schema changes go in a new numbered file in `api/migrations/`. Never edit a migration that has already been applied.

## Before pushing

- `npm run typecheck` and `npm test` pass.
- `npm run build -w games/<slug>` passes, and the page works at phone size.
- The page has a title that says what it is ("Flightdle: daily geography game"), a description and an `og:image` (1200×630, under 300 KB).
- The release is in `hub/src/releases.json` (`new-game` adds it) with the right `listed` value.

## Deploy

- Push to `master`: GitHub Actions deploys whatever changed. To deploy everything by hand: `node scripts/deploy.mjs --all` (after `npx wrangler login`).
- Never put a Worker in front of a release's pages (`main` with `run_worker_first`): static files are free and unlimited, but Worker requests share the account's 100,000 a day with the API, and past that the page itself fails.
- Custom domain: uncomment `routes` in each `wrangler.jsonc`, then update `apiUrl`, `hubUrl` and `urlPattern` in `ship.config.json`.
