/** Overlay settings, carried in the overlay URL so OBS needs nothing else. */

export interface OverlayOptions {
  /** Your GeoGuessr user id. */
  a: string | null;
  /** Teammate's user id. Null: follow your highest-rated team. */
  b: string | null;
  showName: boolean;
  showRecord: boolean;
  showGames: boolean;
  showModes: boolean;
  /** Dark card behind the text. Off: text only, with a shadow. */
  card: boolean;
  /** A new session starts after this many hours without a game. */
  gapHours: number;
  everySeconds: number;
  /** Builder preview: don't save the session. */
  preview: boolean;
  /** Sample numbers, no API calls. */
  demo: boolean;
}

export const DEFAULTS: OverlayOptions = {
  a: null,
  b: null,
  showName: true,
  showRecord: true,
  showGames: true,
  showModes: false,
  card: true,
  gapHours: 4,
  everySeconds: 30,
  preview: false,
  demo: false,
};

const ID = /^[0-9a-f]{24}$/;

export function readOptions(params: URLSearchParams): OverlayOptions {
  const id = (key: string) => {
    const v = params.get(key)?.toLowerCase() ?? "";
    return ID.test(v) ? v : null;
  };
  const flag = (key: string, fallback: boolean) => {
    const v = params.get(key);
    return v === null ? fallback : v === "1" || v === "true";
  };
  const number = (key: string, fallback: number, min: number, max: number) => {
    const n = Number(params.get(key));
    return params.has(key) && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    a: id("a"),
    b: id("b"),
    showName: flag("name", DEFAULTS.showName),
    showRecord: flag("record", DEFAULTS.showRecord),
    showGames: flag("games", DEFAULTS.showGames),
    showModes: flag("modes", DEFAULTS.showModes),
    card: flag("bg", DEFAULTS.card),
    gapHours: number("gap", DEFAULTS.gapHours, 0.5, 48),
    everySeconds: number("every", DEFAULTS.everySeconds, 15, 300),
    preview: flag("preview", false),
    demo: flag("demo", false),
  };
}

/** Query string with only the settings that differ from the defaults. */
export function overlayQuery(options: OverlayOptions): string {
  const params = new URLSearchParams();
  if (options.a) params.set("a", options.a);
  if (options.b) params.set("b", options.b);
  const flags: [string, boolean, boolean][] = [
    ["name", options.showName, DEFAULTS.showName],
    ["record", options.showRecord, DEFAULTS.showRecord],
    ["games", options.showGames, DEFAULTS.showGames],
    ["modes", options.showModes, DEFAULTS.showModes],
    ["bg", options.card, DEFAULTS.card],
  ];
  for (const [key, value, fallback] of flags) if (value !== fallback) params.set(key, value ? "1" : "0");
  if (options.gapHours !== DEFAULTS.gapHours) params.set("gap", String(options.gapHours));
  if (options.everySeconds !== DEFAULTS.everySeconds) params.set("every", String(options.everySeconds));
  if (options.preview) params.set("preview", "1");
  if (options.demo) params.set("demo", "1");
  return params.toString();
}
