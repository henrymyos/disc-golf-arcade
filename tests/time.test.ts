import { describe, it, expect } from "vitest";
import { centralDay, centralWeek, centralWeekFromDay, centralDayRange, centralWeekRange, centralMonth, centralMonthEnd, centralMonthLabel, dailyCounts } from "../lib/discgolf/time";

const H = 3_600_000;

describe("central-time day/week boundaries", () => {
  it("a new day starts at midnight Central (05:00 UTC during summer CDT)", () => {
    const justBefore = Date.UTC(2026, 5, 28, 4, 59); // 2026-06-27 23:59 Central
    const atMidnight = Date.UTC(2026, 5, 28, 5, 0);   // 2026-06-28 00:00 Central
    expect(centralDay(atMidnight)).toBe(centralDay(justBefore) + 1);
    const r = centralDayRange(centralDay(atMidnight));
    expect(r.start).toBe(atMidnight);     // the window opens exactly at Central midnight
    expect(r.end - r.start).toBe(24 * H);
  });

  it("a new week starts at midnight Central on Sunday", () => {
    // 2026-06-28 is a Sunday; its Central midnight is 05:00 UTC.
    const satNight = Date.UTC(2026, 5, 28, 4, 59);  // Sat 23:59 Central
    const sunMidnight = Date.UTC(2026, 5, 28, 5, 0); // Sun 00:00 Central
    expect(centralWeek(sunMidnight)).toBe(centralWeek(satNight) + 1);
    const r = centralWeekRange(centralWeek(sunMidnight));
    expect(r.start).toBe(sunMidnight);
    expect(r.end - r.start).toBe(7 * 24 * H);
  });

  it("day/week indices round-trip with their UTC ranges", () => {
    const now = Date.UTC(2026, 8, 15, 17, 30); // an arbitrary instant
    const d = centralDay(now);
    const dr = centralDayRange(d);
    expect(dr.start).toBeLessThanOrEqual(now);
    expect(now).toBeLessThan(dr.end);
    expect(centralDay(dr.start)).toBe(d);
    expect(centralDay(dr.end)).toBe(d + 1);

    const w = centralWeek(now);
    expect(centralWeekFromDay(d)).toBe(w);
    const wr = centralWeekRange(w);
    expect(wr.start).toBeLessThanOrEqual(now);
    expect(now).toBeLessThan(wr.end);
    expect(centralWeek(wr.start)).toBe(w);
    expect(centralDayRange(centralDay(wr.start)).start).toBe(wr.start); // a week begins on a day boundary
  });

  it("absorbs daylight-saving transitions (23h spring-forward day, 25h fall-back day)", () => {
    const springDay = centralDay(Date.UTC(2026, 2, 8, 18, 0)); // 2026-03-08, clocks jump 2am→3am
    const sr = centralDayRange(springDay);
    expect(sr.end - sr.start).toBe(23 * H);

    const fallDay = centralDay(Date.UTC(2026, 10, 1, 18, 0)); // 2026-11-01, clocks fall 2am→1am
    const fr = centralDayRange(fallDay);
    expect(fr.end - fr.start).toBe(25 * H);
  });
});

describe("central-time month buckets (ranked seasons)", () => {
  it("the month index flips at midnight Central on the 1st and is monotonic by 1", () => {
    const juneEnd = Date.UTC(2026, 6, 1, 4, 59);  // 2026-06-30 23:59 Central (still June)
    const julyStart = Date.UTC(2026, 6, 1, 5, 0);  // 2026-07-01 00:00 Central (now July)
    expect(centralMonth(julyStart)).toBe(centralMonth(juneEnd) + 1);
    // Same month mid-month → same bucket.
    expect(centralMonth(Date.UTC(2026, 6, 15, 12, 0))).toBe(centralMonth(julyStart));
  });

  it("December → January crosses the year and stays monotonic", () => {
    const decEnd = Date.UTC(2026, 11, 31, 18, 0);  // late December Central
    const janStart = Date.UTC(2027, 0, 2, 18, 0);  // early January Central
    expect(centralMonth(janStart)).toBe(centralMonth(decEnd) + 1);
  });

  it("ends a month at midnight Central on the 1st, over New Year and in summer time", () => {
    for (const [mid, end] of [[Date.UTC(2026, 11, 15), Date.UTC(2027, 0, 1, 6)], [Date.UTC(2027, 5, 15), Date.UTC(2027, 6, 1, 5)]]) {
      expect(centralMonthEnd(centralMonth(mid))).toBe(end);
      expect(centralMonth(end) - centralMonth(end - 1)).toBe(1);
    }
  });

  it("labels a month index in a stable, year-qualified form", () => {
    expect(centralMonthLabel(centralMonth(Date.UTC(2026, 6, 15, 12, 0)))).toBe("July 2026");
    expect(centralMonthLabel(centralMonth(Date.UTC(2027, 0, 15, 12, 0)))).toBe("January 2027");
  });
});

describe("dailyCounts", () => {
  const day = centralDay(Date.UTC(2026, 11, 21, 18));
  const { start, end } = centralDayRange(day);
  it("counts all day and for an hour after the rollover, never early or later", () => {
    expect(dailyCounts(day, start)).toBe(true);
    expect(dailyCounts(day, end + 59 * 60_000)).toBe(true);
    expect(dailyCounts(day + 1, end + 59 * 60_000)).toBe(true);
    expect(dailyCounts(day, end + 61 * 60_000)).toBe(false);
    expect(dailyCounts(day, start - 1)).toBe(false);
  });
});
