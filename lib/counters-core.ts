// Anonymous play counters: the shared, pure part (allow-list + trimming) used by
// the server action and the tests. No account, name, IP or user agent is ever
// part of a row: just the Central day, a random per-browser id and an event name.

export const EVENT_NAMES = [
  "session_start", "round_start", "round_finish", "first_round_finish",
  "daily_finish", "streak_freeze_used", "streak_ended", "streak_milestone",
  "share_tap", "challenge_open", "tutorial_open",
  "ftee_start", "ftee_first_throw", "ftee_hole", "ftee_finish", "ftee_skip",
  "passport_open", "stamp_new", "stamp_gold", "passport_reward", "passport_share",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];
export type EventProps = Record<string, string | number | boolean>;
export type CounterEvent = { name: EventName; props?: EventProps };

export const MAX_PER_DAY = 200; // rows per anon per Central day
export const MAX_BATCH = 50;
const MAX_PROPS_BYTES = 200;
const NAMES = new Set<string>(EVENT_NAMES);

export function isAnonId(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

// Keep only primitive values with short keys/strings; drop props that still
// don't fit in 200 bytes of JSON.
export function trimProps(raw: unknown): EventProps {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: EventProps = {};
  for (const [k, v] of Object.entries(raw).slice(0, 6)) {
    if (!/^[a-zA-Z]{1,16}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v.slice(0, 40);
  }
  return JSON.stringify(out).length <= MAX_PROPS_BYTES ? out : {};
}

export function sanitizeBatch(raw: unknown): { name: EventName; props: EventProps }[] {
  if (!Array.isArray(raw)) return [];
  const rows: { name: EventName; props: EventProps }[] = [];
  for (const e of raw.slice(0, MAX_BATCH)) {
    const name = (e as { name?: unknown })?.name;
    if (typeof name !== "string" || !NAMES.has(name)) continue;
    rows.push({ name: name as EventName, props: trimProps((e as { props?: unknown }).props) });
  }
  return rows;
}
