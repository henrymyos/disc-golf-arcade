import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlacementReveal } from "../components/panels/RankedPanel";
import { applyPlacementRound, type PlacementResult, type RankedState } from "../lib/discgolf/ranked";

describe("placement reveal", () => {
  it("is a labelled modal dialog, so screen readers announce it over the round results", () => {
    let state: RankedState | null = null;
    let result: PlacementResult | undefined;
    for (let i = 0; i < 3; i++) ({ state, result } = applyPlacementRound(state, 2, 8, -3));
    expect(result?.placed).toBe(true);
    const html = renderToStaticMarkup(h(PlacementReveal, { result: result!, marks: [2, 2, 2], onClose: () => {} }));
    expect(html).toMatch(/role="dialog" aria-modal="true" aria-labelledby="placement-title"/);
    expect(html).toContain('id="placement-title"');
    expect(html).toMatch(/<button[^>]*data-dismiss[^>]*>Continue<\/button>/); // Esc closes it (MENU_CLOSE)
  });
});
