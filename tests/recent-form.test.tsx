import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecentForm } from "../components/panels/StatsPanel";

const round = (over: number) => ({ scores: [3 + over, 3], pars: [3, 3] });
const text = (n: number[]) => renderToStaticMarkup(<RecentForm rounds={n.map(round)} />);

describe("Stats: recent form", () => {
  it("waits for three rounds", () => expect(text([1, 2])).toBe(""));
  it("compares the last five with the ones before, 20 rounds at most", () => {
    const html = text([99, ...Array(15).fill(2), -1, -1, 0, -1, -2]);
    expect(html).toContain("Last 20 rounds");
    expect(html.replace(/<[^>]+>/g, "")).toContain("Last 5: -1 a round · before that: +2");
  });
  it("shows one average until there is something to compare", () => {
    expect(text([1, 0, 1, 0]).replace(/<[^>]+>/g, "")).toContain("Average: +0.5 a round");
  });
});
