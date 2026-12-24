import { describe, it, expect } from "vitest";
import {
  dailyChallenges,
  weeklyChallenges,
  roundsThisDay,
  roundsThisWeek,
  challengeDone,
  dailyClaimKey,
  eventClaimKey,
  missedClaims,
  countPutterBirdies,
  DAILY_POOL,
  WEEKLY_POOL,
  NEW_GOALS_DAY,
  NEW_GOALS_WEEK,
  type Challenge,
  type EventRound,
} from "../lib/discgolf/events";
import { PROTOUR_COURSES } from "../lib/discgolf/engine";
import { weeklyStop } from "../lib/discgolf/weekly";
import { centralDayRange, centralWeekFromDay, centralWeekRange } from "../lib/discgolf/time";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

describe("weekly challenges", () => {
  it("surfaces exactly three distinct challenges, stable within a week", () => {
    const a = weeklyChallenges(100);
    const b = weeklyChallenges(100);
    expect(a).toHaveLength(3);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id)); // stable
    expect(new Set(a.map((c) => c.id)).size).toBe(3); // distinct
  });
  it("rotates the set across weeks", () => {
    const ids = new Set<string>();
    for (let w = 0; w < 12; w++) weeklyChallenges(w).forEach((c) => ids.add(c.id));
    expect(ids.size).toBeGreaterThan(3); // more than one week's worth appears over time
  });
});

describe("progress from history", () => {
  it("only counts rounds inside the week window", () => {
    const week = 200;
    const start = week * WEEK_MS;
    const rows: EventRound[] = [
      { mode: "course", total: 54, date: start + 10 },
      { mode: "course", total: 54, date: start - 10 }, // last week
      { mode: "course", total: 54, date: start + WEEK_MS + 5 }, // next week
    ];
    expect(roundsThisWeek(rows, week)).toHaveLength(1);
  });
  it("evaluates birdie/ace/under-par goals from per-hole scores", () => {
    const rows: EventRound[] = [
      { mode: "course", total: 7, date: 0, scores: [1, 2, 4], pars: [3, 3, 3] }, // ace + birdie, under par (7<9)
    ];
    const birdie = { id: "b", emoji: "", title: "", desc: "", reward: 0, goal: 1, measure: (r: EventRound[]) => r.reduce((n, x) => n + (x.scores ?? []).filter((s, i) => s - (x.pars ?? [])[i] === -1).length, 0) };
    expect(challengeDone(birdie, rows)).toBe(true);
    const playFive = weeklyChallenges(0).find(() => true)!;
    expect(challengeDone({ ...playFive, goal: 2 }, rows)).toBe(false); // only one round
  });
});

describe("daily challenges", () => {
  it("surfaces three distinct challenges, stable within a day and rotating across days", () => {
    const a = dailyChallenges(500);
    expect(a).toHaveLength(3);
    expect(a.map((c) => c.id)).toEqual(dailyChallenges(500).map((c) => c.id)); // stable
    expect(new Set(a.map((c) => c.id)).size).toBe(3); // distinct
    const ids = new Set<string>();
    for (let d = 0; d < 20; d++) dailyChallenges(d).forEach((c) => ids.add(c.id));
    expect(ids.size).toBeGreaterThan(3);
  });
  it("daily and weekly draw from different pools", () => {
    const dailyIds = new Set<string>();
    const weeklyIds = new Set<string>();
    for (let i = 0; i < 30; i++) {
      dailyChallenges(i).forEach((c) => dailyIds.add(c.id));
      weeklyChallenges(i).forEach((c) => weeklyIds.add(c.id));
    }
    // No id appears in both pools (weekly ids are all prefixed differently).
    for (const id of weeklyIds) expect(dailyIds.has(id)).toBe(false);
  });
  it("only counts rounds inside the day window", () => {
    const day = 1000;
    const start = day * DAY_MS;
    const rows: EventRound[] = [
      { mode: "course", total: 54, date: start + 10 },
      { mode: "course", total: 54, date: start - 10 }, // yesterday
      { mode: "course", total: 54, date: start + DAY_MS + 5 }, // tomorrow
    ];
    expect(roundsThisDay(rows, day)).toHaveLength(1);
  });
});

describe("claim keys", () => {
  it("namespaces claims by window and id", () => {
    expect(eventClaimKey(7, "ace1")).toBe("event:7:ace1");
    expect(dailyClaimKey(9, "ace1")).toBe("daily:9:ace1");
  });
});

describe("missedClaims", () => {
  const today = 20800;
  // An all-aces round finishes every scoring goal, so enough of them finish any goal.
  const rounds = (mode: string, date: number, n: number): EventRound[] =>
    Array.from({ length: n }, () => ({ mode, total: 18, date, scores: Array(18).fill(1), pars: Array(18).fill(3) }));

  it("pays yesterday's finished goals once, and leaves today's for the panel", () => {
    const y = centralDayRange(today - 1).start + 1000;
    const hist = [...rounds("ranked", y, 8), ...rounds("daily", y, 2), ...rounds("ranked", centralDayRange(today).start + 1000, 8)];
    const done = dailyChallenges(today - 1).filter((c) => challengeDone(c, roundsThisDay(hist, today - 1)));
    expect(done.length).toBeGreaterThan(0);
    const daily = missedClaims(hist, [], today).filter((m) => m.key.startsWith("daily:"));
    expect(daily).toEqual(done.map((c) => ({ key: dailyClaimKey(today - 1, c.id), reward: c.reward })));
    const owned = missedClaims(hist, [], today).map((m) => m.key);
    expect(missedClaims(hist, owned, today)).toEqual([]);
  });

  it("pays last week's finished goals but not unfinished ones or older weeks", () => {
    const week = centralWeekFromDay(today) - 1;
    const at = centralWeekRange(week).start + 1000;
    const keys = missedClaims([...rounds("ranked", at, 40), ...rounds("daily", at, 10)], [], today).map((m) => m.key);
    expect(keys).toEqual(expect.arrayContaining(weeklyChallenges(week).map((c) => eventClaimKey(week, c.id)).slice(0, 1)));
    expect(missedClaims(rounds("course", centralWeekRange(week - 1).start + 1000, 40), [], today)).toEqual([]);
    expect(missedClaims([], [], today)).toEqual([]);
  });
});

// One solid round: a nine with a birdie run, one putter birdie and two long makes.
const card = (o: Partial<EventRound>): EventRound => {
  const pars = Array(9).fill(3), scores = [2, 2, 2, 3, 3, 2, 3, 3, 2];
  return { mode: "course", seed: 0, total: scores.reduce((a, b) => a + b, 0), date: 0, scores, pars, putterBirdies: 1, longMakes: 2, stats: { c1x: [3, 4], c2: [2, 4], parked: 0, penalties: 0 }, ...o };
};

describe("goals you can finish", () => {
  const day = NEW_GOALS_DAY, at = centralDayRange(day).start + 1000;
  const week = NEW_GOALS_WEEK, wk = centralWeekRange(week).start + 1000;
  const D = 86_400_000, tour = (i: number, date = wk) => card({ mode: "tour", seed: PROTOUR_COURSES[i].seed, date });
  const eagles = card({ date: wk, total: 24, scores: [1, 2, 3, 3, 3, 3, 3, 3, 3] });
  // The fewest ordinary rounds that finish each goal.
  const daily: Record<string, EventRound[]> = {
    daily1: [card({ mode: "daily", seed: day, date: at })],
    putter1: [card({})], birdierow3: [card({})], clean1: [card({})], under1: [card({})], nobogey6: [card({})],
    long4: [card({}), card({})],
    courses2: [card({}), card({ mode: "winthrop" })],
    protour1: [tour(0)],
    ranked1: [card({ mode: "ranked" })],
  };
  const weekly: Record<string, EventRound[]> = {
    wprotour3: [tour(0), tour(1), tour(2)],
    wstop1: [card({ mode: "tour", seed: weeklyStop(week).seed, date: wk })],
    wdaily3: [0, 1, 2].map((i) => card({ mode: "daily", seed: NEW_GOALS_DAY + 2 + i, date: wk + i * D })),
    wunder3: [card({}), tour(0), tour(1)],
    wlong15: Array.from({ length: 8 }, () => card({})),
    wputter5: Array.from({ length: 5 }, () => card({})),
    wlow5: [card({ total: 22, scores: [2, 2, 2, 2, 2, 3, 3, 3, 3] })],
    wranked3: Array.from({ length: 3 }, () => card({ mode: "ranked" })),
    wnobogey9: [card({})],
    weagle2: [eagles, eagles],
  };
  it("every goal can be finished: 3 rounds at most for a daily one, 8 for a weekly one", () => {
    const check = (pool: Challenge[], rounds: Record<string, EventRound[]>, max: number) => {
      expect(Object.keys(rounds).sort()).toEqual(pool.map((c) => c.id).sort());
      for (const c of pool) {
        expect(rounds[c.id].length, c.id).toBeLessThanOrEqual(max);
        expect(challengeDone(c, rounds[c.id]), c.id).toBe(true);
        expect(challengeDone(c, []), c.id).toBe(false);
        expect(challengeDone(c, rounds[c.id].slice(1)), `${c.id} needs all of them`).toBe(false);
      }
    };
    check(DAILY_POOL, daily, 3);
    check(WEEKLY_POOL, weekly, 8);
  });
  it("counts distinct courses, only today's own Daily, and only Pro Tour stops", () => {
    const by = (pool: Challenge[], id: string, rows: EventRound[]) => pool.find((c) => c.id === id)!.measure(rows);
    expect(by(WEEKLY_POOL, "wprotour3", [tour(0), tour(0), card({ mode: "tour", seed: 5 })])).toBe(1);
    expect(by(DAILY_POOL, "daily1", [card({ mode: "daily", seed: day - 3, date: at })])).toBe(0);
    expect(by(WEEKLY_POOL, "wdaily3", [daily.daily1[0], daily.daily1[0]])).toBe(1);
    expect(by(WEEKLY_POOL, "wunder3", [card({ mode: "tour", seed: PROTOUR_COURSES[0].seed, total: 27 })])).toBe(0);
  });
  it("ignores rows from before the update and rows with junk in them", () => {
    const old: EventRound[] = [{ mode: "tour", total: 54, date: wk }, { mode: "daily", total: 27, date: at, scores: [3], pars: [] }];
    for (const c of [...DAILY_POOL, ...WEEKLY_POOL].filter((g) => g.id !== "courses2")) expect(challengeDone(c, old), c.id).toBe(false); // those two are 2 courses
  });
  it("counts putter tee shots that led to a birdie on a par 3", () => {
    const discs = [["aviar", "aviar"], ["buzzz", "aviar"], ["zone"], ["harp", "harp", "harp"], ["pure", "aviar"], []];
    expect(countPutterBirdies(discs, [2, 2, 1, 3, 2, 2], [3, 3, 3, 3, 4, 3])).toBe(2);
  });
  it("the bonus is done once the other three are, and pays under its own key", () => {
    const list = dailyChallenges(day);
    expect(list.map((c) => c.id)).toEqual([...new Set(list.map((c) => c.id))]);
    const bonus = list[3];
    expect(bonus.goal).toBe(3);
    const rows = list.slice(0, 3).flatMap((c) => daily[c.id]).map((r) => ({ ...r, date: at }));
    expect(challengeDone(bonus, rows)).toBe(true);
    expect(challengeDone(bonus, [])).toBe(false);
    const paid = missedClaims(rows, [], day + 1);
    expect(paid).toContainEqual({ key: `daily:${day}:all`, reward: bonus.reward });
    expect(missedClaims(rows, paid.map((m) => m.key), day + 1).filter((m) => m.key.startsWith("daily:"))).toEqual([]);
  });
  it("days and weeks from before the update keep their old goals, so old claims still match", () => {
    const old = dailyChallenges(NEW_GOALS_DAY - 1), oldWeek = weeklyChallenges(NEW_GOALS_WEEK - 1);
    expect(old.map((c) => c.id)).toEqual(["underpar", "play4", "daily1"]);
    expect(oldWeek.map((c) => c.id)).toEqual(["wplay20", "wbirdies20", "wranked3"]);
  });
  it("offers within 10% of the coins it used to", () => {
    const avg = (f: (i: number) => Challenge[], from: number) => {
      let n = 0;
      for (let i = 0; i < 1000; i++) n += f(from + i).reduce((s, c) => s + c.reward, 0);
      return n / 1000;
    };
    const day0 = avg(dailyChallenges, NEW_GOALS_DAY - 1000), day1 = avg(dailyChallenges, NEW_GOALS_DAY);
    const week0 = avg(weeklyChallenges, NEW_GOALS_WEEK - 1000), week1 = avg(weeklyChallenges, NEW_GOALS_WEEK);
    expect(Math.abs(day1 / day0 - 1)).toBeLessThan(0.1);
    expect(Math.abs(week1 / week0 - 1)).toBeLessThan(0.1);
    expect(Math.abs((day1 + week1 / 7) / (day0 + week0 / 7) - 1)).toBeLessThan(0.1);
  });
});
