// ── Tour Passport (spec: arcade-retention-passport.md): a stamp per built 2026
// Pro Tour course finished (any mode that plays it), its stars and best, a gold
// stamp for finishing the Weekly Tour Stop in its own week, and permanent
// cosmetics at 3 / 7 / 14 / every stamp and at 5 gold. Local and cosmetic:
// derived from the tour bests already stored (TOURBEST_KEY) + `weeklyDone`. ──
import { courseStars, proTourCourseById, proTourCourseBySeed } from "./engine";
import { SEASON_2026 } from "./protour/season2026";
import { weeklyStop } from "./weekly";
import { COSMETIC_PREFIX, cosmeticOwnKey } from "./cosmetics";
import { trailOwnKey } from "./trails";

export type PassportCell = {
  id: string; name: string; city: string; stop: number;
  built: boolean; seed: number | null; par: number | null;
  best: number | null; stars: number; stamped: boolean; gold: boolean;
};
export type PassportTotals = { built: number; stamps: number; stars: number; maxStars: number; gold: number };

export function passportCells(bests: Record<number, number>, weeklyDone: number[]): PassportCell[] {
  const goldSeeds = new Set(weeklyDone.map((w) => weeklyStop(w).seed));
  return SEASON_2026.flatMap((s) => s.courses.map((c) => {
    const pc = c.built ? proTourCourseById(c.id) : undefined;
    const best = pc ? bests[pc.seed] ?? null : null;
    return {
      id: c.id, name: c.name, city: s.city, stop: s.stop,
      built: !!pc, seed: pc?.seed ?? null, par: pc?.par ?? null,
      best, stars: pc && best != null ? courseStars(best, pc.par) : 0,
      stamped: best != null, gold: !!pc && best != null && goldSeeds.has(pc.seed),
    };
  }));
}

export function passportTotals(cells: PassportCell[]): PassportTotals {
  const built = cells.filter((c) => c.built);
  return {
    built: built.length,
    stamps: built.filter((c) => c.stamped).length,
    stars: built.reduce((n, c) => n + c.stars, 0),
    maxStars: built.length * 3,
    gold: built.filter((c) => c.gold).length,
  };
}

export type PassportReward = { tier: string; label: string; key: string; stamps?: number; gold?: number };
export const PASSPORT_REWARDS: PassportReward[] = [
  { tier: "frame", label: "Passport avatar frame", key: "passport:frame", stamps: 3 },
  { tier: "bagtag", label: "Tour Bag Tag", key: "passport:bagtag", stamps: 7 },
  { tier: "season26", label: "Season '26 disc", key: cosmeticOwnKey(COSMETIC_PREFIX.discSkin, "season26"), stamps: 14 },
  { tier: "grandtour", label: "Grand Tour trail", key: trailOwnKey("grandtour"), stamps: Infinity }, // every built course
  { tier: "goldname", label: "Gold name on your board rows", key: "passport:goldname", gold: 5 },
];
const needOf = (r: PassportReward, t: PassportTotals) => (r.stamps === Infinity ? t.built : r.stamps);

// Rewards earned by these totals (owned keys; the caller adds the missing ones).
export function passportEarned(t: PassportTotals): PassportReward[] {
  return PASSPORT_REWARDS.filter((r) => (r.gold != null ? t.gold >= r.gold : t.built > 0 && t.stamps >= needOf(r, t)!));
}

// The next stamp-count reward, for the menu's Next goal card.
export function nextPassportReward(t: PassportTotals): { label: string; need: number } | null {
  for (const r of PASSPORT_REWARDS) {
    const need = r.stamps == null ? null : needOf(r, t)!;
    if (need != null && t.stamps < need) return { label: r.label, need };
  }
  return null;
}

// The one results-screen line after a tour round on `seed`.
export function stampLine(seed: number, priorBest: number | null, newBest: number, goldNew: boolean, t: PassportTotals): string | null {
  const pc = proTourCourseBySeed(seed);
  if (!pc) return null;
  const count = `(${t.stamps}/${t.built})`;
  if (goldNew) return `🥇 Gold stamp: ${pc.course.name} ${count}`;
  if (priorBest == null) return `📘 New stamp: ${pc.course.name} ${count}`;
  const was = courseStars(priorBest, pc.par), now = courseStars(Math.min(priorBest, newBest), pc.par);
  return now > was ? `★ ${was} → ${now} stars: ${pc.course.name}` : null;
}
