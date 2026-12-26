import { describe, it, expect } from "vitest";
import { passportCells, passportTotals, newPassportRewards, nextPassportReward, stampLine, PASSPORT_REWARDS } from "../lib/discgolf/passport";
import { SEASON_2026 } from "../lib/discgolf/protour/season2026";
import { builtCourses, surpriseCourse } from "../lib/discgolf/protour/stopSummary";
import { mergeProgress, type Progress } from "../lib/progress";
import { cosmeticUnlocked, DISC_SKINS } from "../lib/discgolf/cosmetics";
import { trailUnlocked, TRAILS } from "../lib/discgolf/trails";

const N = SEASON_2026.length;
const stops = SEASON_2026.map((s) => builtCourses(s));
const double = SEASON_2026.findIndex((s) => s.courses.length > 1); // a stop with two courses
// Par bests on the first `n` stops' first courses.
const bestsFor = (n: number) => Object.fromEntries(stops.slice(0, n).map(([c]) => [c.seed, c.par]));
const base: Progress = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };

describe("Tour Passport", () => {
  it("has one space per playable stop, and bests from before the update stamp at once", () => {
    expect(N).toBe(21);
    const cells = passportCells(bestsFor(4), []);
    expect(cells.map((c) => c.stop)).toEqual(SEASON_2026.map((s) => s.stop));
    expect(passportTotals(cells)).toMatchObject({ stops: N, stamps: 4, maxStars: N * 3, gold: 0 });
    expect(passportTotals(cells).stars).toBeGreaterThanOrEqual(4);
  });
  it("any course stamps a two-course stop, once, with the better course's stars", () => {
    const [a, b] = stops[double];
    const one = passportCells({ [b.seed]: b.par + 40 }, [])[double];
    expect(one).toMatchObject({ stamped: true, stars: 0, courseId: b.course.id });
    const both = passportCells({ [a.seed]: a.par - 25, [b.seed]: b.par + 40 }, []);
    expect(both[double]).toMatchObject({ stars: 3, best: a.par - 25, courseId: a.course.id });
    expect(passportTotals(both).stamps).toBe(1);
  });
  it("gold needs the finish as well as the week's stamp, and stays with its stop", () => {
    const [c] = stops[5];
    expect(passportCells({ [c.seed]: c.par }, [c.seed]).filter((x) => x.gold).map((x) => x.stop)).toEqual([6]);
    expect(passportTotals(passportCells({ [c.seed]: c.par }, [])).gold).toBe(0);
    expect(passportTotals(passportCells({}, [c.seed])).gold).toBe(0);
  });
  it("rewards: 3 / 7 / 14 / every stamp / 5 gold, each once", () => {
    const t = (stamps: number, gold = 0) => ({ stops: N, stamps, stars: 0, maxStars: 0, gold });
    const tiers = (...a: Parameters<typeof newPassportRewards>) => newPassportRewards(...a).map((r) => r.tier);
    expect(tiers(t(2), [])).toEqual([]);
    expect(tiers(t(7), [])).toEqual(["frame", "bagtag"]);
    expect(tiers(t(7), ["passport:frame"])).toEqual(["bagtag"]);
    expect(tiers(t(N, 5), [])).toEqual(PASSPORT_REWARDS.map((r) => r.tier));
    expect(tiers(t(N, 5), PASSPORT_REWARDS.map((r) => r.key))).toEqual([]);
    expect(nextPassportReward(t(6))).toEqual({ label: "Tour Bag Tag", need: 7 });
    expect(nextPassportReward(t(N - 1))?.need).toBe(N);
    expect(nextPassportReward(t(N))).toBeNull();
  });
  it("one results line: new stamp, more stars, gold, or nothing", () => {
    const [c] = stops[0], none = passportCells({}, []), at = (best: number, gold: number[] = []) => passportCells({ [c.seed]: best }, gold);
    expect(stampLine(c.seed, none, at(c.par))).toBe(`📘 New stamp: ${SEASON_2026[0].courses[0].name} (1/${N})`);
    expect(stampLine(c.seed, at(c.par + 30), at(c.par - 25))).toMatch(/^★ 0 → 3 stars: /);
    expect(stampLine(c.seed, at(c.par), at(c.par))).toBeNull();
    expect(stampLine(c.seed, at(c.par), at(c.par, [c.seed]))).toMatch(/^🥇 Gold stamp: /);
    expect(stampLine(12345, none, none)).toBeNull();
    const [a, b] = stops[double];
    expect(stampLine(b.seed, passportCells({ [a.seed]: a.par }, []), passportCells({ [a.seed]: a.par, [b.seed]: b.par + 40 }, []))).toBeNull();
  });
  it("a cloud merge keeps every stamp, the lower best and all gold, and pays a reward once", () => {
    const m = mergeProgress(
      { ...base, tourBests: { "1": 60, "2": 58 }, goldStamps: [1], owned: ["passport:frame"] },
      { ...base, tourBests: { "2": 55, "3": 62 }, goldStamps: [1, 3], owned: ["passport:frame", "passport:bagtag"] },
    );
    expect(m.tourBests).toEqual({ "1": 60, "2": 55, "3": 62 });
    expect(m.goldStamps).toEqual([1, 3]);
    expect(m.owned.filter((k) => k === "passport:frame")).toHaveLength(1);
    // A cloud row from before the Passport, or one with junk in it, takes nothing away.
    expect(mergeProgress({ ...base, tourBests: { "1": 60 }, goldStamps: [1] }, base)).toMatchObject({ tourBests: { "1": 60 }, goldStamps: [1] });
    expect(mergeProgress({ ...base, tourBests: { "1": 60 } }, { ...base, tourBests: { "1": null, "2": "x" } as never, goldStamps: "x" as never })).toMatchObject({ tourBests: { "1": 60 }, goldStamps: [] });
  });
  it("earned-only cosmetics are locked until owned, never free", () => {
    const skin = DISC_SKINS.find((s) => s.key === "season26")!, trail = TRAILS.find((t) => t.key === "grandtour")!;
    expect(cosmeticUnlocked("discskin", skin, [])).toBe(false);
    expect(trailUnlocked(trail, [])).toBe(false);
    const keys = PASSPORT_REWARDS.map((r) => r.key);
    expect(cosmeticUnlocked("discskin", skin, keys)).toBe(true);
    expect(trailUnlocked(trail, keys)).toBe(true);
  });
});

describe("Surprise me", () => {
  const all = stops.flat();
  it("only picks courses that aren't finished, then the ones with the fewest stars", () => {
    const left = [all[3], all[all.length - 1]];
    const bests = Object.fromEntries(all.filter((c) => !left.includes(c)).map((c) => [c.seed, c.par + 60]));
    expect(surpriseCourse(bests, () => 0)).toBe(left[0]);
    expect(surpriseCourse(bests, () => 0.999)).toBe(left[1]);
    const done = Object.fromEntries(all.map((c) => [c.seed, c === all[5] ? c.par + 60 : c.par - 40]));
    expect(surpriseCourse(done, () => 0.999)).toBe(all[5]);
    expect(all).toContain(surpriseCourse({}));
  });
});
