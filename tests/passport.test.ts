import { describe, it, expect } from "vitest";
import { passportCells, passportTotals, passportEarned, nextPassportReward, stampLine, PASSPORT_REWARDS } from "../lib/discgolf/passport";
import { proTourCourseById } from "../lib/discgolf/engine";
import { SEASON_2026 } from "../lib/discgolf/protour/season2026";
import { weeklyStop } from "../lib/discgolf/weekly";
import { mergeProgress, type Progress } from "../lib/progress";
import { cosmeticUnlocked } from "../lib/discgolf/cosmetics";
import { trailUnlocked, TRAILS } from "../lib/discgolf/trails";

const built = SEASON_2026.flatMap((s) => s.courses).filter((c) => c.built).map((c) => proTourCourseById(c.id)!).filter(Boolean);
const bestsFor = (n: number) => Object.fromEntries(built.slice(0, n).map((c) => [c.seed, c.par])); // par = 1+ stars

describe("Tour Passport", () => {
  it("backfills stamps + stars from stored tour bests (4 bests → 4 stamps)", () => {
    const t = passportTotals(passportCells(bestsFor(4), []));
    expect(t.built).toBe(built.length);
    expect(t.stamps).toBe(4);
    expect(t.maxStars).toBe(built.length * 3);
    expect(t.stars).toBeGreaterThanOrEqual(4);
    expect(passportCells({}, []).some((c) => !c.built)).toBe(true); // unbuilt stops show as coming soon
  });
  it("gold = the Weekly Tour Stop course finished in a stored week only", () => {
    const w = 3000, stop = weeklyStop(w);
    const bests = { [stop.seed]: stop.par };
    const gold = passportCells(bests, [w]).filter((c) => c.gold);
    expect(gold).toHaveLength(1);
    expect(gold[0].seed).toBe(stop.seed);
    expect(passportCells(bests, []).filter((c) => c.gold)).toHaveLength(0); // another week: regular stamp only
    expect(passportCells({}, [w]).filter((c) => c.gold)).toHaveLength(0);   // no finish, no gold
  });
  it("rewards: 3 / 7 / 14 / every stamp / 5 gold, each once", () => {
    const t = (stamps: number, gold = 0) => ({ built: built.length, stamps, stars: 0, maxStars: 0, gold });
    expect(passportEarned(t(2)).map((r) => r.tier)).toEqual([]);
    expect(passportEarned(t(7)).map((r) => r.tier)).toEqual(["frame", "bagtag"]);
    expect(passportEarned(t(built.length, 5)).map((r) => r.tier)).toEqual(PASSPORT_REWARDS.map((r) => r.tier));
    expect(nextPassportReward(t(6))).toEqual({ label: "Tour Bag Tag", need: 7 });
    expect(nextPassportReward(t(built.length))).toBeNull();
    expect(PASSPORT_REWARDS.find((r) => r.tier === "goldname")?.label).toBe("Gold name on your board rows"); // only the player sees it
  });
  it("one results line: new stamp, more stars or gold", () => {
    const c = built[0], t = passportTotals(passportCells({ [c.seed]: c.par }, []));
    expect(stampLine(c.seed, null, c.par, false, t)).toBe(`📘 New stamp: ${c.course.name} (1/${built.length})`);
    expect(stampLine(c.seed, c.par + 30, c.par - 8, false, t)).toMatch(/^★ \d → \d stars: /);
    expect(stampLine(c.seed, c.par, c.par + 3, false, t)).toBeNull();
    expect(stampLine(c.seed, c.par, c.par, true, t)).toMatch(/^🥇 Gold stamp: /);
    expect(stampLine(12345, null, 50, false, t)).toBeNull();
  });
  it("merge unions weeklyDone; rewards live in owned (union, claimed once)", () => {
    const base: Progress = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };
    const m = mergeProgress({ ...base, weeklyDone: [5, 7], owned: ["passport:frame"] }, { ...base, weeklyDone: [7, 9], owned: ["passport:frame", "passport:bagtag"] });
    expect(m.weeklyDone).toEqual([5, 7, 9]);
    expect(m.owned.filter((k) => k === "passport:frame")).toHaveLength(1);
  });
  it("earned-only cosmetics are locked until owned, never free", () => {
    expect(cosmeticUnlocked("discskin", { key: "season26", price: 0, earned: "x" }, [])).toBe(false);
    expect(cosmeticUnlocked("discskin", { key: "season26", price: 0, earned: "x" }, ["discskin:season26"])).toBe(true);
    const gt = TRAILS.find((t) => t.key === "grandtour")!;
    expect(trailUnlocked(gt, [])).toBe(false);
    expect(trailUnlocked(gt, ["trail:grandtour"])).toBe(true);
  });
});
