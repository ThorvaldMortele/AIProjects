import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureApi, moreGames, moreGamesCard, releaseUrl, resetStorageForTests, setup, sourceOf, withoutTags, type Release } from "../src/index";
import releasesJson from "../../../hub/src/releases.json";

const all = releasesJson as Release[];

beforeEach(() => {
  resetStorageForTests();
  configureApi({ apiUrl: "", game: "test" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("visit source", () => {
  it("prefers the link's own tag, then the linking site", () => {
    expect(sourceOf("https://flightdle.com/?ref=reddit-webgames", "https://www.reddit.com/")).toBe("reddit-webgames");
    expect(sourceOf("https://flightdle.com/?utm_source=Newsletter", "")).toBe("newsletter");
    expect(sourceOf("https://flightdle.com/", "https://www.reddit.com/r/WebGames/")).toBe("reddit.com");
    expect(sourceOf("https://flightdle.com/", "android-app://com.reddit.frontpage/")).toBe("com.reddit.frontpage");
  });

  it("calls everything else direct, including the site's own pages", () => {
    expect(sourceOf("https://flightdle.com/", "")).toBe("direct");
    expect(sourceOf("https://flightdle.com/", "https://www.flightdle.com/old")).toBe("direct");
    expect(sourceOf("https://flightdle.com/?ref=", "not a url")).toBe("direct");
  });

  it("only ever returns what the API accepts", () => {
    for (const tag of ["Émile's  Discord!", "../../etc", "a".repeat(200), "<script>", "💥", "--x"]) {
      expect(sourceOf(`https://flightdle.com/?ref=${encodeURIComponent(tag)}`, "")).toMatch(/^[a-z0-9][a-z0-9._-]{0,63}$/);
    }
  });

  it("takes only the tags out of the address", () => {
    expect(withoutTags("https://flightdle.com/?mode=hard&ref=x&utm_campaign=y#top")).toBe("https://flightdle.com/?mode=hard#top");
    expect(withoutTags("https://geohud.stream/overlay?a=1&name=A%20B")).toBe("https://geohud.stream/overlay?a=1&name=A%20B");
  });
});

describe("pings", () => {
  it("sends the source with play only, and start once", () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);
    const daily = setup({ game: "closer", title: "Closer", launch: "2026-12-19", apiUrl: "https://api.example.com" });
    daily.start();
    daily.start();
    daily.finish({});
    const sent = fetchSpy.mock.calls.map((call) => JSON.parse((call[1] as RequestInit).body as string));
    expect(sent.map((b) => [b.event, b.ref])).toEqual([["play", "direct"], ["start", undefined], ["finish", undefined]]);
  });
});

describe("play next", () => {
  it("suggests the same-audience game first, never itself, a tool or an unlisted release", () => {
    expect(moreGames("closer")[0]?.slug).toBe("atlas");
    expect(moreGames("atlas")[0]?.slug).toBe("closer");
    for (const { slug } of all) {
      for (const r of moreGames(slug, { limit: 99 })) {
        expect(r.slug).not.toBe(slug);
        expect(r.kind).toBe("game");
        expect(r.listed).toBe(true);
      }
    }
  });

  it("leaves desktop-only games out on phones", () => {
    expect(moreGames("closer", { limit: 99 }).some((r) => r.desktopOnly)).toBe(true);
    expect(moreGames("closer", { limit: 99, phone: true }).some((r) => r.desktopOnly)).toBe(false);
  });

  it("only names releases that exist in \"next\"", () => {
    const slugs = new Set(all.map((r) => r.slug));
    for (const r of all) for (const next of r.next ?? []) expect(slugs.has(next)).toBe(true);
  });

  it("links to a release's own domain, and escapes the text", () => {
    vi.stubGlobal("window", { top: 1, self: 1 });
    const html = moreGamesCard("closer", "A & B");
    expect(html).toContain('href="https://playstatlas.com"');
    expect(html).toContain("A &#38; B");
    expect(html).not.toContain("_blank");
    expect(releaseUrl("x", "https://{slug}.example.com")).toBe("https://x.example.com");
  });
});
