import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveAndSignOut, syncProgress } from "../lib/progress-sync";
import { mergeProgress, readLocalProgress, writeSettings, touchPrefs, touchAutoBag, UPDATEDAT_KEY, COINS_KEY, COINSEARNED_KEY, SETTINGS_KEY, type Progress } from "../lib/progress";
import { rolloverSeason } from "../lib/discgolf/ranked";

const base: Progress = { best: null, winthropBest: null, holeBest: [], achievements: [], history: [], settings: null, career: null, coins: 0, daily: null, owned: [], profile: null, ranked: null, bag: [], bagSeen: [], levelRewarded: null };
const saved: Progress = { ...base, best: 50, coins: 900, coinsEarned: 900, profile: { name: "Pat" } };

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});

// A stand-in for the one table row: `fail` makes the next calls of that kind error.
function fakeCloud(row: Progress | null) {
  const db = { row, reads: 0, signedOut: false, fail: { read: false, write: false, user: false, signOut: false } };
  const supa = {
    auth: { getUser: async () => ({ data: { user: db.fail.user ? null : { id: "u1" } } }), signOut: async () => { if (db.fail.signOut) return { error: { message: "offline" } }; db.signedOut = true; return { error: null }; } },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => { db.reads++; return db.fail.read ? { data: null, error: { message: "timeout" } } : { data: db.row ? { data: db.row } : null, error: null }; } }) }),
      upsert: async (r: { data: Progress }) => { if (db.fail.write) return { error: { message: "down" } }; db.row = r.data; return { error: null }; },
    }),
  };
  return { db, supa: supa as unknown as SupabaseClient };
}

describe("syncProgress", () => {
  it("never overwrites the saved row when it couldn't be read, then merges once it can", async () => {
    const { db, supa } = fakeCloud(saved);
    const merged = { current: null as string | null }, onMerged = vi.fn();
    db.fail.read = true;
    expect(await syncProgress(supa, merged, onMerged)).toBe(false);
    expect(db.row).toBe(saved);
    expect(onMerged).not.toHaveBeenCalled();
    db.fail.read = false;
    expect(await syncProgress(supa, merged, onMerged)).toBe(true);
    expect(onMerged).toHaveBeenCalledOnce();
    expect(readLocalProgress()).toMatchObject({ best: 50, coins: 900, profile: { name: "Pat" } });
    expect(db.row).toMatchObject({ best: 50, coins: 900 });
  });
  it("reads the row only once per merge; later saves push this device as is", async () => {
    const { db, supa } = fakeCloud(saved);
    const merged = { current: null as string | null };
    await syncProgress(supa, merged, () => {});
    store.set(COINS_KEY, "1000"); store.set(COINSEARNED_KEY, "1000");
    await syncProgress(supa, merged, () => {});
    expect(db.reads).toBe(1);
    expect(db.row?.coins).toBe(1000);
  });
  it("creates the row for a new account, and reports a failed save or a missing session", async () => {
    const { db, supa } = fakeCloud(null);
    store.set(COINS_KEY, "40");
    expect(await syncProgress(supa, { current: null }, () => {})).toBe(true);
    expect(db.row?.coins).toBe(40);
    db.fail.write = true;
    expect(await syncProgress(supa, { current: "u1" }, () => {})).toBe(false);
    db.fail.user = true;
    expect(await syncProgress(supa, { current: "u1" }, () => {})).toBe(false);
  });
});

describe("saveAndSignOut", () => {
  it("merges what another device saved since this one last read the row", async () => {
    const { db, supa } = fakeCloud(saved);
    const merged = { current: null as string | null };
    await syncProgress(supa, merged, () => {});
    db.row = { ...saved, best: 44, coins: 1500, coinsEarned: 1500 };
    expect(await saveAndSignOut(supa, merged, () => {})).toBe(true);
    expect(db.row).toMatchObject({ best: 44, coins: 1500 });
    expect(db.signedOut).toBe(true);
  });
  it("stays signed in when the save fails, so the next account can't inherit this progress", async () => {
    const { db, supa } = fakeCloud(saved);
    for (const f of ["read", "write", "user"] as const) {
      db.fail[f] = true;
      expect(await saveAndSignOut(supa, { current: "u1" }, () => {})).toBe(false);
      db.fail[f] = false;
    }
    expect(db.signedOut).toBe(false);
    db.fail.signOut = true;
    expect(await saveAndSignOut(supa, { current: "u1" }, () => {})).toBe(false);
  });
});

describe("newer-wins preferences", () => {
  it("only a changed setting counts as an edit (not the first defaults, not key order)", () => {
    expect(writeSettings({ muted: false, release: "flat" })).toBe(false);
    store.set(SETTINGS_KEY, JSON.stringify({ release: "flat", muted: false }));
    expect(writeSettings({ muted: false, release: "flat" })).toBe(false);
    expect(writeSettings({ muted: true, release: "flat" })).toBe(true);
  });
  it("opening this device without editing keeps the other device's newer profile", () => {
    store.set("discgolf.profile.v1", JSON.stringify({ name: "Old" }));
    touchPrefs();
    const at = Number(store.get(UPDATEDAT_KEY));
    writeSettings({ muted: false }); // what a page load does
    const m = mergeProgress(readLocalProgress(), { ...base, profile: { name: "New" }, updatedAt: at + 1 });
    expect(m.profile).toEqual({ name: "New" });
  });
  it("an automatic bag refill beats the copy it was built on, but not a later edit elsewhere", () => {
    store.set(UPDATEDAT_KEY, "1000");
    store.set("discgolf.bag.v1", JSON.stringify(["putter", "newdisc"]));
    store.set("discgolf.profile.v1", JSON.stringify({ name: "Old" }));
    touchAutoBag();
    const cloud = { ...base, bag: ["putter"], profile: { name: "New" } };
    expect(mergeProgress(readLocalProgress(), { ...cloud, updatedAt: 1000 }).bag).toEqual(["putter", "newdisc"]);
    expect(mergeProgress(readLocalProgress(), { ...cloud, updatedAt: 5000 })).toMatchObject({ bag: ["putter"], profile: { name: "New" } });
  });
});

it("a new device's empty ladder doesn't hide last season, so its payout still happens", () => {
  const lastSeason = { ...rolloverSeason(null, 100).state, rp: 1200, rounds: 9, placed: true };
  const fresh = rolloverSeason(null, 101).state;
  for (const m of [mergeProgress({ ...base, ranked: fresh }, { ...base, ranked: lastSeason }), mergeProgress({ ...base, ranked: lastSeason }, { ...base, ranked: fresh })]) {
    expect(rolloverSeason(m.ranked, 101).reward).toMatchObject({ season: 100, tierKey: "gold" });
  }
  expect(mergeProgress({ ...base, ranked: fresh }, base).ranked).toBe(fresh);
});
