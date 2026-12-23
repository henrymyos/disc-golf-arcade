import { afterEach, describe, expect, it, vi } from "vitest";
import { ghostKey, readGhost, saveGhost } from "../components/game/storage";
import { clearLocalProgress } from "../lib/progress";

const TOUR = 539410433; // the first Pro Tour course
const line = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i + 0.4, y: i * 2 }));

// Keys are own properties, as in a browser, so Object.keys(localStorage) lists them.
function fakeStorage() {
  const s: Record<string, string> = {};
  const fn = (name: string, value: unknown) => Object.defineProperty(s, name, { value });
  fn("getItem", (k: string) => s[k] ?? null);
  fn("setItem", (k: string, v: string) => { s[k] = v; });
  fn("removeItem", (k: string) => { delete s[k]; });
  vi.stubGlobal("localStorage", s);
}
afterEach(() => vi.unstubAllGlobals());

describe("best-round ghost", () => {
  it("has one per course that never changes, and keeps the keys older saves used", () => {
    expect(ghostKey("course", 7)).toBe("discgolf.ghost.course");
    expect(ghostKey("winthrop", 7)).toBe("discgolf.ghost.winthrop");
    expect(ghostKey("tour", TOUR)).toBe(`discgolf.ghost.tour-${TOUR}`);
    expect(ghostKey("tour", 12345)).toBeNull(); // a random layout
    expect(ghostKey("daily", 7)).toBeNull();
  });

  it("comes back thinned, with each flight's end kept", () => {
    fakeStorage();
    saveGhost("tour", TOUR, [[], [line(11)]]);
    const g = readGhost("tour", TOUR)!;
    expect(g[0]).toEqual([]);
    expect(g[1][0].map((p) => p.x)).toEqual([0, 3, 6, 9, 10]);
    expect(readGhost("course", 1)).toBeNull();
  });

  it("is gone after signing out", () => {
    fakeStorage();
    saveGhost("tour", TOUR, [[line(4)]]);
    saveGhost("course", 1, [[line(4)]]);
    clearLocalProgress();
    expect(Object.keys(localStorage)).toEqual([]);
  });
});
