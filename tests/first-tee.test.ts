import { describe, it, expect } from "vitest";
import { firstTeeHoles, showFirstTee, firstTeeHeadline } from "../lib/discgolf/firstTee";
import { pxToFeet, distBetween } from "../lib/discgolf/engine";

describe("First Tee", () => {
  it("is exactly 3 calm, dry par 3s, the same every time, hole 2 bends", () => {
    const a = firstTeeHoles(), b = firstTeeHoles();
    expect(a).toHaveLength(3);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const h of a) {
      expect(h.par).toBe(3);
      expect(h.windMag).toBe(0);
      expect(h.water.length + (h.hazard?.length ?? 0) + (h.obZones?.length ?? 0)).toBe(0);
      expect(pxToFeet(distBetween(h.tee, h.basket))).toBeLessThan(260);
    }
    expect(new Set(a.map((h) => `${h.basket.x},${h.basket.y},${h.trees.length}`)).size).toBe(3);
    const dev = Math.max(...a[1].fairway.map((p) => Math.abs(p.x - a[1].tee.x)));
    expect(dev).toBeGreaterThan(Math.max(...a[0].fairway.map((p) => Math.abs(p.x - a[0].tee.x))));
  });
  it("shows only for a brand-new player without a challenge link", () => {
    const fresh = { roundsPlayed: 0, historyLen: 0, done: false, challenge: false, resume: false };
    expect(showFirstTee(fresh)).toBe(true);
    expect(showFirstTee({ ...fresh, challenge: true })).toBe(false);
    expect(showFirstTee({ ...fresh, done: true })).toBe(false);
    expect(showFirstTee({ ...fresh, roundsPlayed: 3 })).toBe(false); // lifetime rounds, empty history
    expect(showFirstTee({ ...fresh, historyLen: 1 })).toBe(false);
  });
  it("headline uses the real score", () => {
    expect(firstTeeHeadline(-2, 9)).toBe("You're a natural: -2 on your first 3 holes");
    expect(firstTeeHeadline(0, 9)).toBe("Even par on your first 3 holes. Solid.");
    expect(firstTeeHeadline(2, 9)).toBe("Nice start, par 9 next time");
  });
});
