import { describe, expect, it } from "vitest";
import { DEFAULTS, overlayQuery, readOptions } from "../src/options";
import { formatDelta, sessionDelta, startSession, updateSession } from "../src/session";
import { parseUserId, type TeamSnapshot } from "../src/team";

const HOUR = 3_600_000;
const GAP = 4 * HOUR;

function snap(overrides: Partial<TeamSnapshot> = {}): TeamSnapshot {
  return {
    teamId: "aaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbbbbbbbbbb",
    teamName: "Team",
    rating: 1500,
    divisionName: "Gold",
    tier: "Gold",
    gameModeRatings: { standardDuels: 1500, noMoveDuels: null, nmpzDuels: 1400 },
    latestGames: [true, false, true],
    gamesPlayed: 50,
    members: [],
    ...overrides,
  };
}

describe("session", () => {
  it("starts at the current rating with nothing played", () => {
    const s = updateSession(null, snap(), 0, GAP);
    expect(s.startRating).toBe(1500);
    expect(sessionDelta(s)).toBe(0);
    expect(s.games).toEqual([]);
  });

  it("records one game per poll with its rating change", () => {
    let s = updateSession(null, snap(), 0, GAP);
    s = updateSession(s, snap({ rating: 1518, gamesPlayed: 51, latestGames: [true, true, false] }), 60_000, GAP);
    s = updateSession(s, snap({ rating: 1506, gamesPlayed: 52, latestGames: [false, true, true] }), 120_000, GAP);
    expect(s.games).toEqual([
      { win: true, delta: 18 },
      { win: false, delta: -12 },
    ]);
    expect([s.wins, s.losses]).toEqual([1, 1]);
    expect(sessionDelta(s)).toBe(6);
  });

  it("takes results from latestGames (newest first) when several games land at once", () => {
    let s = updateSession(null, snap(), 0, GAP);
    s = updateSession(s, snap({ rating: 1520, gamesPlayed: 53, latestGames: [true, false, true, true] }), 60_000, GAP);
    expect(s.games.map((g) => g.win)).toEqual([true, false, true]); // oldest first
    expect(s.games.every((g) => g.delta === null)).toBe(true);
    expect(sessionDelta(s)).toBe(20);
  });

  it("ignores polls with no new games", () => {
    const first = updateSession(null, snap(), 0, GAP);
    const again = updateSession(first, snap(), 60_000, GAP);
    expect(again.games).toEqual([]);
    expect(again.lastActivityAt).toBe(0);
  });

  it("starts a new session after the gap without games", () => {
    let s = updateSession(null, snap(), 0, GAP);
    s = updateSession(s, snap({ rating: 1530, gamesPlayed: 51, latestGames: [true] }), HOUR, GAP);
    const later = updateSession(s, snap({ rating: 1530, gamesPlayed: 51 }), HOUR + GAP + 1, GAP);
    expect(later.startRating).toBe(1530);
    expect(later.games).toEqual([]);
  });

  it("does not reset while games keep coming", () => {
    let s = updateSession(null, snap(), 0, GAP);
    for (let i = 1; i <= 6; i++) {
      s = updateSession(s, snap({ rating: 1500 + i, gamesPlayed: 50 + i, latestGames: [true] }), i * 3 * HOUR, GAP);
    }
    expect(s.startRating).toBe(1500);
    expect(s.wins).toBe(6);
  });

  it("starts over when the team changes", () => {
    const s = updateSession(null, snap(), 0, GAP);
    const other = updateSession(s, snap({ teamId: "other", rating: 1200 }), 1000, GAP);
    expect(other.teamId).toBe("other");
    expect(other.startRating).toBe(1200);
  });

  it("uses the first rating after placement as the start", () => {
    let s = updateSession(null, snap({ rating: null }), 0, GAP);
    expect(sessionDelta(s)).toBeNull();
    s = updateSession(s, snap({ rating: 1100, gamesPlayed: 51, latestGames: [true] }), 1000, GAP);
    expect(s.startRating).toBe(1100);
    expect(sessionDelta(s)).toBe(0);
    expect(s.wins).toBe(1);
  });

  it("keeps a fresh start untouched by later snapshots", () => {
    const start = startSession(snap(), 5);
    updateSession(start, snap({ rating: 1600, gamesPlayed: 51, latestGames: [true] }), 10, GAP);
    expect(start.rating).toBe(1500);
    expect(start.games).toEqual([]);
  });
});

describe("formatDelta", () => {
  it("signs the number", () => {
    expect(formatDelta(12)).toBe("+12");
    expect(formatDelta(-8)).toBe("\u22128");
    expect(formatDelta(0)).toBe("\u00b10");
  });
});

describe("parseUserId", () => {
  it("reads profile links and bare ids", () => {
    const id = "5b51062a4010740f7cd91dd5";
    expect(parseUserId(`https://www.geoguessr.com/user/${id}`)).toBe(id);
    expect(parseUserId(`https://www.geoguessr.com/nl/user/${id.toUpperCase()}?tab=ranked`)).toBe(id);
    expect(parseUserId(` ${id} `)).toBe(id);
    expect(parseUserId("https://www.geoguessr.com/me/profile")).toBeNull();
    expect(parseUserId(`${id}ff`)).toBeNull();
  });
});

describe("overlay options", () => {
  it("round-trips through the URL and leaves defaults out", () => {
    const options = { ...DEFAULTS, a: "5b51062a4010740f7cd91dd5", showModes: true, card: false, gapHours: 6 };
    const query = overlayQuery(options);
    expect(query).toBe("a=5b51062a4010740f7cd91dd5&modes=1&bg=0&gap=6");
    expect(readOptions(new URLSearchParams(query))).toEqual(options);
  });

  it("rejects bad ids and clamps numbers", () => {
    const options = readOptions(new URLSearchParams("a=nope&every=1&gap=999"));
    expect(options.a).toBeNull();
    expect(options.everySeconds).toBe(15);
    expect(options.gapHours).toBe(48);
  });
});
