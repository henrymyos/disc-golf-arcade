// Anonymous play counters: allow-list, trimming, privacy opt-outs, the per-day
// cap and the token-gated stats readout.
import { describe, it, expect, vi, beforeEach } from "vitest";

let existing = 0;
let fail = false;
const inserted: Record<string, unknown>[][] = [];
const rpc = vi.fn(async () => ({ data: { dau: {} }, error: null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250)}` }) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (fail) throw new Error("supabase down");
    const q = { select: () => q, eq: () => q, then: (r: (v: unknown) => void) => r({ count: existing, error: null }),
      insert: async (rows: Record<string, unknown>[]) => { inserted.push(rows); return { error: null }; } };
    return { from: () => q, rpc };
  },
}));

const { sanitizeBatch, trimProps, isAnonId, MAX_PER_DAY } = await import("../lib/counters-core");
const { countersBlocked } = await import("../lib/counters");
const { logEvents } = await import("../actions/events");
const { GET } = await import("../app/api/stats/route");
const ANON = "123e4567-e89b-42d3-a456-426614174000";

describe("counters core", () => {
  it("keeps allow-listed names only and trims props", () => {
    const rows = sanitizeBatch([{ name: "round_start", props: { mode: "daily", ip: 1 } }, { name: "drop_table" }, { name: "share_tap", props: { "bad key": 1, x: "y".repeat(99) } }]);
    expect(rows).toEqual([{ name: "round_start", props: { mode: "daily", ip: 1 } }, { name: "share_tap", props: { x: "y".repeat(40) } }]);
    expect(trimProps([1, 2])).toEqual({});
    expect(trimProps({ a: { nested: 1 } })).toEqual({});
    expect(sanitizeBatch("nope")).toEqual([]);
    expect(sanitizeBatch(Array(80).fill({ name: "share_tap" }))).toHaveLength(50);
  });
  it("accepts only UUID anon ids", () => {
    expect(isAnonId(ANON)).toBe(true);
    expect(isAnonId("henry")).toBe(false);
  });
  it("is blocked by GPC and Do Not Track", () => {
    expect(countersBlocked({ globalPrivacyControl: true })).toBe(true);
    expect(countersBlocked({ doNotTrack: "1" })).toBe(true);
    expect(countersBlocked({}, { doNotTrack: "1" })).toBe(true);
    expect(countersBlocked({ doNotTrack: "unspecified" })).toBe(false);
  });
});

describe("logEvents", () => {
  beforeEach(() => { existing = 0; fail = false; inserted.length = 0; });
  it("writes day/anon/name/props only", async () => {
    expect(await logEvents(ANON, [{ name: "round_finish", props: { mode: "daily" } }])).toEqual({ ok: true });
    expect(Object.keys(inserted[0][0]).sort()).toEqual(["anon", "day", "name", "props"]);
  });
  it("stops at the per-day cap", async () => {
    existing = MAX_PER_DAY - 2;
    await logEvents(ANON, Array(10).fill({ name: "share_tap" }));
    expect(inserted[0]).toHaveLength(2);
    existing = MAX_PER_DAY;
    expect(await logEvents(ANON, [{ name: "share_tap" }])).toEqual({ ok: false });
  });
  it("never throws: bad anon, empty batch, Supabase down", async () => {
    expect(await logEvents("x", [{ name: "share_tap" }])).toEqual({ ok: false });
    expect(await logEvents(ANON, [])).toEqual({ ok: false });
    fail = true;
    expect(await logEvents(ANON, [{ name: "share_tap" }])).toEqual({ ok: false });
  });
});

describe("GET /api/stats", () => {
  it("401 without the right token, aggregates with it", async () => {
    fail = false;
    vi.stubEnv("STATS_TOKEN", "s3cret-token");
    expect((await GET(new Request("http://x/api/stats"))).status).toBe(401);
    expect((await GET(new Request("http://x/api/stats?token=wrong"))).status).toBe(401);
    const ok = await GET(new Request("http://x/api/stats?token=s3cret-token"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("X-Robots-Tag")).toContain("noindex");
    vi.stubEnv("STATS_TOKEN", "");
    expect((await GET(new Request("http://x/api/stats?token="))).status).toBe(401);
  });
});
