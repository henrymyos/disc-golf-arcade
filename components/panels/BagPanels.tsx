"use client";

import { useRef, useState } from "react";
import { ADV_DISCS, DISC_PRICE, isDiscUnlocked, BAG_MAX, discByKey } from "@/lib/discgolf/engine";
import { Coin } from "./ui";
import { FlightShapeCard } from "./FlightShapeCard";
import { MASTERY_TIERS, MASTERY_POINTS, masteryProgress, masteryTier, type DiscMastery, type MasteryGain } from "@/lib/discgolf/mastery";

// Disc colour dot wearing its mastery rim (none below Bronze).
function DiscDot({ color, points }: { color: string; points: number }) {
  const t = masteryProgress(points).tier;
  return <span className="w-3 h-3 rounded-full shrink-0" style={{ background: color, boxShadow: t >= 0 ? `0 0 0 2px #0f1117, 0 0 0 3.5px ${MASTERY_TIERS[t].color}` : undefined }} />;
}

// Results screen: a line of its own for each disc that reached a tier ("Buzzz
// reached Gold · +500"), then "Mastery Buzzz +28 · Aviar +16" for every disc thrown.
export function MasteryLine({ gains }: { gains: MasteryGain[] }) {
  const rows = [...gains].sort((a, b) => b.gained - a.gained);
  const ups = gains.filter((g) => g.tierUp != null).sort((a, b) => b.tierUp! - a.tierUp!);
  return (
    <div className="mt-1 text-xs" data-testid="mastery-line">
      {ups.map((g) => {
        const t = MASTERY_TIERS[g.tierUp!], from = masteryTier(g.points - g.gained);
        const coins = MASTERY_TIERS.slice(from + 1, g.tierUp! + 1).reduce((a, x) => a + x.coins, 0);
        const name = discByKey(g.key)?.name ?? g.key;
        return (
          <p key={g.key} data-testid="mastery-tierup" className="font-bold text-sm mb-0.5 motion-safe:animate-[place-pop_0.6s_ease-out_both]" style={{ color: t.color }}>
            {name} reached {t.name}{coins > 0 ? <> · +{coins} <Coin /></> : ` · ${name} Master`}
          </p>
        );
      })}
      <p className="text-gray-300">
        <span className="text-gray-500">Mastery </span>
        {rows.map((g, i) => (
          <span key={g.key} className="whitespace-nowrap">
            {i > 0 && <span className="text-gray-600"> · </span>}
            {discByKey(g.key)?.name ?? g.key} <span className="font-mono">+{g.gained}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

// The disc card's mastery block: tier, points, what's next and every tier's reward.
export function MasteryCard({ name, points }: { name: string; points: number }) {
  const { tier, next } = masteryProgress(points);
  return (
    <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-2 text-[11px]">
      <p className="flex items-center justify-between gap-2">
        <span className="font-bold" style={{ color: tier >= 0 ? MASTERY_TIERS[tier].color : "#9aa4b2" }}>{tier >= 0 ? `${MASTERY_TIERS[tier].name} mastery` : "Mastery"}</span>
        <span className="font-mono text-gray-300">{points} pts</span>
      </p>
      <p className="text-gray-400 mt-0.5">{next ? `Next: ${next.name} at ${next.points}` : `${name} Master`}</p>
      <ul className="mt-1.5 space-y-0.5">
        {MASTERY_TIERS.map((t, i) => (
          <li key={t.key} className={`flex justify-between gap-2 ${i <= tier ? "text-gray-200" : "text-gray-500"}`}>
            <span><span style={{ color: t.color }}>●</span> {t.name} {t.points}</span>
            <span className="text-right">{i <= tier ? "✓ " : ""}{t.reward}</span>
          </li>
        ))}
      </ul>
      <p className="text-gray-500 mt-1.5">Earn in counting rounds: +1 a throw, +{MASTERY_POINTS.teeThrow} off the tee (15 max), +{MASTERY_POINTS.parked} parked, +{MASTERY_POINTS.longMake} make from outside C1, +{MASTERY_POINTS.ace} ace. Looks only, flight never changes.</p>
    </div>
  );
}


// Level-up reward: choose 1 of 2 discs. Shown over everything; you must pick.
export function LevelUpPanel({ level, choices, bagHasRoom, onPick }: {
  level: number;
  choices: string[];
  bagHasRoom: boolean;
  onPick: (key: string) => void;
}) {
  const discs = choices.map((k) => discByKey(k)).filter((d): d is NonNullable<typeof d> => !!d);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0f1117]/85 backdrop-blur-sm p-5">
      <div role="dialog" aria-modal="true" aria-label={`Level ${level}: pick a new disc`} className="w-full max-w-xs rounded-2xl bg-gradient-to-b from-[#1c2233] to-[#0f1117] border border-[#36D7B7]/30 p-5 text-center shadow-2xl">
        <p className="text-[#f5d24a] font-black text-xs tracking-[0.2em]">⬆ LEVEL UP</p>
        <h2 className="text-white font-black text-3xl mt-0.5 leading-none">Level {level}</h2>
        <p className="text-gray-300 text-sm font-semibold mt-2">Pick a new disc for your bag</p>
        <p className="text-gray-500 text-[11px] mt-0.5">{bagHasRoom ? "It goes straight into your bag." : "Bag's full — it'll wait in your collection."}</p>
        <div className="flex flex-col gap-2.5 mt-4">
          {discs.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => onPick(d.key)}
              className="flex items-center gap-3 rounded-xl bg-[#1a1d23] border border-white/10 hover:border-[#36D7B7] hover:bg-[#20262f] active:scale-[0.99] px-3 py-3 text-left transition"
            >
              <span className="w-4 h-4 rounded-full shrink-0" style={{ background: d.color }} />
              <div className="min-w-0 flex-1">
                <p className="text-white font-bold text-sm">{d.name} <span className="text-gray-500 font-normal text-[10px]">{d.brand}</span></p>
                <p className="text-[10px] font-mono text-gray-400 truncate">{d.blurb.split("· ")[1]}</p>
              </div>
              <span className="text-[#36D7B7] text-xl shrink-0 leading-none">＋</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// The bag editor — carry up to BAG_MAX discs into a round. Unlocked discs sit in
// the collection; add/remove to curate the bag (swap = remove one, add another).
export function BagPanel({ bag, unlocked, owned, level, mastery = {}, onAdd, onRemove, onMove, onShop, onClose }: {
  bag: string[];
  unlocked: string[];
  owned: string[];
  level: number;
  mastery?: DiscMastery;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
  onMove: (key: string, to: number) => void;
  onShop: () => void;
  onClose: () => void;
}) {
  const inBag = bag.map((k) => discByKey(k)).filter((d): d is NonNullable<typeof d> => !!d);
  const collection = ADV_DISCS.filter((d) => !bag.includes(d.key) && isDiscUnlocked(d, unlocked, owned, level));
  const locked = ADV_DISCS.filter((d) => !isDiscUnlocked(d, unlocked, owned, level));
  const full = bag.length >= BAG_MAX;
  const nums = (d: { blurb: string }) => (d.blurb.split("· ")[1] ?? "").replaceAll(" / ", "/"); // tight, so "▾ flight" fits beside the buttons at 390 px
  // Tap a disc's name to open its flight-shape card under the row.
  const [open, setOpen] = useState<string | null>(null);
  // Drag a disc by its slot number. Rows only slide (transform) until the drop: moving the
  // held row in the DOM would end the drag on touch screens.
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<{ bag: string; from: number; to: number; y0: number; dy: number; h: number } | null>(null);
  // The bag changed under the drag (a cloud merge): end it, the held handle may be gone and never get its release.
  const bagNow = bag.join();
  if (drag && drag.bag !== bagNow) setDrag(null);
  const dragAt = (g: NonNullable<typeof drag>, y: number) => {
    const held = rows.current[g.from]!;
    const mid = (i: number) => { const r = rows.current[i]!; return r.offsetTop + r.offsetHeight / 2; };
    const dy = y - g.y0;
    // Its leading edge passes the middle of a row: take that row's slot.
    let to = g.from;
    while (to < inBag.length - 1 && held.offsetTop + held.offsetHeight + dy > mid(to + 1)) to++;
    while (to > 0 && held.offsetTop + dy < mid(to - 1)) to--;
    return { ...g, dy, to };
  };
  const shift = (i: number) => !drag ? undefined
    : i === drag.from ? `translateY(${drag.dy}px)`
    : i > drag.from && i <= drag.to ? `translateY(${-drag.h}px)`
    : i < drag.from && i >= drag.to ? `translateY(${drag.h}px)` : undefined;
  const info = (d: NonNullable<ReturnType<typeof discByKey>>) => (
    <button type="button" onClick={() => setOpen(open === d.key ? null : d.key)} aria-expanded={open === d.key} className="min-w-0 flex-1 min-h-11 text-left">
      <p className="text-white text-sm font-bold">{d.name} <span className="text-gray-500 font-normal text-[10px]">{d.brand}</span></p>
      <p className="text-[10px] font-mono text-gray-500 truncate">{nums(d)} <span className="font-sans text-[#36D7B7]">{open === d.key ? "▴ flight" : "▾ flight"}</span></p>
      {bar(d.key)}
    </button>
  );
  // Tier in words at the end of the bar: a 1.5 px rim alone can't tell silver from white at 390 px.
  const tierText = (key: string) => {
    const pts = mastery[key] ?? 0, t = masteryTier(pts);
    if (pts <= 0) return null;
    return <span aria-hidden className="shrink-0 text-[10px] font-bold leading-none" style={{ color: t >= 0 ? MASTERY_TIERS[t].color : "#878f9e" }}>{t >= 0 ? `${MASTERY_TIERS[t].name} · ${pts}` : `${pts} pts`}</span>;
  };
  // Thin mastery bar toward the next tier, in the CURRENT tier's colour (grey below Bronze; full at Diamond).
  const bar = (key: string) => {
    const pts = mastery[key] ?? 0, { tier, next, frac } = masteryProgress(pts);
    return (
      <span className="mt-1 flex items-center gap-2">
        <span role="img" aria-label={`Mastery ${pts} points${tier >= 0 ? `, ${MASTERY_TIERS[tier].name}` : ""}${next ? `, next ${next.name} at ${next.points}` : ""}`} className="block flex-1 h-1 rounded bg-white/10 overflow-hidden">
          <span className="block h-full rounded" style={{ width: `${Math.round(frac * 100)}%`, background: tier >= 0 ? MASTERY_TIERS[tier].color : "#878f9e" }} />
        </span>
        {tierText(key)}
      </span>
    );
  };
  const card = (d: NonNullable<ReturnType<typeof discByKey>>) => open === d.key && <><FlightShapeCard disc={d} /><MasteryCard name={d.name} points={mastery[d.key] ?? 0} /></>;
  const row = (d: NonNullable<ReturnType<typeof discByKey>>, action: React.ReactNode) => (
    <div key={d.key} className="bg-[#1a1d23] border border-white/5 rounded-lg px-3 py-2 space-y-2">
      <div className="flex items-center gap-2.5">
        <DiscDot color={d.color} points={mastery[d.key] ?? 0} />
        {info(d)}
        {action}
      </div>
      {card(d)}
    </div>
  );
  return (
    <div className="absolute inset-0 z-30 bg-[#0f1117]/95 backdrop-blur-sm rounded-lg flex flex-col">
      <div className="w-full max-w-xs lg:max-w-md mx-auto flex flex-col h-full px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)] text-left">
        <div className="flex items-center justify-between shrink-0">
          <h2 className="text-white font-black text-xl">Your Bag · {bag.length}/{BAG_MAX}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -my-2 -mr-3 text-gray-400 hover:text-white text-2xl leading-none">×</button>
        </div>
        <p className="text-gray-500 text-[11px] mt-1 shrink-0">Carry up to {BAG_MAX} discs into a round — only these are usable. {full ? "Bag's full; remove one to swap." : "Add discs from your collection below."}</p>
        <div className="flex-1 overflow-y-auto mt-2.5 space-y-2 pr-0.5 -mr-0.5">
          <p className="text-gray-400 text-xs font-bold uppercase tracking-wide">In your bag <span className="text-gray-600 font-normal normal-case tracking-normal">· drag the number, or ▲▼</span></p>
          {inBag.map((d, i) => (
            <div key={d.key} ref={(el) => { rows.current[i] = el; }} style={{ transform: shift(i) }}
              className={`bg-[#1a1d23] border rounded-lg px-2.5 py-2 space-y-2 ${drag?.from === i ? "relative z-10 border-[#36D7B7] shadow-xl" : `border-white/5 ${drag ? "transition-transform" : ""}`}`}>
              <div className="flex items-center gap-2">
              {/* The number and dot are the handle (44 px with the row's padding). ▲▼ do the same for keyboards. */}
              <span data-testid="bag-handle" className="shrink-0 flex items-center gap-2 min-h-11 -my-2 py-2 -ml-2.5 pl-2.5 touch-none select-none cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => {
                  if (e.button !== 0 || !e.isPrimary || inBag.length < 2) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ bag: bagNow, from: i, to: i, y0: e.clientY, dy: 0, h: rows.current[i]!.offsetHeight + 8 }); // 8 = the list's space-y-2
                }}
                onPointerMove={(e) => { if (drag && e.isPrimary) setDrag(dragAt(drag, e.clientY)); }}
                onPointerUp={(e) => {
                  if (!drag || !e.isPrimary) return; // a second finger on another row's number
                  // From the release point: a flick's last move may not have rendered yet.
                  const { to } = dragAt(drag, e.clientY);
                  if (to !== i) onMove(d.key, to);
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}>
                <span className="w-3.5 text-center text-[10px] font-mono text-gray-500 leading-none">{i + 1}<span aria-hidden className="block mt-1 text-xs">⠿</span></span>
                <DiscDot color={d.color} points={mastery[d.key] ?? 0} />
              </span>
              {info(d)}
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => onMove(d.key, i - 1)} disabled={i === 0} aria-label={`Move ${d.name} up`} className="w-8 h-11 rounded bg-white/10 hover:bg-white/15 text-gray-200 text-[11px] leading-none disabled:opacity-25">▲</button>
                <button type="button" onClick={() => onMove(d.key, i + 1)} disabled={i === inBag.length - 1} aria-label={`Move ${d.name} down`} className="w-8 h-11 rounded bg-white/10 hover:bg-white/15 text-gray-200 text-[11px] leading-none disabled:opacity-25">▼</button>
                <button type="button" onClick={() => onRemove(d.key)} disabled={bag.length <= 1} aria-label={`Remove ${d.name} from bag`} className="w-8 h-11 rounded-lg bg-white/10 hover:bg-white/15 text-gray-300 hover:text-white text-base leading-none disabled:opacity-25">×</button>
              </div>
              </div>
              {card(d)}
            </div>
          ))}
          {collection.length > 0 && <p className="text-gray-400 text-xs font-bold uppercase tracking-wide pt-1">Collection</p>}
          {collection.map((d) => row(d,
            <button type="button" onClick={() => onAdd(d.key)} disabled={full} aria-label={`Add ${d.name} to bag`}
              className="shrink-0 rounded-lg bg-[#36D7B7] hover:bg-[#2bc4a6] text-[#0f1117] text-xs font-bold px-3 min-h-11 disabled:opacity-30 disabled:bg-white/10 disabled:text-gray-500">Add</button>,
          ))}
          {locked.length > 0 && (
            <>
              <div className="flex items-center justify-between pt-1">
                <p className="text-gray-400 text-xs font-bold uppercase tracking-wide">Locked</p>
                <button type="button" onClick={onShop} className="min-h-11 px-2 -mr-2 text-[#f5d24a] text-[11px] font-bold hover:brightness-110">🛒 Shop ›</button>
              </div>
              {locked.map((d) => {
                const price = DISC_PRICE[d.key];
                return (
                  <div key={d.key} className="flex items-center gap-2.5 bg-white/[0.02] border border-white/5 rounded-lg px-3 py-2 opacity-70">
                    <span className="w-3 h-3 rounded-full shrink-0 bg-[#444]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-300 text-sm font-bold">🔒 {d.name} <span className="text-gray-600 font-normal text-[10px]">{d.brand}</span></p>
                      <p className="text-[10px] font-mono text-gray-600">{price != null ? <span className="inline-flex items-center gap-1">In the Shop · {price} <Coin className="!w-2.5 !h-2.5" /></span> : "Draft at level-up"}</p>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
