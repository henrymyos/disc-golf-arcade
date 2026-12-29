import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AudioEngine } from "../lib/discgolf/engine";

// A sound engine with no speakers: counts the notes that would have been played.
let notes = 0;
let onVisibility: (() => void) | null = null;
const doc = {
  hidden: false,
  addEventListener: (_: string, f: () => void) => { onVisibility = f; },
  removeEventListener: () => { onVisibility = null; },
};
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
class FakeContext {
  state = "suspended";
  currentTime = 0;
  destination = {};
  createGain() { return { gain: param(), connect() {} }; }
  createOscillator() { return { type: "", frequency: param(), connect() {}, stop() {}, start: () => { notes++; } }; }
  // Like Safari: the state still reads the old value for a moment after the call.
  private later(state: string) { setTimeout(() => { this.state = state; }, 10); return Promise.resolve(); }
  suspend() { return this.later("suspended"); }
  resume() { return this.later("running"); }
  close() { this.state = "closed"; return Promise.resolve(); }
}
const setHidden = (hidden: boolean) => { doc.hidden = hidden; onVisibility?.(); };
const settledState = () => { vi.advanceTimersByTime(10); return audio.ctx.state; };
const played = (ms: number) => { notes = 0; vi.advanceTimersByTime(ms); return notes; };

let audio: AudioEngine;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { AudioContext: FakeContext });
  vi.stubGlobal("document", doc);
  doc.hidden = false;
  audio = new AudioEngine();
  audio.resume();
  audio.setMuted(false);
  audio.startMusic();
});
afterEach(() => { audio.close(); vi.unstubAllGlobals(); vi.useRealTimers(); });

test("the music stops while the game is in the background and comes back with it", () => {
  expect(played(1000)).toBeGreaterThan(0);
  setHidden(true);
  expect(settledState()).toBe("suspended");
  audio.sfx("throw");
  expect(played(60_000)).toBe(0);
  setHidden(false);
  expect(settledState()).toBe("running");
  expect(played(1000)).toBeGreaterThan(0);
});

test("muted, the sound hardware stops, and coming back to the game doesn't start it", () => {
  audio.setMuted(true);
  expect(settledState()).toBe("suspended");
  setHidden(true);
  setHidden(false);
  audio.resume();
  audio.sfx("win");
  expect(played(5000)).toBe(0);
  expect(settledState()).toBe("suspended");
  audio.setMuted(false);
  expect(settledState()).toBe("running");
  expect(played(1000)).toBeGreaterThan(0);
});

test("a quick mute and unmute, or a glance at another app, leaves the sound on", () => {
  expect(settledState()).toBe("running");
  audio.setMuted(true);
  audio.setMuted(false);
  expect(settledState()).toBe("running");
  setHidden(true);
  setHidden(false);
  expect(settledState()).toBe("running");
  expect(played(1000)).toBeGreaterThan(0);
});

test("a call that interrupts the sound on an iPhone doesn't silence it for good", () => {
  settledState();
  (audio.ctx as unknown as FakeContext).state = "interrupted";
  audio.resume();
  expect(settledState()).toBe("running");
});

test("a closed engine leaves the page alone", () => {
  audio.close();
  expect(onVisibility).toBeNull();
});
