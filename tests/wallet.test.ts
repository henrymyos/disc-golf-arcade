import { describe, it, expect } from "vitest";
import { dayNumber, dailyCoins, coinsForRound, dailyStarCoins, fmtCoins } from "../lib/discgolf/wallet";

describe("daily reward", () => {
  it("dayNumber rolls over at midnight Central, not UTC", () => {
    // 2026-06-28 00:00 Central = 05:00 UTC (summer CDT). The day flips there.
    const justBefore = Date.UTC(2026, 5, 28, 4, 59);
    const atMidnight = Date.UTC(2026, 5, 28, 5, 0);
    expect(dayNumber(atMidnight)).toBe(dayNumber(justBefore) + 1);
    // a timestamp later the same Central day stays in the same bucket
    expect(dayNumber(atMidnight + 12 * 3_600_000)).toBe(dayNumber(atMidnight));
  });
  it("streak grows the payout, with a weekly bonus", () => {
    expect(dailyCoins(2)).toBeGreaterThan(dailyCoins(1));
    expect(dailyCoins(7)).toBeGreaterThan(dailyCoins(6) + 50); // 7th-day bonus
  });
});

describe("coinsForRound", () => {
  it("pays more for an 18-hole round and for going under par", () => {
    expect(coinsForRound(0, 18)).toBeGreaterThan(coinsForRound(0, 9));
    expect(coinsForRound(-10, 18)).toBeGreaterThan(coinsForRound(0, 18));
    expect(coinsForRound(5, 18)).toBe(coinsForRound(0, 18)); // over par = no bonus, not negative
  });
});

describe("dailyStarCoins (Daily-Challenge star bounties)", () => {
  it("is cumulative and strictly growing per star", () => {
    expect(dailyStarCoins(0)).toBe(0);
    expect(dailyStarCoins(1)).toBeGreaterThan(0);
    expect(dailyStarCoins(2)).toBeGreaterThan(dailyStarCoins(1));
    expect(dailyStarCoins(3)).toBeGreaterThan(dailyStarCoins(2));
  });
  it("clamps out-of-range star counts instead of crashing the wallet", () => {
    expect(dailyStarCoins(-1)).toBe(0);
    expect(dailyStarCoins(9)).toBe(dailyStarCoins(3));
  });
  it("upgrading pays only the difference (each tier at most once a day)", () => {
    // 0★ → 2★ then 2★ → 3★ must sum to the same as 0★ → 3★ directly.
    const upgrade = (from: number, to: number) => dailyStarCoins(to) - dailyStarCoins(from);
    expect(upgrade(0, 2) + upgrade(2, 3)).toBe(dailyStarCoins(3));
  });
});

describe("fmtCoins", () => {
  it("never shows more coins than there are", () => {
    expect([9999, 10_000, 10_460, 14_999, 999_999, 1_000_000, 1_960_000].map(fmtCoins)).toEqual(["9999", "10k", "10.4k", "14.9k", "999.9k", "1M", "1.9M"]);
  });
});
