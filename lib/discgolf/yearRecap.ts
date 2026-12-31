// "Your 2026" on the Stats screen, from the week after Christmas through January.
// Read from the save as it is: the game opened in June 2026, so the all-time counters
// minus this January's rounds are the year. Tour stamps are the 2026 season's.
// shortcut: 2026 only; a 2027 recap needs the counters kept as they stand on Jan 1.
import { centralDay, centralDayRange } from "./time";
import { longestRun } from "./streak";
import type { PassportTotals } from "./passport";

const NEW_YEAR_DAY = Date.UTC(2027, 0, 1) / 86_400_000; // a Central day number, like centralDay()
const FIRST_DAY = NEW_YEAR_DAY - 6; // Dec 26
const LAST_DAY = NEW_YEAR_DAY + 30; // Jan 31
const MIN_ROUNDS = 5; // fewer make a sad card

export type YearRecap = { rounds: number; aces: number; dailies: number; streak: number; stamps: number; stops: number; stars: number };

export function yearRecap(now: number, s: {
  life: { rounds: number; aces: number } | null;
  hist: { date: number; scores?: number[] }[];
  passport: PassportTotals;
  days: Set<number>; // finished Dailies
  frozen: number[];
}): YearRecap | null {
  const today = centralDay(now);
  if (today < FIRST_DAY || today > LAST_DAY) return null;
  const aces = (rows: { scores?: number[] }[]) => rows.reduce((n, r) => n + (r.scores ?? []).filter((x) => x === 1).length, 0);
  const since = s.hist.filter((r) => r.date >= centralDayRange(NEW_YEAR_DAY).start);
  // The history keeps 100 rounds. Once January fills it, older January rounds may have
  // dropped out while the counters still hold them: no card beats a wrong number.
  if (since.length >= 100) return null;
  const rounds = Math.max(s.hist.length, s.life?.rounds ?? 0) - since.length;
  if (rounds < MIN_ROUNDS) return null;
  const days = new Set([...s.days].filter((d) => d < NEW_YEAR_DAY));
  return {
    rounds,
    aces: Math.max(aces(s.hist), s.life?.aces ?? 0) - aces(since),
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
