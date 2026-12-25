import { describe, expect, it } from "vitest";
import { TUTORIAL_STEPS, hasAuthSession, shouldAutoStartTutorial, tutorialHole } from "@/lib/discgolf/tutorial";

const fresh = { seen: false, signedIn: false, roundsPlayed: 0, search: "", hash: "" };

describe("first-visit tutorial", () => {
  it("auto-starts only for a brand-new signed-out visitor", () => {
    expect(shouldAutoStartTutorial(fresh)).toBe(true);
    expect(shouldAutoStartTutorial({ ...fresh, search: "?utm_source=ig" })).toBe(true);
    expect(shouldAutoStartTutorial({ ...fresh, seen: true })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, signedIn: true })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, roundsPlayed: 1 })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, search: "?ch=course.1.60.Sam" })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, search: "?rp=abc" })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, search: "?join=K7QX" })).toBe(false);
    expect(shouldAutoStartTutorial({ ...fresh, hash: "#access_token=x&type=recovery" })).toBe(false);
  });

  it("spots a stored Supabase session", () => {
    const store = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null });
    expect(hasAuthSession(store(["dga.tutorialSeen", "sb-abcd-auth-token"]))).toBe(true);
    expect(hasAuthSession(store(["discgolf.history", "sb-abcd-other"]))).toBe(false);
  });

  it("teaches every control, waits for a throw and the holing, then ends", () => {
    const targets = TUTORIAL_STEPS.map((s) => s.target).filter(Boolean);
    expect(targets).toEqual(expect.arrayContaining(["disc", "angle", "stance", "wind", "board"]));
    expect(TUTORIAL_STEPS.filter((s) => s.waitFor).map((s) => s.waitFor)).toEqual(["throw", "holed"]);
    expect(TUTORIAL_STEPS.at(-1)?.id).toBe("done");
  });

  it("plays a short dry par 3 with a light breeze", () => {
    const h = tutorialHole();
    expect(h.par).toBe(3);
    expect(h.windMag).toBeGreaterThan(0);
    expect(h.water ?? []).toHaveLength(0);
  });
});
