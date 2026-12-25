// ── First-visit tutorial: one calm practice hole with coach cards that light
// up each real control in turn. Practice rounds never touch history, bests,
// streaks, the Daily or leaderboards, so the lesson records nothing. ──
import { buildRound, withWindMph, type Hole } from "./engine";

export const TUTORIAL_SEEN_KEY = "dga.tutorialSeen"; // "1" once it has started on this device

// A short, straight, dry academy par 3 (the parkable First Tee pick) with a
// light breeze so the wind step has an arrow to point at.
export function tutorialHole(): Hole {
  return withWindMph(buildRound(4, "academy", 0.6)[2], 6);
}

export type TutorialTarget = "board" | "disc" | "angle" | "stance" | "wind";
export type TutorialStep = { id: string; title: string; body: string; target?: TutorialTarget; waitFor?: "throw" | "holed" };

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: "welcome", title: "Welcome to Disc Golf Arcade", body: "Get the disc in the basket in as few throws as you can. This one-hole lesson takes about a minute." },
  { id: "disc", title: "Pick a disc", body: "Drivers fly farthest, midranges go in between, putters fly short and straight. The game picks one for the distance; tap another to switch.", target: "disc" },
  { id: "angle", title: "Choose your line", body: "Hyzer and anny bend the disc opposite ways. Flat flies the disc's own path. Your aim line bends to match.", target: "angle" },
  { id: "stance", title: "Shot type", body: "Backhand or forehand. A forehand curves the opposite way to a backhand.", target: "stance" },
  { id: "wind", title: "Check the wind", body: "The arrow under the map shows which way the wind blows. Stronger wind pushes the disc more.", target: "wind" },
  { id: "throw", title: "Throw it", body: "Press anywhere on the course (not just the disc) and drag back like a slingshot. Farther = more power. Let go to throw, or drag back to the start to cancel.", target: "board", waitFor: "throw" },
  { id: "finish", title: "Finish the hole", body: "Throw again from where it landed until it's in the basket. Up close the game hands you a putter.", target: "board", waitFor: "holed" },
  { id: "done", title: "You're ready!", body: "Try today's Daily next. How to Play (under Practice) replays this lesson any time." },
];

/** Starts on its own only for a brand-new, signed-out visitor who isn't
 *  arriving on a challenge, replay or account link. */
export function shouldAutoStartTutorial(p: { seen: boolean; signedIn: boolean; roundsPlayed: number; search: string; hash: string }): boolean {
  if (p.seen || p.signedIn || p.roundsPlayed > 0 || p.hash.length > 1) return false;
  const q = new URLSearchParams(p.search);
  return !["ch", "rp", "join", "holesheet"].some((k) => q.has(k));
}

/** supabase-js keeps a signed-in session under `sb-<project>-auth-token`. */
export function hasAuthSession(s: Pick<Storage, "length" | "key">): boolean {
  for (let i = 0; i < s.length; i++) if (/^sb-.+-auth-token$/.test(s.key(i) ?? "")) return true;
  return false;
}
