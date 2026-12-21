/**
 * The hub's page as HTML. The build runs this to put the list into index.html (vite.config.ts), so
 * crawlers and link previews see it without running JavaScript; main.ts runs it again in the browser
 * to add what depends on the visitor. Type-only imports, so the build can load it in Node.
 */
import type { Release } from "@ship/daily";

export interface Page {
  /** Collection name, from ship.config.json. */
  name: string;
  /** Every release, listed or not. */
  releases: readonly Release[];
  link: (r: Release) => string;
  isNew?: (r: Release) => boolean;
  /** Show unlisted releases too (?private=1). */
  showPrivate?: boolean;
}

export const TAGLINE = "Small games and tools, shipped one weekend at a time.";

/** Newest first, so the latest drop is on top. */
const sorted = (releases: readonly Release[]) =>
  [...releases].sort((a, b) => b.launched.localeCompare(a.launched) || a.title.localeCompare(b.title));

export const listed = (releases: readonly Release[]) => sorted(releases).filter((r) => r.listed);

export function render(page: Page): string {
  const { name, releases, showPrivate = false } = page;
  const shown = listed(releases);
  const unlisted = showPrivate ? sorted(releases).filter((r) => !r.listed) : [];
  return `
  <header>
    <h1>${esc(name)}</h1>
    <p class="muted">${esc(TAGLINE)}</p>
  </header>
  ${
    shown.length
      ? section(page, "Games", shown.filter((r) => r.kind === "game")) + section(page, "Tools", shown.filter((r) => r.kind === "tool"))
      : '<p class="card muted">Nothing here yet. The first releases are on their way.</p>'
  }
  ${section(page, "Private", unlisted)}
  ${unlisted.length ? '<p class="muted small">Private releases show only in this browser. Open the hub with <span class="mono">?private=0</span> to hide them.</p>' : ""}`;
}

function section({ link, isNew }: Page, heading: string, items: Release[]): string {
  if (items.length === 0) return "";
  return `
    <section>
      <h2>${esc(heading)}</h2>
      <ul class="releases">
        ${items
          .map(
            (r) => `
          <li>
            <a class="card release" href="${esc(link(r))}">
              <span class="title">${esc(r.title)}${isNew?.(r) ? ' <span class="badge">New</span>' : ""}</span>
              <span class="muted">${esc(r.pitch)}</span>
              ${r.desktopOnly ? '<span class="muted small">Best on a computer</span>' : ""}
            </a>
          </li>`,
          )
          .join("")}
      </ul>
    </section>`;
}

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
