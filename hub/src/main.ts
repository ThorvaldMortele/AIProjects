import "@ship/daily/theme.css";
import "./style.css";
import { addDays, config, configureApi, dayKey, ping, readJson, releaseUrl, writeJson } from "@ship/daily";
import releasesJson from "./releases.json";

interface Release {
  slug: string;
  title: string;
  pitch: string;
  kind: "game" | "tool";
  launched: string;
  listed: boolean;
  /** Set when the release has its own domain instead of ship.config.json's urlPattern. */
  url?: string;
}

// Newest first, so the latest drop is on top.
const all = [...(releasesJson as Release[])].sort(
  (a, b) => b.launched.localeCompare(a.launched) || a.title.localeCompare(b.title),
);
const releases = all.filter((r) => r.listed);

/**
 * Unlisted releases (private stream tools, experiments) show in a "Private" section only in
 * browsers where the hub was opened once with ?private=1. ?private=0 hides them again.
 * This hides them from visitors; it is not access control.
 */
const PRIVATE_KEY = "ship:hub:private";
const params = new URLSearchParams(location.search);
if (params.has("private")) {
  writeJson(PRIVATE_KEY, params.get("private") === "1");
  // Drop the switch from the address bar so it doesn't end up in a shared link.
  params.delete("private");
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
}
const unlisted = readJson<boolean>(PRIVATE_KEY, false) ? all.filter((r) => !r.listed) : [];

configureApi({ apiUrl: config.apiUrl, game: "hub" });
void ping("play");

document.title = config.name;
const isNew = (r: Release) => r.launched >= addDays(dayKey(), -3);

function section(heading: string, items: Release[]): string {
  if (items.length === 0) return "";
  return `
    <section>
      <h2>${esc(heading)}</h2>
      <ul class="releases">
        ${items
          .map(
            (r) => `
          <li>
            <a class="card release" href="${esc(r.url ?? releaseUrl(r.slug))}">
              <span class="title">${esc(r.title)}${isNew(r) ? ' <span class="badge">New</span>' : ""}</span>
              <span class="muted">${esc(r.pitch)}</span>
            </a>
          </li>`,
          )
          .join("")}
      </ul>
    </section>`;
}

const app = document.querySelector<HTMLElement>("#app")!;
app.innerHTML = `
  <header>
    <h1>${esc(config.name)}</h1>
    <p class="muted">Small games and tools, shipped one weekend at a time.</p>
  </header>
  ${
    releases.length
      ? section("Games", releases.filter((r) => r.kind === "game")) +
        section("Tools", releases.filter((r) => r.kind === "tool"))
      : '<p class="card muted">Nothing here yet. The first releases are on their way.</p>'
  }
  ${section("Private", unlisted)}
  ${unlisted.length ? '<p class="muted small">Private releases show only in this browser. Open the hub with <span class="mono">?private=0</span> to hide them.</p>' : ""}`;

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
