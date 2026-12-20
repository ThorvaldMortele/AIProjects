/**
 * Overlay settings, carried in the overlay URL so OBS needs nothing else.
 * Every module can be switched on or off, and some have a style of their own.
 */

export type IconStyle = "rank" | "me" | "team" | "none";
export type GamesStyle = "delta" | "dots" | "letters";

export interface OverlayOptions {
  /** Solo duels instead of team duels. */
  solo: boolean;
  /** Your GeoGuessr user id. */
  a: string | null;
  /** Teammate's user id. Null: follow your highest-rated team. Unused in solo. */
  b: string | null;

  /** Rank badge, your profile picture, both players' pictures (team only), or nothing. */
  icon: IconStyle;
  showName: boolean;
  showDivision: boolean;
  showRecord: boolean;
  showWinRate: boolean;
  showStart: boolean;
  showStreak: boolean;
  /** The flame shows from this many wins in a row. */
  streakFrom: number;
  showGames: boolean;
  gamesStyle: GamesStyle;
  gamesCount: number;
  showModes: boolean;
  modesDelta: boolean;

  /** Card background as "rrggbb"; null uses the theme's surface color. */
  bgColor: string | null;
  /** 0 to 100. At 0 there is no card, only text with a shadow. */
  bgOpacity: number;
  /** "rrggbb"; null matches the team's rank color. */
  rankColor: string | null;
  /** "rrggbb"; null matches the team's rank color. */
  ratingColor: string | null;
  animations: boolean;

  /** A new session starts after this many hours without a game. */
  gapHours: number;
  everySeconds: number;
  /** Builder preview: don't save the session, accept settings from the builder. */
  preview: boolean;
  /** Sample numbers, no API calls. */
  demo: boolean;
}

export const DEFAULTS: OverlayOptions = {
  solo: false,
  a: null,
  b: null,
  icon: "rank",
  showName: true,
  showDivision: true,
  showRecord: true,
  showWinRate: false,
  showStart: true,
  showStreak: true,
  streakFrom: 2,
  showGames: true,
  gamesStyle: "delta",
  gamesCount: 10,
  showModes: false,
  modesDelta: true,
  bgColor: null,
  bgOpacity: 100,
  rankColor: null,
  ratingColor: null,
  animations: true,
  gapHours: 4,
  everySeconds: 15,
  preview: false,
  demo: false,
};

const ID = /^[0-9a-f]{24}$/;
const HEX = /^[0-9a-f]{6}$/;
const ICONS: readonly IconStyle[] = ["rank", "me", "team", "none"];
const GAMES_STYLES: readonly GamesStyle[] = ["delta", "dots", "letters"];

type BoolKey = {
  [K in keyof OverlayOptions]: OverlayOptions[K] extends boolean ? K : never;
}[keyof OverlayOptions];

/** URL parameter for each on/off setting. */
const FLAGS: [string, BoolKey][] = [
  ["solo", "solo"],
  ["name", "showName"],
  ["div", "showDivision"],
  ["record", "showRecord"],
  ["wr", "showWinRate"],
  ["start", "showStart"],
  ["streak", "showStreak"],
  ["games", "showGames"],
  ["modes", "showModes"],
  ["md", "modesDelta"],
  ["anim", "animations"],
];

export function readOptions(params: URLSearchParams): OverlayOptions {
  const id = (key: string) => {
    const v = params.get(key)?.toLowerCase() ?? "";
    return ID.test(v) ? v : null;
  };
  const hex = (key: string) => {
    const v = params.get(key)?.replace(/^#/, "").toLowerCase() ?? "";
    return HEX.test(v) ? v : null;
  };
  const number = (key: string, fallback: number, min: number, max: number) => {
    const n = Number(params.get(key));
    return params.has(key) && params.get(key) !== "" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
    const v = params.get(key) as T | null;
    return v !== null && allowed.includes(v) ? v : fallback;
  };

  const options: OverlayOptions = {
    ...DEFAULTS,
    a: id("a"),
    b: id("b"),
    icon: pick("icon", ICONS, DEFAULTS.icon),
    streakFrom: Math.round(number("sf", DEFAULTS.streakFrom, 1, 10)),
    gamesStyle: pick("gs", GAMES_STYLES, DEFAULTS.gamesStyle),
    gamesCount: Math.round(number("gn", DEFAULTS.gamesCount, 3, 20)),
    bgColor: hex("bg"),
    bgOpacity: Math.round(number("bga", DEFAULTS.bgOpacity, 0, 100)),
    rankColor: hex("rc"),
    ratingColor: hex("tc"),
    gapHours: number("gap", DEFAULTS.gapHours, 0.5, 48),
    everySeconds: number("every", DEFAULTS.everySeconds, 15, 300),
    preview: params.get("preview") === "1",
    demo: params.get("demo") === "1",
  };
  for (const [key, field] of FLAGS) {
    const v = params.get(key);
    if (v !== null) options[field] = v === "1" || v === "true";
  }
  // Older URLs: bg=0 meant "no card", bg=1 the default card.
  if (params.get("bg") === "0" && !params.has("bga")) options.bgOpacity = 0;
  return options;
}

/** Query string with only the settings that differ from the defaults. */
export function overlayQuery(options: OverlayOptions): string {
  const params = new URLSearchParams();
  if (options.a) params.set("a", options.a);
  if (options.b && !options.solo) params.set("b", options.b);
  if (options.icon !== DEFAULTS.icon) params.set("icon", options.icon);
  for (const [key, field] of FLAGS) {
    if (options[field] !== DEFAULTS[field]) params.set(key, options[field] ? "1" : "0");
  }
  if (options.streakFrom !== DEFAULTS.streakFrom) params.set("sf", String(options.streakFrom));
  if (options.gamesStyle !== DEFAULTS.gamesStyle) params.set("gs", options.gamesStyle);
  if (options.gamesCount !== DEFAULTS.gamesCount) params.set("gn", String(options.gamesCount));
  if (options.bgColor) params.set("bg", options.bgColor);
  if (options.bgOpacity !== DEFAULTS.bgOpacity) params.set("bga", String(options.bgOpacity));
  if (options.rankColor) params.set("rc", options.rankColor);
  if (options.ratingColor) params.set("tc", options.ratingColor);
  if (options.gapHours !== DEFAULTS.gapHours) params.set("gap", String(options.gapHours));
  if (options.everySeconds !== DEFAULTS.everySeconds) params.set("every", String(options.everySeconds));
  if (options.preview) params.set("preview", "1");
  if (options.demo) params.set("demo", "1");
  return params.toString();
}
