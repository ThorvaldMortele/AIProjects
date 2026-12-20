import { describe, expect, it } from "vitest";
import { detectEvents, type Frame } from "../src/events";
import { asTier, badgeSvg, tierColor, tierIndex } from "../src/icons";
import { DEFAULTS, overlayQuery, readOptions } from "../src/options";
import { currentStreak, formatDelta, listShift, sessionDelta, startSession, updateSession } from "../src/session";
import { parseUserId, teamLabel, type TeamSnapshot } from "../src/team";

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

/** Solo duels come in the team shape: one member, no game count. */
function solo(overrides: Partial<TeamSnapshot> = {}): TeamSnapshot {
  return snap({
    teamId: "aaaaaaaaaaaaaaaaaaaaaaaa",
    teamName: null,
    gamesPlayed: null,
    latestGames: [true, false, true, true],
    members: [{ userId: "aaaaaaaaaaaaaaaaaaaaaaaa", nick: "Blinky", countryCode: "fr", avatar: null }],
    ...overrides,
  });
}

describe("solo sessions (no game count)", () => {
  it("counts a game when the rating changes, with the result from the rating", () => {
    let s = updateSession(null, solo(), 0, GAP);
    s = updateSession(s, solo({ rating: 1516, latestGames: [true, true, false, true, true] }), 1, GAP);
    s = updateSession(s, solo({ rating: 1503, latestGames: [false, true, true, false, true, true] }), 2, GAP);
    expect(s.games).toEqual([
      { win: true, delta: 16 },
      { win: false, delta: -13 },
    ]);
    expect([s.wins, s.losses]).toEqual([1, 1]);
  });

  it("counts a game once when the last-10 list updates a check after the rating", () => {
    let s = updateSession(null, solo(), 0, GAP);
    s = updateSession(s, solo({ rating: 1490 }), 1, GAP); // rating moved, list not yet
    s = updateSession(s, solo({ rating: 1490, latestGames: [false, true, false, true, true] }), 2, GAP);
    expect(s.games).toEqual([{ win: false, delta: -10 }]);
  });

  it("counts a game once when the list updates a check before the rating", () => {
    let s = updateSession(null, solo(), 0, GAP);
    s = updateSession(s, solo({ latestGames: [true, true, false, true, true] }), 1, GAP);
    expect(s.games).toEqual([]);
    s = updateSession(s, solo({ rating: 1512, latestGames: [true, true, false, true, true] }), 2, GAP);
    expect(s.games).toEqual([{ win: true, delta: 12 }]);
  });

  it("reads several games between two checks from the list", () => {
    let s = updateSession(null, solo(), 0, GAP);
    s = updateSession(s, solo({ rating: 1504, latestGames: [true, false, true, false, true, true] }), 1, GAP);
    expect(s.games).toEqual([
      { win: false, delta: null },
      { win: true, delta: null },
    ]);
  });

  it("counts placement games from the list, and none when a new season clears the rating", () => {
    let s = updateSession(null, solo({ rating: null, latestGames: [] }), 0, GAP);
    s = updateSession(s, solo({ rating: null, latestGames: [true] }), 1, GAP);
    s = updateSession(s, solo({ rating: null, latestGames: [false, true] }), 2, GAP);
    expect(s.games.map((g) => g.win)).toEqual([true, false]);

    let rated = updateSession(null, solo(), 0, GAP);
    rated = updateSession(rated, solo({ rating: null, latestGames: [] }), 1, GAP);
    expect(rated.games).toEqual([]);
  });

  it("is labelled with the player's name", () => {
    expect(teamLabel(solo())).toBe("Blinky");
    expect(teamLabel(solo({ members: [{ userId: null, nick: null, countryCode: null }] }))).toBe("You");
  });
});

describe("listShift", () => {
  it("finds how many results were added in front", () => {
    expect(listShift([true, false], [true, false])).toBe(0);
    expect(listShift([true, false, true], [false, true, false, true])).toBe(1);
    expect(listShift([true, true, true], [false, false, true, true, true])).toBe(2);
    expect(listShift([], [true])).toBe(1);
    // A full list of 10 drops its oldest result as a new one comes in.
    const ten = [true, false, true, true, false, true, false, false, true, true];
    expect(listShift(ten, [false, ...ten.slice(0, 9)])).toBe(1);
  });
});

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
  it("leaves defaults out of the URL", () => {
    expect(overlayQuery({ ...DEFAULTS, a: "5b51062a4010740f7cd91dd5" })).toBe("a=5b51062a4010740f7cd91dd5");
  });

  it("round-trips every module, style and color", () => {
    const options = {
      ...DEFAULTS,
      a: "5b51062a4010740f7cd91dd5",
      b: "62f0c9a9822a3f816d659d84",
      icon: "team" as const,
      showDivision: false,
      showWinRate: true,
      streakFrom: 3,
      gamesStyle: "dots" as const,
      gamesCount: 5,
      showModes: true,
      modesDelta: false,
      bgColor: "112233",
      bgOpacity: 60,
      rankColor: "ff0000",
      ratingColor: "00ff00",
      animations: false,
      gapHours: 6,
    };
    const query = overlayQuery(options);
    expect(query).toBe(
      "a=5b51062a4010740f7cd91dd5&b=62f0c9a9822a3f816d659d84&icon=team&div=0&wr=1&modes=1&md=0&anim=0" +
        "&sf=3&gs=dots&gn=5&bg=112233&bga=60&rc=ff0000&tc=00ff00&gap=6",
    );
    expect(readOptions(new URLSearchParams(query))).toEqual(options);
  });

  it("round-trips solo, and leaves the teammate out of a solo URL", () => {
    const options = { ...DEFAULTS, solo: true, a: "5b51062a4010740f7cd91dd5", icon: "me" as const };
    const query = overlayQuery({ ...options, b: "62f0c9a9822a3f816d659d84" });
    expect(query).toBe("a=5b51062a4010740f7cd91dd5&icon=me&solo=1");
    expect(readOptions(new URLSearchParams(query))).toEqual(options);
  });

  it("keeps old URLs working: bg=0 meant no card", () => {
    expect(readOptions(new URLSearchParams("a=5b51062a4010740f7cd91dd5&bg=0")).bgOpacity).toBe(0);
    expect(readOptions(new URLSearchParams("bg=1")).bgOpacity).toBe(100);
    expect(readOptions(new URLSearchParams("bg=1")).bgColor).toBeNull();
  });

  it("rejects bad values and clamps numbers", () => {
    const options = readOptions(new URLSearchParams("a=nope&every=1&gap=999&icon=huge&gs=bars&rc=red&bga=250&gn=99"));
    expect(options.a).toBeNull();
    expect(options.everySeconds).toBe(15);
    expect(options.gapHours).toBe(48);
    expect(options.icon).toBe("rank");
    expect(options.gamesStyle).toBe("delta");
    expect(options.rankColor).toBeNull();
    expect(options.bgOpacity).toBe(100);
    expect(options.gamesCount).toBe(20);
  });
});

describe("tiers", () => {
  it("knows GeoGuessr's five tiers in order, case-insensitively", () => {
    expect(asTier("champion")).toBe("Champion");
    expect(tierIndex("Bronze")).toBeLessThan(tierIndex("Master"));
    expect(tierIndex(null)).toBe(-1);
    expect(tierColor("Gold")).toMatch(/^#[0-9a-f]{6}$/);
    expect(tierColor("Diamond")).toBeNull();
  });

  it("draws a badge for every tier and for unranked", () => {
    for (const tier of ["Bronze", "Silver", "Gold", "Master", "Champion", null]) {
      expect(badgeSvg(tier)).toContain("<svg");
    }
  });
});

describe("streaks and events", () => {
  const frame = (session: ReturnType<typeof startSession>, team: TeamSnapshot): Frame => ({ session, team });

  it("counts wins in a row at the end", () => {
    let s = updateSession(null, snap(), 0, GAP);
    for (const [i, win] of [true, false, true, true].entries()) {
      s = updateSession(s, snap({ rating: 1500 + i, gamesPlayed: 51 + i, latestGames: [win] }), i + 1, GAP);
    }
    expect(currentStreak(s)).toBe(2);
  });

  it("reports a win with its rating change, and a streak once it is long enough", () => {
    const team1 = snap({ rating: 1510, gamesPlayed: 51, latestGames: [true] });
    const team2 = snap({ rating: 1525, gamesPlayed: 52, latestGames: [true, true] });
    const s0 = updateSession(null, snap(), 0, GAP);
    const s1 = updateSession(s0, team1, 1, GAP);
    const s2 = updateSession(s1, team2, 2, GAP);
    expect(detectEvents(frame(s0, snap()), frame(s1, team1), 2)).toEqual([{ kind: "win", delta: 10 }]);
    expect(detectEvents(frame(s1, team1), frame(s2, team2), 2)).toEqual([
      { kind: "win", delta: 15 },
      { kind: "streak", streak: 2 },
    ]);
  });

  it("reports a loss, and a rank change", () => {
    const before = snap({ tier: "Master", divisionName: "Master" });
    const after = snap({ rating: 1480, gamesPlayed: 51, latestGames: [false], tier: "Gold", divisionName: "Gold" });
    const s0 = updateSession(null, before, 0, GAP);
    const s1 = updateSession(s0, after, 1, GAP);
    expect(detectEvents(frame(s0, before), frame(s1, after), 2)).toEqual([
      { kind: "loss", delta: -20 },
      { kind: "rankdown", tier: "Gold", division: "Gold" },
    ]);
  });

  it("stays quiet on the first frame and across a new session", () => {
    const s0 = updateSession(null, snap(), 0, GAP);
    expect(detectEvents(null, frame(s0, snap()), 2)).toEqual([]);
    const fresh = startSession(snap({ rating: 1600, gamesPlayed: 60 }), 99);
    expect(detectEvents(frame(s0, snap()), frame(fresh, snap({ rating: 1600 })), 2)).toEqual([]);
  });
});
