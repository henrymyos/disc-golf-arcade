import { describe, it, expect } from "vitest";
import { finishDaily, streakDays, reconcileStreak, heldFreezes, mergeStreak, longestRun, weekStrip, streakNote, streakNow, milestoneLine, STREAK_REWARDS, EMPTY_STREAK, normalizeStreak } from "../lib/discgolf/streak";
import { dailyCoins } from "../lib/discgolf/wallet";
import { dailyStreak } from "../lib/discgolf/goals";

const run = (from: number, to: number) => new Set(Array.from({ length: to - from + 1 }, (_, i) => from + i));

describe("kind streak", () => {
  it("fresh save holds 1 freeze; first Daily pays once per day", () => {
    expect(heldFreezes(EMPTY_STREAK)).toBe(1);
    const f = finishDaily(new Set(), EMPTY_STREAK, 100, null);
    expect(f.streak).toBe(1);
    expect(f.coins).toBe(dailyCoins(1));
    const again = finishDaily(new Set([100]), f.state, 100, f.reward);
    expect(again.coins).toBe(0);
    expect(again.reward).toBeNull();
  });

  it("an old save already claimed today isn't paid again", () => {
    expect(finishDaily(new Set([99]), EMPTY_STREAK, 100, { day: 100, streak: 3 }).coins).toBe(0);
  });

  it("old save: a 9-day claim streak and a 4-day play streak keep the longer one", () => {
    const daily = { day: 98, streak: 9 };
    const days = streakDays({ 95: 0, 96: 1, 97: -1, 98: 0 }, undefined, daily, []);
    const f = finishDaily(days, EMPTY_STREAK, 99, daily);
    expect(f.streak).toBe(10);
    expect(f.coins).toBe(dailyCoins(10));
    expect(f.reward).toEqual({ day: 99, streak: 10 });
    // the other way round, and a claim streak that ended long ago
    expect(streakNow(streakDays({ 95: 0, 96: 1, 97: -1, 98: 0 }, undefined, { day: 98, streak: 2 }, []), EMPTY_STREAK, 99)).toBe(4);
    expect(streakNow(streakDays({ 98: 0 }, undefined, { day: 50, streak: 30 }, []), EMPTY_STREAK, 99)).toBe(1);
  });

  it("the reward record never counts a frozen day or adds to a streak it came from", () => {
    // finished 1, 2, 3, froze 4, finished 5 → 4 days
    const s = { ...EMPTY_STREAK, frozenDays: [4] };
    expect(streakNow(streakDays({ 1: 0, 2: 0, 3: 0, 5: 0 }, undefined, { day: 5, streak: 4 }, s.frozenDays), s, 5)).toBe(4);
    expect(streakDays({}, undefined, { day: NaN, streak: 3 }, []).size).toBe(0);
  });

  it("streak 6 → finish day 7 earns a freeze (held 2, the cap)", () => {
    const f = finishDaily(run(1, 6), EMPTY_STREAK, 7, null);
    expect(f.streak).toBe(7);
    expect(f.earnedFreeze).toBe(true);
    expect(heldFreezes(f.state)).toBe(2);
    expect(f.milestone).toBe(7);
    expect(f.grants).toContain("discskin:ember");
    // at the cap, day 14 earns nothing more
    const g = finishDaily(run(1, 13), f.state, 14, null);
    expect(g.earnedFreeze).toBe(false);
    expect(heldFreezes(g.state)).toBe(2);
  });

  it("miss 1 day with 1 freeze: streak kept, frozenDays +1, the frozen day adds nothing", () => {
    const { state, event } = reconcileStreak(run(1, 4), EMPTY_STREAK, 6);
    expect(state.frozenDays).toEqual([5]);
    expect(event).toEqual({ kind: "frozen", days: [5], streak: 4 });
    expect(heldFreezes(state)).toBe(0);
    expect(streakNow(run(1, 4), state, 6)).toBe(4);
    expect(finishDaily(run(1, 4), EMPTY_STREAK, 6, null).streak).toBe(5);
  });

  it("miss 2 days with 1 freeze: streak ends, longest kept", () => {
    const f = finishDaily(run(1, 4), EMPTY_STREAK, 7, null);
    expect(f.event).toEqual({ kind: "ended", len: 4, longest: 4 });
    expect(f.state.frozenDays).toEqual([]);
    expect(f.streak).toBe(1);
    expect(f.state.longest).toBe(4);
    expect(streakNote(f.event)).toBe("Streak ended at 4 · best 4. Today starts a new one.");
  });

  it("miss 2 days with 2 freezes: both frozen (max gap 2)", () => {
    const s = { ...EMPTY_STREAK, freezesEarned: 1 };
    const { state, event } = reconcileStreak(run(1, 7), s, 10);
    expect(state.frozenDays).toEqual([8, 9]);
    expect(event?.kind).toBe("frozen");
    expect(reconcileStreak(run(1, 7), s, 11).event?.kind).toBe("ended");
  });

  it("no gap or no streak: nothing happens", () => {
    expect(reconcileStreak(run(1, 4), EMPTY_STREAK, 5).event).toBeNull();
    expect(reconcileStreak(new Set(), EMPTY_STREAK, 5).event).toBeNull();
  });

  it("merge unions frozenDays and never resurrects a used freeze", () => {
    const a = { freezesEarned: 1, frozenDays: [10], longest: 8 };
    const b = { freezesEarned: 1, frozenDays: [20], longest: 12 };
    const m = mergeStreak(a, b)!;
    expect(m).toEqual({ freezesEarned: 1, frozenDays: [10, 20], longest: 12 });
    expect(heldFreezes(m)).toBe(0);
    expect(heldFreezes(m)).toBeLessThanOrEqual(Math.min(heldFreezes(a), heldFreezes(b)));
    expect(mergeStreak(undefined, b)).toBe(b);
  });

  it("two devices that each spent the same freeze: the next earned one is really held", () => {
    const m = mergeStreak({ ...EMPTY_STREAK, frozenDays: [10] }, { ...EMPTY_STREAK, frozenDays: [20] })!;
    expect(heldFreezes(m)).toBe(0);
    const f = finishDaily(run(21, 26), m, 27, null);
    expect(f.earnedFreeze).toBe(true);
    expect(heldFreezes(f.state)).toBe(1);
  });

  it("longest run bridges frozen days, week strip marks days, copy is calm", () => {
    expect(longestRun(new Set([1, 2, 4, 5, 9]), [3])).toBe(4);
    expect(longestRun(new Set([6, 7]), [5])).toBe(2);
    expect(weekStrip(new Set([94, 95, 100]), [96], 100)).toEqual(["played", "played", "frozen", "missed", "missed", "missed", "played"]);
    const note = streakNote({ kind: "frozen", days: [20789], streak: 12 })!;
    expect(note).toMatch(/^❄ Freeze used for \w{3}\. Streak safe at 12\.$/);
    expect(note + streakNote({ kind: "ended", len: 3, longest: 9 })).not.toMatch(/lose|hurry|left/i);
    expect(dailyStreak([1, 2, 4], 4, [3])).toBe(3);
    expect(normalizeStreak({ frozenDays: [3, 3, "x"], longest: -1 })).toEqual({ freezesEarned: 0, frozenDays: [3], longest: 0 });
  });
});

describe("milestoneLine", () => {
  it("names the unlock only when the reward wasn't already owned (shop items)", () => {
    const [ember, ice] = STREAK_REWARDS;
    expect(milestoneLine(7, [])).toBe("🏅 7-day streak · Ember disc unlocked");
    expect(milestoneLine(7, [ember.key])).toBe("🏅 7-day streak");
    expect(milestoneLine(30, [ice.key])).toBe("🏅 30-day streak");
    expect(milestoneLine(30, [ember.key])).toBe("🏅 30-day streak · Ice trail unlocked");
    expect(milestoneLine(14, [])).toBe("🏅 14-day streak");
  });
});
