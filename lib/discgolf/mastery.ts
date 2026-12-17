// Disc Mastery: each disc earns points from how well it's thrown in counting
// rounds, and climbs Bronze → Silver → Gold → Diamond. Rewards are coins and
// looks only (rim colour, a gold finish, a title); flight never changes.
// Pure, so finishGame, the panels and the tests share one source of truth.
import { distBetween, pxToFeet, type Vec } from "./engine";
import { C1_FT, isParked } from "./stats";

export type DiscMastery = Record<string, number>; // disc key → lifetime points

export type MasteryTier = { key: "bronze" | "silver" | "gold" | "diamond"; name: string; points: number; coins: number; color: string; reward: string };
export const MASTERY_TIERS: MasteryTier[] = [
  { key: "bronze", name: "Bronze", points: 100, coins: 150, color: "#cd8a4b", reward: "+150 coins · bronze rim" },
  { key: "silver", name: "Silver", points: 300, coins: 300, color: "#c3ccd6", reward: "+300 coins · silver rim" },
  { key: "gold", name: "Gold", points: 750, coins: 500, color: "#f5d24a", reward: "+500 coins · gold finish in flight" },
  { key: "diamond", name: "Diamond", points: 1500, coins: 0, color: "#7cf0ff", reward: "Diamond rim · Master title" },
];
export const GOLD_TIER = 2;
export const DIAMOND_TIER = 3;

// Tuned 2026-12-16 from Nova's guesses (+5 make, +4 parked, +25 ace): in real play a
// make from outside C1 ends most holes (verify bot: 16 of 18; Henry's Dailies: 9 aces
// in 54 holes), so those rates put a disc at Gold in ~10 rounds instead of ~25.
// Tuned 2026-12-17 (tests/mastery-balance.sim.test.ts, 40 rounds x 3 skills): a tee throw
// counts 3 toward the cap. At 1 a driver (mostly tee shots, ~5-9 a round) sat at 7-12 points
// and needed 125-210 rounds for Diamond; now ~14-17 (Diamond ~90-120). Putter/mid already hit the cap.
export const MASTERY_POINTS = { throw: 1, teeThrow: 3, throwCap: 15, longMake: 2, parked: 2, ace: 10 } as const;

// Highest tier index reached (−1 = none yet).
export function masteryTier(points: number): number {
  let t = -1;
  MASTERY_TIERS.forEach((tier, i) => { if (points >= tier.points) t = i; });
  return t;
}

// Points per disc for one finished round. `paths[h]` holds one flight path per
// throw on hole h and `discs[h]` the disc key of each throw (same order). Each
// hole ends by holing out, so its last path is the make (as in roundStats).
//   +1 per throw, +3 off the tee (max 15 per disc per round) · +2 make from outside C1 (> 33 ft)
//   +2 parked: from outside C1 to rest at a tap-in (≤ 10 ft; not an OB drop) · +10 ace (instead of the +2)
export function roundMastery(paths: Vec[][][], discs: string[][], holes: { basket: Vec }[], scores: number[]): DiscMastery {
  const throws: DiscMastery = {}, bonus: DiscMastery = {};
  holes.forEach((hole, i) => {
    const shots = paths[i] ?? [], keys = discs[i] ?? [];
    // A resumed round has no paths for the holes before the resume: skip them.
    if (!shots.length || shots.length !== keys.length || typeof scores[i] !== "number") return;
    const ft = (p: Vec) => pxToFeet(distBetween(p, hole.basket));
    shots.forEach((path, k) => {
      const key = keys[k];
      if (!key || !path.length) return;
      throws[key] = (throws[key] ?? 0) + (k === 0 ? MASTERY_POINTS.teeThrow : MASTERY_POINTS.throw);
      const made = k === shots.length - 1;
      const from = ft(path[0]);
      let b = 0;
      if (made && k === 0 && scores[i] === 1) b = MASTERY_POINTS.ace;
      else if (made && from > C1_FT) b = MASTERY_POINTS.longMake;
      else if (!made && isParked(path, shots[k + 1], hole.basket)) b = MASTERY_POINTS.parked;
      if (b) bonus[key] = (bonus[key] ?? 0) + b;
    });
  });
  const out: DiscMastery = {};
  for (const key of new Set([...Object.keys(throws), ...Object.keys(bonus)])) {
    out[key] = Math.min(throws[key] ?? 0, MASTERY_POINTS.throwCap) + (bonus[key] ?? 0);
  }
  return out;
}

export type MasteryGain = { key: string; gained: number; points: number; tierUp: number | null };

// Add a round's points. Coins pay for each tier newly crossed, judged against
// the stored (already merged) total, so a tier pays once per save.
export function applyMastery(prev: DiscMastery, gained: DiscMastery): { next: DiscMastery; gains: MasteryGain[]; coins: number } {
  const next = { ...prev };
  const gains: MasteryGain[] = [];
  let coins = 0;
  for (const [key, g] of Object.entries(gained)) {
    if (!(g > 0)) continue;
    const before = next[key] ?? 0, after = before + g;
    next[key] = after;
    const t0 = masteryTier(before), t1 = masteryTier(after);
    for (let t = t0 + 1; t <= t1; t++) coins += MASTERY_TIERS[t].coins;
    gains.push({ key, gained: g, points: after, tierUp: t1 > t0 ? t1 : null });
  }
  return { next, gains, coins };
}

// Keep only sane entries (the save comes from localStorage or the cloud row).
export function cleanMastery(m: unknown): DiscMastery {
  const out: DiscMastery = {};
  if (!m || typeof m !== "object" || Array.isArray(m)) return out;
  for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = Math.floor(v);
  }
  return out;
}

// Points only ever grow, so the larger total per disc is the right merge.
export function mergeMastery(a: unknown, b: unknown): DiscMastery {
  const x = cleanMastery(a), y = cleanMastery(b), out: DiscMastery = { ...x };
  for (const [k, v] of Object.entries(y)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

export function countAtTier(m: DiscMastery, tier: number): number {
  return Object.values(m).filter((p) => masteryTier(p) >= tier).length;
}

// Mastery achievements: first Gold disc, 5 Gold discs, 5 Diamond discs.
export function masteryAchievements(m: DiscMastery): string[] {
  const gold = countAtTier(m, GOLD_TIER), diamond = countAtTier(m, DIAMOND_TIER);
  return [...(gold >= 1 ? ["gold1"] : []), ...(gold >= 5 ? ["gold5"] : []), ...(diamond >= 5 ? ["diamond5"] : [])];
}

// Where a disc stands: current tier (−1 = none), the next tier and the fraction of the way there.
export function masteryProgress(points: number): { tier: number; next: MasteryTier | null; frac: number } {
  const tier = masteryTier(points);
  const next = MASTERY_TIERS[tier + 1] ?? null;
  const from = tier >= 0 ? MASTERY_TIERS[tier].points : 0;
  return { tier, next, frac: next ? Math.min(1, Math.max(0, (points - from) / (next.points - from))) : 1 };
}

// Which finished rounds earn mastery: solo counting rounds only. Hole Practice,
// pass-and-play, online, mini-games and replays add nothing.
export function countsForMastery(r: { practice?: boolean; party?: unknown; online?: boolean; mini?: unknown; replay?: unknown }): boolean {
  return !r.practice && !r.party && !r.online && !r.mini && !r.replay;
}
