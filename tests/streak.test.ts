import { describe, it, expect } from "vitest";
import { finishDaily, reconcileStreak, heldFreezes, mergeStreak, longestRun, weekStrip, streakNote, streakNow, milestoneLine, STREAK_REWARDS, EMPTY_STREAK, normalizeStreak } from "../lib/discgolf/streak";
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

  it("old save: 9-day claim streak, 5-day play streak → 🔥 5, pays the ladder for 5", () => {
    const f = finishDaily(run(95, 98), EMPTY_STREAK, 99, { day: 98, streak: 9 });
    expect(f.streak).toBe(5);
    expect(f.coins).toBe(dailyCoins(5));
    expect(f.reward).toEqual({ day: 99, streak: 5 });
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
