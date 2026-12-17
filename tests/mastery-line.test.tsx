import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MasteryLine } from "../components/panels/BagPanels";

const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

describe("results mastery line", () => {
  it("a tier reached gets its own line with that disc's coins, above the per-disc points", () => {
    const html = renderToStaticMarkup(h(MasteryLine, { gains: [
      { key: "aviar", gained: 12, points: 60, tierUp: null },
      { key: "buzzz", gained: 30, points: 760, tierUp: 2 },
    ] }));
    const t = text(html);
    expect(html.match(/data-testid="mastery-tierup"/g)).toHaveLength(1);
    expect(t).toContain("Buzzz reached Gold · +500");
    expect(t.indexOf("reached")).toBeLessThan(t.indexOf("Mastery"));
    expect(t).toContain("Mastery Buzzz +30 · Aviar +12");
  });

  it("jumping two tiers pays both; Diamond names the title instead of coins", () => {
    const two = text(renderToStaticMarkup(h(MasteryLine, { gains: [{ key: "aviar", gained: 250, points: 320, tierUp: 1 }] })));
    expect(two).toContain("Aviar reached Silver · +450");
    const dia = text(renderToStaticMarkup(h(MasteryLine, { gains: [{ key: "aviar", gained: 20, points: 1510, tierUp: 3 }] })));
    expect(dia).toContain("Aviar reached Diamond · Aviar Master");
  });
});
