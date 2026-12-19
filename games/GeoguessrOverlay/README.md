# GeoGuessr Team Duels Overlay

Private stream tool (slug `geoguessr-overlay`, unlisted on the hub). An OBS browser source that shows your
ranked team duels rating and how much it moved since the session started, plus wins, losses and the last games.

- `/` is the builder: paste your profile and your teammate's, pick what to show, copy the overlay URL.
- `/overlay?a=<you>&b=<teammate>` is the OBS source. Without `b` it follows your highest-rated team.

## How it gets the rating

GeoGuessr's public `GET /api/v4/ranked-team-duels/teams/?userId=A&userId=B` (and `/best/<userId>`) has no CORS
headers, so the overlay calls the api Worker's `GET /geoguessr/team?a=&b=` route, which fetches it and returns a
trimmed copy. Per CLAUDE.md rule 10 this stays a private tool: never call that route from a public release.

## Sessions

- The session starts when the overlay first loads, and is saved in the browser source's localStorage, so it
  survives OBS restarts and scene switches.
- A new session starts by itself after the chosen number of hours without a game (default 4).
- By hand: right-click the source in OBS, Interact, then double-click the overlay (or press R).
- Wins and losses come from `latestGames` (newest first). The rating change per game is known when one game
  lands between two polls (every 30 s), which is nearly always.

## Run it

```
npm run dev:api
```
Then, in another terminal (PowerShell):
```
$env:VITE_API_URL="http://127.0.0.1:8787"; npm run dev -w games/GeoguessrOverlay
```

## Assets

None. Text and theme colors only.
