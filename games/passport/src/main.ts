/**
 * Visa Versa (first called Scrap Passport Forgery): a back-room forgery sim. Strip used passports for
 * parts and rebuild them for clients, under rules that tighten every day.
 *
 * The game itself is a prebuilt PixiJS bundle (`public/game.js`, loaded by
 * index.html as a classic script), shipped as it came from the ship-a-thon
 * build: there is no source in this repo. It draws into #game, saves to
 * localStorage (`spf_save`, `spf_muted`) and needs no network, so the offline
 * rule holds without this file.
 *
 * This is a run-based game, not a daily puzzle, and its days are in-game days.
 * Around it this file only adds the shared "play" ping (the analytics), which
 * never blocks and resolves even when the API is down. It does not import
 * theme.css: the game draws its own look on a canvas and the page keeps the
 * game's own styles, as in the itch.io build.
 */
import { setup } from "@ship/daily";

/** The game's home: share links point here, wherever the page was opened (see also index.html). */
const SITE = "https://playvisaversa.com";

setup({ game: "passport", title: "Visa Versa", launch: "2026-12-20", url: SITE });
