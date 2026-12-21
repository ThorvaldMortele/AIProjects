/**
 * Where a visit came from, in one short word: the `?ref=` or `?utm_source=` in the link, else the
 * site that linked here ("reddit.com"), else "direct". Only the site's name, never the page or
 * anything about the visitor. It goes along with the day's "play" ping, so /stats can show which
 * posts and sites bring players.
 */
export function sourceOf(href: string, referrer: string): string {
  const here = parse(href);
  const tagged = clean(here?.searchParams.get("ref") ?? "") || clean(here?.searchParams.get("utm_source") ?? "");
  if (tagged) return tagged;
  const from = host(parse(referrer));
  return from && from !== host(here) ? clean(from) || "direct" : "direct";
}

const TAGS = ["ref", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

/** `href` without its source tags, so a link copied from the address bar doesn't pass them on. */
export function withoutTags(href: string): string {
  const url = parse(href);
  if (!url || !TAGS.some((tag) => url.searchParams.has(tag))) return href;
  for (const tag of TAGS) url.searchParams.delete(tag);
  return url.href;
}

let source: string | undefined;

/** This visit's source. Reads it once, then takes the tags out of the address bar. Never throws. */
export function visitSource(): string {
  if (source !== undefined) return source;
  source = "direct";
  try {
    const href = globalThis.location?.href;
    if (!href) return source;
    source = sourceOf(href, globalThis.document?.referrer ?? "");
    const tidy = withoutTags(href);
    if (tidy !== href) history.replaceState(history.state, "", tidy);
  } catch {
    // Blocked in some iframes: the source is a nice-to-have.
  }
  return source;
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

const host = (url: URL | null) => url?.hostname.toLowerCase().replace(/^www\./, "") ?? "";

/** Matches what the API accepts: lowercase letters, digits, dots, dashes and underscores, 64 at most. */
const clean = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+/, "")
    .slice(0, 64);
