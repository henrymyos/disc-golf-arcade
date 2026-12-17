import { describe, it, expect, vi, afterEach } from "vitest";
import {
  roundMastery, applyMastery, mergeMastery, masteryTier, masteryProgress, masteryAchievements, countsForMastery, MASTERY_TIERS,
} from "../lib/discgolf/mastery";
import { mergeProgress, readLocalProgress, applyProgress, type Progress } from "../lib/progress";
import { ADV_DISCS, PROTOUR_COURSES, generateTourCourse, stepFlight, STRAIGHT_SPEED_MUL, CATCH_R, type Flight, type Vec } from "../lib/discgolf/engine";

// Basket at the origin; 1 px = 1.8 ft, so C1 (33 ft) ≈ 18.3 px and a tap-in (10 ft) ≈ 5.6 px.
const B = { basket: { x: 0, y: 0 } };
const shot = (fromY: number, toY: number): Vec[] => [{ x: 0, y: fromY }, { x: 0, y: toY }];
const base: Progress = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };

describe("roundMastery", () => {
  it("scores the point table: throws, parked, long make, ace", () => {
    const paths = [
      [shot(200, 4), shot(4, 0)], // teebird parks it (360 ft → 7 ft), aviar taps in
      [shot(200, 0)], // destroyer ace
      [shot(200, 40), shot(40, 0)], // buzzz lays up, then makes it from 72 ft
    ];
    const discs = [["teebird", "aviar"], ["destroyer"], ["buzzz", "buzzz"]];
    expect(roundMastery(paths, discs, [B, B, B], [2, 1, 2])).toEqual({ teebird: 3 + 2, aviar: 1, destroyer: 3 + 10, buzzz: 3 + 1 + 2 });
  });

  it("an OB throw dropped at a tap-in isn't parked", () => {
    // teebird goes OB at the line 40 px out; the drop lie is 4 px (7 ft) from the pin.
    const paths = [[shot(200, 40), shot(4, 0)]];
    expect(roundMastery(paths, [["teebird", "aviar"]], [B], [3])).toEqual({ teebird: 3, aviar: 1 });
  });

  it("caps throw points at 15 per disc per round, bonuses on top", () => {
    const holes = Array.from({ length: 18 }, () => B);
    const paths = holes.map(() => [shot(200, 30), shot(30, 0)]); // 30 px = 54 ft: every make is from outside C1
    const discs = holes.map(() => ["aviar", "aviar"]);
    expect(roundMastery(paths, discs, holes, holes.map(() => 2))).toEqual({ aviar: 15 + 18 * 2 });
  });

  it("a tee throw counts 3 toward the cap: 5 drives reach the 15 a putter gets", () => {
    const holes = Array.from({ length: 6 }, () => B);
    const paths = holes.map(() => [shot(200, 30), shot(30, 15), shot(15, 0)]);
    const discs = holes.map(() => ["destroyer", "buzzz", "aviar"]);
    expect(roundMastery(paths, discs, holes, holes.map(() => 3))).toEqual({ destroyer: 15, buzzz: 6, aviar: 6 });
  });

  it("skips holes with no recorded throws (resumed rounds) or a disc list that doesn't line up", () => {
    expect(roundMastery([[], [shot(200, 0), shot(0, 0)]], [[], ["aviar"]], [B, B], [3, 2])).toEqual({});
  });

  it("only solo counting rounds count: practice, party, online, minis and replays add 0", () => {
    expect(countsForMastery({})).toBe(true);
    for (const r of [{ practice: true }, { party: { names: ["a", "b"] } }, { online: true }, { mini: { kind: "putt" } }, { replay: {} }]) expect(countsForMastery(r)).toBe(false);
  });
});

describe("applyMastery", () => {
  it("pays each tier's coins once, including several tiers in one round", () => {
    const a = applyMastery({ aviar: 90 }, { aviar: 20 });
    expect(a.next.aviar).toBe(110);
    expect(a.coins).toBe(150);
    expect(a.gains).toEqual([{ key: "aviar", gained: 20, points: 110, tierUp: 0 }]);
    expect(applyMastery(a.next, { aviar: 20 }).coins).toBe(0);
    expect(applyMastery({}, { zeus: 800 }).coins).toBe(150 + 300 + 500);
    expect(applyMastery({ zeus: 1490 }, { zeus: 20 }).coins).toBe(0); // Diamond pays a title, not coins
  });

  it("950 coins per disc across all tiers", () => {
    expect(MASTERY_TIERS.reduce((s, t) => s + t.coins, 0)).toBe(950);
  });

  it("two devices: max-merge keeps the points and the tier never pays twice", () => {
    // Device A crosses Bronze offline (pays 150); device B is still at 90.
    const a = applyMastery({ aviar: 90 }, { aviar: 25 });
    expect(a.coins).toBe(150);
    const devA: Progress = { ...base, discMastery: a.next };
    const devB: Progress = { ...base, discMastery: { aviar: 90, buzzz: 40 } };
    const merged = mergeProgress(devB, devA);
    expect(merged.discMastery).toEqual({ aviar: 115, buzzz: 40 });
    // B plays its next round from the merged save: no second Bronze payout.
    expect(applyMastery(merged.discMastery!, { aviar: 10 }).coins).toBe(0);
    // Merging again (or in the other order) changes nothing.
    expect(mergeProgress(merged, devB).discMastery).toEqual(merged.discMastery);
    expect(mergeProgress(devA, devB).discMastery).toEqual(merged.discMastery);
  });

  it("drops junk from a cloud row", () => {
    expect(mergeMastery({ aviar: "9", buzzz: -3, zeus: NaN, pd: 12.7 }, null)).toEqual({ pd: 12 });
    expect(mergeMastery([1, 2], undefined)).toEqual({});
  });
});

describe("tiers + achievements", () => {
  it("maps points to tiers and progress", () => {
    expect([0, 99, 100, 299, 300, 750, 1500, 9999].map(masteryTier)).toEqual([-1, -1, 0, 0, 1, 2, 3, 3]);
    expect(masteryProgress(200)).toEqual({ tier: 0, next: MASTERY_TIERS[1], frac: 0.5 });
    expect(masteryProgress(1500).next).toBeNull();
  });
  it("first Gold, 5 Gold, 5 Diamond", () => {
    expect(masteryAchievements({ aviar: 749 })).toEqual([]);
    expect(masteryAchievements({ aviar: 750 })).toEqual(["gold1"]);
    const five = Object.fromEntries(ADV_DISCS.slice(0, 5).map((d) => [d.key, 1500]));
    expect(masteryAchievements(five)).toEqual(["gold1", "gold5", "diamond5"]);
  });
});

describe("old saves", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("load with 0 points and no errors, and keep coins, discs and bests", () => {
    const store = new Map<string, string>(Object.entries({
      "discgolf.best.glendoveer18": "51",
      "discgolf.coins.v1": "4321",
      "discgolf.owned.v1": JSON.stringify(["zone", "teebird"]),
      "discgolf.history.v1": JSON.stringify([{ mode: "course", total: 51, date: 1 }]),
    }));
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    });
    const p = readLocalProgress();
    expect(p.discMastery).toEqual({});
    expect(p.best).toBe(51);
    expect(p.coins).toBe(4321);
    expect(p.owned).toEqual(["zone", "teebird"]);
    // An old cloud row (no discMastery) merges cleanly, and a save round-trips.
    const merged = mergeProgress(p, { ...base, coins: 4321, best: 53 });
    expect(merged.discMastery).toEqual({});
    applyProgress({ ...merged, discMastery: { aviar: 120 } });
    expect(readLocalProgress().discMastery).toEqual({ aviar: 120 });
    store.set("discgolf.mastery.v1", "{not json");
    expect(readLocalProgress().discMastery).toEqual({});
  });
});

describe("flight is unchanged", () => {
  // Mastery is a looks-only reward: nothing in it reaches stepFlight. A full-power
  // Destroyer drive on a fixed Pro Tour hole lands where it did before mastery
  // existed (golden spot captured on main 1d5b0fc), with or without a Gold disc.
  it("a Gold-finish throw lands on exactly the same spot as a plain one", () => {
    const hole = generateTourCourse(PROTOUR_COURSES[0].seed)[0];
    const disc = ADV_DISCS.find((d) => d.key === "destroyer")!;
    const before = JSON.stringify(ADV_DISCS);
    const land = () => {
      const a = Math.atan2(hole.basket.y - hole.tee.y, hole.basket.x - hole.tee.x), speed = disc.power * (1.2 + 3.35) * STRAIGHT_SPEED_MUL;
      const f: Flight = { x: hole.tee.x, y: hole.tee.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, h: 0, vh: disc.arc, fadeTurn: 0 };
      for (let i = 0; i < 1500 && stepFlight(f, disc, -1, "straight", hole, "flat", { catchR: CATCH_R }).status === "fly"; i++);
      return { x: f.x, y: f.y };
    };
    const plain = land();
    applyMastery({}, { destroyer: 800 }); // Gold
    expect(land()).toEqual(plain);
    expect(JSON.stringify(ADV_DISCS)).toBe(before);
    expect(plain).toEqual(GOLDEN);
  });
});
const GOLDEN = { x: 203.39177402594487, y: 245.75082663055943 };
