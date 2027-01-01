import { describe, it, expect } from "vitest";
import { mergeProgress, dropOldClaims, courseHoleBestKey, nextLifetime, type Progress } from "../lib/progress";
import { rolloverSeason } from "../lib/discgolf/ranked";
import { centralWeek } from "../lib/discgolf/time";

const base: Progress = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };

describe("dropOldClaims", () => {
  const today = 20814, now = today * 86_400_000 + 18 * 3_600_000; // Sun Dec 27 2026, noon Central
  it("keeps every claim missedClaims can still ask about, and everything that isn't a claim", () => {
    const week = centralWeek(now);
    const keep = ["buzzz", "avatar:fox", "daily:cap", `daily:${today}:all`, `daily:${today - 7}:clean1`, `event:${week - 1}:wstop1`];
    expect(dropOldClaims([...keep, `daily:${today - 15}:all`, `event:${week - 3}:all`], now)).toEqual(keep);
    expect(dropOldClaims({ not: "a list" }, now)).toEqual([]);
  });
  it("a year of claims no longer rides along in every save", () => {
    const year = Array.from({ length: 365 }, (_, d) => ["a", "b", "c", "all"].map((id) => `daily:${today - d}:${id}`)).flat();
    expect(dropOldClaims(year, now)).toHaveLength(15 * 4);
  });
});

describe("mergeProgress", () => {
  it("keeps the lower (better) best score for each course", () => {
    const a: Progress = { ...base, best: 70, winthropBest: 65 };
    const b: Progress = { ...base, best: 68, winthropBest: 70 };
    const m = mergeProgress(a, b);
    expect(m.best).toBe(68);
    expect(m.winthropBest).toBe(65);
  });

  it("treats null as 'no score' rather than a best", () => {
    const a: Progress = { ...base, best: null };
    const b: Progress = { ...base, best: 72 };
    expect(mergeProgress(a, b).best).toBe(72);
    expect(mergeProgress(b, a).best).toBe(72);
  });

  it("takes the lower of each per-hole best, padding to 18", () => {
    const a: Progress = { ...base, holeBest: [3, null, 5] };
    const b: Progress = { ...base, holeBest: [4, 2, null] };
    const m = mergeProgress(a, b);
    expect(m.holeBest[0]).toBe(3);
    expect(m.holeBest[1]).toBe(2);
    expect(m.holeBest[2]).toBe(5);
    expect(m.holeBest).toHaveLength(18);
  });

  it("merges other courses' per-hole bests per course, keeping old rows without them", () => {
    const a: Progress = { ...base, courseHoleBest: { winthrop: [3, 4], "tour-7": [2] } };
    const b: Progress = { ...base, courseHoleBest: { winthrop: [2, null, 4] } };
    const m = mergeProgress(a, b);
    expect(m.courseHoleBest?.winthrop.slice(0, 3)).toEqual([2, 4, 4]);
    expect(m.courseHoleBest?.["tour-7"][0]).toBe(2);
    expect(mergeProgress(base, base).courseHoleBest).toEqual({});
  });

  it("keys per-hole bests only for premade courses", () => {
    expect(courseHoleBestKey("winthrop", 99)).toBe("winthrop");
    expect(courseHoleBestKey("tour", 12345)).toBe("tour-12345");
    expect(courseHoleBestKey("daily", 5)).toBeNull();
    expect(courseHoleBestKey("course", 1)).toBeNull(); // Glendoveer keeps its own key
  });

  it("merges lifetime counters by the larger value, absent on old rows", () => {
    const a: Progress = { ...base, lifetime: { rounds: 140, aces: 2 } };
    const b: Progress = { ...base, lifetime: { rounds: 120, aces: 3 } };
    expect(mergeProgress(a, b).lifetime).toEqual({ rounds: 140, aces: 3 });
    expect(mergeProgress(a, base).lifetime).toEqual({ rounds: 140, aces: 2 });
    expect(mergeProgress(base, base).lifetime).toBeUndefined();
  });

  it("counts lifetime rounds and aces, seeding from history the first time", () => {
    const now = Date.UTC(2026, 11, 31, 18), hist = [{ date: now, scores: [1, 3, 1] }, { date: now, scores: [2] }, { date: now }];
    expect(nextLifetime(null, hist, [2], now)).toMatchObject({ rounds: 3, aces: 2 });
    expect(nextLifetime({ rounds: 150, aces: 4 }, hist, [3, 1, 4], now)).toMatchObject({ rounds: 151, aces: 5 });
  });

  it("keeps the counters as each year began, written once", () => {
    const dec31 = Date.UTC(2027, 0, 1, 5), jan1 = Date.UTC(2027, 0, 1, 7); // 11 PM and 1 AM Central
    const hist = [{ date: dec31, scores: [1] }, { date: jan1, scores: [1] }];
    const first = nextLifetime({ rounds: 140, aces: 7 }, hist, [1], jan1);
    expect(first).toEqual({ rounds: 141, aces: 8, yearStart: { 2027: { rounds: 140, aces: 7 } } });
    const full = Array.from({ length: 100 }, () => ({ date: jan1, scores: [1] }));
    expect(nextLifetime(first, full, [1], jan1).yearStart).toEqual(first.yearStart); // a full history no longer matters
    expect(nextLifetime({ rounds: 300, aces: 9 }, full, [1], jan1).yearStart).toBeUndefined(); // too late to tell
  });

  it("merges year starts, working out the one a device that sat out the new year never wrote", () => {
    const jan1 = Date.UTC(2027, 0, 1, 18), row = { mode: "daily", total: 54, date: jan1 };
    const tablet: Progress = { ...base, history: [row], lifetime: { rounds: 21, aces: 0, yearStart: { 2027: { rounds: 20, aces: 0 } } } };
    const phone: Progress = { ...base, history: [{ ...row, date: jan1 - 9e8 }], lifetime: { rounds: 140, aces: 7 } };
    for (const m of [mergeProgress(tablet, phone), mergeProgress(phone, tablet)]) expect(m.lifetime).toEqual({ rounds: 140, aces: 7, yearStart: { 2027: { rounds: 140, aces: 7 } } });
    const junk = { ...phone, lifetime: { rounds: 140, aces: 7, yearStart: { 2027: "x" } } } as unknown as Progress;
    expect(mergeProgress(junk, base).lifetime).toEqual({ rounds: 140, aces: 7 });
  });

  it("unions achievements", () => {
    const a: Progress = { ...base, achievements: ["ace", "birdie"] };
    const b: Progress = { ...base, achievements: ["birdie", "eagle"] };
    expect(mergeProgress(a, b).achievements.sort()).toEqual(["ace", "birdie", "eagle"]);
  });

  it("dedupes history by date|mode|total and sorts ascending by date", () => {
    const a: Progress = { ...base, history: [{ mode: "course", total: 70, date: 200 }, { mode: "course", total: 72, date: 100 }] };
    const b: Progress = { ...base, history: [{ mode: "course", total: 70, date: 200 }, { mode: "daily", total: 30, date: 300 }] };
    const m = mergeProgress(a, b);
    expect(m.history).toHaveLength(3); // the (200,course,70) duplicate collapses
    expect(m.history.map((h) => h.date)).toEqual([100, 200, 300]);
  });

  it("prefers cloud settings on a tie (no timestamps — back-compat)", () => {
    const local: Progress = { ...base, settings: { muted: false } };
    const cloud: Progress = { ...base, settings: { muted: true } };
    expect(mergeProgress(local, cloud).settings).toEqual({ muted: true });
  });

  it("newer device wins for settings/profile/bag (by updatedAt)", () => {
    const local: Progress = { ...base, settings: { muted: false }, profile: { name: "A" }, bag: ["aviar"], updatedAt: 200 };
    const cloud: Progress = { ...base, settings: { muted: true }, profile: { name: "B" }, bag: ["buzzz"], updatedAt: 100 };
    const m = mergeProgress(local, cloud); // local is newer
    expect(m.settings).toEqual({ muted: false });
    expect(m.profile).toEqual({ name: "A" });
    expect(m.bag).toEqual(["aviar"]);
    expect(m.updatedAt).toBe(200);
  });

  it("merges coins as earned − spent, so spent coins aren't restored", () => {
    // Spent down to 200 (earned 1000, spent 800); a stale cloud row still shows 1000.
    const local: Progress = { ...base, coins: 200, coinsEarned: 1000, coinsSpent: 800 };
    const cloud: Progress = { ...base, coins: 1000, coinsEarned: 1000, coinsSpent: 0 };
    const m = mergeProgress(local, cloud);
    expect(m.coins).toBe(200); // not 1000 — the old max-merge exploit is closed
    expect(m.coinsEarned).toBe(1000);
    expect(m.coinsSpent).toBe(800);
  });

  it("doesn't drop coins earned offline on another device", () => {
    const a: Progress = { ...base, coins: 200, coinsEarned: 1000, coinsSpent: 800 };
    const b: Progress = { ...base, coins: 1500, coinsEarned: 1500, coinsSpent: 0 };
    const m = mergeProgress(a, b);
    expect(m.coinsEarned).toBe(1500);
    expect(m.coinsSpent).toBe(800);
    expect(m.coins).toBe(700); // 1500 earned − 800 spent
  });

  it("legacy rows without earned/spent treat the balance as earned", () => {
    const m = mergeProgress({ ...base, coins: 500 }, { ...base, coins: 300 });
    expect(m.coins).toBe(500); // max(500,300) earned − 0 spent
  });

  it("keeps the more-advanced career save (more seasons)", () => {
    const early = { season: 2, results: [{}], careerPoints: 10 };
    const late = { season: 9, results: [{}, {}], careerPoints: 80 };
    const a: Progress = { ...base, career: early as unknown as Progress["career"] };
    const b: Progress = { ...base, career: late as unknown as Progress["career"] };
    expect(mergeProgress(a, b).career).toBe(b.career);
    expect(mergeProgress(b, a).career).toBe(b.career);
  });
  it("keeps the most ranked progress across every field", () => {
    const a: Progress = { ...base, ranked: { rp: 500, bestToPar: -2, rounds: 4, streak: 3, bestStreak: 3, wins: 2, podiums: 4, placed: false, placeEstimates: [200], season: 7, lastSeasonRp: 1500, history: [{ season: 6, rp: 1500, tierKey: "gold", coins: 350 }] } };
    const b: Progress = { ...base, ranked: { rp: 300, bestToPar: -7, rounds: 6, streak: 0, bestStreak: 5, wins: 1, podiums: 6, placed: false, placeEstimates: [700, 1500], season: 7, lastSeasonRp: null, history: [{ season: 5, rp: 700, tierKey: "silver", coins: 200 }] } };
    const m = mergeProgress(a, b);
    // Same season, so merge field-by-field; not placed on either, so keep the further-along progress (b's 2 estimates).
    // History is unioned across devices (newest first) so no earned badge is lost.
    expect(m.ranked).toEqual({ rp: 500, bestToPar: -7, rounds: 6, streak: 3, bestStreak: 5, wins: 2, podiums: 6, placed: false, placeEstimates: [700, 1500], season: 7, lastSeasonRp: 1500, history: [{ season: 6, rp: 1500, tierKey: "gold", coins: 350 }, { season: 5, rp: 700, tierKey: "silver", coins: 200 }] });
  });
  it("keeps the higher finish when both devices closed the same season", () => {
    const at = (rp: number, tierKey: string): Progress => ({ ...base, ranked: { rp: 0, bestToPar: null, rounds: 0, streak: 0, bestStreak: 0, wins: 0, podiums: 0, placed: false, placeEstimates: [], season: 7, lastSeasonRp: rp, history: [{ season: 6, rp, tierKey, coins: 0 }] } });
    const laptop = at(700, "silver"), phone = at(1600, "gold");
    for (const m of [mergeProgress(laptop, phone), mergeProgress(phone, laptop)]) expect(m.ranked!.history.map((h) => h.tierKey)).toEqual(["gold"]);
  });
  it("a better season finished on the other device counts, though this one started the new season first", () => {
    const live = { bestToPar: -2, rounds: 9, streak: 1, bestStreak: 3, wins: 2, podiums: 4, placed: true, placeEstimates: [300, 500, 500], lastSeasonRp: null, history: [] };
    const stale = rolloverSeason({ ...live, rp: 500, season: 6 }, 7).state;
    const other = { ...live, rp: 1500, season: 6 };
    for (const [x, y] of [[stale, other], [other, stale]]) {
      const { ranked } = mergeProgress({ ...base, ranked: x }, { ...base, ranked: y });
      expect(ranked).toMatchObject({ season: 7, rp: 0, rounds: 0, placed: false, lastSeasonRp: 1500 });
      expect(ranked!.history).toEqual([{ season: 6, rp: 1500, tierKey: "gold", coins: 350 }]);
    }
  });

  it("takes whichever ranked state exists when only one is present", () => {
    const only = { rp: 120, bestToPar: 1, rounds: 1, streak: 1, bestStreak: 1, wins: 0, podiums: 1, placed: true, placeEstimates: [], season: 678, lastSeasonRp: null, history: [] };
    expect(mergeProgress({ ...base, ranked: only }, base).ranked).toBe(only);
    expect(mergeProgress(base, { ...base, ranked: only }).ranked).toBe(only);
  });
  it("takes whichever career exists when only one is present", () => {
    const only = { season: 0, results: [], careerPoints: 0 } as unknown as Progress["career"];
    expect(mergeProgress({ ...base, career: only }, base).career).toBe(only);
    expect(mergeProgress(base, { ...base, career: only }).career).toBe(only);
  });
});

describe("mergeProgress — Daily Challenge stars", () => {
  it("keeps each day's best star count across devices", () => {
    const a: Progress = { ...base, dailyStars: { "20600": 2, "20601": 1 } };
    const b: Progress = { ...base, dailyStars: { "20600": 3, "20602": 2 } };
    const m = mergeProgress(a, b);
    expect(m.dailyStars).toEqual({ "20600": 3, "20601": 1, "20602": 2 });
  });
  it("keeps the best One Shot stars from either device and drops junk", () => {
    const m = mergeProgress({ ...base, shotStars: { open: 1, gap: 3 } }, { ...base, shotStars: { open: 2, pond: 1, nope: 3 } });
    expect(m.shotStars).toEqual({ open: 2, gap: 3, pond: 1 });
  });

  it("trims the record to the most recent 60 days", () => {
    const many: Record<string, number> = {};
    for (let d = 20000; d < 20100; d++) many[d] = 1;
    const m = mergeProgress({ ...base, dailyStars: many }, base);
    const days = Object.keys(m.dailyStars ?? {}).map(Number);
    expect(days).toHaveLength(60);
    expect(Math.min(...days)).toBe(20040); // oldest 40 dropped
  });
});

describe("mergeProgress — Daily bests (streak source)", () => {
  it("keeps each day's lowest to-par and the union of days", () => {
    const a: Progress = { ...base, dailyBests: { "20600": 2, "20601": -1 } };
    const b: Progress = { ...base, dailyBests: { "20600": -3, "20602": 0 } };
    expect(mergeProgress(a, b).dailyBests).toEqual({ "20600": -3, "20601": -1, "20602": 0 });
  });

  it("keeps a 0 (even par) rather than treating it as missing", () => {
    const m = mergeProgress({ ...base, dailyBests: { "20600": 0 } }, { ...base, dailyBests: { "20600": 4 } });
    expect(m.dailyBests).toEqual({ "20600": 0 });
  });

  it("trims to the most recent 400 days", () => {
    const many: Record<string, number> = {};
    for (let d = 20000; d < 20500; d++) many[d] = 1;
    const days = Object.keys(mergeProgress({ ...base, dailyBests: many }, base).dailyBests ?? {}).map(Number);
    expect(days).toHaveLength(400);
    expect(Math.min(...days)).toBe(20100);
  });
});

describe("mergeProgress — career slots", () => {
  const car = (season: number, seed = 1) => ({ season, seed, results: [], careerPoints: 0 }) as unknown as NonNullable<Progress["career"]>;

  it("merges each slot independently — two devices each holding different slots both survive", () => {
    const s0 = car(3), s1 = car(5, 2);
    const a: Progress = { ...base, careers: [s0, null, null] };
    const b: Progress = { ...base, careers: [null, s1, null] };
    const m = mergeProgress(a, b);
    expect(m.careers).toEqual([s0, s1, null]);
    expect(m.career).toBe(s0); // legacy field mirrors slot 0
  });

  it("keeps the further-along save when both hold the same slot", () => {
    const early = car(2), late = car(9);
    const a: Progress = { ...base, careers: [early, null, null] };
    const b: Progress = { ...base, careers: [late, null, null] };
    expect(mergeProgress(a, b).careers?.[0]).toBe(late);
  });

  it("migrates a legacy single career (no careers array) into slot 0 and merges it", () => {
    const legacy = car(4), slot0Cloud = car(7);
    const a: Progress = { ...base, career: legacy };               // pre-slots local save
    const b: Progress = { ...base, careers: [slot0Cloud, null, null] };
    const m = mergeProgress(a, b);
    expect(m.careers?.[0]).toBe(slot0Cloud); // further-along of legacy(4) vs cloud(7)
    expect(m.careers).toHaveLength(3);
  });

  it("a deleted career stays deleted, and doesn't replace the new one in its slot", () => {
    const old = car(9), fresh = car(0, 2);
    const here: Progress = { ...base, careers: [fresh, null, null], careersGone: { 1: 1 } };
    const there: Progress = { ...base, careers: [old, null, null] };
    for (const m of [mergeProgress(here, there), mergeProgress(there, here)]) {
      expect(m.careers).toEqual([fresh, null, null]);
      expect(mergeProgress(there, m).careers).toEqual([fresh, null, null]); // the other device hears of it
    }
  });

  it("Undo wins over a deletion that reached the cloud before it", () => {
    const c = car(4);
    const undone: Progress = { ...base, careers: [c, null, null], careersGone: { 1: 2 } };
    const cloud: Progress = { ...base, careers: [null, null, null], careersGone: { 1: 1 } };
    expect(mergeProgress(undone, cloud).careers).toEqual([c, null, null]);
    expect(mergeProgress(cloud, undone).careers).toEqual([c, null, null]);
  });

  it("keeps both when each device started its own career in the same slot, and settles", () => {
    const x = car(2), y = car(5, 2);
    const one: Progress = { ...base, careers: [x, null, null] }, two: Progress = { ...base, careers: [y, null, null] };
    const cloud = mergeProgress(two, one);
    expect(cloud.careers).toEqual([y, x, null]);
    expect(mergeProgress(one, cloud).careers).toEqual([y, x, null]); // moved here too, not doubled
    expect(mergeProgress(cloud, cloud).careers).toEqual([y, x, null]);
    const full: Progress = { ...base, careers: [y, car(3, 3), car(4, 4)] };
    expect(mergeProgress(one, full).careers).toEqual(full.careers); // no room: the one further along stays
  });

  it("always yields exactly CAREER_SLOTS slots", () => {
    expect(mergeProgress(base, base).careers).toEqual([null, null, null]);
  });
});

describe("mergeProgress — kind streak", () => {
  it("unions frozen days, keeps max earned/longest, never resurrects a used freeze", () => {
    const a: Progress = { ...base, streak: { freezesEarned: 1, frozenDays: [10, 11], longest: 9 } };
    const b: Progress = { ...base, streak: { freezesEarned: 1, frozenDays: [11, 30], longest: 14 } };
    expect(mergeProgress(a, b).streak).toEqual({ freezesEarned: 1, frozenDays: [10, 11, 30], longest: 14 });
    expect(mergeProgress(a, base).streak).toEqual(a.streak);
    expect(mergeProgress(base, base).streak).toBeUndefined();
  });

  it("gives back a freeze spent on a day the other device played", () => {
    const phone: Progress = { ...base, dailyBests: { "10": 0, "11": 1 } };
    const laptop: Progress = { ...base, dailyBests: { "10": 0, "12": 2 }, streak: { freezesEarned: 0, frozenDays: [9, 11], longest: 2 } };
    const back = { freezesEarned: 0, frozenDays: [9], longest: 2 };
    for (const m of [mergeProgress(phone, laptop), mergeProgress(laptop, phone)]) {
      expect(m.streak).toEqual(back);
      expect(mergeProgress(laptop, m).streak).toEqual(back); // a stale copy can't spend it again
    }
    const stars: Progress = { ...base, dailyStars: { "11": 1 } }; // a day known only by its stars
    expect(mergeProgress(stars, laptop).streak).toEqual(back);
  });
});
