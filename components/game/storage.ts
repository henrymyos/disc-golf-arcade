import { isProTourSeed, type Mode, type Vec } from "@/lib/discgolf/engine";
import type { StartSignal } from "./online";
import { GHOST_PREFIX, courseHoleBestKey } from "@/lib/progress";

// ── Resume an interrupted round. A plain solo round (not practice /
// online / tournament / challenge) is deterministic from its seed, so the only
// state worth keeping is the seed, the completed-hole scores, and the bag. On
// the title screen this offers "Resume" and reconstructs the round exactly. ──
export const RESUME_KEY = "discgolf.resume.v1";
export const TOURNBEST_KEY = "discgolf.tournplaces.v1"; // best finishing place per tournament (by id)
export const ENTRY_KEY = "discgolf.entry.v1"; // "offline" | "auth" — which front-door choice was made
// Your finishing place (1..field) in each of the current placement run's rounds,
// so the Ranked placement tracker can color each dot green (top 2) / gray (3rd) /
// red (bottom 2). Reset when a fresh run's first round lands. Device-local: it's
// just the current calibration's UI, not synced ranked progress.
export const PLACEMARKS_KEY = "discgolf.placemarks.v1";
export function readPlaceMarks(): (number | null)[] {
  try {
    const a = JSON.parse(localStorage.getItem(PLACEMARKS_KEY) || "null");
    return Array.isArray(a) ? a.map((n) => (typeof n === "number" ? n : null)) : [null, null, null];
  } catch { return [null, null, null]; }
}
// Everyone's first placement round is played against a mid-Silver field; every
// round after re-centers on your running projection. So placement always starts
// from the same rung and climbs (or falls) based on how you do.
export const PLACEMENT_START_RP = 700;
// paths / discs: every throw of the finished holes, which the stats, Disc Mastery, goals and ghost
// are counted from. Missing on rounds saved before 2026-12-26 or when storage was too full for them.
export type ResumeSnap = { v: 1; mode: Mode; seed: number; scores: number[]; paths?: Vec[][][]; discs?: string[][] };
export function writeResume(snap: ResumeSnap) {
  const tenth = (n: number) => Math.round(n * 10) / 10;
  const paths = snap.paths?.map((hole) => hole.map((path) => path.map((pt) => ({ x: tenth(pt.x), y: tenth(pt.y) }))));
  try { localStorage.setItem(RESUME_KEY, JSON.stringify({ ...snap, paths })); }
  catch {
    // Full: the holes played matter more than their throws.
    try { localStorage.setItem(RESUME_KEY, JSON.stringify({ ...snap, paths: undefined, discs: undefined })); } catch { /* ignore */ }
  }
}
const isThrows = (paths: unknown, discs: unknown, holes: number) =>
  Array.isArray(paths) && Array.isArray(discs) && paths.length === holes && discs.length === holes &&
  paths.every((hole) => Array.isArray(hole) && hole.every((path) => Array.isArray(path) && path.every((pt) => Number.isFinite(pt?.x) && Number.isFinite(pt?.y)))) &&
  discs.every((hole) => Array.isArray(hole) && hole.every((key) => typeof key === "string"));
export function holesForMode(mode: Mode): number {
  return mode === "daily" || mode === "academy" ? 9 : 18;
}
export function readResume(): ResumeSnap | null {
  try {
    const r = JSON.parse(localStorage.getItem(RESUME_KEY) || "null");
    if (!r || r.v !== 1 || !Array.isArray(r.scores)) return null;
    if (r.mode !== "course" && r.mode !== "winthrop" && r.mode !== "olympus" && r.mode !== "tour" && r.mode !== "daily") return null;
    // Nothing played yet, or already finished — not resumable.
    if (r.scores.length === 0 || r.scores.length >= holesForMode(r.mode)) return null;
    return isThrows(r.paths, r.discs, r.scores.length) ? r : { ...r, paths: undefined, discs: undefined };
  } catch {
    return null;
  }
}

// Persist the current online lobby so a reload / relaunch (or the OS killing the
// PWA) can rejoin it instead of dumping you back on the title screen. Ephemeral:
// only honored for a couple of hours, and cleared the moment you leave.
export const LOBBY_KEY = "discgolf.lobby.v1";
export const LOBBY_TTL = 2 * 60 * 60 * 1000; // 2h — don't reopen a stale lobby
export type LobbySnap = { code: string; name: string; isHost: boolean; mode: Mode; seed?: number; courseKey: string; courseLabel: string; ts: number; card?: { start: StartSignal; scores: number[] } };
export function readLobbySession(): LobbySnap | null {
  try {
    const s = JSON.parse(localStorage.getItem(LOBBY_KEY) || "null");
    if (!s || typeof s.code !== "string" || typeof s.name !== "string") return null;
    if (Date.now() - (s.ts ?? 0) > LOBBY_TTL) return null;
    return s as LobbySnap;
  } catch { return null; }
}
export function writeLobbySession(s: Omit<LobbySnap, "ts">) {
  try { localStorage.setItem(LOBBY_KEY, JSON.stringify({ ...s, ts: Date.now() })); } catch { /* ignore */ }
}
// Your card in the online round being played, so a reload goes on from there instead of hole 1.
export function saveLobbyCard(start: StartSignal, scores: number[]) {
  const s = readLobbySession();
  if (s) writeLobbySession({ ...s, card: { start, scores } });
}
export function lobbyCard(start: StartSignal): number[] {
  const c = readLobbySession()?.card;
  return c?.start.seed === start.seed && c.start.mode === start.mode && c.start.at === start.at && Array.isArray(c.scores) ? c.scores : [];
}
export function clearLobbySession() {
  try { localStorage.removeItem(LOBBY_KEY); } catch { /* ignore */ }
}

// ── Best-round ghost: every flight path of your record round on a course that is
// the same each time (the three home courses and the Pro Tour stops). ──
export function ghostKey(mode: Mode, seed: number): string | null {
  if (mode === "tour" && !isProTourSeed(seed)) return null; // a random layout: it won't be played again
  const course = mode === "course" ? mode : courseHoleBestKey(mode, seed);
  return course && GHOST_PREFIX + course;
}
export function readGhost(mode: Mode, seed: number): Vec[][][] | null {
  const key = ghostKey(mode, seed);
  if (!key) return null;
  try {
    const g = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(g) ? g : null;
  } catch { return null; }
}
// Every third point is plenty for a faint line, and keeps storage small.
export function saveGhost(mode: Mode, seed: number, paths: Vec[][][]) {
  const key = ghostKey(mode, seed);
  if (!key) return;
  const thin = paths.map((hole) => hole.map((path) => path.filter((_, i) => i % 3 === 0 || i === path.length - 1).map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }))));
  try { localStorage.setItem(key, JSON.stringify(thin)); } catch { /* ignore */ }
}
