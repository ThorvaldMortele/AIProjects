/**
 * Daily game template. Out of the box it is a tiny number guess that uses
 * every shared piece: daily seed, streak, saved result, share text, score
 * submit and leaderboard. Replace the GAME section with the real game and
 * keep the rest of the flow (setup -> play -> finish -> share/board).
 */
import "@ship/daily/theme.css";
import "./style.css";
import { config, moreGamesCard, setup } from "@ship/daily";

const TITLE = "Hello";
const PITCH = "Guess today's number from 1 to 100 in seven tries. Pipeline test.";

// Sends a "play" ping and seeds today's puzzle. Never blocks, works offline.
const daily = setup({ game: "hello", title: TITLE, launch: "2026-12-18" });

// ---------------------------------------------------------------- GAME
const MAX_TRIES = 7;
const target = daily.rng.int(1, 100); // the same number for everyone today

interface Result {
  guesses: number[];
  won: boolean;
}

let guesses: number[] = daily.result<Result>()?.guesses ?? [];
const won = () => guesses.includes(target);
const over = () => won() || guesses.length >= MAX_TRIES;
const hint = (guess: number) => (guess === target ? "🟩" : guess < target ? "⬆️" : "⬇️");

function playView(): string {
  const left = MAX_TRIES - guesses.length;
  const rows = guesses
    .map((g) => `<li><span class="mono">${g}</span> ${hint(g)} ${g < target ? "higher" : "lower"}</li>`)
    .join("");
  return `
    <ol class="guesses">${rows}</ol>
    <form id="guess" class="row">
      <input name="n" type="number" inputmode="numeric" min="1" max="100" placeholder="1 to 100" required autofocus />
      <button type="submit">Guess</button>
    </form>
    <p class="muted">${left} ${left === 1 ? "try" : "tries"} left</p>`;
}

function resultView(): string {
  const line = won()
    ? `You got it in <strong>${guesses.length}/${MAX_TRIES}</strong>.`
    : `Out of tries. Today's number was <strong>${target}</strong>.`;
  return `
    <p class="result">${line}</p>
    <p class="grid" aria-label="Your guesses">${guesses.map(hint).join("")}</p>
    <div class="row">
      <button id="share">Share result</button>
    </div>
    <p class="muted">Next puzzle in <span id="countdown">${daily.countdown()}</span></p>
    ${moreGamesCard("hello", "While you wait")}`;
}

function onFinish(): void {
  daily.finish<Result>({ guesses, won: won() });
  // Submit first, then show the board, so the player's own score is on it.
  if (won()) void daily.submit(guesses.length).then(loadBoard);
  else void loadBoard();
}

function shareInput() {
  return { score: `${won() ? guesses.length : "X"}/${MAX_TRIES}`, grid: guesses.map(hint).join("") };
}

// Lower is better here (fewer tries). Use "desc" for points.
const BOARD_ORDER = "asc" as const;
// ---------------------------------------------------------------- END GAME

const app = document.querySelector<HTMLElement>("#app")!;

function render(): void {
  const streak = daily.streak();
  app.innerHTML = `
    <header>
      <h1>${esc(TITLE)} <span class="muted">#${daily.number}</span></h1>
      <p class="muted">${esc(PITCH)}</p>
    </header>
    <section class="card">${over() ? resultView() : playView()}</section>
    <section class="card" id="board" hidden></section>
    <footer class="muted">
      <span>Streak ${streak.current} · Best ${streak.best}</span>
      <a href="${esc(config.hubUrl)}">More from ${esc(config.name)}</a>
    </footer>`;

  app.querySelector<HTMLFormElement>("#guess")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = (event.currentTarget as HTMLFormElement).elements.namedItem("n") as HTMLInputElement;
    const n = Number.parseInt(input.value, 10);
    if (!Number.isInteger(n) || n < 1 || n > 100 || guesses.includes(n)) {
      toast("Pick a new number from 1 to 100");
      return;
    }
    daily.start();
    guesses = [...guesses, n];
    if (over()) onFinish();
    render();
  });

  app.querySelector("#share")?.addEventListener("click", async () => {
    const outcome = await daily.share(shareInput());
    toast(outcome === "failed" ? "Couldn't copy, sorry" : outcome === "copied" ? "Copied to clipboard" : "Shared");
  });
}

async function loadBoard(): Promise<void> {
  const board = await daily.board({ order: BOARD_ORDER, limit: 5 });
  const el = app.querySelector<HTMLElement>("#board"); // look it up after the await: render() may have replaced it
  if (!el || !board || board.total === 0) return;
  el.hidden = false;
  el.innerHTML = `
    <h2>Today</h2>
    <ol class="board">${board.top
      .map((row) => `<li class="${row.you ? "you" : ""}"><span>${esc(row.name ?? (row.you ? "You" : "Player"))}</span><span class="mono">${row.score}</span></li>`)
      .join("")}</ol>
    ${board.rank ? `<p class="muted">You're #${board.rank} of ${board.total}</p>` : ""}`;
}

let toastTimer: number | undefined;
function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "toast", textContent: message });
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2000);
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

setInterval(() => {
  const el = document.querySelector("#countdown");
  if (el) el.textContent = daily.countdown();
}, 1000);

render();
// Coming back after finishing today: show the board straight away.
if (over()) void loadBoard();
