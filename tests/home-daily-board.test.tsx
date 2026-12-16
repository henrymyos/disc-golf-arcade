import { describe, expect, it, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/actions/arcade", () => ({ getArcadeLeaderboard: vi.fn(async () => []), getWeeklyLeaderboard: vi.fn(async () => []) }));

const { DailyBoardPreview } = await import("../components/menu/WeeklyBoardPreview");
const { LeaderboardPanel } = await import("../components/panels/LeaderboardPanel");
const { buildRound, dailySeed } = await import("../lib/discgolf/engine");

describe("home Daily board", () => {
  it("names today's Daily with its par, reserves n rows, and links to the full board", () => {
    const par = buildRound(dailySeed(), "daily").reduce((s, x) => s + x.par, 0);
    const html = renderToStaticMarkup(h(DailyBoardPreview, { n: 3, onOpen: () => {} }));
    expect(html).toContain('data-testid="home-daily-board"');
    expect(html).toContain("Today&#x27;s Daily · top 3");
    expect(html).toContain(`Par ${par}`);
    expect(html).toContain("min-height:108px");
    expect(html).toMatch(/<button[^>]*min-h-11[^>]*>Full Daily board ›<\/button>/);
  });
  it("Full Daily board opens the Leaderboards panel on the Daily, otherwise the weekly board", () => {
    const daily = renderToStaticMarkup(h(LeaderboardPanel, { onClose: () => {}, initialDaily: true }));
    const plain = renderToStaticMarkup(h(LeaderboardPanel, { onClose: () => {} }));
    expect(daily).toContain("Today&#x27;s course");
    expect(plain).not.toContain("Today&#x27;s course");
    expect(plain).toContain("This week");
  });
});
