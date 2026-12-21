/**
 * The CrazyGames build (`npm run build:crazygames`). Everything here does nothing in the other
 * builds: `CG` is a build-time constant, so the bundler drops it.
 *
 * Their rules, as far as they shape the game: no links to our other games or our own site, new
 * players land in gameplay, `muteAudio` beats the game's own sound button, and `gameplayStart` /
 * `gameplayStop` say when someone is playing. See crazygames/SUBMISSION.md.
 */
export const CG = import.meta.env.MODE === "crazygames";

/** The parts of the SDK used here. Full types: https://sdk.crazygames.com/crazygames-sdk-v3.d.ts */
interface Sdk {
  init(): Promise<void>;
  game: {
    settings: { muteAudio: boolean };
    addSettingsChangeListener(listener: (settings: { muteAudio: boolean }) => void): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    reportGameCompletedPercentage(percentage: number): void;
  };
}

let sdk: Sdk | null = null;
let siteMuted = false;
let playing = false;

/** Every SDK call goes through here: off CrazyGames, blocked or offline, the game just carries on. */
function call(run: (game: Sdk["game"]) => void): void {
  if (!sdk) return;
  try {
    run(sdk.game);
  } catch {
    /* the SDK is a nice-to-have */
  }
}

/** Starts the SDK in the background. The game never waits for it. */
export async function startSdk(): Promise<void> {
  if (!CG) return;
  try {
    const loaded = (window as unknown as { CrazyGames?: { SDK: Sdk } }).CrazyGames?.SDK;
    if (!loaded) return;
    await loaded.init();
    sdk = loaded;
  } catch {
    return;
  }
  call((game) => {
    siteMuted = game.settings.muteAudio;
    game.addSettingsChangeListener((settings) => (siteMuted = settings.muteAudio));
  });
  if (playing) call((game) => game.gameplayStart());
}

/** The player muted games on CrazyGames itself. */
export const mutedBySite = () => siteMuted;

/** Say whether a round is being played. Safe to call on every draw: only changes are sent. */
export function setPlaying(now: boolean): void {
  if (!CG || now === playing) return;
  playing = now;
  call((game) => (now ? game.gameplayStart() : game.gameplayStop()));
}

/** All nine rounds cleared: the site celebrates, and the game counts as completed. */
export function runWon(): void {
  call((game) => {
    game.happytime();
    game.reportGameCompletedPercentage(100);
  });
}
