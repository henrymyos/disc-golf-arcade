import { describe, expect, it } from "vitest";
import { yearCells, yearRecap } from "../lib/discgolf/yearRecap";

const passport = { stops: 21, stamps: 3, stars: 5, maxStars: 63, gold: 0 };
const dec31 = Date.UTC(2026, 11, 31, 18), jan1 = Date.UTC(2027, 0, 1, 18);
const day = Date.UTC(2026, 11, 31) / 86_400_000;
const save = {
  life: { rounds: 140, aces: 4 },
  hist: [{ date: dec31, scores: [1, 3] }, { date: jan1, scores: [1, 1] }],
  passport, days: new Set([day - 2, day - 1, day, day + 1]), frozen: [],
};

describe("Your 2026", () => {
  it("shows from Dec 26 through Jan 31, Central", () => {
    expect(yearRecap(Date.UTC(2026, 11, 26, 5, 59), save)).toBeNull();
    expect(yearRecap(Date.UTC(2026, 11, 26, 6), save)).not.toBeNull();
    expect(yearRecap(Date.UTC(2027, 1, 1, 5, 59), save)).not.toBeNull();
    expect(yearRecap(Date.UTC(2027, 1, 1, 6), save)).toBeNull();
  });
  it("leaves January's rounds, aces and Dailies out", () => {
    expect(yearRecap(jan1, save)).toEqual({ rounds: 139, aces: 2, dailies: 3, streak: 3, stamps: 3, stops: 21, stars: 5 });
  });
  it("counts 11 PM on Dec 31 Central as 2026", () => {
    expect(yearRecap(jan1, { ...save, hist: [{ date: Date.UTC(2027, 0, 1, 5) }] })?.rounds).toBe(140);
  });
  it("goes away once January fills the 100-round history", () => {
    const january = Array.from({ length: 100 }, (_, i) => ({ date: jan1 + i, scores: [3] }));
    const life = { rounds: 239, aces: 4 }; // 140 in 2026, 99 in January
    expect(yearRecap(jan1, { ...save, life, hist: [{ date: dec31 }, ...january.slice(1)] })?.rounds).toBe(140);
    expect(yearRecap(jan1, { ...save, life: { rounds: 260, aces: 4 }, hist: january })).toBeNull(); // 20 January rounds already dropped
  });
  it("stays through a busy January once the save kept the count from New Year", () => {
    const january = Array.from({ length: 100 }, (_, i) => ({ date: jan1 + i, scores: [3] }));
    const life = { rounds: 260, aces: 4, yearStart: { 2027: { rounds: 140, aces: 3 } } };
    expect(yearRecap(jan1, { ...save, life, hist: january })).toMatchObject({ rounds: 140, aces: 3 });
  });
  it("waits for five rounds, and works without the all-time counters", () => {
    expect(yearRecap(dec31, { ...save, life: null })).toBeNull();
    expect(yearRecap(dec31, { ...save, life: null, hist: Array(5).fill({ date: dec31, scores: [1] }) })?.aces).toBe(5);
  });
  it("leaves zeros out of the card", () => {
    expect(yearCells({ rounds: 9, aces: 1, dailies: 0, streak: 1, stamps: 0, stops: 21, stars: 0 })).toEqual([
      { value: "9", label: "rounds" }, { value: "1", label: "ace" },
    ]);
  });
});
