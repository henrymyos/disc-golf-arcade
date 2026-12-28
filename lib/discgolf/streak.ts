// ── Kind Daily streak (spec: arcade-retention-streak.md). One streak = days on
// which that day's Daily was finished. Earned ❄ freezes (start with 1, +1 at
// every 7 days, hold max 2, never sold) cover missed days; a frozen day bridges
// the streak without adding to it. The longest run is kept forever. The daily
// coin reward is paid on finishing the Daily, once per day. Pure: callers pass
// in the finished days, the stored state and today's Central day index. ──
import { dailyStreak, finishedDailyDays } from "./goals";
import { dailyCoins, type DailyReward } from "./wallet";
import { COSMETIC_PREFIX, cosmeticOwnKey } from "./cosmetics";
import { trailOwnKey } from "./trails";

export type StreakState = { freezesEarned: number; frozenDays: number[]; longest: number };
export const EMPTY_STREAK: StreakState = { freezesEarned: 0, frozenDays: [], longest: 0 };
export const FREEZE_CAP = 2;
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100] as const;
// Permanent cosmetics for reaching a streak length (normal `owned` keys).
export const STREAK_REWARDS: { days: number; key: string; label: string }[] = [
  { days: 7, key: cosmeticOwnKey(COSMETIC_PREFIX.discSkin, "ember"), label: "Ember disc" },
  { days: 30, key: trailOwnKey("ice"), label: "Ice trail" },
];

export function normalizeStreak(v: unknown): StreakState {
  const o = (v && typeof v === "object" ? v : {}) as Partial<StreakState>;
  const n = (x: unknown) => (Number.isFinite(x) ? Math.max(0, Math.floor(x as number)) : 0);
  return {
    freezesEarned: n(o.freezesEarned),
    frozenDays: Array.isArray(o.frozenDays) ? [...new Set(o.frozenDays.filter((d) => Number.isInteger(d)))].sort((a, b) => a - b) : [],
    longest: n(o.longest),
  };
}

// Cloud merge: earned and longest take the max, used freezes union (so a freeze
// spent on either device stays spent).
export function mergeStreak(a: StreakState | undefined, b: StreakState | undefined): StreakState | undefined {
  if (!a || !b) return a ?? b;
  return normalizeStreak({
    freezesEarned: Math.max(a.freezesEarned, b.freezesEarned),
    frozenDays: [...a.frozenDays, ...b.frozenDays],
    longest: Math.max(a.longest, b.longest),
  });
}

// Days that count for the streak: finished Dailies, plus the run in the reward record
// (`streak` days up to `day`, frozen days skipped). Before 2026-12-28 that record was a
// separate claim streak; counting its days keeps an old save on the longer of its two.
export function streakDays(bests: Record<string, number> | undefined, stars: Record<string, number> | undefined, daily: DailyReward | null, frozen: number[]): Set<number> {
  const out = finishedDailyDays(bests, stars);
  if (!daily || !Number.isInteger(daily.day) || !Number.isInteger(daily.streak)) return out;
  const ice = new Set(frozen);
  for (let d = daily.day, left = Math.min(daily.streak, 3650); left > 0; d--) if (!ice.has(d)) { out.add(d); left--; }
  return out;
}

export function heldFreezes(s: StreakState): number {
  return Math.max(0, Math.min(FREEZE_CAP, 1 + s.freezesEarned - s.frozenDays.length));
}

export function streakNow(finished: Set<number>, s: StreakState, today: number): number {
  return dailyStreak(finished, today, s.frozenDays);
}

// Longest run in the record (frozen days bridge), for saves older than `longest`.
export function longestRun(finished: Set<number>, frozen: number[]): number {
  const ice = new Set(frozen);
  let best = 0;
  for (const d of [...finished, ...ice]) if (!finished.has(d - 1) && !ice.has(d - 1)) best = Math.max(best, dailyStreak(finished, endOfRun(d, finished, ice), frozen));
  return best;
}
function endOfRun(d: number, finished: Set<number>, ice: Set<number>): number {
  while (finished.has(d + 1) || ice.has(d + 1)) d++;
  return d;
}

export type StreakEvent =
  | { kind: "frozen"; days: number[]; streak: number }
  | { kind: "ended"; len: number; longest: number }
  | null;

// Cover missed days before `today` with held freezes, one per day. If there
// aren't enough, the streak has ended (longest is kept).
export function reconcileStreak(finished: Set<number>, s: StreakState, today: number): { state: StreakState; event: StreakEvent } {
  let anchor = -Infinity;
  for (const d of [...finished, ...s.frozenDays]) if (d < today && d > anchor) anchor = d;
  const gap = today - 1 - anchor;
  if (!Number.isFinite(anchor) || gap <= 0) return { state: s, event: null };
  const len = dailyStreak(finished, anchor, s.frozenDays);
  if (len === 0) return { state: s, event: null };
  if (gap <= heldFreezes(s)) {
    const days = Array.from({ length: gap }, (_, i) => anchor + 1 + i);
    return { state: { ...s, frozenDays: [...s.frozenDays, ...days] }, event: { kind: "frozen", days, streak: len } };
  }
  const longest = Math.max(s.longest, len);
  return { state: { ...s, longest }, event: { kind: "ended", len, longest } };
}

export type DailyFinish = {
  state: StreakState;
  streak: number;
  event: StreakEvent;          // what reconciling the gap did (first finish of the day only)
  earnedFreeze: boolean;
  milestone: number | null;    // streak length just reached, if it's a milestone
  grants: string[];            // owned keys earned by the longest streak
  reward: DailyReward | null;  // new claim record when the reward is paid
  coins: number;
};

// Today's Daily was just finished. `finished` = finished days BEFORE this round;
// `daily` = the once-per-day reward record (kept from the old claim button, so
// a day already claimed there isn't paid twice). Freezes are spent only here, not when
// the game loads: a device that hasn't synced yet would burn them on days played elsewhere.
export function finishDaily(finished: Set<number>, s: StreakState, today: number, daily: DailyReward | null): DailyFinish {
  const firstToday = !finished.has(today);
  const rec = reconcileStreak(finished, s, today);
  let state = rec.state;
  const days = new Set(finished).add(today);
  const streak = dailyStreak(days, today, state.frozenDays);
  let earnedFreeze = false;
  if (firstToday && streak % 7 === 0 && heldFreezes(state) < FREEZE_CAP) {
    // Two devices that spent the same freeze merge to more used than earned; that debt
    // is written off here, or the new freeze would only pay it back.
    state = { ...state, freezesEarned: Math.max(state.freezesEarned + 1, state.frozenDays.length) };
    earnedFreeze = true;
  }
  state = { ...state, longest: Math.max(state.longest, streak, longestRun(days, state.frozenDays)) };
  const milestone = firstToday && (STREAK_MILESTONES as readonly number[]).includes(streak) ? streak : null;
  const grants = STREAK_REWARDS.filter((r) => state.longest >= r.days).map((r) => r.key);
  const paid = !daily || daily.day < today;
  return {
    state, streak, event: firstToday ? rec.event : null, earnedFreeze, milestone, grants,
    reward: paid ? { day: today, streak } : null,
    coins: paid ? dailyCoins(streak) : 0,
  };
}

// "🏅 7-day streak · Ember disc unlocked", without the unlock if it was already
// owned (Ember and Ice trail are also shop items).
export function milestoneLine(m: number, owned: readonly string[]): string {
  const r = STREAK_REWARDS.find((x) => x.days === m);
  return `🏅 ${m}-day streak${r && !owned.includes(r.key) ? ` · ${r.label} unlocked` : ""}`;
}

export type DayMark = "played" | "frozen" | "missed";
// The last 7 days, oldest first, for the results strip.
export function weekStrip(finished: Set<number>, frozen: number[], today: number): DayMark[] {
  const ice = new Set(frozen);
  return Array.from({ length: 7 }, (_, i) => {
    const d = today - 6 + i;
    return finished.has(d) ? "played" : ice.has(d) ? "frozen" : "missed";
  });
}

const weekday = (day: number) => new Date(day * 86_400_000).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
export function streakNote(e: StreakEvent): string | null {
  if (!e) return null;
  if (e.kind === "frozen") return `❄ Freeze used for ${e.days.map(weekday).join(", ")}. Streak safe at ${e.streak}.`;
  return `Streak ended at ${e.len} · best ${e.longest}. Today starts a new one.`;
}
