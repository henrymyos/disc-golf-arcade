"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getArcadeLeaderboard, getWeeklyLeaderboard } from "@/actions/arcade";
import { buildRound, dailySeed } from "@/lib/discgolf/engine";
import { currentWeeklyStop } from "@/lib/discgolf/weekly";
import type { ArcadeScore } from "@/lib/arcade-types";

// Desktop home (>= 1024 px, Nova's UI audit 2026-11-21): two columns instead of
// the phone column. False during SSR and on phones, so the phone home is unchanged.
const WIDE = "(min-width: 1024px)";
const subscribeWide = (cb: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
export function useWideMenu(): boolean {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false);
}

const over = (n: number) => (n === 0 ? "E" : n > 0 ? `+${n}` : `${n}`);

// Top 5 of this week's Tour Stop board, on the desktop home only (mounted only
// when wide, so phones never make this read).
export function WeeklyBoardPreview({ onOpenBoards }: { onOpenBoards: () => void }) {
  const [stop] = useState(() => currentWeeklyStop(Date.now()));
  const load = useCallback(() => getWeeklyLeaderboard(stop.week, 5), [stop.week]);
  return <BoardPreview title={`🏆 ${stop.name} · top 5`} tag="This week" label="This week's leaderboard" testId="home-board" par={stop.par} n={5} load={load} onOpen={onOpenBoards} openLabel="All leaderboards ›" />;
}

// Today's Daily board on the home (Henry, 2026-12-16): top 3, so the desktop home still fits 1440x900.
export function DailyBoardPreview({ n, onOpen }: { n: number; onOpen: () => void }) {
  const [day] = useState(() => {
    const seed = dailySeed();
    return { seed, par: buildRound(seed, "daily").reduce((s, h) => s + h.par, 0) };
  });
  const load = useCallback(() => getArcadeLeaderboard(`daily-${day.seed}`, n), [day.seed, n]);
  return <BoardPreview title={`🏆 Today's Daily · top ${n}`} tag={`Par ${day.par}`} label="Today's Daily leaderboard" testId="home-daily-board" par={day.par} n={n} load={load} onOpen={onOpen} openLabel="Full Daily board ›" />;
}

function BoardPreview({ title, tag, label, testId, par, n, load, onOpen, openLabel }: {
  title: string; tag: string; label: string; testId: string; par: number; n: number;
  load: () => Promise<ArcadeScore[]>; onOpen: () => void; openLabel: string;
}) {
  const [rows, setRows] = useState<ArcadeScore[] | null>(null);
  useEffect(() => {
    let active = true;
    load().then((r) => { if (active) setRows(r); }).catch(() => { if (active) setRows([]); });
    return () => { active = false; };
  }, [load]);
  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#1a1d23] text-left overflow-hidden" aria-label={label} data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3 px-4 pt-3 pb-2 border-b border-white/5">
        <h2 className="text-white font-bold text-base truncate">{title}</h2>
        <span className="shrink-0 text-gray-400 text-xs font-semibold uppercase tracking-wide">{tag}</span>
      </div>
      {/* Fixed height for n rows so the column doesn't jump when scores arrive. */}
      <div className="flex flex-col" style={{ minHeight: n * 36 }}>
        {rows === null ? (
          <p className="m-auto text-gray-400 text-sm">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="m-auto text-gray-400 text-sm">No scores yet — be the first!</p>
        ) : (
          <ol>
            {rows.map((row, i) => (
              <li key={`${row.name}-${row.created_at}`} className={`flex items-center gap-3 px-4 h-9 text-sm ${i !== 0 ? "border-t border-white/5" : ""}`}>
                <span className={`font-mono w-5 text-right ${i === 0 ? "text-[#f5d24a]" : "text-gray-400"}`}>{i + 1}</span>
                <span className="text-white flex-1 min-w-0 truncate">{i === 0 ? "👑 " : ""}{row.name}</span>
                <span className="text-gray-400 font-mono">{over(row.strokes - par)}</span>
                <span className="text-white font-mono font-bold w-8 text-right">{row.strokes}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <button type="button" onClick={onOpen} className="w-full min-h-11 border-t border-white/5 text-[#36D7B7] hover:text-white hover:bg-white/5 text-sm font-semibold transition">
        {openLabel}
      </button>
    </section>
  );
}
