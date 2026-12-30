"use client";

import { useState } from "react";
import { readDayShot, readShotStars } from "@/lib/progress";
import { dayShotLine, SHOTS, shotOfDay, STAR_RINGS, totalShotStars } from "@/lib/discgolf/shots";
import { pxToFeet, type Achievement } from "@/lib/discgolf/engine";
import { btn, Coin, titleCardSm } from "./ui";

export type ShotResult = { stars: number; ft: number; wet: boolean; coins: number; badges: Achievement[]; dare?: string; day?: string };

function Stars({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={`${n} of 3 stars`} className={className}>
      <span className="text-[#f5d24a]">{"★".repeat(n)}</span><span className="text-white/20">{"★".repeat(3 - n)}</span>
    </span>
  );
}

// Today's shot and how it's going. On the Practice page and on top of the One Shot list.
export function DayShotCard({ today, onPick }: { today: number; onPick: (index: number) => void }) {
  const daily = shotOfDay(today), done = readDayShot(today);
  return (
    <button type="button" onClick={() => onPick(daily)}
      className="w-full min-h-11 rounded-lg bg-[#1a1d23] border border-[#36D7B7]/50 hover:border-[#36D7B7] px-2.5 py-2 text-left transition">
      <span className="block text-[#36D7B7] font-bold text-xs">Shot of the day</span>
      <span className="block text-white font-bold text-[13px] leading-tight">{SHOTS[daily].name}</span>
      <span className="block text-gray-400 text-xs mt-0.5">{done.tries ? dayShotLine(done) : "How close can you get today?"}</span>
    </button>
  );
}

// The 20 shots with their best stars. Every shot is open from the start.
export function OneShotPicker({ today, onBack, onPick }: { today: number; onBack: () => void; onPick: (index: number) => void }) {
  const [stars] = useState(readShotStars);
  return (
    <div className="w-full flex flex-col gap-2 text-left">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className={`${titleCardSm} !flex-none self-start px-3`}>‹ Back</button>
        <p className="text-[#f5d24a] font-mono font-bold text-sm">{totalShotStars(stars)}/{SHOTS.length * 3} ★</p>
      </div>
      <p className="text-gray-400 text-[11px]">One throw per try. Land within {pxToFeet(STAR_RINGS[0])} ft of the pin for 3 stars.</p>
      <DayShotCard today={today} onPick={onPick} />
      <div className="grid grid-cols-2 gap-1.5">
        {SHOTS.map((s, i) => (
          <button key={s.id} type="button" onClick={() => onPick(i)}
            className="min-h-11 rounded-lg bg-[#1a1d23] border border-white/10 hover:border-[#36D7B7]/60 px-2.5 py-2 text-left transition">
            <span className="block text-white font-bold text-[13px] leading-tight truncate">{i + 1}. {s.name}</span>
            <Stars n={stars[s.id] ?? 0} className="block text-xs mt-1" />
          </button>
        ))}
      </div>
    </div>
  );
}

// Sits at the bottom of the board, so the flight and the rings stay in view.
export function ShotResultCard({ index, result, onRetry, onNext, onList, onDare }: { index: number; result: ShotResult; onRetry: () => void; onNext: () => void; onList: () => void; onDare: () => Promise<string | null> }) {
  const { stars, ft, wet, coins, badges, dare, day } = result;
  const [note, setNote] = useState<string | null>(null); // "Link copied"
  const more = index + 1 < SHOTS.length;
  const next = stars > 0 && more; // a shot you got points to the next one; a miss points to another try
  const plain = "min-h-11 rounded-lg bg-[#1a1d23] border border-white/15 hover:border-white/35 text-white text-sm font-bold transition";
  return (
    <div className="absolute inset-x-2 bottom-2 z-20 flex justify-center">
      <div role="dialog" aria-label={`${SHOTS[index].name}: result`} className="w-full max-w-xs rounded-xl border border-white/10 bg-[#0f1117]/95 p-3 text-center shadow-lg">
        <Stars n={stars} className="block text-3xl leading-none" />
        <p className="text-white font-bold text-sm mt-1.5">
          {ft === 0 ? "In the basket!" : wet ? "In the water" : `${ft} ft from the pin`}
          {coins > 0 && <span className="text-[#f5d24a]"> · +{coins} <Coin /></span>}
        </p>
        {dare && <p className="text-[#36D7B7] text-xs font-bold mt-1">⚔ {dare}</p>}
        {day && <p className="text-[#36D7B7] text-xs font-bold mt-1">Shot of the day: {day}</p>}
        {stars === 0 && <p className="text-gray-400 text-xs mt-0.5">{SHOTS[index].hint}</p>}
        {badges.map((b) => (
          <p key={b.id} className="text-[#f5d24a] text-xs font-bold mt-1">{b.emoji} Badge: {b.name} · +{b.coins} <Coin /></p>
        ))}
        <div className={`grid ${stars > 0 ? "grid-cols-2" : "grid-cols-3"} gap-2 mt-2.5`}>
          <button type="button" data-dismiss onClick={onList} className={plain}>All shots</button>
          {stars > 0 && <button type="button" onClick={async () => setNote(await onDare())} className={plain}><span role="status">{note ?? "⚔ Dare a friend"}</span></button>}
          <button type="button" autoFocus={!next} onClick={onRetry} className={next ? plain : `${btn} !m-0 !p-0`}>↻ Retry</button>
          <button type="button" autoFocus={next} onClick={onNext} disabled={!more} className={next ? `${btn} !m-0 !p-0` : `${plain} disabled:opacity-40`}>Next</button>
        </div>
      </div>
    </div>
  );
}
