import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RoundSidebar } from "../components/play/RoundSidebar";
import { ControlPanel } from "../components/play/ControlPanel";
import type { RoundMenu } from "../components/game/state";

const noop = () => {};
const labels = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<span aria-hidden.*?<\/span>/, "").replace(/<[^>]+>/g, "").trim());
const sidebar = (menu: RoundMenu, paused = false) => renderToStaticMarkup(h(RoundSidebar, {
  hud: { hole: 1, par: 3, throws: 0, holes: 1, scores: [null], pars: [3], menu },
  width: 280, paused, onPause: noop, onSim: noop, onRestart: noop, onExit: noop,
}));
const controls = (side?: number, desktop = !!side) => renderToStaticMarkup(h(ControlPanel, {
  side, desktop, activeBag: ["aviar"], discIndex: 0, onSelectDisc: noop, release: "flat", onRelease: noop, throwStyle: "BH", onThrowStyle: noop, onMenu: noop,
}));

describe("desktop round menu", () => {
  it("a solo round: Pause (P), Restart, Exit, each a >= 44 px target", () => {
    const html = sidebar({ canRestart: true, isCareer: false });
    expect(labels(html)).toEqual(["Pause", "Restart round", "Exit to home"]);
    expect(html.match(/<button[^>]*min-h-11/g)).toHaveLength(3);
    expect(html).toContain('aria-keyshortcuts="P"');
  });
  it("a Career event swaps Restart for Sim; online, minis and tournaments get neither", () => {
    expect(labels(sidebar({ canRestart: false, isCareer: true }))).toEqual(["Pause", "⚡ Sim rest of round", "Exit to home"]);
    expect(labels(sidebar({ canRestart: false, isCareer: false }))).toEqual(["Pause", "Exit to home"]);
  });
  it("Pause becomes Continue while paused", () => {
    expect(labels(sidebar({ canRestart: false, isCareer: false }, true))[0]).toBe("Continue");
  });
  it("the ☰ icon is in the bottom control bar and in a sideways phone's column, not in the desktop column", () => {
    expect(controls()).toContain('aria-label="Menu"');
    expect(controls(330)).not.toContain('aria-label="Menu"');
    expect(controls(250, false)).toContain('aria-label="Menu"');
    expect(controls(250, false)).not.toContain("Keyboard");
  });
});
