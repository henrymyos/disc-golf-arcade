"use client";

import { useState } from "react";
import { BEST_KEY, HIST_KEY, OBEST_KEY, WBEST_KEY, readLifetime } from "@/lib/progress";
import { renderYearCard, sharePng } from "@/components/game/shareCard";
import { yearCells, type YearRecap } from "@/lib/discgolf/yearRecap";
import { totalStats, parAverages, pctLabel, toPars, toParSummary, toParLabel, type RoundStats } from "@/lib/discgolf/stats";

// C1X / C2 putting, parked throws and penalty strokes — the round summary and
// the Stats screen's "Your game" section share this grid.
export function GameStatsGrid({ stats, className = "" }: { stats: RoundStats; className?: string }) {
  const cells = [
    { label: "C1X putts", hint: "10–33 ft", value: pctLabel(stats.c1x) },
    { label: "C2 putts", hint: "33–66 ft", value: pctLabel(stats.c2) },
    { label: "Parked", hint: "left a tap-in", value: String(stats.parked) },
    { label: "OB / hazard", hint: "penalty strokes", value: String(stats.penalties) },
  ];
  return (
    <div className={`grid grid-cols-2 gap-1.5 text-left ${className}`}>
      {cells.map((c) => (
        <div key={c.label} className="bg-[#1a1d23] border border-white/10 rounded-lg px-2.5 py-1.5">
          <p className="text-gray-400 text-[10px] lg:text-xs font-semibold uppercase tracking-wide">{c.label} <span className="normal-case tracking-normal font-normal text-gray-500">· {c.hint}</span></p>
          <p className="text-white font-mono font-bold text-sm">{c.value}</p>
        </div>
      ))}
    </div>
  );
}

// The last rounds to par, oldest first, so a player can see whether they are improving.
export function RecentForm({ rounds }: { rounds: { scores?: number[]; pars?: number[] }[] }) {
  const all = toPars(rounds).slice(-20);
  if (all.length < 3) return null;
  const avg = (xs: number[]) => toParLabel(Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10);
  const max = Math.max(1, ...all.map(Math.abs));
  const before = all.slice(0, -5);
  return (
    <div>
      <p className="text-gray-400 text-xs font-semibold mb-1.5">Last {all.length} rounds, to par</p>
      <div role="img" aria-label={`Oldest first: ${all.map(toParLabel).join(", ")}`} className="flex h-16 gap-0.5 bg-[#1a1d23] border border-white/10 rounded-lg px-2 py-1.5">
        {all.map((v, i) => (
          <div key={i} className="relative flex-1 max-w-6">
            <div className="absolute inset-x-0 min-h-0.5 rounded-sm" style={{ height: `${(Math.abs(v) / max) * 50}%`, [v > 0 ? "bottom" : "top"]: "50%", background: v < 0 ? "#36D7B7" : v > 0 ? "#e0923b" : "#cbd5e1" }} />
          </div>
        ))}
      </div>
      <p className="text-gray-400 text-xs mt-1">
        {before.length ? <>Last 5: <b className="text-white font-mono">{avg(all.slice(-5))}</b> a round · before that: <b className="text-white font-mono">{avg(before)}</b></> : <>Average: <b className="text-white font-mono">{avg(all)}</b> a round</>}
      </p>
    </div>
  );
}

// The year in numbers, with a picture to share.
function YearCard({ year, name }: { year: YearRecap; name: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const cells = yearCells(year);
  const share = async () => {
    const text = `My 2026 in Disc Golf Arcade: ${cells.map((c) => `${c.value} ${c.label}`).join(" · ")}\n${location.origin}${location.pathname}`;
    const out = await sharePng(await renderYearCard(name, cells).catch(() => null), text, "my-2026.png");
    if (out) { setMsg(out); window.setTimeout(() => setMsg(null), 2200); }
  };
  return (
    <section data-testid="year-card" aria-label="Your 2026" className="rounded-xl border border-[#36D7B7]/40 bg-[#36D7B7]/5 p-3">
      <h3 className="text-white font-black text-base">Your 2026</h3>
      <dl className="mt-2 grid grid-cols-3 gap-x-2 gap-y-2.5">
        {cells.map((c) => (
          <div key={c.label} className="flex flex-col-reverse justify-end">
            <dt className="text-gray-400 text-xs leading-tight">{c.label}</dt>
            <dd className="text-white font-mono font-bold text-lg leading-tight">{c.value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" onClick={share} className="mt-3 w-full min-h-11 rounded-xl border border-[#36D7B7]/50 text-[#36D7B7] font-bold">
        {msg ?? "Share my 2026"}
      </button>
    </section>
  );
}

export function StatsPanel({ year, name, onClose }: { year: YearRecap | null; name: string; onClose: () => void }) {
  const [hist] = useState<{ mode: string; total: number; date: number; scores?: number[]; pars?: number[]; stats?: unknown }[]>(() => {
    try {
      const h = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
      return Array.isArray(h) ? h : [];
    } catch { return []; }
  });
  const [life] = useState(readLifetime);
  const rounds = Math.max(hist.length, life?.rounds ?? 0);
  const byMode = (m: string) => hist.filter((r) => r.mode === m);
  const avg = (rows: { total: number }[]) => (rows.length ? (rows.reduce((s, r) => s + r.total, 0) / rows.length).toFixed(1) : "–");
  // The saved course record: the history forgets a best once 100 newer rounds are in.
  const [records] = useState(() => [BEST_KEY, WBEST_KEY, OBEST_KEY].map((k) => { try { return Number(localStorage.getItem(k)) || Infinity; } catch { return Infinity; } }));
  // Score-type distribution over every recorded hole.
  const dist = { ace: 0, eagle: 0, birdie: 0, par: 0, bogey: 0, worse: 0 };
  let holesCounted = 0;
  for (const r of hist) {
    if (!r.scores || !r.pars) continue;
    r.scores.forEach((sc, i) => {
      const pr = r.pars![i];
      if (typeof sc !== "number" || typeof pr !== "number") return;
      holesCounted++;
      if (sc === 1) dist.ace++;
      else if (sc - pr <= -2) dist.eagle++;
      else if (sc - pr === -1) dist.birdie++;
      else if (sc === pr) dist.par++;
      else if (sc - pr === 1) dist.bogey++;
      else dist.worse++;
    });
  }
  const strokesRow = (label: string, rows: { total: number }[], record: number) => {
    const best = Math.min(record, ...rows.map((r) => r.total));
    return { label, text: `${rows.length} rds${best < Infinity ? ` · best ${best}` : ""} · avg ${avg(rows)}` };
  };
  // Daily, tour and ranked courses change par from round to round, so they read to par.
  const toParRow = (label: string, mode: string) => {
    const t = toParSummary(byMode(mode));
    return { label, rounds: t.rounds, text: `${t.rounds} rds${t.best != null ? ` · best ${toParLabel(t.best)}` : ""} · avg ${t.avg != null ? toParLabel(Math.round(t.avg * 10) / 10) : "–"}` };
  };
  const rowsFor: { label: string; text: string }[] = [
    strokesRow("Glendoveer East", byMode("course"), records[0]),
    strokesRow("Winthrop Lake", byMode("winthrop"), records[1]),
    strokesRow("Olympus", byMode("olympus"), records[2]),
    toParRow("Daily Challenge", "daily"),
    ...[toParRow("Tour courses", "tour"), toParRow("Ranked", "ranked")].filter((r) => r.rounds > 0),
  ];
  const distRows = [
    { label: "Aces", n: dist.ace, color: "#f5d24a" },
    { label: "Eagles", n: dist.eagle, color: "#f5d24a" },
    { label: "Birdies", n: dist.birdie, color: "#36D7B7" },
    { label: "Pars", n: dist.par, color: "#cbd5e1" },
    { label: "Bogeys", n: dist.bogey, color: "#e0923b" },
    { label: "Double+", n: dist.worse, color: "#e23b3b" },
  ];
  const pars = parAverages(hist);
  const maxN = Math.max(1, ...distRows.map((d) => d.n));
  const game = totalStats(hist); // rounds before stats existed have none and are skipped
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-[#0f1117]/95 backdrop-blur-sm px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)] flex items-start justify-center rounded-lg">
      <div className="w-full max-w-xs lg:max-w-md space-y-4 my-auto text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-white font-black text-xl">Stats</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -my-2 -mr-3 text-gray-400 hover:text-white text-2xl leading-none">×</button>
        </div>
        {hist.length === 0 ? (
          <p className="text-gray-400 text-sm">No rounds yet — play one and come back!</p>
        ) : (
          <>
            <p className="text-gray-400 text-xs">
              {rounds} round{rounds === 1 ? "" : "s"} played{life && life.aces > 0 ? ` · ${life.aces} ace${life.aces === 1 ? "" : "s"} all-time` : ""}
              {hist.length < rounds ? ` · breakdown covers your last ${hist.length}` : ""}
            </p>
            {year && <YearCard year={year} name={name} />}
            <div className="space-y-1.5">
              {rowsFor.map(({ label, text }) => (
                <div key={label} className="flex items-center justify-between bg-[#1a1d23] border border-white/10 rounded-lg px-3 py-2 text-sm">
                  <span className="text-white font-semibold">{label}</span>
                  <span className="text-gray-400 font-mono text-xs">{text}</span>
                </div>
              ))}
            </div>
            <RecentForm rounds={hist} />
            <div>
              <p className="text-gray-400 text-xs font-semibold mb-1.5">Your game{game.rounds ? ` (${game.rounds} round${game.rounds === 1 ? "" : "s"})` : ""}</p>
              {game.rounds ? <GameStatsGrid stats={game.stats} /> : <p className="text-gray-500 text-xs">– Putting, parked and OB stats start with your next round.</p>}
            </div>
            {holesCounted > 0 && (
              <div>
                <p className="text-gray-400 text-xs font-semibold mb-1.5">Scoring ({holesCounted} holes)</p>
                <div className="space-y-1">
                  {distRows.map((d) => (
                    <div key={d.label} className="flex items-center gap-2 text-xs">
                      <span className="w-14 text-gray-400">{d.label}</span>
                      <div className="flex-1 h-3 bg-white/5 rounded overflow-hidden">
                        <div className="h-full rounded" style={{ width: `${(d.n / maxN) * 100}%`, background: d.color }} />
                      </div>
                      <span className="w-8 text-right text-white font-mono">{d.n}</span>
                    </div>
                  ))}
                </div>
                {pars.length > 1 && (
                  <p className="text-gray-400 text-xs mt-2">
                    Average {pars.map((p, i) => (
                      <span key={p.par}>{i > 0 && " · "}par {p.par}s <b className="text-white font-mono">{toParLabel(Math.round(p.avg * 100) / 100)}</b></span>
                    ))}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
