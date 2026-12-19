/** Game tables, copied unchanged from the original Atlas build. */
import { RAW } from "./countries";

export type Cont = "EU" | "AS" | "AF" | "NA" | "SA" | "OC";
export type Stat = "pop" | "area" | "gdp" | "age";

export interface Country {
  iso: string;
  name: string;
  c: Cont[];
  pop: number;
  area: number;
  gdp: number;
  age: number;
  rk: Record<Stat, number>;
  nb: string[];
  /** Land border count. */
  wb: number;
  isl: boolean;
  ll: boolean;
}

export const CN: Record<Cont, string> = { EU: "Europe", AS: "Asia", AF: "Africa", NA: "N. America", SA: "S. America", OC: "Oceania" };
export const STATS: Record<Stat, string> = { pop: "Population", area: "Area", gdp: "GDP per Person", age: "Median Age" };
export const STAT_KEYS = Object.keys(STATS) as Stat[];
export const CONT_KEYS = Object.keys(CN) as Cont[];

export const C: Record<string, Country> = {};
for (const r of RAW) {
  C[r[0]] = {
    iso: r[0],
    name: r[1],
    c: r[2].split(" ") as Cont[],
    pop: r[3],
    area: r[4],
    gdp: r[5],
    age: r[6],
    rk: { pop: r[7], area: r[8], gdp: r[9], age: r[10] },
    nb: r[11] ? r[11].split(" ") : [],
    wb: r[12],
    isl: r[12] === 0,
    ll: !!r[13],
  };
}
export const ALL = Object.keys(C);
/** Country by iso; every iso in the game comes from ALL. */
export const cc = (iso: string): Country => C[iso]!;

export const num = (v: number): string =>
  v >= 1e9 ? (v / 1e9).toFixed(2) + " B" : v >= 1e6 ? (v / 1e6).toFixed(v < 1e7 ? 1 : 0) + " M" : v >= 1e3 ? Math.round(v / 1e3) + "k" : String(v);
export const fmt: Record<Stat, (v: number) => string> = {
  pop: (v) => num(v) + " people",
  area: (v) => num(v) + " km²",
  gdp: (v) => "$" + num(v) + " PPP",
  age: (v) => v + " years",
};
export const short: Record<Stat, string> = { pop: "Pop", area: "Area", gdp: "GDP", age: "Age" };

export type RouteKey = "lone" | "b2" | "nb" | "isl2" | "land2" | "b3" | "ch3" | "mix3" | "b4";
/** [name, cards, border-based, pattern] */
export const ROUTES: Record<RouteKey, [string, number, number, string]> = {
  lone: ["Lone Nation", 1, 0, "Any 1 country"],
  b2: ["Bloc of 2", 2, 0, "2 on one continent"],
  nb: ["Neighbours", 2, 1, "2 that share a land border"],
  isl2: ["Island Hop", 2, 0, "2 island nations"],
  land2: ["Landlocked Pair", 2, 0, "2 landlocked countries"],
  b3: ["Bloc of 3", 3, 0, "3 on one continent"],
  ch3: ["Chain of 3", 3, 1, "3 in a border chain"],
  mix3: ["World Tour", 3, 0, "3 countries, 3 different continents"],
  b4: ["Bloc of 4", 4, 0, "4 on one continent"],
};

export type BoonKey = "open" | "guide" | "visas" | "island" | "home" | "express" | "suitcase";
export type HazKey = "fog" | "customs" | "inflation" | "tight" | "toll" | "closed" | "blackout";
export type BossKey = "brain" | "double" | "avalanche" | "heavy";

export const BOON: Record<BoonKey, [string, string]> = {
  open: ["Open Borders", "Border routes score 25 fewer points."],
  guide: ["Local Guide", "This round's rank is shown on every card."],
  visas: ["Spare Visas", "+2 discards."],
  island: ["Island Escape", "Island nations score half."],
  home: ["Home Continent", "{C} countries score 10 fewer points each."],
  express: ["Express Post", "A postmark connection takes off 40 points, not 15."],
  suitcase: ["Big Suitcase", "Hand size +2."],
};
export const HAZ: Record<HazKey, [string, string]> = {
  fog: ["Fog of War", "Continent colours and borders are hidden."],
  customs: ["Customs Check", "2 fewer discards."],
  inflation: ["Inflation", "Every card scores 8 more points."],
  tight: ["Tight Belt", "Hand size −1."],
  toll: ["Toll Continent", "{C} countries score double."],
  closed: ["Closed Borders", "Border routes score 25% more."],
  blackout: ["Blackout", "Ranks are not revealed when they score."],
};
export const BOSS: Record<BossKey, [string, string]> = {
  brain: ["Brain Drain", "Ranks flip: the lowest value in the world is #1."],
  double: ["Double Census", "Two stats count; each card scores the average of its two ranks."],
  avalanche: ["Avalanche", "The barrier is 15% lower."],
  heavy: ["Heavy Contract", "One extra route is required."],
};

export const CONTRACT: RouteKey[][][] = [
  [["lone", "b2", "b3"], ["b2", "mix3", "lone"], ["nb", "b2", "b3"]],
  [["b3", "isl2", "lone"], ["nb", "b3", "mix3"], ["land2", "b2", "b3", "lone"]],
  [["b4", "mix3", "lone"], ["nb", "b3", "isl2", "b2"], ["nb", "b4", "mix3"]],
];
export const PER = [[95, 92, 90], [90, 86, 84], [84, 80, 78]];
export const RNAME = ["Survey", "Census", "Summit"];
export const EXP = ["Old World", "Silk Road", "Pacific Rim"];

export type Rarity = "common" | "uncommon" | "rare" | "legendary";
export const RAR: Record<Rarity, [string, number]> = { common: ["Common", 55], uncommon: ["Uncommon", 28], rare: ["Rare", 13], legendary: ["Legendary", 4] };

export type PcKey = "visa" | "revise" | "stamp" | "amnesty" | "second" | "notes" | "diplomat" | "pardon" | "passport" | "golden";
/** [name, price, rarity, text, when] */
export const PCS: Record<PcKey, [string, number, Rarity, string, "play" | "early" | "blind" | "any"]> = {
  visa: ["Visa", 2, "common", "+2 discards this round.", "play"],
  revise: ["Census Revision", 3, "common", "Reroll this round's stat. Use before your first route.", "early"],
  stamp: ["Postage Stamp", 2, "common", "Your next route scores 15 fewer points.", "play"],
  amnesty: ["Amnesty", 4, "uncommon", "Your next route's highest-scoring country scores 0.", "play"],
  second: ["Second Opinion", 4, "uncommon", "Shuffle your hand back and draw a fresh one.", "play"],
  notes: ["Field Notes", 7, "rare", "Reveal this round's rank on every card you hold.", "play"],
  diplomat: ["Diplomat", 6, "rare", "Cancel this round's hazard. Use before the round starts.", "blind"],
  pardon: ["Pardon", 6, "rare", "Your next Detour costs nothing and doesn't raise future Detours.", "play"],
  passport: ["Diplomatic Passport", 9, "legendary", "Raise this round's barrier by 15%.", "any"],
  golden: ["Golden Visa", 10, "legendary", "+1 hand size for the rest of the run.", "any"],
};

export interface Lesson {
  t: string;
  x: string;
  stat: Stat;
  req: RouteKey[];
  hand: string[];
  draw?: string[];
  bar: number;
  disc?: number;
  learn?: number;
  boon?: BoonKey;
  haz?: HazKey;
  show: Partial<Record<"glow" | "disc" | "post" | "mods" | "detour", number>>;
}

export const TUT: Lesson[] = [
  { t: "Ranks are points", x: "Every country is ranked 1 to 197 in each stat, and #1 is the highest. A card scores its rank. Russia is the world's largest country, so on an Area round it scores just 1 point. Select Russia and press Play route.", stat: "area", req: ["lone"], hand: ["VA", "MC", "RU", "TV", "JP"], bar: 30, learn: 1, show: {} },
  { t: "Blocs", x: "Some routes need countries from one continent. China and India are #1 and #2 by population. Play them together as a Bloc of 2.", stat: "pop", req: ["b2"], hand: ["TV", "CN", "NG", "IN", "VA"], bar: 20, learn: 1, show: {} },
  { t: "Neighbours and wombo combos", x: "Select a card and every country that borders it glows green. Russia and Kazakhstan share a border and both span Europe and Asia, so one play completes Neighbours and Bloc of 2 at once. That's a wombo combo, worth a $2 bonus.", stat: "area", req: ["nb", "b2"], hand: ["RU", "MC", "KZ", "TV", "VA"], bar: 30, learn: 1, show: { glow: 1 } },
  { t: "The barrier and discards", x: "From now on ranks are hidden until a country scores. Your total must stay at or under the barrier. Rich countries rank low on GDP per person. Discard the cards you think rank badly to draw new ones.", stat: "gdp", req: ["b2", "b3"], hand: ["LU", "BI", "CF", "IE", "SO"], draw: ["NO", "CH", "QA", "LI", "SG", "IS", "DK"], bar: 70, disc: 2, show: { glow: 1, disc: 1 } },
  { t: "Postmark, boon and hazard", x: "Every round has a boon (green) and a hazard (red). The last country you play becomes the postmark. If your next route shares a border or continent with it, points come off. Play Italy alone, then a European pair.", stat: "age", req: ["lone", "nb"], hand: ["IT", "NE", "AT", "DE", "NG"], draw: ["JP", "KR", "PT"], bar: 60, disc: 1, boon: "express", haz: "inflation", show: { glow: 1, disc: 1, post: 1, mods: 1 } },
  { t: "Detours", x: "No three of these share a continent and you have no discards, so the Bloc of 3 can't be done. A Detour marks a route done for a points penalty. Each Detour in a run costs more than the last, and you get one per round. Take the Detour, then finish the Lone Nation.", stat: "area", req: ["b3", "lone"], hand: ["JP", "IS", "SG", "TV", "NZ"], draw: ["MT", "CU"], bar: 200, disc: 0, show: { glow: 1, disc: 1, post: 1, detour: 1 } },
];
