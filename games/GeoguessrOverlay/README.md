# GeoGuessr Team Duels Overlay

Private stream tool (slug `geoguessr-overlay`, unlisted on the hub). An OBS browser source that shows your
ranked team duels rating and how much it moved since the session started.

Lives at **https://geohud.stream** (and www.), set in `wrangler.jsonc` `routes`. The old
`geoguessr-overlay.<account>.workers.dev` address still works; each address keeps its own sessions.

- `/` is the builder: paste your profile and your teammate's, switch modules on and off, pick colors, watch the
  live preview (with "Play a win / loss / rank up" buttons) and copy the overlay URL.
- `/overlay?a=<you>&b=<teammate>&…` is the OBS source (520 x 320). Without `b` it follows your highest-rated team.

## Modules (all in the URL; defaults are left out)

| Module | Param | Options |
| --- | --- | --- |
| Icon | `icon` | `rank` badge (default), `me` (your profile picture), `team` (both), `none` |
| Team name / rank name | `name`, `div` | on by default |
| Win streak flame | `streak`, `sf` | on; shows from `sf` wins in a row (default 2) |
| Wins and losses | `record`, `wr` | on; `wr=1` adds the win rate |
| Session start rating | `start` | on |
| Game history | `games`, `gs`, `gn` | on; style `delta` (+16), `dots` or `letters` (W/L); `gn` games (default 10) |
| Rating per mode | `modes`, `md` | off; `md=0` hides the change |
| Colors | `bg`, `bga`, `rc`, `tc` | background hex and opacity 0-100 (0 = text only); rank and rating text hex. Rank and rating text default to the rank's color |
| Animations | `anim` | on: rating counts up or down, glow and float on win or loss, flame burst on a longer streak, badge spin and banner on rank up or down, pop on any changed value |

Old URLs keep working (`bg=0` still means "no card").

## How it gets the data

GeoGuessr's public `GET /api/v4/ranked-team-duels/teams/?userId=A&userId=B` (and `/best/<userId>`) has no CORS
headers, so the overlay calls the api Worker's `GET /geoguessr/team?a=&b=` route, which fetches it and returns a
trimmed copy, including each player's profile picture path. Per CLAUDE.md rule 10 this stays a private tool:
never call that route from a public release.

## Sessions

- The session starts when the overlay first loads, and is saved in the browser source's localStorage, so it
  survives OBS restarts and scene switches.
- A new session starts by itself after the chosen number of hours without a game (default 4).
- By hand: right-click the source in OBS, Interact, then double-click the overlay (or press R).
- Wins and losses come from `latestGames` (newest first). The rating change per game is known when one game
  lands between two checks (every 15 s; `every=` in the URL sets 15-300 s), which is nearly always.

## Run it

```
npm run dev:api
```
Then, in another terminal (PowerShell):
```
$env:VITE_API_URL="http://127.0.0.1:8787"; npm run dev -w games/GeoguessrOverlay
```

## Assets

- Rank badges and the streak flame (`src/icons.ts`): drawn for this release, CC0. Not GeoGuessr's artwork.
- Tier colors: this overlay's own choice.
- Profile pictures: loaded at runtime from GeoGuessr's image server (the players' own avatars); nothing is bundled.
