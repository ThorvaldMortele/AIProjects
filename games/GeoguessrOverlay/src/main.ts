/**
 * GeoGuessr Duels Overlay (ranked team or solo duels). Two pages from one bundle:
 *   /          builder: profiles + modules + colors -> overlay URL, with a live preview
 *   /overlay   the OBS browser source (see overlay.ts)
 *
 * Private stream tool (CLAUDE.md rule 10): unlisted on the hub, and it reads
 * GeoGuessr only through the api Worker's GET /geoguessr/team route.
 */
import "@ship/daily/theme.css";
import "./style.css";
import { config, configureApi, copyText, ping } from "@ship/daily";
import { esc } from "./html";
import { DEFAULTS, overlayQuery, readOptions, type GamesStyle, type IconStyle, type OverlayOptions } from "./options";
import { startOverlay } from "./overlay";
import { fetchRanked, parseUserId, teamLabel } from "./team";

/** Browser source size suggested for OBS; the preview uses the same. */
const OBS_WIDTH = 520;
const OBS_HEIGHT = 320;

const TITLE = "GeoGuessr Duels Overlay";
const PITCH = "Stream overlay: your ranked duels rating change this session, solo or team.";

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
  const theme = getComputedStyle(document.documentElement);
  const themeHex = (name: string, fallback: string) => toHex(theme.getPropertyValue(name)) ?? fallback;
  const SURFACE = themeHex("--surface", "#1a1d23");
  const ACCENT = themeHex("--accent", "#ffc83d");
  const TEXT = themeHex("--text", "#eceef1");
  const GAPS = [1, 2, 4, 6, 8, 12];

  /** An on/off module; its own settings (`sub`) show only while it is on. */
  const toggle = (id: string, label: string, checked: boolean, sub = "") => `
    <div class="module">
      <label class="check"><input type="checkbox" id="${id}"${checked ? " checked" : ""} /> ${esc(label)}</label>
      ${sub ? `<div class="sub" data-sub-of="${id}"${checked ? "" : " hidden"}>${sub}</div>` : ""}
    </div>`;
  const subCheck = (id: string, label: string, checked: boolean) =>
    `<label class="check"><input type="checkbox" id="${id}"${checked ? " checked" : ""} /> ${esc(label)}</label>`;
  const choice = (name: string, label: string, choices: [string, string][], value: string) => `
    <div class="choice">
      <span class="choice-label" id="${name}-label">${esc(label)}</span>
      <div class="seg" role="radiogroup" aria-labelledby="${name}-label">
        ${choices
          .map(
            ([v, text]) =>
              `<label><input type="radio" name="${name}" value="${v}"${v === value ? " checked" : ""} /><span>${esc(text)}</span></label>`,
          )
          .join("")}
      </div>
    </div>`;
  const colorRow = (id: string, label: string, value: string) => `
    <div class="color-row">
      <span>${esc(label)}</span>
      <label class="check"><input type="checkbox" id="${id}-auto" checked /> Match rank</label>
      <input type="color" id="${id}" value="${value}" disabled aria-label="${esc(label)} color" />
    </div>`;

  app.innerHTML = `
    <header>
      <h1>${esc(TITLE)}</h1>
      <p class="muted">${esc(PITCH)} For your own stream: it reads public ranked data from GeoGuessr.</p>
    </header>

    <div class="layout">
      <div class="col col-main">
        <section class="card stack area-profiles">
          ${choice("mode", "Ranked mode", [["team", "Team duels"], ["solo", "Solo duels"]], DEFAULTS.solo ? "solo" : "team")}
          <label for="me">Your GeoGuessr profile</label>
          <input id="me" autocomplete="off" spellcheck="false" placeholder="https://www.geoguessr.com/user/…" />
          <div class="stack" id="mate-field">
            <label for="mate">Your teammate's profile</label>
            <input id="mate" autocomplete="off" spellcheck="false" placeholder="Leave empty to follow your best team" />
          </div>
          <p class="muted small">Paste profile links or IDs. Open a profile on geoguessr.com and copy the address bar.</p>
        </section>

        <section class="card stack area-show">
          <h2>What to show</h2>
          <div class="modules">
            <div class="module sub-pad">
              ${choice("icon", "Icon", [["rank", "Rank badge"], ["me", "My picture"], ["team", "Both players"], ["none", "None"]], DEFAULTS.icon)}
            </div>
            ${toggle("opt-name", "Team name", DEFAULTS.showName)}
            ${toggle("opt-div", "Rank name", DEFAULTS.showDivision)}
            ${toggle(
              "opt-streak",
              "Win streak flame",
              DEFAULTS.showStreak,
              choice("sf", "Show from", [["1", "1 win"], ["2", "2 wins"], ["3", "3 wins"], ["5", "5 wins"]], String(DEFAULTS.streakFrom)),
            )}
            ${toggle("opt-record", "Wins and losses", DEFAULTS.showRecord, subCheck("opt-wr", "Win rate", DEFAULTS.showWinRate))}
            ${toggle("opt-start", "Session start rating", DEFAULTS.showStart)}
            ${toggle(
              "opt-games",
              "Game history",
              DEFAULTS.showGames,
              choice("gs", "Style", [["delta", "+16 per game"], ["dots", "Dots"], ["letters", "W / L"]], DEFAULTS.gamesStyle) +
                choice("gn", "Games shown", [["5", "5"], ["10", "10"], ["15", "15"], ["20", "20"]], String(DEFAULTS.gamesCount)),
            )}
            ${toggle("opt-modes", "Rating per mode", DEFAULTS.showModes, subCheck("opt-md", "Change this session", DEFAULTS.modesDelta))}
          </div>
        </section>

        <section class="card stack area-colors">
          <h2>Colors</h2>
          <div class="color-row">
            <span>Background</span>
            <input type="color" id="bg" value="${SURFACE}" aria-label="Background color" />
            <input type="range" id="bga" min="0" max="100" step="5" value="${DEFAULTS.bgOpacity}" aria-label="Background opacity" />
            <span id="bga-value" class="mono small">${DEFAULTS.bgOpacity}%</span>
          </div>
          ${colorRow("rc", "Rank text", ACCENT)}
          ${colorRow("tc", "Rating text", TEXT)}
          <p class="muted small">Match rank: Bronze, Silver, Gold, Master and Champion each have a color. Opacity 0% drops the card and keeps only the text.</p>
          <button class="secondary" id="reset-colors">Reset colors</button>
        </section>

        <section class="card stack area-session">
          <h2>Session and motion</h2>
          <label for="gap">Start a new session after</label>
          <select id="gap">
            ${GAPS.map((h) => `<option value="${h}"${h === DEFAULTS.gapHours ? " selected" : ""}>${h} ${h === 1 ? "hour" : "hours"} without a game</option>`).join("")}
          </select>
          <div class="modules">${toggle("opt-anim", "Animations on wins, losses and changes", DEFAULTS.animations)}</div>
        </section>

        <section class="card stack area-obs">
          <h2>Add it to OBS</h2>
          <ol class="steps">
            <li>Sources, then <strong>+</strong>, then <strong>Browser</strong>.</li>
            <li>Paste the URL. Width <strong>${OBS_WIDTH}</strong>, height <strong>${OBS_HEIGHT}</strong>.</li>
            <li>The session starts when the overlay first loads and survives OBS restarts.</li>
            <li>New session by hand: right-click the source, <strong>Interact</strong>, then double-click the overlay.</li>
            <li>Changed a setting? Copy the new URL into the source's properties.</li>
          </ol>
        </section>
      </div>

      <div class="col col-side">
        <section class="card stack area-preview">
          <h2>Preview</h2>
          <div class="preview"><iframe id="preview" title="Overlay preview"></iframe></div>
          <div class="row sims">
            <button class="secondary" data-sim="win">Play a win</button>
            <button class="secondary" data-sim="loss">Play a loss</button>
            <button class="secondary" data-sim="rankup">Rank up</button>
          </div>
          <p class="muted small" id="preview-note"></p>
        </section>

        <section class="card stack area-url">
          <h2>Your overlay URL</h2>
          <p id="found" class="muted small" hidden></p>
          <pre id="output"></pre>
          <button id="copy">Copy URL</button>
        </section>
      </div>
    </div>
    <footer class="muted"><a href="${esc(config.hubUrl)}">More from ${esc(config.name)}</a></footer>`;

  const $ = <T extends HTMLElement>(selector: string) => app.querySelector<T>(selector)!;
  const me = $<HTMLInputElement>("#me");
  const mate = $<HTMLInputElement>("#mate");
  const output = $("#output");
  const found = $("#found");
  const copyButton = $<HTMLButtonElement>("#copy");
  const preview = $<HTMLIFrameElement>("#preview");
  const previewNote = $("#preview-note");
  const checked = (id: string) => $<HTMLInputElement>(`#${id}`).checked;
  const radio = (name: string) => app.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? "";
  const color = (id: string) => $<HTMLInputElement>(`#${id}`).value.replace(/^#/, "").toLowerCase();

  function settings(): OverlayOptions {
    const solo = radio("mode") === "solo";
    const icon = radio("icon") as IconStyle;
    return {
      ...DEFAULTS,
      solo,
      a: parseUserId(me.value),
      b: !solo && mate.value.trim() ? parseUserId(mate.value) : null,
      icon: solo && icon === "team" ? "me" : icon,
      showName: checked("opt-name"),
      showDivision: checked("opt-div"),
      showStreak: checked("opt-streak"),
      streakFrom: Number(radio("sf")) || DEFAULTS.streakFrom,
      showRecord: checked("opt-record"),
      showWinRate: checked("opt-wr"),
      showStart: checked("opt-start"),
      showGames: checked("opt-games"),
      gamesStyle: radio("gs") as GamesStyle,
      gamesCount: Number(radio("gn")) || DEFAULTS.gamesCount,
      showModes: checked("opt-modes"),
      modesDelta: checked("opt-md"),
      bgColor: color("bg") === SURFACE.slice(1) ? null : color("bg"),
      bgOpacity: Number($<HTMLInputElement>("#bga").value),
      rankColor: checked("rc-auto") ? null : color("rc"),
      ratingColor: checked("tc-auto") ? null : color("tc"),
      animations: checked("opt-anim"),
      gapHours: Number($<HTMLSelectElement>("#gap").value) || DEFAULTS.gapHours,
    };
  }

  /** Why there is no URL yet, or null when the profile fields are fine. */
  function profileProblem(s: OverlayOptions): string | null {
    if (!me.value.trim()) return "Paste your profile link above to get your URL.";
    if (!s.a) return "That profile link has no GeoGuessr ID in it.";
    if (s.solo) return null;
    if (mate.value.trim() && !s.b) return "That teammate link has no GeoGuessr ID in it.";
    if (s.a === s.b) return "Your teammate's profile is the same as yours.";
    return null;
  }

  let loadedIds: string | null = null;
  let lookupId = 0;

  /** Redraw everything from the form: sub-settings, URL and preview. */
  function update(): void {
    for (const sub of app.querySelectorAll<HTMLElement>("[data-sub-of]")) sub.hidden = !checked(sub.dataset.subOf!);
    $<HTMLInputElement>("#rc").disabled = checked("rc-auto");
    $<HTMLInputElement>("#tc").disabled = checked("tc-auto");

    // Solo: no teammate, no "both players" picture, and the name is yours.
    const solo = radio("mode") === "solo";
    $("#mate-field").hidden = solo;
    const bothPlayers = app.querySelector<HTMLInputElement>('input[name="icon"][value="team"]')!;
    bothPlayers.closest("label")!.hidden = solo;
    if (solo && bothPlayers.checked) app.querySelector<HTMLInputElement>('input[name="icon"][value="me"]')!.checked = true;
    const nameLabel = $<HTMLInputElement>("#opt-name").nextSibling;
    if (nameLabel) nameLabel.textContent = solo ? " Player name" : " Team name";

    const s = settings();
    $("#bga-value").textContent = `${s.bgOpacity}%`;
    const problem = profileProblem(s);
    output.textContent = problem ?? `${location.origin}/overlay?${overlayQuery(s)}`;
    output.classList.toggle("muted", problem !== null);
    copyButton.disabled = problem !== null;

    // New players: reload the preview. Same players: just send it the new settings.
    const ids = problem ? `demo|${s.solo}` : `${s.solo}|${s.a}|${s.b ?? ""}`;
    if (ids !== loadedIds) {
      loadedIds = ids;
      const shown: OverlayOptions = problem ? { ...s, a: null, b: null, demo: true } : { ...s, preview: true };
      preview.src = `/overlay?${overlayQuery(shown)}`;
      previewNote.textContent = problem
        ? `Sample numbers. Paste your profile to see ${s.solo ? "your solo rating" : "your team"}.`
        : `${s.solo ? "Your solo duels" : "Your team"}, live. Plays here are pretend and don't touch the session in OBS.`;
      if (problem) found.hidden = true;
      else lookUp(s.solo, s.a!, s.b);
    } else {
      preview.contentWindow?.postMessage({ type: "options", query: overlayQuery(s) }, location.origin);
    }
  }

  function lookUp(solo: boolean, a: string, b: string | null): void {
    const current = ++lookupId;
    found.hidden = false;
    found.textContent = solo ? "Looking you up\u2026" : "Looking up your team\u2026";
    void fetchRanked(solo, a, b).then((result) => {
      if (current !== lookupId) return;
      if (result.ok) {
        const { rating, divisionName } = result.team;
        found.textContent = `Found ${teamLabel(result.team)}: ${rating ?? (solo ? "no solo rating yet" : "placement")}${divisionName ? `, ${divisionName}` : ""}.`;
      } else if (result.reason === "no-team") {
        found.textContent = `${result.message}. Check both links; the URL works once you've played ranked team duels together.`;
      } else if (result.reason === "no-player") {
        found.textContent = `${result.message}. Check the profile link.`;
      } else {
        found.textContent = `Couldn't check ${solo ? "your profile" : "the team"} (${result.message}). The URL is still fine.`;
      }
    });
  }

  // Profile fields wait for a pause in typing; everything else updates straight away.
  let typingTimer: number | undefined;
  app.addEventListener("input", (event) => {
    if (event.target === me || event.target === mate) {
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(update, 500);
    } else {
      update();
    }
  });
  app.addEventListener("change", (event) => {
    if (event.target !== me && event.target !== mate) update();
  });

  for (const button of app.querySelectorAll<HTMLButtonElement>("[data-sim]")) {
    button.addEventListener("click", () => {
      preview.contentWindow?.postMessage({ type: "simulate", kind: button.dataset.sim }, location.origin);
    });
  }

  $("#reset-colors").addEventListener("click", () => {
    $<HTMLInputElement>("#bg").value = SURFACE;
    $<HTMLInputElement>("#bga").value = String(DEFAULTS.bgOpacity);
    $<HTMLInputElement>("#rc-auto").checked = true;
    $<HTMLInputElement>("#tc-auto").checked = true;
    $<HTMLInputElement>("#rc").value = ACCENT;
    $<HTMLInputElement>("#tc").value = TEXT;
    update();
  });

  // Show the preview at OBS size, shrunk to the space there is.
  const frameBox = $(".preview");
  const fit = () => frameBox.style.setProperty("--scale", String(Math.min(1, frameBox.clientWidth / OBS_WIDTH)));
  new ResizeObserver(fit).observe(frameBox);
  fit();

  copyButton.addEventListener("click", async () => {
    const ok = await copyText(output.textContent ?? "");
    toast(ok ? "Copied to clipboard" : "Couldn't copy, sorry");
    if (ok) void ping("use");
  });

  update();
}
// ---------------------------------------------------------------- END TOOL

/** "#1a1d23" from a CSS value such as " #1a1d23" or "#abc". */
function toHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((c) => c + c).join("")}`;
  return null;
}

let toastTimer: number | undefined;
function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const el = Object.assign(document.createElement("div"), { className: "toast", textContent: message });
  document.body.append(el);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 2000);
}
