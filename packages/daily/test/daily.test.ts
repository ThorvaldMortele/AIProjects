import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  board,
  configureApi,
  createRng,
  dailyRng,
  dayKey,
  dayNumber,
  formatCountdown,
  getStreak,
  hasPlayedToday,
  loadResult,
  msUntilNextDay,
  ping,
  recordPlay,
  releaseUrl,
  resetStorageForTests,
  saveResult,
  setup,
  shareText,
  submit,
} from "../src/index";

beforeEach(() => {
  resetStorageForTests();
  configureApi({ apiUrl: "", game: "test" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("day", () => {
  it("uses the UTC date, not local time", () => {
    expect(dayKey(new Date("2026-12-19T23:59:59Z"))).toBe("2026-12-19");
    expect(dayKey(new Date("2026-12-20T00:00:00Z"))).toBe("2026-12-20");
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("numbers puzzles from 1 on launch day", () => {
    expect(dayNumber("2026-12-19", "2026-12-19")).toBe(1);
    expect(dayNumber("2026-12-19", "2026-12-25")).toBe(7);
  });

  it("counts down to the next UTC midnight", () => {
    expect(msUntilNextDay(new Date("2026-12-19T23:00:00Z"))).toBe(3_600_000);
    expect(formatCountdown(3 * 3_600_000 + 12 * 60_000)).toBe("3h 12m");
    expect(formatCountdown(65_000)).toBe("1m 05s");
  });
});

describe("rng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = createRng("closer:2026-12-19");
    const b = createRng("closer:2026-12-19");
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it("differs between games on the same day", () => {
    expect(dailyRng("closer", "2026-12-19").next()).not.toBe(dailyRng("daylight", "2026-12-19").next());
  });

  it("keeps int() inside its bounds and reaches both ends", () => {
    const rng = createRng(42);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const n = rng.int(1, 6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(6);
      seen.add(n);
    }
    expect(seen.size).toBe(6);
  });

  it("shuffles into a permutation without touching the input", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = createRng("x").shuffle(input);
    expect(out).toHaveLength(8);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("streak", () => {
  it("counts consecutive days and ignores a second play on the same day", () => {
    recordPlay("g", "2026-12-19");
    recordPlay("g", "2026-12-20");
    const s = recordPlay("g", "2026-12-20");
    expect(s.current).toBe(2);
    expect(s.played).toBe(2);
    expect(hasPlayedToday("g", "2026-12-20")).toBe(true);
  });

  it("resets after a missed day but keeps the best", () => {
    recordPlay("g", "2026-12-19");
    recordPlay("g", "2026-12-20");
    expect(getStreak("g", "2026-12-22").current).toBe(0);
    const s = recordPlay("g", "2026-12-22");
    expect(s.current).toBe(1);
    expect(s.best).toBe(2);
  });

  it("keeps games separate", () => {
    recordPlay("a", "2026-12-19");
    expect(getStreak("b", "2026-12-19").current).toBe(0);
  });

  it("saves and loads today's result", () => {
    saveResult("g", "2026-12-19", { tries: 3 });
    expect(loadResult<{ tries: number }>("g", "2026-12-19")).toEqual({ tries: 3 });
    expect(loadResult("g", "2026-12-20")).toBeNull();
  });
});

describe("share text", () => {
  it("builds title, number, score, grid and link lines", () => {
    expect(
      shareText({ title: "Closer", number: 12, score: "4/6", grid: "🟩🟩🟥", url: "https://closer.example.com" }),
    ).toBe("Closer #12 4/6\n🟩🟩🟥\nhttps://closer.example.com");
  });

  it("skips missing parts", () => {
    expect(shareText({ title: "Hello" })).toBe("Hello");
  });
});

describe("config", () => {
  it("fills the slug into the URL pattern", () => {
    expect(releaseUrl("closer", "https://{slug}.example.com")).toBe("https://closer.example.com");
  });
});

describe("api", () => {
  it("sends nothing in offline mode", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await ping();
    expect(await submit(10)).toBe(false);
    expect(await board()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("never throws when the network fails", async () => {
    configureApi({ apiUrl: "https://api.example.com/", game: "test" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(ping()).resolves.toBeUndefined();
    await expect(submit(10)).resolves.toBe(false);
    await expect(board()).resolves.toBeNull();
  });

  it("posts a simple text/plain request with game, player and day", async () => {
    configureApi({ apiUrl: "https://api.example.com/", game: "test" });
    const fetchSpy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);
    await ping("finish", "2026-12-19");
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.com/play");
    expect((init.headers as Record<string, string>)["content-type"]).toMatch(/^text\/plain/);
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ game: "test", day: "2026-12-19", event: "finish" });
    expect(typeof body.player).toBe("string");
  });

  it("keeps each setup() on its own game when a release runs two", async () => {
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) =>
      init?.method === "POST" ? new Response(null, { status: 204 }) : Response.json({ day: "2026-12-19", total: 0, rank: null, top: [] }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const normal = setup({ game: "closer", title: "Closer", launch: "2026-12-19", apiUrl: "https://api.example.com" });
    setup({ game: "closer-hard", title: "Closer Hard", launch: "2026-12-19", apiUrl: "https://api.example.com" });
    fetchSpy.mockClear();
    await normal.submit(7);
    await normal.board({ dist: true });
    const [postUrl, postInit] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(postUrl).toBe("https://api.example.com/submit");
    expect(JSON.parse(postInit.body as string).game).toBe("closer");
    const boardUrl = new URL(fetchSpy.mock.calls[1]![0] as string);
    expect(boardUrl.searchParams.get("game")).toBe("closer");
    expect(boardUrl.searchParams.get("dist")).toBe("1");
  });

  it("marks the player's own row on the board", async () => {
    configureApi({ apiUrl: "https://api.example.com", game: "test" });
    const fetchSpy = vi.fn(async (url: string) => {
      const me = new URL(url).searchParams.get("player");
      return Response.json({
        day: "2026-12-19",
        total: 2,
        rank: 2,
        top: [
          { player: "someone", name: null, score: 9 },
          { player: me, name: "me", score: 5 },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchSpy);
    const result = await board({ day: "2026-12-19" });
    expect(result?.top.map((r) => r.you)).toEqual([false, true]);
    expect(result?.rank).toBe(2);
  });
});
