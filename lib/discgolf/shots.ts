// One Shot: 20 set shots, one throw each, stars by how close it lands. Every shot
// fits one screen and is in reach of the two discs everyone starts with
// (tests/shots.test.ts throws them all).
import { H, distBetween, pxToFeet, withWindMph, type Hole, type StepStatus, type Vec } from "./engine";
import { cleanName } from "../leaderboard/server-core";

export type Shot = { id: string; name: string; hint: string; hole: Hole };

const TEE: Vec = { x: 160, y: 340 }; // like the other minis: room below for a full pull-back
type Extra = Partial<Pick<Hole, "trees" | "water" | "walls" | "elev" | "theme" | "weather">> & { wind?: { mph: number; x: number; y: number } };

function shot(id: string, name: string, hint: string, basket: Vec, { wind, ...x }: Extra = {}): Shot {
  const hole: Hole = { par: 1, worldH: H, tee: TEE, basket, fairway: [TEE, basket], fwWidth: 640, trees: [], water: [], hazard: [], elev: 0, ...x };
  return { id, name, hint, hole: wind ? withWindMph({ ...hole, wind: { x: wind.x, y: wind.y } }, wind.mph) : hole };
}
const tree = (x: number, y: number, r = 11) => ({ x, y, r });
// Water on all four sides of a dry square around the pin.
const moat = (p: Vec, half: number, w = 30) => [
  { x: p.x - half - w, y: p.y - half - w, w: 2 * (half + w), h: w },
  { x: p.x - half - w, y: p.y + half, w: 2 * (half + w), h: w },
  { x: p.x - half - w, y: p.y - half, w, h: 2 * half },
  { x: p.x + half, y: p.y - half, w, h: 2 * half },
];

// Ids are saved with the stars: never reuse or rename one.
export const SHOTS: Shot[] = [
  shot("open", "Open air", "Nothing in the way. Find the right power.", { x: 160, y: 230 }),
  shot("gap", "The gap", "Split the two trees.", { x: 160, y: 215 }, { trees: [tree(138, 280), tree(182, 280)] }),
  shot("pond", "Over the pond", "Carry the water and sit down.", { x: 160, y: 205 }, { water: [{ x: 95, y: 228, w: 130, h: 62 }] }),
  shot("lefty", "Around the left", "The tree is on the line. Bend it.", { x: 160, y: 205 }, { trees: [tree(162, 266, 8), tree(180, 262, 11)] }),
  shot("righty", "Around the right", "Same trouble, other side.", { x: 160, y: 205 }, { trees: [tree(158, 266, 8), tree(140, 262, 11)] }),
  shot("gate", "The gate", "Through the fence, not into it.", { x: 176, y: 212 }, { walls: [{ x: 90, y: 275, w: 66 }, { x: 184, y: 275, w: 66 }] }),
  shot("climb", "The climb", "Uphill plays longer than it looks.", { x: 160, y: 245 }, { elev: 3 }),
  shot("drop", "The drop", "Downhill, with water long.", { x: 160, y: 205 }, { elev: -3, water: [{ x: 90, y: 135, w: 140, h: 48 }] }),
  shot("headwind", "Into the wind", "15 mph in your face.", { x: 160, y: 230 }, { wind: { mph: 15, x: 0, y: 1 } }),
  shot("tailwind", "Downwind", "It keeps going. Water long.", { x: 160, y: 215 }, { wind: { mph: 15, x: 0, y: -1 }, water: [{ x: 90, y: 140, w: 140, h: 50 }] }),
  shot("cross", "Crosswind", "Aim off and let it drift back.", { x: 160, y: 215 }, { wind: { mph: 20, x: 1, y: 0 }, water: [{ x: 186, y: 170, w: 60, h: 120 }] }),
  shot("island", "Island green", "Land on the grass or swim.", { x: 160, y: 215 }, { water: moat({ x: 160, y: 215 }, 24) }),
  shot("tunnel", "The tunnel", "Long, straight and tight.", { x: 160, y: 200 }, { trees: [300, 272, 244].flatMap((y) => [tree(141, y, 9), tree(179, y, 9)]) }),
  shot("behind", "Hide and seek", "The pin sits right behind a tree.", { x: 160, y: 205 }, { trees: [tree(160, 243, 7)] }),
  shot("hook", "The hook", "Start it right, finish it left.", { x: 120, y: 210 }, { trees: [tree(137, 266, 7), tree(118, 270, 11), tree(99, 268, 9)] }),
  shot("slice", "The slice", "Start it left, finish it right.", { x: 200, y: 210 }, { trees: [tree(183, 266, 7), tree(202, 270, 11), tree(221, 268, 9)] }),
  shot("double", "Two gates", "Two fences, one line.", { x: 160, y: 205 }, { walls: [{ x: 70, y: 292, w: 72 }, { x: 172, y: 292, w: 78 }, { x: 70, y: 245, w: 80 }, { x: 180, y: 245, w: 70 }] }),
  shot("shore", "Along the shore", "Water all down the left.", { x: 130, y: 210 }, { water: [{ x: 20, y: 150, w: 88, h: 170 }], trees: [tree(146, 268, 7)] }),
  shot("storm", "Stormy island", "The island again, in the wind.", { x: 160, y: 215 }, { water: moat({ x: 160, y: 215 }, 24), wind: { mph: 18, x: -1, y: 0.4 }, weather: "rain" }),
  shot("needle", "The needle", "A slit, a pond and a headwind.", { x: 160, y: 215 }, { trees: [tree(141, 285, 9), tree(179, 285, 9)], water: moat({ x: 160, y: 215 }, 20, 26), wind: { mph: 10, x: 0.3, y: 1 } }),
];

// Rings on the ground around the pin (px): inside the first = 3 stars, and so on.
export const STAR_RINGS = [14, 26, 44] as const;
export function shotStars(status: StepStatus, at: Vec, hole: Hole): { stars: 0 | 1 | 2 | 3; ft: number } {
  if (status === "hole") return { stars: 3, ft: 0 };
  const d = distBetween(at, hole.basket);
  if (status !== "stop") return { stars: 0, ft: pxToFeet(d) }; // water or off the board
  return { stars: d <= STAR_RINGS[0] ? 3 : d <= STAR_RINGS[1] ? 2 : d <= STAR_RINGS[2] ? 1 : 0, ft: pxToFeet(d) };
}

// Best stars per shot id, as saved and synced. Drops anything that isn't a real shot or 1-3.
export function cleanShotStars(v: unknown): Record<string, number> {
  const m = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(SHOTS.flatMap(({ id }) => ([1, 2, 3].includes(m[id] as number) ? [[id, m[id] as number]] : [])));
}
export const COINS_PER_STAR = 10; // each star pays once

export const totalShotStars = (stars: Record<string, number>) => Object.values(stars).reduce((s, n) => s + n, 0);
// The badges these stars earn (goals live with the other badges, in ACHIEVEMENTS).
export function shotBadges(stars: Record<string, number>): string[] {
  const n = totalShotStars(stars);
  return [...(n >= 30 ? ["shots30"] : []), ...(n >= SHOTS.length * 3 ? ["shots60"] : [])];
}

// The shot of the day, the same one for everybody (7 and 20 share no factor, so all 20 come round).
export const shotOfDay = (day: number) => (day * 7) % SHOTS.length;
// How it's going today. ft: the closest throw that earned a star, null until there is one.
export type DayShot = { day: number; tries: number; ft: number | null };
export function cleanDayShot(v: unknown, day: number): DayShot {
  const o = (v && typeof v === "object" ? v : {}) as Partial<DayShot>;
  if (o.day !== day || !Number.isInteger(o.tries)) return { day, tries: 0, ft: null };
  return { day, tries: Math.max(0, o.tries!), ft: Number.isInteger(o.ft) ? Math.max(0, o.ft!) : null };
}
// Once it's in the basket the day is done: "3 tries" stays how many it took.
export const dayShotAfter = (s: DayShot, stars: number, ft: number): DayShot =>
  s.ft === 0 ? s : ({ ...s, tries: s.tries + 1, ft: !stars ? s.ft : Math.min(ft, s.ft ?? ft) });
export const dayShotLine = ({ tries, ft }: DayShot): string =>
  `${ft === null ? "No star yet" : ft === 0 ? "In the basket" : `Best ${ft} ft`} · ${tries} ${tries === 1 ? "try" : "tries"}`;

// A dare link: ?shot=<shot id>.<feet from the pin>.<name>. Only a throw that earned a star can be one.
export type ShotDare = { index: number; ft: number; name: string };
export function parseShotDare(raw: string | null): ShotDare | null {
  const [id, feet = "", ...name] = (raw ?? "").split(".");
  const index = SHOTS.findIndex((s) => s.id === id);
  if (index < 0 || !/^\d{1,3}$/.test(feet) || +feet > pxToFeet(STAR_RINGS[2])) return null;
  return { index, ft: +feet, name: cleanName(name.join("."), "A friend") };
}
export function shotDareLink(base: string, { index, ft, name }: ShotDare): string {
  return `${base}?${new URLSearchParams({ shot: `${SHOTS[index].id}.${ft}.${cleanName(name, "A friend")}` })}`;
}
export const landed = (ft: number) => (ft === 0 ? "in the basket" : `${ft} ft from the pin`);
// How a throw did against a friend's dare. A miss never wins one.
export function dareResult(dare: ShotDare, stars: number, ft: number): { done: boolean; text: string } {
  if (!stars || ft > dare.ft) return { done: false, text: `${dare.name} still leads: ${landed(dare.ft)}` };
  return { done: true, text: ft < dare.ft ? `You beat ${dare.name} (${landed(dare.ft)})` : `You matched ${dare.name}` };
}
