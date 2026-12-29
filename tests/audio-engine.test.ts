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
  suspend() { this.state = "suspended"; return Promise.resolve(); }
  resume() { this.state = "running"; return Promise.resolve(); }
  close() { this.state = "closed"; return Promise.resolve(); }
}
const setHidden = (hidden: boolean) => { doc.hidden = hidden; onVisibility?.(); };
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
  expect(audio.ctx.state).toBe("suspended");
  audio.sfx("throw");
  expect(played(60_000)).toBe(0);
  setHidden(false);
  expect(audio.ctx.state).toBe("running");
  expect(played(1000)).toBeGreaterThan(0);
});

test("muted, the sound hardware stops, and coming back to the game doesn't start it", () => {
  audio.setMuted(true);
  expect(audio.ctx.state).toBe("suspended");
  setHidden(true);
  setHidden(false);
  audio.resume();
  audio.sfx("win");
  expect(played(5000)).toBe(0);
  expect(audio.ctx.state).toBe("suspended");
  audio.setMuted(false);
  expect(audio.ctx.state).toBe("running");
  expect(played(1000)).toBeGreaterThan(0);
});

test("a call that interrupts the sound on an iPhone doesn't silence it for good", () => {
  (audio.ctx as unknown as FakeContext).state = "interrupted";
  audio.resume();
  expect(audio.ctx.state).toBe("running");
});

test("a closed engine leaves the page alone", () => {
  audio.close();
  expect(onVisibility).toBeNull();
});
