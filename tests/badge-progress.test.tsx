import { describe, expect, it } from "vitest";
import { createElement as h, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfilePanel } from "../components/panels/ProfilePanel";
import { ACHIEVEMENTS, earnedAchievements } from "../lib/discgolf/engine";

const nothing = () => {};
const render = (over: Partial<ComponentProps<typeof ProfilePanel>>) => renderToStaticMarkup(h(ProfilePanel, {
  profile: { name: "", avatar: "" }, coins: 0, owned: [], unlocked: [], roundsPlayed: 0, bestScore: null, winthropBest: null, olympusBest: null,
  bagCount: 0, passport: { stamps: 0, stops: 1, bagTag: false, onOpen: nothing }, streak: 0, longestStreak: 0, onSave: nothing, onBuyAvatar: nothing, onBag: nothing, onShop: nothing,
  onStats: nothing, hasAuth: false, user: null, onAccount: nothing, onSignOut: nothing, onClose: nothing, ...over,
}));

describe("badge progress", () => {
  it("shows how far along a counted badge is, and nothing once it is earned", () => {
    const html = render({ roundsPlayed: 12, unlocked: ["regular"], shotStars: 31, mastery: { aviar: 750, buzzz: 2000 } });
    expect(html).toContain('aria-label="Regular, earned"');
    expect(html).toContain('aria-label="Veteran, 12 of 25"');
    expect(html).toContain('aria-label="Gold Rush, 2 of 5"');
    expect(html).toContain('aria-label="Diamond Bag, 1 of 5"');
    expect(html).toContain('aria-label="Every Star, 31 of 60"');
    expect(html).toContain('aria-label="Ace!, not earned"');
  });
  it("the round badges' goals match what earns them", () => {
    for (const id of ["regular", "veteran", "centurion"]) {
      const { goal } = ACHIEVEMENTS.find((a) => a.id === id)!;
      expect(earnedAchievements([3], [3], "course", goal!)).toContain(id);
      expect(earnedAchievements([3], [3], "course", goal! - 1)).not.toContain(id);
    }
  });
});
