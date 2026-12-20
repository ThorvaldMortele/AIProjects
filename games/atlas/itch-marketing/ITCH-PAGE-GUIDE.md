# Statlas: itch.io page kit

Built to the sizes in Hedgiespresso's *Itch Game Page Image Guide*. Everything is under itch's 3 MB per-image limit.

## Where each file goes

| itch.io slot | File | Size | Notes |
|---|---|---|---|
| **Cover image** (Edit game → Cover image) | `cover/cover-1260x1000.png` | 1260×1000 (2× of 630×500) | Same 630:500 ratio, sharp on high-DPI screens. `cover-630x500.png` is the exact recommended size if you prefer it. |
| **Banner** (Edit theme → Banner) | `banner/banner-1920x600.png` | 1920×600 (2× of 960×300) | The banner *replaces* the title on the page, so the game name is in it. Shows at 960 px wide. |
| **Background** (Edit theme → Images → Background) | `background/background-1920x1080.jpg` | 1920×1080 | Set Repeat: **No repeat**, Align: **Center**, Fixed: **on**. The centre is darkened so page text stays readable. |
| **Screenshots** (Edit game → Screenshots), in this order | `gif/gameplay-960.gif`, then `screenshots/screenshot-1…5.png` | 960 wide GIF, 1920×1080 PNGs | The GIF animates in the overlay and shows as a still in the sidebar. Upload the cover here too if you want it in the gallery. |
| **Inline images in Details** | `body-images/header-*.png`, `body-images/feature-*.png` | 1120 px wide (2× of 560) | 560 px is the Details width when the screenshot sidebar is on; itch scales them down. |
| Extras | `screenshots/raw/*`, `logo/*`, `gif/gameplay-960.mp4` | | Clean captures without captions, a transparent globe logo, and an MP4 of the GIF for social posts or a trailer. |

## Theme colours (Edit theme)

| Setting | Colour |
|---|---|
| Background | `#062229` |
| Inner background | `#0b3d4a` |
| Text | `#eaf6f7` |
| Links | `#ffd84a` |
| Buttons | `#ff5a3c` |
| Borders | `#11596b` |

Font: pick the **Rubik** look if offered; otherwise any bold rounded sans.

## Page text

**Title:** Statlas

**Short description / tagline (shown in browse lists):**
The geography roguelite deck builder. 197 countries, every one ranked.

**Classification:** Game · **Kind:** HTML (playable in browser) · **Genre:** Card Game (secondary: Strategy, Educational)

**Tags (itch allows 10):** roguelite, deck-building, card-game, geography, educational, trivia, singleplayer, turn-based, casual, balatro-like

### Details (paste into the Details field; insert the images where marked)

> [image: body-images/header-how-to-play.png]

**Statlas** is a single-player roguelite card game where every card is one of the world's 197 countries.

Each round calls a census: Population, Area, GDP per Person or Median Age. Every country scores its world rank in that stat, so **#1 costs 1 point and #197 costs 197**. Play cards to complete every route on the board, such as *Neighbours*, *Bloc of 3* or *Lone Nation*, and keep your total under the barrier. Go over, and the run is over.

> [image: body-images/feature-ranks.png]
> [image: body-images/feature-routes.png]

> [image: body-images/header-features.png]

- **197 real countries**, all 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan.
- **Four census stats** that turn your hand upside down each round. Russia costs 1 point on Area but 54 on GDP per Person.
- **Wombo combos**: one clever play can finish two routes at once and pays a cash bonus.
- **Boons and hazards**: every round deals one of each, from *Open Borders* to *Fog of War*, and each expedition ends with a boss hazard.
- **The post office**: spend your winnings on postcards, in four rarities from Common to Legendary.
- **Three expeditions, nine rounds**, with Detours when you're stuck and a postmark bonus for routes that connect.

> [image: body-images/feature-combos.png]
> [image: body-images/feature-mods.png]
> [image: body-images/feature-postcards.png]

> [image: body-images/header-learn-the-world.png]

Statlas teaches without quizzing. A guided tutorial walks you through the rules, and **Learner mode** shows every rank on every card. Play a few runs and you'll know that Nigeria is the 6th most populous country, and that tiny Liechtenstein tops the world for GDP per person.

> [image: body-images/feature-learn.png]

> [image: body-images/header-credits.png]

Game design and direction by Vincent.
Population, median age and GDP per person (PPP) from [Our World in Data](https://ourworldindata.org), CC BY 4.0 (UN World Population Prospects, World Bank).
Area, continents and land borders from [mledoze/countries](https://github.com/mledoze/countries), ODbL 1.0.
Flags from [country-flag-icons](https://github.com/catamphetamine/country-flag-icons), MIT License.
A few values for small or partly recognised states are estimates.

## Before you publish

- The country facts in the text (Russia, Nigeria, Liechtenstein) match the current game data; recheck them if the data changes.
- Pricing isn't set in this kit; nothing in the images claims the game is free.
- The banner says "Play in your browser", which matches the HTML build (`statlas-itch.zip`).
- Upload `statlas-itch.zip` as the playable file and tick "This file will be played in the browser". A viewport around 1280×820 fits the play screen; turn on the fullscreen button.
