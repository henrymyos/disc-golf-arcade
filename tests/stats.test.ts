import { describe, it, expect } from "vitest";
import { countLongMakes, parAverages, roundStats, totalStats, pctLabel, toPars, toParSummary, toParLabel } from "../lib/discgolf/stats";
import type { Vec } from "../lib/discgolf/engine";

// FEET_PER_PX is 1.8: a point `ft` feet straight below the basket.
const basket: Vec = { x: 100, y: 0 };
const at = (ft: number): Vec => ({ x: 100, y: ft / 1.8 });
const shot = (fromFt: number, toFt: number): Vec[] => [at(fromFt), at((fromFt + toFt) / 2), at(toFt)];

describe("roundStats (synthetic roundPaths)", () => {
  it("counts C1X / C2 putts, parked throws and penalty strokes", () => {
    const holes = [{ basket }, { basket }];
    const paths = [
      // Hole 1: drive parked at 5 ft, tap-in (a tap-in isn't a C1X putt).
      [shot(300, 5), shot(5, 0)],
      // Hole 2: drive to 50 ft, missed C2 to 20 ft, made C1X; one OB stroke on top.
      [shot(300, 50), shot(50, 20), shot(20, 0)],
    ];
    const s = roundStats(paths, holes, [2, 4]);
    expect(s.c1x).toEqual([1, 1]);
    expect(s.c2).toEqual([0, 1]);
    expect(s.parked).toBe(1);
    expect(s.penalties).toBe(1);
  });

  it("doesn't count an OB throw as parked when the drop lie is a tap-in", () => {
    // Drive crosses OB 50 ft out; the drop lie is 5 ft from the pin.
    const s = roundStats([[shot(300, 50), shot(5, 0)]], [{ basket }], [3]);
    expect(s.parked).toBe(0);
    expect(s.penalties).toBe(1);
  });

  it("skips holes with no recorded paths (resumed rounds)", () => {
    const s = roundStats([[], [shot(40, 0)]], [{ basket }, { basket }], [3, 1]);
    expect(s).toEqual({ c1x: [0, 0], c2: [1, 1], parked: 0, penalties: 0 });
  });
});

describe("countLongMakes", () => {
  it("counts holes finished from outside 33 ft, aces included, and skips unrecorded ones", () => {
    const paths = [[shot(300, 0)], [shot(300, 80), shot(80, 0)], [shot(300, 40), shot(40, 0)], [shot(300, 40), shot(40, 20), shot(20, 0)], []];
    expect(countLongMakes(paths, paths.map(() => ({ basket })))).toBe(3);
  });
});

describe("totalStats (history rows)", () => {
  it("sums rows with stats and ignores old or malformed rows", () => {
    const good = { stats: { c1x: [3, 4], c2: [1, 5], parked: 2, penalties: 1 } };
    const rows = [good, good, {}, { stats: null }, { stats: { c1x: "x" } }, { stats: { c1x: [1, 1], c2: [0, 0], parked: NaN, penalties: 0 } }];
    const t = totalStats(rows);
    expect(t.rounds).toBe(2);
    expect(t.stats).toEqual({ c1x: [6, 8], c2: [2, 10], parked: 4, penalties: 2 });
  });

  it("old saves with no stats at all load as zero rounds", () => {
    expect(totalStats([{ mode: "course", total: 60 } as { stats?: unknown }]).rounds).toBe(0);
  });

  it("labels percentages, or a dash with no attempts", () => {
    expect(pctLabel([7, 9])).toBe("7/9 · 78%");
    expect(pctLabel([0, 0])).toBe("–");
  });
});

describe("toPars", () => {
  it("keeps the order played and skips rounds without pars", () => {
    expect(toPars([{ scores: [3, 4], pars: [3, 3] }, {}, { scores: [2, 2], pars: [3, 3] }, { scores: [3], pars: [3, 3] }])).toEqual([1, -2]);
  });
});

describe("toParSummary", () => {
  it("scores rounds against their own pars and skips rows without pars", () => {
    const s = toParSummary([
      { scores: [3, 2, 4], pars: [3, 3, 3] }, // +0
      { scores: [2, 2], pars: [3, 3] }, // -2
      { scores: [5] }, // no pars: skipped
      { scores: [3, 3], pars: [3] }, // mismatched: skipped
    ]);
    expect(s).toEqual({ rounds: 2, best: -2, avg: -1 });
    expect(toParSummary([])).toEqual({ rounds: 0, best: null, avg: null });
    expect([toParLabel(0), toParLabel(2), toParLabel(-3)]).toEqual(["E", "+2", "-3"]);
  });

  it("averages each par on its own, in order, skipping holes without a par", () => {
    expect(parAverages([
      { scores: [4, 3, 2, 5], pars: [4, 3, 3] },
      { scores: [3, 3], pars: [4, 3] },
      { scores: [5] },
    ])).toEqual([{ par: 3, holes: 3, avg: -1 / 3 }, { par: 4, holes: 2, avg: -0.5 }]);
    expect(parAverages([])).toEqual([]);
  });
});
