import { board, configureApi, ping, submit, type BoardOptions, type SubmitOptions } from "./api";
import { config } from "./config";
import { dayKey, dayNumber, formatCountdown, msUntilNextDay, type DayKey } from "./day";
import { dailyRng, type Rng } from "./rng";
import { share, shareText, type ShareInput, type ShareOutcome } from "./share";
import { getStreak, hasPlayedToday, loadResult, recordPlay, saveResult, type StreakState } from "./streak";

export * from "./api";
export * from "./config";
export * from "./day";
export * from "./id";
export * from "./more";
export * from "./rng";
export * from "./share";
export * from "./source";
export * from "./storage";
export * from "./streak";

export interface SetupOptions {
  /** Slug used for storage keys, the seed and the API, e.g. "closer". Lowercase, digits and dashes. */
  game: string;
  /** Title shown in share text, e.g. "Closer". */
  title: string;
  /** Launch day: puzzle #1. "YYYY-MM-DD". */
  launch: DayKey;
  /** Override ship.config.json's apiUrl (e.g. "" to force offline). */
  apiUrl?: string;
  /** Public URL for share text. Defaults to the current page. */
  url?: string;
}

export interface Daily {
  game: string;
  day: DayKey;
  number: number;
  /** Today's seeded generator. Use only this for anything that must match across players. */
  rng: Rng;
  playedToday(): boolean;
  streak(): StreakState;
  /** Today's saved result, if the player already finished. */
  result<T>(): T | null;
  /**
   * Call on the player's first real move. With "play" and "finish" it shows in /stats whether people
   * leave on the first screen or partway through. Safe to call on every move: it is sent once.
   */
  start(): void;
  /** Call once when today's run ends: saves the result, counts the streak, pings the API. */
  finish<T>(result: T): StreakState;
  submit(score: number, options?: SubmitOptions): Promise<boolean>;
  board(options?: BoardOptions): Promise<Awaited<ReturnType<typeof board>>>;
  /** Builds the share text (title, number, url filled in) and shares or copies it. */
  share(input: Omit<ShareInput, "title" | "number" | "url">): Promise<ShareOutcome>;
  /** "3h 12m" until the next puzzle. */
  countdown(): string;
}

/**
 * One call at the top of every game:
 *   const daily = setup({ game: "closer", title: "Closer", launch: "2026-12-19" });
 * It also sends a "play" ping, which never blocks or throws.
 */
export function setup(options: SetupOptions): Daily {
  const { game, title, launch } = options;
  const day = dayKey();
  const url = options.url ?? globalThis.location?.origin ?? "";
  configureApi({ apiUrl: options.apiUrl ?? config.apiUrl, game });
  // Every call below names its own game, so a second setup() (e.g. a hard mode) can't redirect this one.
  void ping("play", day, game);
  let started = false;

  return {
    game,
    day,
    number: dayNumber(launch, day),
    rng: dailyRng(game, day),
    playedToday: () => hasPlayedToday(game, day),
    streak: () => getStreak(game, day),
    result: <T>() => loadResult<T>(game, day),
    start() {
      if (started) return;
      started = true;
      void ping("start", day, game);
    },
    finish<T>(result: T) {
      saveResult(game, day, result);
      const streak = recordPlay(game, day);
      void ping("finish", day, game);
      return streak;
    },
    submit: (score, submitOptions) => submit(score, { day, ...submitOptions, game }),
    board: (boardOptions) => board({ day, ...boardOptions, game }),
    share: (input) => share(shareText({ title, number: dayNumber(launch, day), url, ...input })),
    countdown: () => formatCountdown(msUntilNextDay()),
  };
}
