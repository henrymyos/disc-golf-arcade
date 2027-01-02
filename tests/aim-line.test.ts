import { describe, expect, it } from "vitest";
import { drawAimLine } from "@/components/game/draw";

// 2 px steps, shorter than one 4 px dash: a slow throw.
const pts = Array.from({ length: 20 }, (_, i) => ({ x: 0, y: -2 * i }));

// Records where in the dash pattern each stroke starts.
function fakeCtx() {
  const offsets: number[] = [];
  const ctx = {
    lineDashOffset: 0, save() {}, restore() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() { offsets.push(this.lineDashOffset); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, offsets };
}

describe("drawAimLine", () => {
  it("carries the dashes on from one segment to the next, so the gaps show", () => {
    const { ctx, offsets } = fakeCtx();
    drawAimLine(ctx, pts, 0, 10, { color: "#ffffff", dash: [4, 4] });
    expect(offsets).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16]);
  });
});
