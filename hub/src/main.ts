import "@ship/daily/theme.css";
import "./style.css";
import { addDays, config, configureApi, dayKey, ping, releaseUrl } from "@ship/daily";
import releasesJson from "./releases.json";

interface Release {
  slug: string;
  title: string;
  pitch: string;
  kind: "game" | "tool";
  launched: string;
  listed: boolean;
}

const releases = (releasesJson as Release[]).filter((r) => r.listed);
// Newest first, so the latest drop is on top.
releases.sort((a, b) => b.launched.localeCompare(a.launched) || a.title.localeCompare(b.title));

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
            <a class="card release" href="${esc(releaseUrl(r.slug))}">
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
  }`;

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
