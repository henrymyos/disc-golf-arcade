import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readResume, writeResume, RESUME_KEY, type ResumeSnap } from "@/components/game/storage";

const snap: ResumeSnap = {
  v: 1, mode: "course", seed: 5, scores: [3, 4],
  paths: [[[{ x: 1.04, y: 2 }, { x: 9.96, y: 8 }]], []], discs: [["wraith"], []],
};
let mem: Map<string, string>, room: number;
beforeEach(() => {
  mem = new Map(); room = Infinity;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { if (v.length > room) throw new Error("full"); mem.set(k, v); },
  });
});
afterEach(() => vi.unstubAllGlobals());

it("a left round keeps its throws, to a tenth of a pixel", () => {
  writeResume(snap);
  expect(readResume()).toEqual({ ...snap, paths: [[[{ x: 1, y: 2 }, { x: 10, y: 8 }]], []] });
});

it("keeps the scores when storage has no room for the throws", () => {
  room = 80;
  writeResume(snap);
  expect(readResume()).toMatchObject({ scores: [3, 4], seed: 5 });
  expect(readResume()?.paths).toBeUndefined();
});

it("a save from before throws were kept, or with broken ones, still resumes", () => {
  for (const extra of [{}, { paths: [[]], discs: [[]] }, { paths: [[[null]], []], discs: [[], []] }, { paths: snap.paths, discs: [[1], []] }]) {
    mem.set(RESUME_KEY, JSON.stringify({ v: 1, mode: "course", seed: 5, scores: [3, 4], ...extra }));
    const r = readResume();
    expect(r?.scores).toEqual([3, 4]);
    expect(r?.paths).toBeUndefined();
  }
});
