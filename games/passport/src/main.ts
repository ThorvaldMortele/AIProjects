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
 * Around it this file only adds the shared "play", "start" and "finish" pings (the
 * analytics), which never block and resolve even when the API is down. It does not
 * import theme.css: the game draws its own look on a canvas and the page keeps the
 * game's own styles, as in the itch.io build.
 *
 * A new build of the game replaces public/game.js. index.html is ours now: its title, metadata,
 * description, favicon and font files (public/fonts) are not in the game's own build, so keep them.
 */
import { ping, setup } from "@ship/daily";

/** The game's home: share links point here, wherever the page was opened (see also index.html). */
const SITE = "https://playvisaversa.com";

const daily = setup({ game: "passport", title: "Visa Versa", launch: "2026-12-20", url: SITE });

/**
 * The bundle has no hooks, but it saves { day, ... } to `spf_save` when an in-game day begins (new
 * game or continue) and again, with the next day, when one is completed. So the first save means the
 * player started, and a save with a later day means they finished a day.
 */
const SAVE_KEY = "spf_save";
let day: number | null = null;
let finished = false;

function onSave(raw: string): void {
  const next = Number((JSON.parse(raw) as { day?: unknown } | null)?.day);
  if (!Number.isFinite(next)) return;
  daily.start();
  if (day !== null && next > day && !finished) {
    finished = true;
    void ping("finish", daily.day, daily.game);
  }
  day = next;
}

const setItem = Storage.prototype.setItem;
Storage.prototype.setItem = function (this: Storage, key: string, value: string): void {
  setItem.call(this, key, value); // the save itself comes first, and its errors stay the game's
  if (key !== SAVE_KEY) return;
  try {
    onSave(value);
  } catch {
    // Only analytics: never get in the way of the game.
  }
};
