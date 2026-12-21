# AIProjects

Small browser games and tools, shipped on Cloudflare. Conventions for humans and Claude Code are in [CLAUDE.md](CLAUDE.md).

## One-time setup (about 15 minutes)

You need Node 22 or later and a free Cloudflare account.

1. Install everything:
   ```
   npm install
   ```
2. Log in to Cloudflare:
   ```
   npx wrangler login
   ```
3. Create the database, then paste the `database_id` it prints into `api/wrangler.jsonc`:
   ```
   cd api
   npx wrangler d1 create ship-db
   ```
4. Deploy the API (still in `api/`). On the first deploy, Wrangler asks you to pick a `workers.dev` subdomain if your account doesn't have one yet.
   ```
   npm run deploy
   ```
   It prints a URL like `https://ship-api.<your-subdomain>.workers.dev`.
5. In `ship.config.json`, set `apiUrl` to that URL and replace `YOUR-SUBDOMAIN` in `hubUrl` and `urlPattern`. Commit this file.
6. For Patch Notes Writer and other AI releases, store the key as a secret (in `api/`):
   ```
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
7. Deploy the test game and the hub from the repo root:
   ```
   npm run deploy -w games/hello
   npm run deploy -w hub
   ```
   Open the hello game, play it, then open `<apiUrl>/stats?game=hello`. Your play should be listed.
8. Turn on push-to-deploy. In GitHub, open the repo's Settings > Secrets and variables > Actions and add:
   - `CLOUDFLARE_API_TOKEN`: create it under Cloudflare's My Profile > API Tokens with the "Edit Cloudflare Workers" template, plus D1 Edit permission.
   - `CLOUDFLARE_ACCOUNT_ID`: shown in the Cloudflare dashboard sidebar.

   From then on, every push to `master` deploys what changed.
9. Before the public launch, set `"listed": false` for `hello` in `hub/src/releases.json`.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run new-game -- closer "Closer" "One-line pitch"` | New daily game in `games/closer`, listed on the hub |
| `npm run new-game -- patch-notes "Patch Notes Writer" "Pitch" --tool` | New tool from the tool template |
| `npm install` | Run after `new-game` to link the new workspace |
| `npm run dev -w games/closer` | Run a release locally |
| `npm run dev:api` | Run the API locally on port 8787 with a local database |
| `npm test` / `npm run typecheck` | Shared package tests / type checks everywhere |
| `node scripts/deploy.mjs --dry-run` | Show what a push would deploy |
| `node scripts/deploy.mjs --all` | Deploy everything by hand |

## Stats

`GET <apiUrl>/stats?game=<slug>&from=<public post day>` shows:

- **Per day:** how many players opened the game, started a run and finished one.
- **Sources:** where players' first visits came from. Tag the links you post with `?ref=`, for example `https://flightdle.com/?ref=reddit-webgames`; untagged links count under the site they were on, or `direct`.
- **Day-7 check:** whether at least 20% of first-three-day players came back within the following week.
