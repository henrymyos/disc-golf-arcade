// Tour Passport (spec: arcade-retention-passport.md): one stamp per 2026 Pro Tour
// stop finished, with its stars and best, a gold stamp for finishing the Weekly
// Tour Stop in its own week, and permanent cosmetics at 3 / 7 / 14 / every stamp
// and at 5 gold. Stamps are read from the tour bests, so a stop added to
// SEASON_2026 brings its own space and nothing ever expires.
import { SEASON_2026 } from "./protour/season2026";
import { builtCourses, stopSummary } from "./protour/stopSummary";
import { COSMETIC_PREFIX, cosmeticOwnKey } from "./cosmetics";
import { trailOwnKey } from "./trails";

export type PassportCell = {
  stop: number;
  name: string;     // the stop's course, or courses joined with " + "
  city: string;
  courseId: string; // course a tap opens: the best one played, else the first
  best: number | null;
  stars: number;    // 0–3, of the best course at the stop
  stamped: boolean; // any course at the stop finished
  gold: boolean;
};
export type PassportTotals = { stops: number; stamps: number; stars: number; maxStars: number; gold: number };

export function passportCells(bests: Record<number, number>, goldSeeds: number[]): PassportCell[] {
  return SEASON_2026.map((s) => {
    const { best } = stopSummary(s, bests);
    return {
      stop: s.stop, name: s.courses.map((c) => c.name).join(" + "), city: s.city,
      courseId: best?.course.course.id ?? s.courses[0].id,
      best: best?.best ?? null, stars: best?.stars ?? 0, stamped: !!best,
      gold: builtCourses(s).some((c) => bests[c.seed] != null && goldSeeds.includes(c.seed)),
    };
  });
}

export function passportTotals(cells: PassportCell[]): PassportTotals {
  return {
    stops: cells.length,
    stamps: cells.filter((c) => c.stamped).length,
    stars: cells.reduce((n, c) => n + c.stars, 0),
    maxStars: cells.length * 3,
    gold: cells.filter((c) => c.gold).length,
  };
}

export type PassportReward = { tier: string; label: string; key: string; stamps?: number; gold?: number };
export const PASSPORT_REWARDS: PassportReward[] = [
  { tier: "frame", label: "Passport avatar frame", key: "passport:frame", stamps: 3 },
  { tier: "bagtag", label: "Tour Bag Tag", key: "passport:bagtag", stamps: 7 },
  { tier: "season26", label: "Season '26 disc", key: cosmeticOwnKey(COSMETIC_PREFIX.discSkin, "season26"), stamps: 14 },
  { tier: "grandtour", label: "Grand Tour trail", key: trailOwnKey("grandtour"), stamps: SEASON_2026.length },
  { tier: "goldname", label: "Gold name on your board rows", key: "passport:goldname", gold: 5 },
];

// Rewards these totals have earned and `owned` doesn't have yet.
export function newPassportRewards(t: PassportTotals, owned: string[]): PassportReward[] {
  return PASSPORT_REWARDS.filter((r) => (r.gold != null ? t.gold >= r.gold : t.stamps >= r.stamps!) && !owned.includes(r.key));
}

// The next stamp-count reward, for the menu's Next goal card.
export function nextPassportReward(t: PassportTotals): { label: string; need: number } | null {
  const r = PASSPORT_REWARDS.find((x) => x.stamps != null && t.stamps < x.stamps);
  return r ? { label: r.label, need: r.stamps! } : null;
}

// The one results-screen line after a round on `seed`: what it changed at its stop.
export function stampLine(seed: number, before: PassportCell[], after: PassportCell[]): string | null {
  const i = SEASON_2026.findIndex((s) => builtCourses(s).some((c) => c.seed === seed));
  if (i < 0) return null;
  const was = before[i], now = after[i];
  const { stamps, stops } = passportTotals(after);
  if (now.gold && !was.gold) return `🥇 Gold stamp: ${now.name} (${stamps}/${stops})`;
  if (now.stamped && !was.stamped) return `📘 New stamp: ${now.name} (${stamps}/${stops})`;
  return now.stars > was.stars ? `★ ${was.stars} → ${now.stars} stars: ${now.name}` : null;
}
