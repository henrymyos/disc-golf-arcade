// Disc Mastery balance sim (off by default: MASTERY_SIM=1 npx vitest run tests/mastery-balance.sim.test.ts).
// Bots play solo rounds with the real flight step (wind, trees, OB, catch radius),
// the game's auto-equip disc pick, a planner like verify's, and a skill-sized
// aim/power error on every release. Prints points per round per disc, rounds to
// each tier and mastery coins vs normal round coins.
import { describe, it } from "vitest";
import {
  ADV_DISCS, PROTOUR_COURSES, STRAIGHT_SPEED_MUL, autoDiscIndex, buildRound, catchRFor, distBetween, elevAt, isTeeLie,
  mulberry32, resolvePenalty, stepFlight, treesAtLie, windAlong, CATCH_R, type Flight, type Hole, type Mode, type Vec,
} from "../lib/discgolf/engine";
import { MASTERY_TIERS, roundMastery } from "../lib/discgolf/mastery";
import { coinsForRound, modeCoinMult } from "../lib/discgolf/wallet";

type Skill = { name: string; aim: number; power: number };
const SKILLS: Skill[] = [
  { name: "beginner", aim: 0.1, power: 0.22 },
  { name: "average", aim: 0.035, power: 0.08 },
  { name: "strong", aim: 0.015, power: 0.035 },
  { name: "perfect", aim: 0, power: 0 }, // the verify bot: a ceiling, not a player
];
const BAGS: Record<string, string[]> = { starter: ["aviar", "buzzz"], "4-disc": ["aviar", "buzzz", "teebird", "destroyer"] };

function gauss(rng: () => number) { return Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng()); }

function fly(hole: Hole, lie: Vec, di: number, angle: number, power: number) {
  const disc = ADV_DISCS[di];
  const speed = disc.power * (1.2 + power * 3.35) * STRAIGHT_SPEED_MUL;
  const f: Flight = { x: lie.x, y: lie.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, h: 0, vh: power * disc.arc, fadeTurn: 0 };
  const ghostTrees = treesAtLie(hole, lie.x, lie.y), catchR = catchRFor(hole, lie, CATCH_R);
  const trail: Vec[] = [{ ...lie }];
  let st: string = "fly";
  for (let i = 0; i < 1500 && st === "fly"; i++) { st = stepFlight(f, disc, -1, "straight", hole, "flat", { catchR, ghostTrees }).status; trail.push({ x: f.x, y: f.y }); }
  if (st === "hole") { trail.push({ ...hole.basket }); return { st, trail, lie: hole.basket, strokes: 1 }; }
  const pen = resolvePenalty(st as "stop", hole, { x: f.x, y: f.y }, trail, lie, isTeeLie(hole, lie));
  return { st, trail, lie: pen.lie ?? { x: f.x, y: f.y }, strokes: 1 + pen.strokes };
}

function toGo(hole: Hole, p: Vec) {
  let best = Infinity, rem = 0, acc = 0;
  const pts = hole.fairway, segs = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y));
  const total = segs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < segs.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (d < best) { best = d; rem = total - acc - t * segs[i]; }
    acc += segs[i];
  }
  return Math.min(rem + best * 0.5, distBetween(p, hole.basket) * 1.3);
}

// Same planner as the verify bot (dev-only __dga plan), on a coarser grid.
function plan(hole: Hole, lie: Vec, di: number) {
  const base = Math.atan2(hole.basket.y - lie.y, hole.basket.x - lie.x);
  const near = distBetween(lie, hole.basket) < 120;
  const aims = near ? [base] : [base, ...hole.fairway.filter((_, i) => i % 2 === 1).map((q) => Math.atan2(q.y - lie.y, q.x - lie.x))];
  let best = Infinity, out = { angle: base, power: 0.5 };
  for (const a0 of aims) for (const da of near ? [-0.04, -0.02, 0, 0.02, 0.04] : [-0.2, -0.08, 0, 0.08, 0.2]) for (const pw of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
    const r = fly(hole, lie, di, a0 + da, pw);
    const s = r.st === "hole" ? -1e9 : (r.strokes - 1) * 100 + toGo(hole, r.lie);
    if (s < best) { best = s; out = { angle: a0 + da, power: pw }; }
  }
  return out;
}

function playRound(holes: Hole[], bag: string[], sk: Skill, rng: () => number) {
  const paths: Vec[][][] = [], discs: string[][] = [], scores: number[] = [];
  for (const hole of holes) {
    let lie = { ...hole.tee }, strokes = 0;
    const hp: Vec[][] = [], hd: string[] = [];
    while (strokes < hole.par + 8) {
      const di = autoDiscIndex(distBetween(lie, hole.basket), bag, elevAt(hole, lie.y), windAlong(hole, lie));
      const p = plan(hole, lie, di);
      const r = fly(hole, lie, di, p.angle + gauss(rng) * sk.aim, Math.max(0.05, Math.min(1, p.power * (1 + gauss(rng) * sk.power))));
      hp.push(r.trail); hd.push(ADV_DISCS[di].key); strokes += r.strokes; lie = r.lie;
      if (r.st === "hole") break;
    }
    paths.push(hp); discs.push(hd); scores.push(strokes);
  }
  return { gained: roundMastery(paths, discs, holes, scores), scores };
}

const ROUNDS = Number(process.env.MASTERY_SIM_ROUNDS ?? 4);
// Solo counting courses: Glendoveer (course), Winthrop, a Daily, two Pro Tour venues.
const COURSES: { name: string; mode: Mode; seed: () => number }[] = [
  { name: "Glendoveer", mode: "course", seed: () => 1 },
  { name: "Winthrop", mode: "winthrop", seed: () => 7 },
  { name: "Daily", mode: "daily", seed: () => 20261216 },
  { name: "ProTour A", mode: "tour", seed: () => PROTOUR_COURSES[2].seed },
  { name: "ProTour B", mode: "tour", seed: () => PROTOUR_COURSES[9].seed },
];

describe.skipIf(!process.env.MASTERY_SIM)("mastery balance sim", () => {
  for (const [bagName, bag] of Object.entries(BAGS)) for (const sk of SKILLS) {
    it(`${sk.name} · ${bagName} bag`, () => {
      const rng = mulberry32(42);
      const tot: Record<string, number> = {};
      let n = 0, toPar = 0, coins = 0;
      const perCourse: string[] = [];
      for (const c of COURSES) {
        const holes = buildRound(c.seed(), c.mode), par = holes.reduce((a, h) => a + h.par, 0);
        let cTo = 0;
        for (let r = 0; r < ROUNDS; r++) {
          const { gained, scores } = playRound(holes, bag, sk, rng);
          const tp = scores.reduce((a, b) => a + b, 0) - par;
          cTo += tp; toPar += tp; n++;
          coins += coinsForRound(tp, holes.length, modeCoinMult(c.mode));
          for (const [k, v] of Object.entries(gained)) tot[k] = (tot[k] ?? 0) + v;
        }
        perCourse.push(`${c.name} ${(cTo / ROUNDS).toFixed(1)}`);
      }
      const rows = Object.entries(tot).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
        const per = v / n;
        return `  ${k.padEnd(10)} ${per.toFixed(1).padStart(5)} pts/round · rounds to ${MASTERY_TIERS.map((t) => `${t.name} ${Math.ceil(t.points / per)}`).join(" / ")}`;
      });
      let longest = rows.join("\n");
      const mastPerRound = Object.values(tot).reduce((a, v) => a + v, 0) / n;
      // Mastery coins banked by round N (every tier crossed so far) vs round coins over the same N.
      const banked = (N: number) => Object.values(tot).reduce((a, v) => a + MASTERY_TIERS.filter((t) => (v / n) * N >= t.points).reduce((b, t) => b + t.coins, 0), 0);
      longest += `\n  mastery coins by round 10/25/50/100: ${[10, 25, 50, 100].map((N) => `${banked(N)} (round coins ${Math.round((coins / n) * N)})`).join(" · ")}`;
      process.stderr.write(`\n=== ${sk.name} · ${bagName} bag · ${n} rounds · avg ${(toPar / n).toFixed(1)} to par (${perCourse.join(", ")})\n${longest}\n  round coins ${(coins / n).toFixed(0)}/round · all-disc mastery pts ${mastPerRound.toFixed(0)}/round\n`);
    }, 1_800_000);
  }
});
