/**
 * Tool template: input -> run -> output -> copy. No daily seed or streak.
 * Replace the TOOL section with the real tool. Keep the ping calls so the
 * day-7 check can count returning users.
 */
import "@ship/daily/theme.css";
import "./style.css";
import { config, configureApi, copyText, ping } from "@ship/daily";

const TITLE = "__TITLE__";
const PITCH = "__PITCH__";

configureApi({ apiUrl: config.apiUrl, game: "__SLUG__" });
void ping("play");

// ---------------------------------------------------------------- TOOL
const INPUT_LABEL = "Input";
const INPUT_PLACEHOLDER = "Paste something here";
const RUN_LABEL = "Run";

/** The whole tool. Can be async (e.g. call a route on the api Worker). */
async function run(input: string): Promise<string> {
  const words = input.trim().split(/\s+/).filter(Boolean).length;
  return `${words} words, ${input.length} characters`;
}
// ---------------------------------------------------------------- END TOOL

const app = document.querySelector<HTMLElement>("#app")!;
app.innerHTML = `
  <header>
    <h1>${esc(TITLE)}</h1>
    <p class="muted">${esc(PITCH)}</p>
  </header>
  <section class="card stack">
    <label for="input">${esc(INPUT_LABEL)}</label>
    <textarea id="input" rows="8" placeholder="${esc(INPUT_PLACEHOLDER)}"></textarea>
    <button id="run">${esc(RUN_LABEL)}</button>
  </section>
  <section class="card stack" id="output-card" hidden>
    <pre id="output"></pre>
    <button id="copy" class="secondary">Copy</button>
  </section>
  <footer class="muted"><a href="${esc(config.hubUrl)}">More from ${esc(config.name)}</a></footer>`;

const input = app.querySelector<HTMLTextAreaElement>("#input")!;
const runButton = app.querySelector<HTMLButtonElement>("#run")!;
const outputCard = app.querySelector<HTMLElement>("#output-card")!;
const output = app.querySelector<HTMLElement>("#output")!;

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  try {
    output.textContent = await run(input.value);
    outputCard.hidden = false;
    void ping("use");
  } catch (err) {
    output.textContent = `Something went wrong: ${err instanceof Error ? err.message : String(err)}`;
    outputCard.hidden = false;
  } finally {
    runButton.disabled = false;
  }
});

app.querySelector("#copy")!.addEventListener("click", async () => {
  toast((await copyText(output.textContent ?? "")) ? "Copied to clipboard" : "Couldn't copy, sorry");
});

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
