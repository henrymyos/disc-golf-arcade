import { describe, it, expect } from "vitest";
import { ACHIEVEMENTS, ADV_DISCS, CATCH_R, STRAIGHT_SPEED_MUL, releaseSpeedMul, stepFlight, type Flight, type Hole, type Release } from "../lib/discgolf/engine";
import { SHOTS, cleanDayShot, dayShotAfter, dayShotLine, shotOfDay, shotStars, cleanShotStars, shotBadges, dareResult, parseShotDare, shotDareLink } from "../lib/discgolf/shots";

const CORE = ADV_DISCS.filter((d) => d.key === "aviar" || d.key === "buzzz"); // what a new player has
function land(hole: Hole, disc: (typeof CORE)[number], angle: number, power: number, release: Release, side: number) {
  const speed = disc.power * (1.2 + power * 3.35) * STRAIGHT_SPEED_MUL * releaseSpeedMul(release);
  const f: Flight = { ...hole.tee, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, h: 0, vh: power * disc.arc, fadeTurn: 0 };
  let kicked = false;
  for (let i = 0; i < 1200; i++) {
    const r = stepFlight(f, disc, side, "straight", hole, release, { catchR: CATCH_R });
    kicked ||= r.treeHit;
    if (r.status !== "fly") return { ...shotStars(r.status, f, hole), kicked };
  }
  throw new Error("never landed");
}

describe("One Shot", () => {
  it("has 20 shots with their own ids", () => {
    expect(SHOTS).toHaveLength(20);
    expect(new Set(SHOTS.map((s) => s.id)).size).toBe(20);
  });
  // Clean throws only (no lucky kicks). A handful of settings must work, so it isn't a pixel hunt.
  it.each(SHOTS)("$name can be three-starred with a starter disc", ({ hole }) => {
    let three = 0;
    const pin = Math.atan2(hole.basket.y - hole.tee.y, hole.basket.x - hole.tee.x);
    for (const disc of CORE) for (const release of ["flat", "hyzer", "anny"] as const) for (const side of [-1, 1])
      for (let da = -0.8; da <= 0.801; da += 0.025) for (let p = 0.3; p <= 1.001; p += 0.05) {
        const r = land(hole, disc, pin + da, p, release, side);
        if (r.kicked) continue;
        if (r.stars === 3) three++;
      }
    expect(three).toBeGreaterThanOrEqual(10);
  });
  it("gives stars by distance, and none for water", () => {
    const { hole } = SHOTS[0];
    const at = (d: number) => ({ x: hole.basket.x + d, y: hole.basket.y });
    expect([0, 14, 15, 26, 44, 45].map((d) => shotStars("stop", at(d), hole).stars)).toEqual([3, 3, 2, 2, 1, 0]);
    expect(shotStars("ob", at(5), hole).stars).toBe(0);
    expect(shotStars("hole", at(9), hole)).toEqual({ stars: 3, ft: 0 });
  });
  it("keeps only real shots and real stars from saved data", () => {
    expect(cleanShotStars({ open: 2, gap: 9, nope: 3, pond: "3" })).toEqual({ open: 2 });
    expect(cleanShotStars(null)).toEqual({});
  });
  it("earns its badges at 30 stars and at every star, as their goals say", () => {
    const upTo = (n: number) => Object.fromEntries(SHOTS.map((s, i) => [s.id, Math.max(0, Math.min(3, n - i * 3))]));
    expect(shotBadges({})).toEqual([]);
    expect(shotBadges(upTo(29))).toEqual([]);
    expect(shotBadges(upTo(30))).toEqual(["shots30"]);
    expect(shotBadges(upTo(60))).toEqual(["shots30", "shots60"]);
    expect(ACHIEVEMENTS.filter((a) => a.id.startsWith("shots")).map((a) => a.goal)).toEqual([30, SHOTS.length * 3]);
  });
});

describe("dare links", () => {
  const raw = (link: string) => new URL(link).searchParams.get("shot");
  it("survive the trip, dots and accents in the name included", () => {
    for (const dare of [{ index: 0, ft: 0, name: "A friend" }, { index: 19, ft: 35, name: "J.R. & Zoë" }]) {
      expect(parseShotDare(raw(shotDareLink("https://x.test/", dare)))).toEqual(dare);
    }
    expect(parseShotDare(raw(shotDareLink("https://x.test/", { index: 0, ft: 5, name: " " })))?.name).toBe("A friend");
  });
  it("made-up ones are ignored", () => {
    for (const bad of [null, "", "open", "nope.5.Sam", "open.x.Sam", "open.-5.Sam", "open.999.Sam", "open.1e1.Sam"]) expect(parseShotDare(bad)).toBeNull();
  });
  it("a miss never wins, the same distance ties", () => {
    const dare = { index: 0, ft: 12, name: "Sam" };
    expect([dareResult(dare, 0, 3), dareResult(dare, 1, 13), dareResult(dare, 2, 12), dareResult(dare, 3, 0)].map((r) => r.done)).toEqual([false, false, true, true]);
    expect(dareResult(dare, 2, 12).text).toBe("You matched Sam");
  });
});

describe("shot of the day", () => {
  it("brings every shot round once in 20 days", () => {
    expect(new Set(Array.from({ length: 20 }, (_, i) => shotOfDay(20817 + i))).size).toBe(20);
  });
  it("keeps the closest star throw of the day and counts every try", () => {
    let s = cleanDayShot(null, 5);
    for (const [stars, ft] of [[0, 3], [1, 40], [3, 8], [2, 30]]) s = dayShotAfter(s, stars, ft);
    expect(s).toEqual({ day: 5, tries: 4, ft: 8 });
    expect(dayShotLine(s)).toBe("Best 8 ft · 4 tries");
    const holed = dayShotAfter(s, 3, 0);
    expect(dayShotLine(holed)).toBe("In the basket · 5 tries");
    expect(dayShotAfter(holed, 1, 40)).toEqual(holed);
    expect(dayShotLine(dayShotAfter(cleanDayShot(s, 6), 0, 99))).toBe("No star yet · 1 try");
    for (const bad of ["x", { day: 5 }, { day: 5, tries: "9", ft: 1 }]) expect(cleanDayShot(bad, 5)).toEqual({ day: 5, tries: 0, ft: null });
  });
});
