// Rounds that finished without a connection: kept on this device and posted to
// their board once there is one (the game itself plays offline).

import { PENDING_KEY } from "../progress";
import { postRoundResult, type Who, type SendResult } from "./post";
import { RESERVED_NAME_ERROR } from "./server-core";

const MAX_PENDING = 20;
const MAX_AGE_MS = 7 * 86_400_000;

// `week` + `scores`: a Weekly Tour Stop card. `uid`: the account whose round it was (none:
// a guest), so it only ever posts as them, even after someone else used this device.
// A minigame's score is kept as a minus number, so the lowest is the best on every board.
export type PendingPost = { course: string; strokes: number; uid?: string; at: number; week?: number; scores?: number[] };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readPending(storage: StorageLike, now = Date.now()): PendingPost[] {
  try {
    const v = JSON.parse(storage.getItem(PENDING_KEY) || "[]");
    return Array.isArray(v) ? v.filter((p) => typeof p?.course === "string" && Number.isFinite(p.strokes) && now - p.at < MAX_AGE_MS) : [];
  } catch { return []; }
}
function write(storage: StorageLike, posts: PendingPost[]) {
  if (posts.length) storage.setItem(PENDING_KEY, JSON.stringify(posts));
  else storage.removeItem(PENDING_KEY);
}

// One round per board: boards keep a player's best, so only the lowest score matters.
// False when the browser can't store it.
export function queuePost(storage: StorageLike, post: PendingPost): boolean {
  const all = readPending(storage, post.at);
  const same = (p: PendingPost) => p.course === post.course && p.uid === post.uid;
  if (all.some((p) => same(p) && p.strokes <= post.strokes)) return true;
  try { write(storage, [...all.filter((p) => !same(p)), post].slice(-MAX_PENDING)); return true; } catch { return false; }
}

let flushing = false;
// Posts what's waiting, oldest first; resolves to the boards that took their score and the
// name it went up under. Stops at the first failure that may pass (no signal, rate limit,
// sign-in still loading) and keeps the rest; a score the server will never take is dropped.
export async function flushPending(
  storage: StorageLike,
  who: Omit<Who, "signedIn"> & { uid?: string },
  submit: (post: PendingPost, name: string, token: string | null) => SendResult,
): Promise<Map<string, string>> {
  const posted = new Map<string, string>();
  if (flushing) return posted;
  flushing = true;
  try {
    for (const post of readPending(storage).filter((p) => p.uid === who.uid)) {
      const out = await postRoundResult(post, { ...who, signedIn: !!who.uid }, (name, _s, _c, token) => submit(post, name, token));
      if (out.status === "posted") posted.set(post.course, out.as);
      else if (out.status !== "error" || !(/^Invalid|has closed/.test(out.error) || out.error === RESERVED_NAME_ERROR)) break;
      write(storage, readPending(storage).filter((p) => !(p.course === post.course && p.uid === post.uid && p.at === post.at)));
    }
  } catch { /* still offline: they stay for the next try */ }
  finally { flushing = false; }
  return posted;
}
