import { describe, expect, it } from "vitest";
import { catchUpMessages, isRepeatStart, roundOver, stillPlaying } from "@/components/game/online";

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

describe("who is still playing, seen from the lobby", () => {
  const players = [{ id: "me", name: "Me", host: true }, { id: "sam", name: "Sam", host: false }, { id: "new", name: "New", host: false }];
  const done = { ...card, thru: 18 };
  it("names the hole of friends who haven't finished, even before their first card", () => {
    expect(stillPlaying(players, { me: done, sam: card }, 18)).toEqual({ sam: 3, new: 1 });
  });
  it("says nothing once everyone is in, or before the first round", () => {
    expect(stillPlaying(players, { me: done, sam: done, new: done }, 18)).toEqual({});
    expect(stillPlaying(players, {}, 18)).toEqual({});
  });
});

describe("a friend who joins between rounds", () => {
  const two = [{ id: "me", name: "Me", host: true }, { id: "sam", name: "Sam", host: false }];
  const done = { ...card, thru: 18 };
  it("waits for the next round once every card is full", () => {
    expect(roundOver(two, { me: done, sam: done }, 18)).toBe(true);
    expect(stillPlaying([...two, { id: "new", name: "New", host: false, waiting: true }], { me: done, sam: done }, 18)).toEqual({});
  });
  it("is sent out while someone plays on, is still on hole 1, or dropped out and may be coming back", () => {
    expect(roundOver(two, { me: done, sam: card }, 18)).toBe(false);
    expect(roundOver(two, { me: done }, 18)).toBe(false);
    expect(roundOver([two[0]], { me: done, sam: card }, 18)).toBe(false);
  });
});
