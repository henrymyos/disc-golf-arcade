// Recurring challenges that pay coins. There are two cadences:
//   • DAILY  — three objectives (3 rounds at most each) that refresh every day.
//   • WEEKLY — three objectives (8 rounds at most each) that refresh every week.
// Finishing all three pays a bonus, listed as a fourth challenge. Which three
// show up is a deterministic function of the day/week number, and
// progress is read straight from saved round history — no extra per-challenge
// counters to persist. Claimed rewards live in the shared `owned` set under a
// "daily:<day>:<id>" / "event:<week>:<id>" key so they cloud-sync and can't be
// double-claimed.

import { ADV_DISCS, isProTourSeed } from "./engine";
import type { RoundStats } from "./stats";
import { centralDayRange, centralWeekFromDay, centralWeekRange, dailyCounts } from "./time";
import { weeklyStopForRound } from "./weekly";

// A finished round as stored in history (the fields challenges care about).
// `seed`, `putterBirdies` and `longMakes` are missing on rounds from before 2026-12-24.
export type EventRound = { mode: string; total: number; date: number; scores?: number[]; pars?: number[]; seed?: number; putterBirdies?: number; longMakes?: number; stats?: RoundStats };

export type Challenge = {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  reward: number;
  goal: number;
  // Progress toward the goal given the window's rounds (clamped by the caller).
  measure: (rows: EventRound[]) => number;
};

// Count holes across a window's rounds matching a per-hole predicate.
function countHoles(rows: EventRound[], pred: (score: number, par: number) => boolean): number {
  let n = 0;
  for (const r of rows) {
    if (!r.scores || !r.pars) continue;
    r.scores.forEach((s, i) => {
      const p = r.pars![i];
      if (typeof s === "number" && typeof p === "number" && pred(s, p)) n++;
    });
  }
  return n;
}

function toPar(r: EventRound): number | null {
  if (!r.pars) return null;
  const par = r.pars.reduce((s, n) => s + (n ?? 0), 0);
  return r.total - par;
}
function isUnderPar(r: EventRound): boolean {
  const d = toPar(r);
  return d != null && d < 0;
}

// The finish-in-a-sitting goals start here; earlier windows keep the pools they
// were played under, so nothing a player finished or claimed shifts underneath them.
export const NEW_GOALS_DAY = 20812; // Fri Dec 25 2026, Central
export const NEW_GOALS_WEEK = 2973; // Sun Dec 27 2026, Central
// shortcut: missedClaims looks back one week, so both OLD_ pools (and the pick on
// NEW_GOALS_*) can be deleted after Jan 10 2027.
const OLD_DAILY_POOL: Challenge[] = [
  { id: "play2", emoji: "🏌", title: "Range Day", desc: "Play 4 rounds today", reward: 160, goal: 4, measure: (rows) => rows.length },
  { id: "play4", emoji: "💪", title: "Marathon", desc: "Play 8 rounds today", reward: 300, goal: 8, measure: (rows) => rows.length },
  { id: "underpar", emoji: "🔽", title: "Go Low", desc: "Finish 2 rounds under par", reward: 250, goal: 2, measure: (rows) => rows.filter(isUnderPar).length },
  { id: "evenpar", emoji: "🟢", title: "Steady", desc: "Finish 2 rounds at par or better", reward: 180, goal: 2, measure: (rows) => rows.filter((r) => { const d = toPar(r); return d != null && d <= 0; }).length },
  { id: "birdies3", emoji: "🐦", title: "Birdie Hunter", desc: "Card 6 birdies today", reward: 220, goal: 6, measure: (rows) => countHoles(rows, (s, p) => s - p === -1) },
  { id: "ace1", emoji: "🎯", title: "Sharpshooter", desc: "Throw 2 aces", reward: 500, goal: 2, measure: (rows) => countHoles(rows, (s) => s === 1) },
  { id: "eagle1", emoji: "🦅", title: "Soaring", desc: "Score 2 eagles or better", reward: 350, goal: 2, measure: (rows) => countHoles(rows, (s, p) => s - p <= -2) },
  { id: "ranked1", emoji: "🏅", title: "On the Ladder", desc: "Play 2 ranked rounds", reward: 200, goal: 2, measure: (rows) => rows.filter((r) => r.mode === "ranked").length },
  { id: "daily1", emoji: "🔥", title: "Daily Devotee", desc: "Play the Daily Challenge twice", reward: 200, goal: 2, measure: (rows) => rows.filter((r) => r.mode === "daily").length },
];

const OLD_WEEKLY_POOL: Challenge[] = [
  { id: "wplay10", emoji: "🏌", title: "Frequent Flyer", desc: "Play 20 rounds this week", reward: 800, goal: 20, measure: (rows) => rows.length },
  { id: "wplay20", emoji: "💪", title: "Iron Arm", desc: "Play 40 rounds this week", reward: 1600, goal: 40, measure: (rows) => rows.length },
  { id: "wunderpar3", emoji: "🔽", title: "Under Pressure", desc: "Finish 6 rounds under par this week", reward: 900, goal: 6, measure: (rows) => rows.filter(isUnderPar).length },
  { id: "wbirdies20", emoji: "🐦", title: "Birdie Machine", desc: "Card 40 birdies this week", reward: 1000, goal: 40, measure: (rows) => countHoles(rows, (s, p) => s - p === -1) },
  { id: "weagle3", emoji: "🦅", title: "Sky High", desc: "Score 6 eagles or better this week", reward: 1100, goal: 6, measure: (rows) => countHoles(rows, (s, p) => s - p <= -2) },
  { id: "wace2", emoji: "🎯", title: "Deadeye", desc: "Throw 4 aces this week", reward: 2000, goal: 4, measure: (rows) => countHoles(rows, (s) => s === 1) },
  { id: "wlow10", emoji: "💎", title: "Double Digits", desc: "Finish 2 rounds 10-under or better", reward: 1400, goal: 2, measure: (rows) => rows.filter((r) => { const d = toPar(r); return d != null && d <= -10; }).length },
  { id: "wranked3", emoji: "🏅", title: "Ladder Climber", desc: "Play 6 ranked rounds this week", reward: 750, goal: 6, measure: (rows) => rows.filter((r) => r.mode === "ranked").length },
  { id: "wdaily5", emoji: "🔥", title: "Daily Streak", desc: "Complete 10 Daily Challenges this week", reward: 1000, goal: 10, measure: (rows) => rows.filter((r) => r.mode === "daily").length },
];

// Par 3s birdied (or better) with a putter off the tee. `discs[h]` holds the disc
// key of each throw on hole h; a hole from before a resume has none and is skipped.
export function countPutterBirdies(discs: string[][], scores: number[], pars: number[]): number {
  return pars.filter((par, i) => par === 3 && scores[i] < 3 && PUTTERS.has(discs[i]?.[0])).length;
}
const PUTTERS = new Set(ADV_DISCS.filter((d) => d.flightNums && d.flightNums.speed <= 4).map((d) => d.key));

const sum = (rows: EventRound[], f: (r: EventRound) => number) => rows.reduce((n, r) => n + f(r), 0);
const longMakes = (r: EventRound) => r.longMakes ?? 0;
const isProTour = (r: EventRound) => r.mode === "tour" && isProTourSeed(r.seed);
const isTodaysDaily = (r: EventRound) => r.mode === "daily" && r.seed != null && dailyCounts(r.seed, r.date);
// Different courses: the Daily and tour stops are one course per seed.
const courses = (rows: EventRound[]) => new Set(rows.map((r) => (r.mode === "daily" || r.mode === "tour" ? `${r.mode}-${r.seed}` : r.mode))).size;
// Longest run of holes in one round at `max` to par or better.
function bestRun(rows: EventRound[], max: number): number {
  let best = 0;
  for (const r of rows) {
    let run = 0;
    r.scores?.forEach((s, i) => { run = s - (r.pars?.[i] ?? -Infinity) <= max ? run + 1 : 0; best = Math.max(best, run); });
  }
  return best;
}

// ── Daily pool: three surfaced per day. Goals ask for skill or variety, never a
// pile of rounds; the rates behind them come from the mastery sim's bots
// (average player, Daily nine: 4.7 birdies, 2+ long makes, half the rounds penalty-free). ──
export const DAILY_POOL: Challenge[] = [
  { id: "daily1", emoji: "🔥", title: "Daily Devotee", desc: "Finish today's Daily Challenge", reward: 180, goal: 1, measure: (rows) => rows.filter(isTodaysDaily).length },
  { id: "putter1", emoji: "🥏", title: "Putt and Approach", desc: "Birdie a par 3 with a putter off the tee", reward: 260, goal: 1, measure: (rows) => sum(rows, (r) => r.putterBirdies ?? 0) },
  { id: "birdierow3", emoji: "🐦", title: "Heating Up", desc: "Birdie 3 holes in a row", reward: 260, goal: 3, measure: (rows) => bestRun(rows, -1) },
  { id: "clean1", emoji: "🧼", title: "Clean Card", desc: "Finish a round with no penalty strokes", reward: 220, goal: 1, measure: (rows) => rows.filter((r) => r.stats?.penalties === 0).length },
  { id: "long4", emoji: "⛓️", title: "From Downtown", desc: "Hole out 4 times from outside 33 ft", reward: 200, goal: 4, measure: (rows) => sum(rows, longMakes) },
  { id: "under1", emoji: "🔽", title: "Go Low", desc: "Finish a round under par", reward: 220, goal: 1, measure: (rows) => rows.filter(isUnderPar).length },
  { id: "nobogey6", emoji: "🟢", title: "Steady", desc: "Play 6 holes in a row without a bogey", reward: 220, goal: 6, measure: (rows) => bestRun(rows, 0) },
  { id: "courses2", emoji: "🧭", title: "Change of Scenery", desc: "Finish 2 different courses", reward: 170, goal: 2, measure: courses },
  { id: "protour1", emoji: "🗺️", title: "On Tour", desc: "Finish a Pro Tour course", reward: 230, goal: 1, measure: (rows) => rows.filter(isProTour).length },
  { id: "ranked1", emoji: "🏅", title: "On the Ladder", desc: "Finish a ranked round", reward: 190, goal: 1, measure: (rows) => rows.filter((r) => r.mode === "ranked").length },
];

// ── Weekly pool: three surfaced per week. ──
export const WEEKLY_POOL: Challenge[] = [
  { id: "wprotour3", emoji: "🗺️", title: "Road Trip", desc: "Finish 3 different Pro Tour courses", reward: 1100, goal: 3, measure: (rows) => courses(rows.filter(isProTour)) },
  { id: "wstop1", emoji: "🚩", title: "Tour Stop", desc: "Finish this week's Tour Stop", reward: 800, goal: 1, measure: (rows) => rows.filter((r) => r.mode === "tour" && weeklyStopForRound(r.seed, r.date)).length },
  { id: "wdaily3", emoji: "🔥", title: "Regular", desc: "Finish the Daily on 3 different days", reward: 800, goal: 3, measure: (rows) => courses(rows.filter(isTodaysDaily)) },
  { id: "wunder3", emoji: "🔽", title: "Under Pressure", desc: "Go under par on 3 different courses", reward: 1100, goal: 3, measure: (rows) => courses(rows.filter(isUnderPar)) },
  { id: "wlong15", emoji: "⛓️", title: "Chain Reaction", desc: "Hole out 15 times from outside 33 ft", reward: 900, goal: 15, measure: (rows) => sum(rows, longMakes) },
  { id: "wputter5", emoji: "🥏", title: "Short Game", desc: "Birdie 5 par 3s with a putter off the tee", reward: 1000, goal: 5, measure: (rows) => sum(rows, (r) => r.putterBirdies ?? 0) },
  { id: "wlow5", emoji: "💎", title: "Red Numbers", desc: "Finish a round 5 under or better", reward: 950, goal: 1, measure: (rows) => rows.filter((r) => { const d = toPar(r); return d != null && d <= -5; }).length },
  { id: "wranked3", emoji: "🏅", title: "Ladder Climber", desc: "Finish 3 ranked rounds", reward: 800, goal: 3, measure: (rows) => rows.filter((r) => r.mode === "ranked").length },
  { id: "wnobogey9", emoji: "🟢", title: "Bogey-Free", desc: "Play 9 holes in a row without a bogey", reward: 900, goal: 9, measure: (rows) => bestRun(rows, 0) },
  { id: "weagle2", emoji: "🦅", title: "Sky High", desc: "Score 2 eagles or better", reward: 950, goal: 2, measure: (rows) => countHoles(rows, (s, p) => s - p <= -2) },
];

// The bonus for finishing all three, listed last.
const withBonus = (list: Challenge[], reward: number): Challenge[] => [
  ...list,
  { id: "all", emoji: "🎁", title: "Clean Sweep", desc: "Bonus: finish all three", reward, goal: list.length, measure: (rows) => list.filter((c) => challengeDone(c, rows)).length },
];

// Deterministic small PRNG (same family as the engine's mulberry32).
function rng32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Seeded pick of `n` distinct challenges from a pool (stable for a given seed).
function pick(pool: Challenge[], seed: number, n: number): Challenge[] {
  const rand = rng32(seed >>> 0);
  return pool
    .map((c) => ({ c, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, n)
    .map((o) => o.c);
}

// The three challenges for a given day / week (stable within that window), then their bonus.
export function dailyChallenges(day: number): Challenge[] {
  const seed = (day ^ 0x85ebca6b) >>> 0;
  return day < NEW_GOALS_DAY ? pick(OLD_DAILY_POOL, seed, 3) : withBonus(pick(DAILY_POOL, seed, 3), 150);
}
export function weeklyChallenges(week: number): Challenge[] {
  const seed = (week ^ 0x9e3779b9) >>> 0;
  return week < NEW_GOALS_WEEK ? pick(OLD_WEEKLY_POOL, seed, 3) : withBonus(pick(WEEKLY_POOL, seed, 3), 700);
}

// Rounds played within the current Central day / week window, from history.
// `date`s are UTC epoch ms; the window bounds come from the Central-time clock.
export function roundsThisDay(history: EventRound[], day: number): EventRound[] {
  const { start, end } = centralDayRange(day);
  return history.filter((r) => typeof r.date === "number" && r.date >= start && r.date < end);
}
export function roundsThisWeek(history: EventRound[], week: number): EventRound[] {
  const { start, end } = centralWeekRange(week);
  return history.filter((r) => typeof r.date === "number" && r.date >= start && r.date < end);
}

export function challengeDone(c: Challenge, rows: EventRound[]): boolean {
  return c.measure(rows) >= c.goal;
}

// Owned-set keys marking a window's challenge reward as claimed.
export function dailyClaimKey(day: number, id: string): string {
  return `daily:${day}:${id}`;
}
export function eventClaimKey(week: number, id: string): string {
  return `event:${week}:${id}`;
}

// Goals finished in the past week's days, or last week, whose reward was never
// claimed. The Goals panel only lists the current day and week, so without this
// a goal finished just before the rollover would lose its coins.
export function missedClaims(history: EventRound[], owned: string[], today: number): { key: string; reward: number }[] {
  const out: { key: string; reward: number }[] = [];
  const add = (c: Challenge, rows: EventRound[], key: string) => {
    if (challengeDone(c, rows) && !owned.includes(key)) out.push({ key, reward: c.reward });
  };
  for (let day = today - 7; day < today; day++) {
    const rows = roundsThisDay(history, day);
    if (rows.length) dailyChallenges(day).forEach((c) => add(c, rows, dailyClaimKey(day, c.id)));
  }
  const week = centralWeekFromDay(today) - 1;
  const rows = roundsThisWeek(history, week);
  weeklyChallenges(week).forEach((c) => add(c, rows, eventClaimKey(week, c.id)));
  return out;
}
