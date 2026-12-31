import { describe, it, expect } from "vitest";
import { roundLayout } from "../lib/discgolf/layout";

describe("roundLayout", () => {
  it.each([[1024, 768], [1280, 800], [1440, 900], [1366, 768], [1920, 1080], [1100, 650]])(
    "%ix%i: three columns, and the board is never narrower than the single column", (w, h) => {
      const l = roundLayout(w, h);
      expect(l.sides).toBe(true);
      expect(l.sidesBoardW).toBeGreaterThanOrEqual(l.singleBoardW);
    });
  it("1024x768 keeps the side columns flexible (board 537px, was 378px)", () => {
    const l = roundLayout(1024, 768);
    expect(l.left + l.right).toBeLessThanOrEqual(460);
    expect(Math.round(l.sidesBoardW)).toBe(537);
    expect(Math.round(l.singleBoardW)).toBe(421);
  });
  it("portrait tablets and phones stay single-column", () => {
    expect(roundLayout(1024, 1366).sides).toBe(false);
    expect(roundLayout(390, 844).sides).toBe(false);
    expect(roundLayout(820, 1180).sides).toBe(false);
    for (const [w, h] of [[1024, 1366], [390, 844], [820, 1180], [320, 568]]) expect(roundLayout(w, h).beside).toBe(false);
  });
  it.each([[844, 390], [667, 375], [568, 320], [932, 430]])("%ix%i (a phone held sideways): the controls go beside the board", (w, h) => {
    expect(roundLayout(w, h)).toMatchObject({ sides: false, beside: true });
  });
  it("never both", () => expect(roundLayout(1440, 900)).toMatchObject({ sides: true, beside: false }));
});
