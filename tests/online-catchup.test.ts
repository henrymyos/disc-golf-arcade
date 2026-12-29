import { describe, expect, it } from "vitest";
import { catchUpMessages, isRepeatStart } from "@/components/game/online";

const started = { seed: 42, mode: "winthrop" as const };
const card = { name: "Sam", scores: [3, 2], total: 5, thru: 2 };

describe("a player who joins an online round late", () => {
  it("gets the start signal first, then this player's card", () => {
    const sent = catchUpMessages(started, "me", card);
    expect(sent.map((m) => m.event)).toEqual(["start", "score"]);
    expect(sent[0].payload).toEqual(started);
    expect(sent[1].payload).toEqual({ id: "me", ...card });
  });
  it("gets no empty card from someone still on hole 1, and nothing before the start", () => {
    expect(catchUpMessages(started, "me", { ...card, scores: [], total: 0, thru: 0 })).toHaveLength(1);
    expect(catchUpMessages(null, "me", card)).toEqual([]);
  });
});

describe("a rematch in the same lobby", () => {
  const first = { seed: 7, mode: "tour" as const, at: 1000 };
  it("starts on the same course, whose seed never changes", () => {
    expect(isRepeatStart(null, first)).toBe(false);
    expect(isRepeatStart(first, { ...first, at: 2000 })).toBe(false);
  });
  it("ignores a re-sent start, and an old round from someone who missed the rematch", () => {
    expect(isRepeatStart(first, first)).toBe(true);
    expect(isRepeatStart({ ...first, at: 2000 }, { ...first, seed: 9 })).toBe(true);
  });
  it("still goes by the seed with a friend on an older version", () => {
    expect(isRepeatStart(first, { seed: 7, mode: "tour" })).toBe(true);
    expect(isRepeatStart(first, { seed: 8, mode: "tour" })).toBe(false);
  });
});
