// Client side of the anonymous play counters: queue events, flush them in
// batches (a few seconds after the last one, and when the tab is hidden).
// Logs nothing when Global Privacy Control or Do Not Track is on.
import { logEvents } from "@/actions/events";
import { centralDay } from "@/lib/discgolf/time";
import type { CounterEvent, EventName, EventProps } from "@/lib/counters-core";

const ANON_KEY = "discgolf.anon.v1";
const SESSION_KEY = "discgolf.anon.day.v1";
let queue: CounterEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

export function countersBlocked(nav: { globalPrivacyControl?: boolean; doNotTrack?: string | null } | undefined, win?: { doNotTrack?: string | null }): boolean {
  if (!nav) return true;
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1" || nav.doNotTrack === "yes" || win?.doNotTrack === "1";
}

function anonId(): string | null {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(ANON_KEY, id); }
    return id;
  } catch { return null; }
}

function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const id = queue.length ? anonId() : null;
  const batch = queue; queue = [];
  if (id) logEvents(id, batch).catch(() => { /* fire and forget */ });
}

export function track(name: EventName, props?: EventProps): void {
  try {
    if (typeof window === "undefined" || countersBlocked(navigator as Navigator & { globalPrivacyControl?: boolean }, window as unknown as { doNotTrack?: string })) return;
    const today = centralDay(Date.now());
    if (localStorage.getItem(SESSION_KEY) !== String(today)) {
      localStorage.setItem(SESSION_KEY, String(today));
      queue.push({ name: "session_start" });
    }
    if (name !== "session_start") queue.push(props ? { name, props } : { name });
    if (!listening) {
      listening = true;
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    }
    if (queue.length >= 20) flush();
    else if (!timer) timer = setTimeout(flush, 4000);
  } catch { /* counters never break play */ }
}
