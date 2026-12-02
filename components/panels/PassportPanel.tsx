"use client";

import { useMemo, useState } from "react";
import { passportCells, passportTotals, PASSPORT_REWARDS, type PassportCell } from "@/lib/discgolf/passport";
import { renderPassportCard, sharePng } from "@/components/game/shareCard";

// Tour Passport: every 2026 Pro Tour course as a stamp grid (3 columns on a
// phone, 6 at >= 1024 px). A cell opens that course in the Pro Tour panel.
export function PassportPanel({ bests, weeklyDone, owned, onOpenCourse, onShared, onClose }: {
  bests: Record<number, number>;
  weeklyDone: number[];
  owned: string[];
  onOpenCourse: (stop: number, courseId: string) => void;
  onShared?: () => void;
  onClose: () => void;
}) {
  const cells = useMemo(() => passportCells(bests, weeklyDone), [bests, weeklyDone]);
  const t = passportTotals(cells);
  const [msg, setMsg] = useState<string | null>(null);
  // Phones show the next reward + "N more" (the full list is one tap away); lg shows all.
  const [allRewards, setAllRewards] = useState(false);
  const nextIdx = PASSPORT_REWARDS.findIndex((r) => !owned.includes(r.key));
  const folded = !allRewards && nextIdx >= 0;
  const share = async () => {
    onShared?.();
    const link = `${location.origin}${location.pathname}`;
    const text = `My 2026 Tour Passport: ${t.stamps}/${t.built} stamps · ${t.stars}/${t.maxStars} ★ · ${t.gold} gold\n${link}`;
    const blob = await renderPassportCard(cells, t).catch(() => null);
    const out = await sharePng(blob, text, "tour-passport.png");
    if (out) { setMsg(out); window.setTimeout(() => setMsg(null), 2200); }
  };
  return (
    <div className="absolute inset-0 z-30 bg-[#0f1117]/95 backdrop-blur-sm rounded-lg overflow-y-auto" data-testid="passport-panel">
      <div className="w-full max-w-sm lg:max-w-4xl mx-auto px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)] text-left">
        <div className="flex items-center justify-between">
          <h2 className="text-white font-black text-xl">📘 Tour Passport</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -mr-2 text-gray-400 hover:text-white text-2xl leading-none">×</button>
        </div>
        <p className="text-white text-sm font-bold">
          {t.stamps}/{t.built} stamps · {t.stars}/{t.maxStars} ★ · {t.gold} gold
        </p>
        <div className="mt-1.5 h-2 rounded bg-white/10 overflow-hidden" role="progressbar" aria-label="Passport stamps" aria-valuenow={t.stamps} aria-valuemin={0} aria-valuemax={t.built}>
          <div className="h-full rounded bg-[#36D7B7]" style={{ width: `${t.built ? Math.round((t.stamps / t.built) * 100) : 0}%` }} />
        </div>
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Passport rewards">
          {PASSPORT_REWARDS.map((r, i) => {
            const got = owned.includes(r.key);
            const need = r.gold != null ? `${r.gold} gold` : r.stamps === Infinity ? "every stamp" : `${r.stamps} stamps`;
            return (
              <li key={r.tier} className={`${folded && i !== nextIdx ? "hidden lg:block " : ""}rounded-full px-2 py-0.5 text-xs font-bold ${got ? "bg-[#36D7B7] text-[#0f1117]" : "border border-dashed border-white/20 text-gray-400"}`}>
                {got ? "✓ " : ""}{r.label} · {need}
              </li>
            );
          })}
          {folded && (
            <li className="lg:hidden">
              <button type="button" onClick={() => setAllRewards(true)} className="min-h-11 px-2 -my-3 text-xs font-bold text-[#36D7B7] hover:text-white">
                +{PASSPORT_REWARDS.length - 1} more
              </button>
            </li>
          )}
        </ul>
        <p data-testid="passport-note" className="mt-2 text-xs text-gray-400">Only 2026 Pro Tour rounds stamp. The classic Olympus, Glendoveer East and Winthrop Lake modes use different layouts.</p>
        <div className="mt-3 grid grid-cols-3 lg:grid-cols-6 gap-2">
          {cells.map((c) => <Cell key={c.id} c={c} onOpen={onOpenCourse} />)}
        </div>
        <button type="button" onClick={share} className="mt-3 w-full min-h-11 rounded-xl border border-[#36D7B7]/50 text-[#36D7B7] font-bold">
          {msg ?? "Share passport"}
        </button>
      </div>
    </div>
  );
}

function Cell({ c, onOpen }: { c: PassportCell; onOpen: (stop: number, courseId: string) => void }) {
  const stamp = c.gold ? "border-[#f5d24a] bg-[#f5d24a]/20 text-[#f5d24a] motion-safe:shadow-[0_0_12px_rgba(245,210,74,0.45)]"
    : c.stamped ? "border-[#36D7B7] bg-[#36D7B7]/15 text-[#36D7B7]" : "border-dashed border-white/25 text-gray-500";
  const label = `${c.name}, ${c.city}: ${!c.built ? "coming soon" : c.gold ? "gold stamp" : c.stamped ? "stamped" : "not stamped"}${c.stamped ? `, ${c.stars} of 3 stars, best ${c.best}` : ""}`;
  const body = (
    <>
      <span className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 text-lg font-black ${c.built ? stamp : "border-white/10 text-gray-600"}`} aria-hidden>
        {c.gold ? "★" : c.stamped ? "✓" : c.stop}
      </span>
      <span className="mt-1 block text-xs font-bold leading-tight text-white line-clamp-2">{c.name}</span>
      <span className="block text-xs leading-tight text-gray-500 truncate">{c.built ? c.city : "coming soon"}</span>
      {c.stamped && (
        <span className="block text-xs leading-tight">
          <span className="text-[#f5d24a]">{"★".repeat(c.stars)}</span><span className="text-white/15">{"★".repeat(3 - c.stars)}</span>
          <span className="text-gray-400"> {c.best}</span>
        </span>
      )}
    </>
  );
  return c.built ? (
    <button type="button" onClick={() => onOpen(c.stop, c.id)} aria-label={label}
      className="min-h-11 rounded-lg bg-[#1a1d23] border border-white/10 hover:border-[#36D7B7]/60 p-1.5 text-center">{body}</button>
  ) : (
    <div aria-label={label} className="min-h-11 rounded-lg bg-white/[0.03] border border-white/5 p-1.5 text-center opacity-60">{body}</div>
  );
}
