import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPending, queuePost, readPending, type PendingPost } from "../lib/leaderboard/pending";
import { clearLocalProgress } from "../lib/progress";
import { RESERVED_NAME_ERROR } from "../lib/leaderboard/server-core";

const box = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const now = Date.now();
const post = (course: string, strokes: number, more: Partial<PendingPost> = {}): PendingPost => ({ course, strokes, at: now, ...more });
const guest = { accountName: "", choice: { kind: "name" as const, name: "Ann" }, getToken: async () => null };
const courses = (s: ReturnType<typeof box>) => readPending(s).map((p) => `${p.course}:${p.strokes}`);

afterEach(() => vi.unstubAllGlobals());

describe("rounds finished offline", () => {
  it("keeps the best score per board and forgets week-old ones", () => {
    const s = box();
    queuePost(s, post("daily-1", 30)); queuePost(s, post("daily-1", 28)); queuePost(s, post("daily-1", 33));
    queuePost(s, post("olympus", 60, { at: now - 8 * 86_400_000 }));
    expect(courses(s)).toEqual(["daily-1:28"]);
  });
  it("keeps the highest minigame score", () => {
    const s = box();
    for (const made of [4, 9, 6]) queuePost(s, post("putt", -made));
    expect(courses(s)).toEqual(["putt:-9"]);
  });
  it("says so when the browser can't keep one", () => {
    expect(queuePost({ ...box(), setItem: () => { throw new Error("full"); } }, post("daily-1", 30))).toBe(false);
  });
  it("posts them once online, under the name the player picked", async () => {
    const s = box(), sent: string[] = [];
    queuePost(s, post("daily-1", 28)); queuePost(s, post("weekly-9-1", 55, { week: 9, scores: [3] }));
    const done = await flushPending(s, guest, async (p, name) => { sent.push(`${name} ${p.course} ${p.week ?? ""}`); return { ok: true }; });
    expect(sent).toEqual(["Ann daily-1 ", "Ann weekly-9-1 9"]);
    expect([...done]).toEqual([["daily-1", "Ann"], ["weekly-9-1", "Ann"]]);
    expect(courses(s)).toEqual([]);
  });
  it("keeps everything while there's still no signal, or the server says wait", async () => {
    for (const answer of [async () => { throw new TypeError("Failed to fetch"); }, async () => ({ ok: false, error: "You're saving scores too fast — give it a minute." })]) {
      const s = box(); let tries = 0;
      queuePost(s, post("daily-1", 28)); queuePost(s, post("daily-2", 29));
      await flushPending(s, guest, () => { tries++; return answer(); });
      expect(tries).toBe(1);
      expect(courses(s)).toHaveLength(2);
    }
  });
  it("drops a score the server will never take and carries on", async () => {
    const s = box(), answers = ["This week's Tour Stop has closed.", "Invalid score", RESERVED_NAME_ERROR];
    for (const i of [1, 2, 3, 4]) queuePost(s, post(`daily-${i}`, 28));
    const done = await flushPending(s, guest, async () => { const error = answers.shift(); return error ? { ok: false, error } : { ok: true }; });
    expect([...done.keys()]).toEqual(["daily-4"]);
    expect(courses(s)).toEqual([]);
  });
  it("never posts an account's round as a guest", async () => {
    const s = box();
    queuePost(s, post("daily-1", 28, { uid: "a" }));
    expect((await flushPending(s, guest, async () => ({ ok: true }))).size).toBe(0);
    expect(courses(s)).toHaveLength(1);
  });
  it("keeps them through a sign-out, and each posts only as whoever played it", async () => {
    const s = box(), sent: string[] = [];
    vi.stubGlobal("localStorage", s);
    queuePost(s, post("daily-1", 28, { uid: "a" })); queuePost(s, post("daily-1", 31));
    clearLocalProgress();
    const as = (uid: string) => ({ ...guest, uid, accountName: uid.toUpperCase(), getToken: async () => `token-${uid}` });
    for (const who of [as("b"), guest, as("a")])
      await flushPending(s, who, async (p, name, token) => { sent.push(`${name} ${p.strokes} ${token}`); return { ok: true }; });
    expect(sent).toEqual(["Ann 31 null", "A 28 token-a"]);
    expect(courses(s)).toEqual([]);
  });
});
