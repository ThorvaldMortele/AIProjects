/**
 * GeoGuessr Team Duels Overlay. Two pages from one bundle:
 *   /          builder: your profile + teammate's -> overlay URL, preview, copy
 *   /overlay   the OBS browser source (see overlay.ts)
 *
 * Private stream tool (CLAUDE.md rule 10): unlisted on the hub, and it reads
 * GeoGuessr only through the api Worker's GET /geoguessr/team route.
 */
import "@ship/daily/theme.css";
import "./style.css";
import { config, configureApi, copyText, ping } from "@ship/daily";
import { esc } from "./html";
import { DEFAULTS, overlayQuery, readOptions, type OverlayOptions } from "./options";
import { startOverlay } from "./overlay";
import { fetchTeam, parseUserId, teamLabel } from "./team";

const TITLE = "GeoGuessr Team Duels Overlay";
const PITCH = "Stream overlay: your ranked team duels rating change this session.";

configureApi({ apiUrl: config.apiUrl, game: "geoguessr-overlay" });

const app = document.querySelector<HTMLElement>("#app")!;
const isOverlay = location.pathname.replace(/\/+$/, "") === "/overlay";

if (isOverlay) {
  void ping("overlay");
  startOverlay(app, readOptions(new URLSearchParams(location.search)));
} else {
  void ping("play");
  builder();
}

// ---------------------------------------------------------------- TOOL
function builder(): void {
  const GAPS = [1, 2, 4, 6, 8, 12];
  const checkbox = (id: string, label: string, checked: boolean) => `
    <label class="check"><input type="checkbox" id="${id}"${checked ? " checked" : ""} /> ${esc(label)}</label>`;

  app.innerHTML = `
    <header>
      <h1>${esc(TITLE)}</h1>
      <p class="muted">${esc(PITCH)} For your own stream: it reads public ranked data from GeoGuessr.</p>
    </header>
    <section class="card stack">
      <label for="me">Your GeoGuessr profile</label>
      <input id="me" autocomplete="off" spellcheck="false" placeholder="https://www.geoguessr.com/user/…" />
      <label for="mate">Your teammate's profile</label>
      <input id="mate" autocomplete="off" spellcheck="false" placeholder="Leave empty to follow your best team" />
      <p class="muted small">Paste profile links or IDs. Open a profile on geoguessr.com and copy the address bar.</p>

      <fieldset class="stack">
        <legend>Show</legend>
        ${checkbox("opt-name", "Team name and division", DEFAULTS.showName)}
        ${checkbox("opt-record", "Wins and losses this session", DEFAULTS.showRecord)}
        ${checkbox("opt-games", "Last games with rating change", DEFAULTS.showGames)}
        ${checkbox("opt-modes", "Rating per mode (Moving, No Move, NMPZ)", DEFAULTS.showModes)}
        ${checkbox("opt-bg", "Dark card behind the text", DEFAULTS.card)}
      </fieldset>

      <label for="gap">Start a new session after</label>
      <select id="gap">
        ${GAPS.map((h) => `<option value="${h}"${h === DEFAULTS.gapHours ? " selected" : ""}>${h} ${h === 1 ? "hour" : "hours"} without a game</option>`).join("")}
      </select>
      <button id="run">Make overlay URL</button>
    </section>

    <section class="card stack" id="output-card" hidden>
      <p id="found" class="muted"></p>
      <pre id="output"></pre>
      <button id="copy" class="secondary">Copy</button>
    </section>

    <section class="card stack">
      <h2>Preview</h2>
      <div class="preview"><iframe id="preview" title="Overlay preview" src="/overlay?${overlayQuery({ ...DEFAULTS, demo: true })}"></iframe></div>
      <p class="muted small" id="preview-note">Sample numbers. Make your URL to see your team.</p>
    </section>

    <section class="card stack">
      <h2>Add it to OBS</h2>
      <ol class="steps">
        <li>Sources, then <strong>+</strong>, then <strong>Browser</strong>.</li>
        <li>Paste the URL. Width <strong>420</strong>, height <strong>300</strong>.</li>
        <li>The session starts when the overlay first loads and survives OBS restarts.</li>
        <li>New session by hand: right-click the source, <strong>Interact</strong>, then double-click the overlay.</li>
      </ol>
    </section>
    <footer class="muted"><a href="${esc(config.hubUrl)}">More from ${esc(config.name)}</a></footer>`;

  const $ = <T extends HTMLElement>(selector: string) => app.querySelector<T>(selector)!;
  const me = $<HTMLInputElement>("#me");
  const mate = $<HTMLInputElement>("#mate");
  const runButton = $<HTMLButtonElement>("#run");
  const outputCard = $("#output-card");
  const output = $("#output");
  const found = $("#found");
  const preview = $<HTMLIFrameElement>("#preview");
  const previewNote = $("#preview-note");
  const checked = (id: string) => $<HTMLInputElement>(`#${id}`).checked;

  function readForm(): OverlayOptions | string {
    const a = parseUserId(me.value);
    if (!a) return "Paste your GeoGuessr profile link or ID first.";
    const b = mate.value.trim() ? parseUserId(mate.value) : null;
    if (mate.value.trim() && !b) return "That teammate link has no GeoGuessr ID in it.";
    if (a === b) return "Your teammate's profile is the same as yours.";
    return {
      ...DEFAULTS,
      a,
      b,
      showName: checked("opt-name"),
      showRecord: checked("opt-record"),
      showGames: checked("opt-games"),
      showModes: checked("opt-modes"),
      card: checked("opt-bg"),
      gapHours: Number($<HTMLSelectElement>("#gap").value) || DEFAULTS.gapHours,
    };
  }

  let lookup = 0;
  runButton.addEventListener("click", () => {
    const options = readForm();
    if (typeof options === "string") {
      toast(options);
      return;
    }
    // The URL works without the API; the team check below only fills in a confirmation line.
    output.textContent = `${location.origin}/overlay?${overlayQuery(options)}`;
    outputCard.hidden = false;
    preview.src = `/overlay?${overlayQuery({ ...options, preview: true })}`;
    previewNote.textContent = "Live preview. The session here is separate from the one in OBS.";
    void ping("use");

    const current = ++lookup;
    found.textContent = "Looking up your team\u2026";
    void fetchTeam(options.a!, options.b).then((result) => {
      if (current !== lookup) return;
      found.textContent = result.ok
        ? `Found ${teamLabel(result.team)}: ${result.team.rating ?? "placement"}${result.team.divisionName ? `, ${result.team.divisionName}` : ""}.`
        : result.reason === "no-team"
          ? `${result.message}. Check both links; the URL works once you've played ranked team duels together.`
          : `Couldn't check the team (${result.message}). The URL is still fine.`;
    });
  });

  app.querySelector("#copy")!.addEventListener("click", async () => {
    toast((await copyText(output.textContent ?? "")) ? "Copied to clipboard" : "Couldn't copy, sorry");
  });
}
// ---------------------------------------------------------------- END TOOL

let toastTimer: number | undefined;
function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "toast", textContent: message });
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2000);
}
