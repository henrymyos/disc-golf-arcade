// ── First Tee (spec: arcade-retention-first-minute.md): a first-visit, 3-hole,
// calm-wind round from the academy generator, then the normal home forever. ──
import { buildRound, type Hole } from "./engine";

export const FIRST_TEE_SEED = 1; // recorded with the round; the holes come from FIRST_TEE_PICKS
const SCALE = 0.6; // short academy holes
// Fixed [academy seed, hole index] picks, all dry par 3s (tests/first-tee.test.ts):
// 1 straight and parkable, 2 bends left (hyzer pays), 3 short and aceable.
export const FIRST_TEE_PICKS: [number, number][] = [[4, 2], [13, 0], [7, 0]];

export function firstTeeHoles(): Hole[] {
  return FIRST_TEE_PICKS.map(([seed, i]) => ({ ...buildRound(seed, "academy", SCALE)[i], wind: { x: 0, y: 0 }, windMag: 0 }));
}

// Only a truly new player sees it, and a ?ch= challenge link always wins.
export function showFirstTee(p: { roundsPlayed: number; historyLen: number; done: boolean; challenge: boolean; resume: boolean }): boolean {
  return p.roundsPlayed === 0 && p.historyLen === 0 && !p.done && !p.challenge && !p.resume;
}

export function firstTeeHeadline(toPar: number, par: number): string {
  const tp = toPar === 0 ? "E" : toPar > 0 ? `+${toPar}` : `${toPar}`;
  return toPar < 0 ? `You're a natural: ${tp} on your first 3 holes` : `Nice start, par ${par} next time`;
}
