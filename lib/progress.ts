// Player progress: the bits worth keeping across sessions/devices. Stored in
// localStorage (offline) and, when signed in, mirrored to the Supabase
// `arcade_progress` table (RLS: own row). These helpers gather/scatter/merge it.

import type { Career } from "./discgolf/career";
import type { DailyReward } from "./discgolf/wallet";
import type { RoundStats } from "./discgolf/stats";
import { mergeMastery, cleanMastery, type DiscMastery } from "./discgolf/mastery";
import { mergeStreak, normalizeStreak, type StreakState } from "./discgolf/streak";
import { cleanDayShot, cleanShotStars, type DayShot } from "./discgolf/shots";
import { SEASON_HISTORY_MAX, type RankedState, type SeasonRecord } from "./discgolf/ranked";
import { finishedDailyDays } from "./discgolf/goals";
import { centralDay, centralWeek } from "./discgolf/time";
import { countersAtStart, yearOf, type Counters } from "./discgolf/yearRecap";

export const BEST_KEY = "discgolf.best.glendoveer18";
export const WBEST_KEY = "discgolf.best.winthrop18";
export const OBEST_KEY = "discgolf.best.olympus18";
export const HOLEBEST_KEY = "discgolf.holebest.glendoveer18";
export const COURSEHOLEBEST_KEY = "discgolf.holebest.courses.v1"; // other premade courses' per-hole bests, keyed like challengeKey ("winthrop", "tour-<seed>")
export const LIFETIME_KEY = "discgolf.lifetime.v1"; // all-time rounds + aces (history keeps only the last 100 rounds)
export const SETTINGS_KEY = "discgolf.settings.v1";
export const ACH_KEY = "discgolf.achievements.v1";
export const HIST_KEY = "discgolf.history.v1";
export const CAREER_KEY = "discgolf.career.v1"; // legacy single career — mirrored to slot 0
export const CAREERS_KEY = "discgolf.careers.v1"; // up to 3 career save slots
export const CAREER_SLOTS = 3;
export const CAREERSGONE_KEY = "discgolf.careersgone.v1"; // deletes + undos per career seed: odd = deleted, so a merge can't bring it back
export const COINS_KEY = "discgolf.coins.v1";
export const DAILY_KEY = "discgolf.dailyreward.v1";
export const OWNED_KEY = "discgolf.owned.v1"; // unlocked discs + cosmetics
export const PROFILE_KEY = "discgolf.profile.v1";
export const PENDING_KEY = "discgolf.pendingposts.v1"; // rounds finished offline, waiting to post (lib/leaderboard/pending)
export const RANKED_KEY = "discgolf.ranked.v1";
export const BAG_KEY = "discgolf.bag.v1"; // the ≤5 disc keys carried into rounds
export const BAGSEEN_KEY = "discgolf.bagseen.v1"; // disc keys already auto-processed for the bag
export const LEVELREWARD_KEY = "discgolf.levelreward.v1"; // highest level whose disc draft was resolved
export const DAILYSTARS_KEY = "discgolf.dailystars.v1"; // Daily Challenge stars earned, keyed by day index
export const SHOTSTARS_KEY = "discgolf.shotstars.v1"; // One Shot: best stars per shot id (lib/discgolf/shots)
export const DAYSHOT_KEY = "discgolf.dayshot.v1"; // One Shot: today's tries and best on the shot of the day (this device only)
export const DAILYBEST_KEY = "discgolf.dailybest.v1"; // best to-par on each day's own Daily Challenge, keyed by day index
export const COINSEARNED_KEY = "discgolf.coinsEarned.v1"; // lifetime coins earned (monotonic, for loss-free merge)
export const COINSSPENT_KEY = "discgolf.coinsSpent.v1"; // lifetime coins spent (monotonic, for loss-free merge)
export const MASTERY_KEY = "discgolf.mastery.v1"; // Disc Mastery points per disc key (monotonic, max-merged)
export const TOURBEST_KEY = "discgolf.tourbests.v1"; // best score per tour course (by seed); the Tour Passport's stamps
export const GOLDSTAMPS_KEY = "discgolf.goldstamps.v1"; // seeds of courses finished in their own week as the Weekly Tour Stop
export const GHOST_PREFIX = "discgolf.ghost."; // + course key: your best round's flight paths (this device only)
export const STREAK_KEY = "discgolf.streak.v1"; // kind Daily streak: earned/used freezes + longest (lib/discgolf/streak)
export const UPDATEDAT_KEY = "discgolf.updatedAt.v1"; // last local change time, for newer-wins preference merge

// Stamp a real change to settings, profile or bag. Only those use the newer-wins
// merge: stamping on every save (or page load) made this device always "newer",
// so an edit from another device was never picked up.
export function touchPrefs() {
  try { localStorage.setItem(UPDATEDAT_KEY, String(Date.now())); } catch { /* ignore */ }
}

// Stamp a bag refill the game did itself (a new unlock, which can also happen on page
// load, before the cloud merge). One tick past the last real edit: it beats the cloud
// copy it was built on, but never a later edit from another device.
export function touchAutoBag() {
  try { localStorage.setItem(UPDATEDAT_KEY, String((Number(localStorage.getItem(UPDATEDAT_KEY)) || 0) + 1)); } catch { /* ignore */ }
}

// Store the settings; true if that changed a saved value. A first write (nothing
// stored yet) is just the defaults, and key order doesn't count (Postgres reorders it).
export function writeSettings(next: Record<string, unknown>): boolean {
  try {
    const prev = parse<Record<string, unknown> | null>(localStorage.getItem(SETTINGS_KEY), null);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return !!prev && Object.keys(next).some((k) => k in prev && prev[k] !== next[k]);
  } catch { return false; }
}

export type HistoryRow = { mode: string; total: number; date: number; scores?: number[]; pars?: number[]; stats?: RoundStats; seed?: number; putterBirdies?: number; longMakes?: number };
export type Progress = {
  best: number | null;
  winthropBest: number | null;
  olympusBest?: number | null; // optional: rows written before Olympus existed don't carry it
  holeBest: (number | null)[];
  courseHoleBest?: Record<string, (number | null)[]>; // per-hole bests on Winthrop/Olympus/tour courses, keyed by course
  achievements: string[];
  history: HistoryRow[];
  settings: Record<string, unknown> | null;
  career: Career | null;             // legacy: mirrors slot 0 (kept for back-compat)
  careers?: (Career | null)[];       // up to CAREER_SLOTS career save slots
  coins: number;
  daily: DailyReward | null;
  owned: string[];
  profile: Record<string, unknown> | null;
  ranked: RankedState | null;
  bag: string[];
  bagSeen: string[];
  levelRewarded: number | null;
  shotStars?: Record<string, number>; // One Shot: shot id → best stars (1–3)
  dailyStars?: Record<string, number>; // day index → stars earned that day (1–3)
  dailyBests?: Record<string, number>; // day index → best to-par on that day's Daily (finished rounds only)
  coinsEarned?: number; // monotonic lifetime earned (balance = earned − spent)
  coinsSpent?: number;  // monotonic lifetime spent
  updatedAt?: number;   // last local change time (ms), for newer-wins merges
  lifetime?: Lifetime;  // all-time counters (monotonic; merge keeps the larger)
  discMastery?: DiscMastery; // Disc Mastery points per disc (monotonic; merge keeps the larger)
  tourBests?: Record<string, number>; // course seed → best score (merge keeps the lower)
  goldStamps?: number[]; // course seeds with a gold Passport stamp (union merge)
  careersGone?: Record<string, number>; // career seed → deletes + undos (odd = deleted; merge keeps the larger)
  streak?: StreakState; // kind Daily streak (merge: max earned/longest, union frozen days minus played ones)
};

// Normalize any progress to a fixed-length array of career slots. Older progress
// (local or cloud) only has the single `career` field — treat it as slot 0 so a
// pre-slots save is never lost when migrating to the 3-slot model.
export function careersOf(p: Pick<Progress, "career" | "careers">): (Career | null)[] {
  const arr = p.careers ?? (p.career ? [p.career] : []);
  return Array.from({ length: CAREER_SLOTS }, (_, i) => arr[i] ?? null);
}

// Of two career saves, keep the one further along (more seasons, then events).
function moreAdvancedCareer(a: Career | null, b: Career | null): Career | null {
  if (!a) return b;
  if (!b) return a;
  if (a.season !== b.season) return a.season > b.season ? a : b;
  const ra = a.results?.length ?? 0, rb = b.results?.length ?? 0;
  if (ra !== rb) return ra > rb ? a : b;
  return (a.careerPoints ?? 0) >= (b.careerPoints ?? 0) ? a : b;
}

// Both sides' careers, one save per career (told apart by seed) and none that was deleted.
// A career keeps its slot; when each side started a different one there, the one further
// along stays and the other takes an empty slot.
function mergeCareers(a: (Career | null)[], b: (Career | null)[], gone: Record<string, number>): (Career | null)[] {
  const left = new Map<number, Career>();
  for (const c of [...a, ...b]) if (c && !((gone[c.seed] ?? 0) % 2)) left.set(c.seed, moreAdvancedCareer(left.get(c.seed) ?? null, c)!);
  const take = (c: Career | null | undefined) => { const best = (c && left.get(c.seed)) ?? null; if (best) left.delete(best.seed); return best; };
  const inSlot = (c: Career | null) => (c && left.get(c.seed)) ?? null;
  const out = a.map((c, i) => take(moreAdvancedCareer(inSlot(c), inSlot(b[i]))));
  return out.map((c) => c ?? take([...left.values()][0]));
}

// `owned` also holds the keys of claimed goal rewards ("daily:<day>:<id>", "event:<week>:<id>"),
// up to 4 a day and 4 a week. missedClaims looks back one week, so older ones only make
// every cloud save and phone-transfer link longer.
export function dropOldClaims(owned: unknown, now = Date.now()): string[] {
  const oldest: Record<string, number> = { daily: centralDay(now) - 14, event: centralWeek(now) - 2 };
  return (Array.isArray(owned) ? owned : []).filter((k) => {
    const [kind, n] = String(k).split(":");
    return !(Number(n) < oldest[kind]);
  });
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

// Keep only the most recent days of Daily-Challenge stars so the record can't
// grow without bound (60 days is plenty for streak/history UI).
export const DAILY_STARS_MAX_DAYS = 60;
export function trimDailyStars(map: Record<string, number>): Record<string, number> {
  const days = Object.keys(map).map(Number).filter(Number.isFinite).sort((a, b) => b - a).slice(0, DAILY_STARS_MAX_DAYS);
  const out: Record<string, number> = {};
  for (const d of days) out[d] = map[d];
  return out;
}

// Daily bests feed the Daily-streak counter, so keep a longer window than stars
// (a streak longer than this many days still counts this many).
export const DAILY_BESTS_MAX_DAYS = 400;
export function trimDailyBests(map: Record<string, number>): Record<string, number> {
  const days = Object.keys(map).map(Number).filter((d) => Number.isFinite(d) && Number.isFinite(map[d])).sort((a, b) => b - a).slice(0, DAILY_BESTS_MAX_DAYS);
  const out: Record<string, number> = {};
  for (const d of days) out[d] = map[d];
  return out;
}

// Per-hole bests for a premade course other than Glendoveer: "winthrop", "olympus"
// or "tour-<seed>" (same keys as challengeKey); null for courses without fixed holes.
export function courseHoleBestKey(mode: string, seed: number | undefined): string | null {
  if (mode === "winthrop" || mode === "olympus") return mode;
  if (mode === "tour" && seed != null) return `tour-${seed}`;
  return null;
}

export function readCourseHoleBest(): Record<string, (number | null)[]> {
  if (typeof localStorage === "undefined") return {};
  const m = parse<unknown>(localStorage.getItem(COURSEHOLEBEST_KEY), {});
  return m && typeof m === "object" && !Array.isArray(m) ? (m as Record<string, (number | null)[]>) : {};
}

// yearStart: the counters as each year began, so a year's own numbers can still be told apart later.
export type Lifetime = Counters & { yearStart?: Record<string, Counters> };

const isCounters = (v: unknown): v is Counters => !!v && Number.isFinite((v as Counters).rounds) && Number.isFinite((v as Counters).aces);

// The save comes from storage or the cloud row: sane entries only.
function cleanYearStart(v: unknown): Record<string, Counters> {
  return Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, Counters] => isCounters(e[1])));
}

// Every year start either side kept, the larger number per field like the counters themselves.
// A side that hasn't played since that year began never wrote one: work it out, or its
// rounds would go missing from the year before.
function mergeYearStart(a: Progress, b: Progress): Record<string, Counters> | undefined {
  const starts = [a, b].map((p) => cleanYearStart(p.lifetime?.yearStart));
  const years = Object.keys({ ...starts[0], ...starts[1] });
  if (!years.length) return undefined;
  return Object.fromEntries(years.map((y) => {
    const [l, r] = [a, b].map((p, i) => starts[i][y] ?? countersAtStart(Number(y), p.lifetime ?? null, p.history ?? []));
    return [y, { rounds: Math.max(l?.rounds ?? 0, r?.rounds ?? 0), aces: Math.max(l?.aces ?? 0, r?.aces ?? 0) }];
  }));
}

export function readLifetime(): Lifetime | null {
  if (typeof localStorage === "undefined") return null;
  const v = parse<Lifetime | null>(localStorage.getItem(LIFETIME_KEY), null);
  if (!isCounters(v)) return null;
  return { rounds: v.rounds, aces: v.aces, ...(v.yearStart && { yearStart: cleanYearStart(v.yearStart) }) };
}

// Counters after a finished round. `hist` already includes that round; with no
// stored counters yet, start from what the (≤100-round) history still holds.
// A year's first round also keeps what the counters were when that year began.
export function nextLifetime(prev: Lifetime | null, hist: { date: number; scores?: number[] }[], scores: number[], now: number): Lifetime {
  const aces = (s?: number[]) => (s ?? []).filter((x) => x === 1).length;
  const next = prev
    ? { rounds: prev.rounds + 1, aces: prev.aces + aces(scores) }
    : { rounds: hist.length, aces: hist.reduce((n, r) => n + aces(r.scores), 0) };
  const year = yearOf(now);
  const start = prev?.yearStart?.[year] ?? countersAtStart(year, next, hist);
  const yearStart = start ? { ...prev?.yearStart, [year]: start } : prev?.yearStart;
  return { ...next, ...(yearStart && { yearStart }) };
}

export function readMastery(): DiscMastery {
  if (typeof localStorage === "undefined") return {};
  return cleanMastery(parse<unknown>(localStorage.getItem(MASTERY_KEY), {}));
}

// Best score per course seed, sane entries only (the save comes from storage or the cloud row).
export function cleanTourBests(v: unknown): Record<string, number> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]) && e[1] > 0));
}
export function readTourBests(): Record<string, number> {
  return typeof localStorage === "undefined" ? {} : cleanTourBests(parse<unknown>(localStorage.getItem(TOURBEST_KEY), null));
}
const cleanSeeds = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : []);
// Count a career being deleted, or brought back by Undo. The count only grows, so the
// last of the two wins a merge whichever device or save got there first.
export function countCareerGone(seed: number) {
  try {
    const gone = readCareersGone();
    localStorage.setItem(CAREERSGONE_KEY, JSON.stringify({ ...gone, [seed]: (gone[seed] ?? 0) + 1 }));
  } catch { /* ignore */ }
}
function readCareersGone(): Record<string, number> {
  return cleanTourBests(parse<unknown>(localStorage.getItem(CAREERSGONE_KEY), null)); // same shape: a number above 0 per seed
}
export function readGoldStamps(): number[] {
  return typeof localStorage === "undefined" ? [] : cleanSeeds(parse<unknown>(localStorage.getItem(GOLDSTAMPS_KEY), []));
}

export function readLocalProgress(): Progress {
  if (typeof localStorage === "undefined") {
    return { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };
  }
  const bestRaw = localStorage.getItem(BEST_KEY);
  const best = bestRaw != null && Number.isFinite(Number(bestRaw)) ? Number(bestRaw) : null;
  const wBestRaw = localStorage.getItem(WBEST_KEY);
  const winthropBest = wBestRaw != null && Number.isFinite(Number(wBestRaw)) ? Number(wBestRaw) : null;
  const oBestRaw = localStorage.getItem(OBEST_KEY);
  const olympusBest = oBestRaw != null && Number.isFinite(Number(oBestRaw)) ? Number(oBestRaw) : null;
  const holeBest = parse<(number | null)[]>(localStorage.getItem(HOLEBEST_KEY), []);
  const courseHoleBest = readCourseHoleBest();
  const achievements = parse<string[]>(localStorage.getItem(ACH_KEY), []);
  const history = parse<HistoryRow[]>(localStorage.getItem(HIST_KEY), []);
  const settings = parse<Record<string, unknown> | null>(localStorage.getItem(SETTINGS_KEY), null);
  // Career slots: prefer the 3-slot array; fall back to (and migrate) the legacy
  // single career into slot 0 so older saves carry over without loss.
  const careersRaw = parse<(Career | null)[] | null>(localStorage.getItem(CAREERS_KEY), null);
  const legacyCareer = parse<Career | null>(localStorage.getItem(CAREER_KEY), null);
  const careers = careersOf({ careers: careersRaw ?? undefined, career: legacyCareer });
  const career = careers[0];
  const coinsRaw = localStorage.getItem(COINS_KEY);
  const coins = coinsRaw != null && Number.isFinite(Number(coinsRaw)) ? Number(coinsRaw) : 0;
  const daily = parse<DailyReward | null>(localStorage.getItem(DAILY_KEY), null);
  const owned = dropOldClaims(parse<unknown>(localStorage.getItem(OWNED_KEY), []));
  const profile = parse<Record<string, unknown> | null>(localStorage.getItem(PROFILE_KEY), null);
  const ranked = parse<RankedState | null>(localStorage.getItem(RANKED_KEY), null);
  const bag = parse<string[]>(localStorage.getItem(BAG_KEY), []);
  const bagSeen = parse<string[]>(localStorage.getItem(BAGSEEN_KEY), []);
  const lrRaw = localStorage.getItem(LEVELREWARD_KEY);
  const levelRewarded = lrRaw != null && Number.isFinite(Number(lrRaw)) ? Number(lrRaw) : null;
  const dailyStars = parse<Record<string, number>>(localStorage.getItem(DAILYSTARS_KEY), {});
  const dailyBests = parse<Record<string, number>>(localStorage.getItem(DAILYBEST_KEY), {});
  const ceRaw = localStorage.getItem(COINSEARNED_KEY);
  const coinsEarned = ceRaw != null && Number.isFinite(Number(ceRaw)) ? Number(ceRaw) : undefined;
  const csRaw = localStorage.getItem(COINSSPENT_KEY);
  const coinsSpent = csRaw != null && Number.isFinite(Number(csRaw)) ? Number(csRaw) : undefined;
  const lifetime = readLifetime() ?? undefined;
  const streakRaw = localStorage.getItem(STREAK_KEY);
  const streak = streakRaw ? normalizeStreak(parse<unknown>(streakRaw, null)) : undefined;
  const discMastery = readMastery();
  const uaRaw = localStorage.getItem(UPDATEDAT_KEY);
  const updatedAt = uaRaw != null && Number.isFinite(Number(uaRaw)) ? Number(uaRaw) : undefined;
  return { best, winthropBest, olympusBest, holeBest, courseHoleBest, achievements, history, settings, career, careers, coins, daily, owned, profile, ranked, bag, bagSeen, levelRewarded, dailyStars, dailyBests, coinsEarned, coinsSpent, updatedAt, lifetime, discMastery, tourBests: readTourBests(), goldStamps: readGoldStamps(), careersGone: readCareersGone(), streak, shotStars: readShotStars() };
}

export function readShotStars(): Record<string, number> {
  return cleanShotStars(parse<unknown>(localStorage.getItem(SHOTSTARS_KEY), null));
}

export function readDayShot(day: number): DayShot {
  return cleanDayShot(typeof localStorage === "undefined" ? null : parse<unknown>(localStorage.getItem(DAYSHOT_KEY), null), day);
}

// Wipe this device's saved progress (device SETTINGS are kept). Used on sign-out
// so the next "Play offline" / sign-up is a fresh account; the signed-out
// account's data lives in the cloud, which logging back in restores. PENDING_KEY stays:
// those scores exist nowhere else, and each one names the account it posts as.
export function clearLocalProgress() {
  if (typeof localStorage === "undefined") return;
  const ghosts = Object.keys(localStorage).filter((k) => k.startsWith(GHOST_PREFIX));
  for (const k of [...ghosts, BEST_KEY, WBEST_KEY, OBEST_KEY, HOLEBEST_KEY, COURSEHOLEBEST_KEY, ACH_KEY, HIST_KEY, CAREER_KEY, CAREERS_KEY, COINS_KEY, DAILY_KEY, OWNED_KEY, PROFILE_KEY, RANKED_KEY, BAG_KEY, BAGSEEN_KEY, LEVELREWARD_KEY, DAILYSTARS_KEY, DAILYBEST_KEY, COINSEARNED_KEY, COINSSPENT_KEY, UPDATEDAT_KEY, LIFETIME_KEY, MASTERY_KEY, TOURBEST_KEY, GOLDSTAMPS_KEY, CAREERSGONE_KEY, STREAK_KEY, SHOTSTARS_KEY, DAYSHOT_KEY]) {
    try { localStorage.removeItem(k); } catch { /* ignore */ }
  }
}

export function applyProgress(p: Progress) {
  if (typeof localStorage === "undefined") return;
  try {
    if (p.best != null) localStorage.setItem(BEST_KEY, String(p.best));
    if (p.winthropBest != null) localStorage.setItem(WBEST_KEY, String(p.winthropBest));
    if (p.olympusBest != null) localStorage.setItem(OBEST_KEY, String(p.olympusBest));
    if (p.holeBest?.length) localStorage.setItem(HOLEBEST_KEY, JSON.stringify(p.holeBest));
    if (p.courseHoleBest && Object.keys(p.courseHoleBest).length) localStorage.setItem(COURSEHOLEBEST_KEY, JSON.stringify(p.courseHoleBest));
    localStorage.setItem(ACH_KEY, JSON.stringify(p.achievements ?? []));
    localStorage.setItem(HIST_KEY, JSON.stringify((p.history ?? []).slice(-100)));
    if (p.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(p.settings));
    const careers = careersOf(p);
    localStorage.setItem(CAREERS_KEY, JSON.stringify(careers));
    if (careers[0]) localStorage.setItem(CAREER_KEY, JSON.stringify(careers[0])); // legacy mirror
    else localStorage.removeItem(CAREER_KEY);
    localStorage.setItem(COINS_KEY, String(Math.max(0, Math.round(p.coins ?? 0))));
    if (p.daily) localStorage.setItem(DAILY_KEY, JSON.stringify(p.daily));
    localStorage.setItem(OWNED_KEY, JSON.stringify(p.owned ?? []));
    if (p.profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(p.profile));
    if (p.ranked) localStorage.setItem(RANKED_KEY, JSON.stringify(p.ranked));
    if (p.bag?.length) localStorage.setItem(BAG_KEY, JSON.stringify(p.bag));
    if (p.bagSeen?.length) localStorage.setItem(BAGSEEN_KEY, JSON.stringify(p.bagSeen));
    if (p.levelRewarded != null) localStorage.setItem(LEVELREWARD_KEY, String(p.levelRewarded));
    if (p.dailyStars && Object.keys(p.dailyStars).length) localStorage.setItem(DAILYSTARS_KEY, JSON.stringify(trimDailyStars(p.dailyStars)));
    const shotStars = cleanShotStars(p.shotStars);
    if (Object.keys(shotStars).length) localStorage.setItem(SHOTSTARS_KEY, JSON.stringify(shotStars));
    if (p.dailyBests && Object.keys(p.dailyBests).length) localStorage.setItem(DAILYBEST_KEY, JSON.stringify(trimDailyBests(p.dailyBests)));
    if (p.coinsEarned != null) localStorage.setItem(COINSEARNED_KEY, String(Math.max(0, Math.round(p.coinsEarned))));
    if (p.coinsSpent != null) localStorage.setItem(COINSSPENT_KEY, String(Math.max(0, Math.round(p.coinsSpent))));
    if (p.updatedAt != null) localStorage.setItem(UPDATEDAT_KEY, String(p.updatedAt));
    if (p.lifetime) localStorage.setItem(LIFETIME_KEY, JSON.stringify(p.lifetime));
    const mastery = cleanMastery(p.discMastery);
    if (Object.keys(mastery).length) localStorage.setItem(MASTERY_KEY, JSON.stringify(mastery));
    const tourBests = cleanTourBests(p.tourBests);
    if (Object.keys(tourBests).length) localStorage.setItem(TOURBEST_KEY, JSON.stringify(tourBests));
    if (p.goldStamps?.length) localStorage.setItem(GOLDSTAMPS_KEY, JSON.stringify(cleanSeeds(p.goldStamps)));
    const careersGone = cleanTourBests(p.careersGone);
    if (Object.keys(careersGone).length) localStorage.setItem(CAREERSGONE_KEY, JSON.stringify(careersGone));
    if (p.streak) localStorage.setItem(STREAK_KEY, JSON.stringify(normalizeStreak(p.streak)));
  } catch { /* ignore */ }
}

function playedLadder(r: RankedState | null | undefined): RankedState | null {
  return r && (r.rounds > 0 || r.placeEstimates?.length || r.history?.length || r.lastSeasonRp != null) ? r : null;
}

// Combine local + cloud progress, always keeping the *better* result so nothing
// is lost: lower scores win, achievements union, history merges.
export function mergeProgress(a: Progress, b: Progress): Progress {
  const minDefined = (x: number | null, y: number | null) =>
    x == null ? y : y == null ? x : Math.min(x, y);

  const mergeHoles = (x: (number | null)[] | undefined, y: (number | null)[] | undefined) => {
    const len = Math.max(x?.length ?? 0, y?.length ?? 0, 18);
    const out: (number | null)[] = [];
    for (let i = 0; i < len; i++) out[i] = minDefined(x?.[i] ?? null, y?.[i] ?? null);
    return out;
  };
  const holeBest = mergeHoles(a.holeBest, b.holeBest);
  const courseHoleBest: Record<string, (number | null)[]> = {};
  for (const k of new Set([...Object.keys(a.courseHoleBest ?? {}), ...Object.keys(b.courseHoleBest ?? {})])) {
    courseHoleBest[k] = mergeHoles(a.courseHoleBest?.[k], b.courseHoleBest?.[k]);
  }

  const tourBests = cleanTourBests(a.tourBests);
  for (const [seed, best] of Object.entries(cleanTourBests(b.tourBests))) tourBests[seed] = Math.min(best, tourBests[seed] ?? best);

  const achievements = Array.from(new Set([...(a.achievements ?? []), ...(b.achievements ?? [])]));

  const seen = new Set<string>();
  const history: HistoryRow[] = [];
  for (const r of [...(a.history ?? []), ...(b.history ?? [])]) {
    const k = `${r.date}|${r.mode}|${r.total}`;
    if (seen.has(k)) continue;
    seen.add(k);
    history.push(r);
  }
  history.sort((x, y) => x.date - y.date);

  // Most-recent daily-reward state (higher day; break ties by longer streak).
  const da = a.daily ?? null, db = b.daily ?? null;
  const daily = !da ? db : !db ? da : da.day !== db.day ? (da.day > db.day ? da : db) : (da.streak >= db.streak ? da : db);

  // Ranked ladder: keep the most progress — highest lifetime RP, best (lowest)
  // to-par, and most rounds — so nothing is lost across devices. Ranked runs in
  // monthly seasons, so a NEWER season wins the live ladder outright (last season's
  // data is stale); within the same season we field-wise merge as before. Past-
  // season history is always UNIONED so no device ever loses an earned badge.
  // A never-played ladder counts as none: a new device opens on an empty one for
  // THIS month, which would beat last month's cloud season and lose its payout.
  const ra = playedLadder(a.ranked), rb = playedLadder(b.ranked);
  let ranked: RankedState | null;
  if (!ra) ranked = rb ?? a.ranked ?? b.ranked ?? null;
  else if (!rb) ranked = ra;
  else {
    // Union finished-season records, newest first. One season finished on two devices
    // keeps the higher finish, or each device would keep writing back its own.
    const histMap = new Map<number, SeasonRecord>();
    for (const h of [...(rb.history ?? []), ...(ra.history ?? [])]) if (h && typeof h.season === "number" && (histMap.get(h.season)?.rp ?? -1) < (h.rp ?? 0)) histMap.set(h.season, h);
    const history = [...histMap.values()].sort((x, y) => y.season - x.season).slice(0, SEASON_HISTORY_MAX);
    const sa = ra.season ?? 0, sb = rb.season ?? 0;
    ranked = sa !== sb
      ? { ...(sa > sb ? ra : rb), history } // newer live ladder wins, but keep all history
      : {
          rp: Math.max(ra.rp ?? 0, rb.rp ?? 0),
          bestToPar: ra.bestToPar == null ? rb.bestToPar : rb.bestToPar == null ? ra.bestToPar : Math.min(ra.bestToPar, rb.bestToPar),
          rounds: Math.max(ra.rounds ?? 0, rb.rounds ?? 0),
          streak: Math.max(ra.streak ?? 0, rb.streak ?? 0),
          bestStreak: Math.max(ra.bestStreak ?? 0, rb.bestStreak ?? 0),
          wins: Math.max(ra.wins ?? 0, rb.wins ?? 0),
          podiums: Math.max(ra.podiums ?? 0, rb.podiums ?? 0),
          // Placement: once placed on either device, stay placed; otherwise keep the
          // further-along placement progress (more calibration rounds banked).
          placed: !!(ra.placed || rb.placed),
          placeEstimates: (ra.placeEstimates?.length ?? 0) >= (rb.placeEstimates?.length ?? 0) ? (ra.placeEstimates ?? []) : (rb.placeEstimates ?? []),
          season: sa,
          lastSeasonRp: ra.lastSeasonRp ?? rb.lastSeasonRp ?? null,
          history,
        };
  }

  // Coins as a loss-free CRDT: reconcile monotonic earned + spent totals (each
  // max-merged) and derive balance = earned − spent. This neither restores spent
  // coins (the old `Math.max(coins)` exploit: spend on one device, re-sync, get
  // them back) nor drops coins earned offline on another device. Legacy rows
  // without the totals fall back to treating the stored balance as "earned".
  const coinsEarned = Math.max(a.coinsEarned ?? a.coins ?? 0, b.coinsEarned ?? b.coins ?? 0);
  const coinsSpent = Math.max(a.coinsSpent ?? 0, b.coinsSpent ?? 0);
  const coins = Math.max(0, coinsEarned - coinsSpent);

  // Newer device wins for single-value preferences (settings/profile/bag), by
  // last-change time — so an offline edit isn't silently clobbered by a stale
  // cloud row (the old "cloud always wins" rule lost local edits). Ties prefer
  // cloud (b) for back-compat with rows that predate the timestamp.
  const ua = a.updatedAt ?? 0, ub = b.updatedAt ?? 0;
  const newer = ua > ub ? a : b; // strictly-newer local wins; tie → cloud (b)
  const older = newer === a ? b : a;
  const updatedAt = Math.max(ua, ub);

  const careersGone = cleanTourBests(a.careersGone);
  for (const [seed, n] of Object.entries(cleanTourBests(b.careersGone))) careersGone[seed] = Math.max(n, careersGone[seed] ?? 0);
  const careers = mergeCareers(careersOf(a), careersOf(b), careersGone);

  // Daily-Challenge stars: per-day max, so a better run on either device wins
  // that day and nothing earned is ever lost.
  const dailyStars: Record<string, number> = {};
  for (const d of new Set([...Object.keys(a.dailyStars ?? {}), ...Object.keys(b.dailyStars ?? {})])) {
    dailyStars[d] = Math.max(a.dailyStars?.[d] ?? 0, b.dailyStars?.[d] ?? 0);
  }

  const shotStars = cleanShotStars(a.shotStars);
  const yearStart = mergeYearStart(a, b);
  for (const [id, n] of Object.entries(cleanShotStars(b.shotStars))) shotStars[id] = Math.max(n, shotStars[id] ?? 0);

  // Daily bests: per-day lowest to-par, so a finished Daily on either device
  // counts toward the streak and the better score wins.
  const dailyBests: Record<string, number> = {};
  for (const d of new Set([...Object.keys(a.dailyBests ?? {}), ...Object.keys(b.dailyBests ?? {})])) {
    dailyBests[d] = minDefined(a.dailyBests?.[d] ?? null, b.dailyBests?.[d] ?? null)!;
  }

  // A device that hadn't synced may have spent a freeze on a day played on the other one:
  // the union shows that day was played, so the freeze comes back.
  const played = finishedDailyDays(dailyBests, dailyStars);
  const streak = mergeStreak(a.streak && normalizeStreak(a.streak), b.streak && normalizeStreak(b.streak));

  return {
    best: minDefined(a.best, b.best),
    winthropBest: minDefined(a.winthropBest, b.winthropBest),
    olympusBest: minDefined(a.olympusBest ?? null, b.olympusBest ?? null),
    holeBest,
    courseHoleBest,
    achievements,
    history: history.slice(-100),
    settings: newer.settings ?? older.settings,
    career: careers[0],
    careers,
    careersGone,
    coins,
    coinsEarned,
    coinsSpent,
    updatedAt,
    daily,
    owned: Array.from(new Set([...(a.owned ?? []), ...(b.owned ?? [])])),
    profile: newer.profile ?? older.profile,
    ranked,
    // Bag is a curated choice — keep the newer device's (non-empty) layout; the
    // component re-reconciles against unlocks after merge. Seen-set unions so a
    // disc already processed on one device isn't re-auto-added on another.
    bag: (newer.bag?.length ? newer.bag : older.bag) ?? [],
    bagSeen: Array.from(new Set([...(a.bagSeen ?? []), ...(b.bagSeen ?? [])])),
    // Highest resolved level-up draft — keep the further-along device's.
    levelRewarded: a.levelRewarded == null ? b.levelRewarded : b.levelRewarded == null ? a.levelRewarded : Math.max(a.levelRewarded, b.levelRewarded),
    dailyStars: trimDailyStars(dailyStars),
    shotStars,
    dailyBests: trimDailyBests(dailyBests),
    // Lifetime counters: larger wins per field (a round played on both devices
    // before a sync is counted once, never twice).
    lifetime: a.lifetime || b.lifetime
      ? { rounds: Math.max(a.lifetime?.rounds ?? 0, b.lifetime?.rounds ?? 0), aces: Math.max(a.lifetime?.aces ?? 0, b.lifetime?.aces ?? 0), ...(yearStart && { yearStart }) }
      : undefined,
    discMastery: mergeMastery(a.discMastery, b.discMastery),
    tourBests,
    goldStamps: [...new Set([...cleanSeeds(a.goldStamps), ...cleanSeeds(b.goldStamps)])],
    streak: streak && { ...streak, frozenDays: streak.frozenDays.filter((d) => !played.has(d)) },
  };
}
