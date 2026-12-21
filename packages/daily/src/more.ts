import releasesJson from "../../../hub/src/releases.json";
import { releaseUrl } from "./config";

/** One entry of hub/src/releases.json. */
export interface Release {
  slug: string;
  title: string;
  pitch: string;
  kind: "game" | "tool";
  launched: string;
  listed: boolean;
  /** Set when the release has its own domain instead of ship.config.json's urlPattern. */
  url?: string;
  /** Slugs to suggest first when someone finishes this game: the ones for the same kind of player. */
  next?: string[];
  /** Needs a mouse, keyboard or big screen, so it isn't suggested on phones. */
  desktopOnly?: boolean;
}

export interface MoreGamesOptions {
  /** Default 2. */
  limit?: number;
  /** Leave out desktop-only games. */
  phone?: boolean;
}

/** The games to suggest after `slug`: its `next` picks first, then the newest. Listed games only. */
export function moreGames(slug: string, { limit = 2, phone = false }: MoreGamesOptions = {}, all = releasesJson as Release[]): Release[] {
  const picks = all.find((r) => r.slug === slug)?.next ?? [];
  const place = (r: Release) => (picks.includes(r.slug) ? picks.indexOf(r.slug) : picks.length);
  return all
    .filter((r) => r.listed && r.kind === "game" && r.slug !== slug && !(phone && r.desktopOnly))
    .sort((a, b) => place(a) - place(b) || b.launched.localeCompare(a.launched) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/**
 * HTML for the "play next" card on a finish screen, or "" when there is nothing to suggest.
 * Styled in theme.css (.more-games). Each game sees the visit as coming from this one's address.
 */
export function moreGamesCard(slug: string, heading = "Play next"): string {
  const games = moreGames(slug, { phone: onPhone() });
  if (games.length === 0) return "";
  const target = embedded() ? ' target="_blank" rel="noopener"' : "";
  return `<nav class="more-games" aria-label="More games">
      <p class="more-games-title">${esc(heading)}</p>
      ${games
        .map(
          (r) => `<a class="more-game" href="${esc(r.url ?? releaseUrl(r.slug))}"${target}>
        <strong>${esc(r.title)}</strong>
        <span>${esc(r.pitch)}</span>
      </a>`,
        )
        .join("")}
    </nav>`;
}

/** True inside another page's frame (an itch.io build): links to other sites must open in a new tab. */
export function embedded(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

/** A touch screen with no mouse. */
const onPhone = () => globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
