// "Your 2026" on the Stats screen, from the week after Christmas through January.
// Read from the save as it is: the game opened in June 2026, so the all-time counters
// minus this January's rounds are the year. Tour stamps are the 2026 season's.
// shortcut: 2026 only; a 2027 recap can subtract the counters each save keeps from Jan 1 (yearStart).
import { centralDay, centralDayRange } from "./time";
import { longestRun } from "./streak";
import type { PassportTotals } from "./passport";

const NEW_YEAR_DAY = Date.UTC(2027, 0, 1) / 86_400_000; // a Central day number, like centralDay()
const FIRST_DAY = NEW_YEAR_DAY - 6; // Dec 26
const LAST_DAY = NEW_YEAR_DAY + 30; // Jan 31
const MIN_ROUNDS = 5; // fewer make a sad card

export type YearRecap = { rounds: number; aces: number; dailies: number; streak: number; stamps: number; stops: number; stars: number };

export type Counters = { rounds: number; aces: number };
type Row = { date: number; scores?: number[] };

export const yearOf = (now: number) => new Date(centralDay(now) * 86_400_000).getUTCFullYear();

// The all-time counters as they stood when `year` began (midnight Central): today's minus
// the year's own rounds. The history keeps 100 rounds, so once the year fills it, older
// rounds of that year may have dropped out: null, no number beats a wrong one.
export function countersAtStart(year: number, life: Counters | null, hist: Row[]): Counters | null {
  const aces = (rows: Row[]) => rows.reduce((n, r) => n + (r.scores ?? []).filter((x) => x === 1).length, 0);
  const start = centralDayRange(Date.UTC(year, 0, 1) / 86_400_000).start;
  const since = hist.filter((r) => r.date >= start);
  if (since.length >= 100) return null;
  return { rounds: Math.max(hist.length, life?.rounds ?? 0) - since.length, aces: Math.max(aces(hist), life?.aces ?? 0) - aces(since) };
}

export function yearRecap(now: number, s: {
  life: (Counters & { yearStart?: Record<string, Counters> }) | null;
  hist: Row[];
  passport: PassportTotals;
  days: Set<number>; // finished Dailies
  frozen: number[];
}): YearRecap | null {
  const today = centralDay(now);
  if (today < FIRST_DAY || today > LAST_DAY) return null;
  const upTo = s.life?.yearStart?.[2027] ?? countersAtStart(2027, s.life, s.hist);
  if (!upTo || upTo.rounds < MIN_ROUNDS) return null;
  const days = new Set([...s.days].filter((d) => d < NEW_YEAR_DAY));
  return {
    rounds: upTo.rounds,
    aces: upTo.aces,
    dailies: days.size,
    streak: longestRun(days, s.frozen.filter((d) => d < NEW_YEAR_DAY)),
    stamps: s.passport.stamps, stops: s.passport.stops, stars: s.passport.stars,
  };
}

// What the card and the picture both list, zeros left out.
export function yearCells(y: YearRecap): { value: string; label: string }[] {
  const n = (v: number, one: string, many = `${one}s`) => ({ v, value: String(v), label: v === 1 ? one : many });
  return [
    n(y.rounds, "round"),
    n(y.aces, "ace"),
    n(y.dailies, "Daily finished", "Dailies finished"),
    { v: y.streak > 1 ? y.streak : 0, value: `${y.streak} days`, label: "longest streak" },
    { v: y.stamps, value: `${y.stamps}/${y.stops}`, label: "tour stamps" },
    n(y.stars, "tour star"),
  ].filter((c) => c.v > 0).map(({ value, label }) => ({ value, label }));
}
