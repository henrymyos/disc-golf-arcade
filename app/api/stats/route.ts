import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { centralDay } from "@/lib/discgolf/time";

// Aggregates of the anonymous play counters (last 30 Central days), for Nova.
// Gated by env STATS_TOKEN; 401 when it's unset or doesn't match.
export const dynamic = "force-dynamic";
const NOINDEX = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" };

function tokenOk(given: string | null): boolean {
  const want = process.env.STATS_TOKEN;
  if (!want || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!tokenOk(new URL(req.url).searchParams.get("token"))) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: NOINDEX });
  }
  const today = centralDay(Date.now());
  try {
    const { data, error } = await createAdminClient().rpc("arcade_event_stats", { p_from: today - 29 });
    if (error) return Response.json({ error: "stats unavailable" }, { status: 503, headers: NOINDEX });
    return Response.json({ today, ...(data as object) }, { headers: NOINDEX });
  } catch {
    return Response.json({ error: "stats unavailable" }, { status: 503, headers: NOINDEX });
  }
}
