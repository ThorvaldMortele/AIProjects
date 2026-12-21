# Statlas on CrazyGames

Made from <https://docs.crazygames.com/> as it read on 21 December 2026. Submit at
<https://developer.crazygames.com/>: the form is behind the login, so field names there may differ a little.

## What to upload

| Field | File |
| --- | --- |
| Game files | `statlas-crazygames.zip` in `games/atlas`, or the contents of `dist-crazygames/` if the form asks for loose files. `index.html` is at the top. |
| Landscape cover | `covers/statlas-landscape-1920x1080.png` |
| Portrait cover | `covers/statlas-portrait-800x1200.png` |
| Square cover | `covers/statlas-square-800x800.png` |
| Landscape video | `video/statlas-preview-landscape-1920x1080.mp4` |
| Portrait video | `video/statlas-preview-portrait-1080x1620.mp4` |

The build isn't in git. Make it again with `npm run build:crazygames -w games/atlas`.

## What to fill in

**Name:** Statlas

**Technology:** HTML5 · **Category:** Card if it is offered, otherwise Puzzle · **Tags:** card, strategy, geography, educational, roguelike, single player, turn-based

**Devices:** desktop, tablet and phone · **Phone orientation:** landscape only (the site then asks players to turn their phone)

**Language:** English · **Multiplayer:** no · **In-game purchases:** no · **Accounts:** no

**SDK:** yes, HTML5 v3 · **Progress saving:** none (a run lasts one sitting; only the sound setting and "tutorial seen" are kept on the device)

**Short description**

> The geography roguelite. Every card is a real country that scores its world rank. Complete the routes and stay under the barrier.

**Description**

> Statlas is a roguelite card game where every card is one of the world's 197 countries. Each round picks a stat, such as population, area, GDP per person or median age, and every country scores its world rank in it: #1 costs 1 point, #197 costs 197.
>
> Play cards to complete routes, like two neighbouring countries or three on the same continent, and keep your total under the barrier. Go over it and your run ends. Ranks stay hidden until you play a card, so you rely on what you know about the world and push your luck on the rest.
>
> - Finish two routes with one play for a wombo combo and bonus cash
> - Every round brings a boon and a hazard, and each expedition ends with a boss hazard
> - Spend your winnings on one-use postcards, from Common to Legendary
> - Clear three expeditions, nine rounds in all, to win the run
> - New to geography? The tutorial teaches you by playing, and Learner mode shows every rank

**Controls**

> Mouse or touch. Click or tap countries to select them, then press Play route. Press Discard to swap selected cards for new ones. Press Detour to skip a route you can't make, for a points penalty.

## Before you press submit

1. Open the **Preview** tool in the Developer Portal with the zip and play one round. It is the only place that shows the game inside the real site.
2. The game credits Vincent for design and direction. Make sure everyone who made it agrees, because you confirm that you hold the rights.
3. Read and accept their developer terms yourself.

## How it meets the Basic Launch rules

| Rule | Statlas |
| --- | --- |
| Download up to 50 MB (20 MB for the mobile homepage), 1,500 files | About 190 KB zipped, 11 files |
| Relative paths only | Built with `--base ./` |
| No links to other games or a playable version elsewhere | "More from", "Play next" and the link in the share text are left out |
| Text 11 px or bigger, playable in all their frame sizes | A layout of its own: cards and buttons stay in view in all ten sizes they list. In the smallest, the side panel and a hand of six or seven cards scroll on their own |
| SDK, if used, sends `gameplayStart` | Sent on the first screen; `gameplayStop` in menus, the shop and dialogs |
| New players land in gameplay (Full Launch rule, done already) | First visit opens on lesson 1, later visits on the menu |
| `muteAudio` (Full Launch rule, done already) | Silences the game, whatever its own sound button says |
| No external logins, ads or fullscreen button | None in the game |
| Privacy notice if the game collects data | Nothing is collected: this build never calls our API, so it has no "Today's best runs" list |

The Credits screen links to the data sources and licences, which those licences ask for. It is not promotion.

## If they invite you to Full Launch

Basic Launch runs 7 to 21 days, without income. They look at average play time (10+ minutes is strong),
players who return the next day (10 to 15%), visits that turn into a minute of play (80%+) and clicks on the cover.
For Full Launch the game still needs:

- **Ads through their SDK**: a midgame ad between rounds is the natural place, never during a round.
- **Progress saving**: keep an unfinished run in their Data module, so players can continue on another device.
