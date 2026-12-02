import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DailyCard } from "../components/menu/DailyCard";
import type { Goal } from "../lib/discgolf/goals";

const goal: Goal = { id: "stars", kind: "daily", emoji: "⭐", title: "Earn today's Daily stars", detail: "0/3 stars", progress: 0.5 };
const base = { stars: 1, best: -2, streak: 3, freezes: 1, onPlay: () => {}, goal: null as Goal | null };
const card = (props: Partial<Parameters<typeof DailyCard>[0]>) =>
  renderToStaticMarkup(h(DailyCard, { ...base, ...props }));

describe("home Daily card", () => {
  it("one play button carrying stars, today's best and the Daily streak", () => {
    const html = card({});
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain("Play today&#x27;s Daily");
    expect(html).toContain("Best today -2");
    expect(html).toContain('aria-label="Daily streak 3 days"');
    expect(html).toContain('aria-label="1 of 3 stars today"');
  });
  it("no 🎁 claim button; held freezes show as ❄×N; a streak note replaces the goal line", () => {
    const html = card({ goal });
    expect(html).not.toContain("🎁");
    expect(html).toContain("❄×1");
    expect(card({ freezes: 2 })).toContain('aria-label="2 streak freezes held. A freeze covers one missed Daily."');
    expect(html).toContain('title="Streak freeze: covers one missed Daily"');
    const noted = card({ goal, note: "❄ Freeze used for Tue. Streak safe at 12." });
    expect(noted).toContain("Streak safe at 12.");
    expect(noted).not.toContain("Next goal");
  });
  it("Next goal folds in as one line with a progress bar, and hides when there is none", () => {
    const html = card({ goal });
    expect(html).toContain('aria-label="Next goal"');
    expect(html).toContain("Earn today&#x27;s Daily stars");
    expect(html).toContain('aria-valuenow="50"');
    expect(card({})).not.toContain("Next goal");
  });
});
