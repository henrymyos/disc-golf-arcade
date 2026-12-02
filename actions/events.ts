"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimited, clientKey } from "@/lib/rate-limit";
import { centralDay } from "@/lib/discgolf/time";
import { isAnonId, sanitizeBatch, MAX_PER_DAY } from "@/lib/counters-core";

// Anonymous play counters (supabase/2026-12-01_arcade_events.sql). Fire and
// forget: every failure (no table yet, Supabase down, over the cap) is a quiet
// { ok: false } so play is never blocked. The IP only feeds the in-memory rate
// limit and is never stored.
export async function logEvents(anon: string, batch: unknown): Promise<{ ok: boolean }> {
  try {
    if (!isAnonId(anon)) return { ok: false };
    const rows = sanitizeBatch(batch);
    if (!rows.length) return { ok: false };
    if (rateLimited(`ev:${await clientKey()}`)) return { ok: false };
    const day = centralDay(Date.now());
    const admin = createAdminClient();
    const { count, error: countErr } = await admin
      .from("arcade_events").select("id", { count: "exact", head: true })
      .eq("day", day).eq("anon", anon);
    if (countErr) return { ok: false };
    const room = MAX_PER_DAY - (count ?? 0);
    if (room <= 0) return { ok: false };
    const { error } = await admin.from("arcade_events")
      .insert(rows.slice(0, room).map((r) => ({ day, anon, name: r.name, props: r.props })));
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}
