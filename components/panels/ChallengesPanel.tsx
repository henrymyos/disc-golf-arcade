"use client";

import { fmtCoins } from "@/lib/discgolf/wallet";
import { centralWeekFromDay, dailyResetLabel, weeklyResetLabel } from "@/lib/discgolf/time";
import {
  dailyChallenges, weeklyChallenges, roundsThisDay, roundsThisWeek, dailyClaimKey, eventClaimKey, type Challenge, type EventRound,
} from "@/lib/discgolf/events";
import { Coin } from "./ui";


// Recurring challenges that pay coins: DAILY objectives (reset each day) and
// WEEKLY ones (reset each week), each list ending in its all-three bonus. Progress is read from saved round
// history; claims are marked in the owned set so they survive a refresh and
// can't be claimed twice.
export function ChallengesPanel({ history, owned, coins, today, onClaim, onClose }: {
  history: EventRound[];
  owned: string[];
  coins: number;
  today: number; // current day number
  onClaim: (claimKey: string, reward: number) => void;
  onClose: () => void;
}) {
  const week = centralWeekFromDay(today); // follows `today`, so both lists roll over together
  const dayRows = roundsThisDay(history, today);
  const weekRows = roundsThisWeek(history, week);
  const row = (c: Challenge, rows: EventRound[], claimKey: string) => {
    const have = Math.min(c.measure(rows), c.goal);
    const done = have >= c.goal;
    const claimed = owned.includes(claimKey);
    const pct = Math.round((have / c.goal) * 100);
    return (
      <div key={c.id} className="flex items-center gap-2 bg-[#1a1d23] border border-white/10 rounded-lg px-2.5 py-1.5">
        <span className="text-base leading-none shrink-0">{c.emoji}</span>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-xs leading-snug">{c.desc}</p>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-1 bg-white/10 rounded overflow-hidden">
              <div className="h-full rounded bg-[#36D7B7]" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-gray-400 font-mono text-[10px]">{have}/{c.goal}</span>
          </div>
        </div>
        {claimed ? (
          <span className="shrink-0 w-16 text-center text-xs font-bold text-[#36D7B7]">Claimed ✓</span>
        ) : (
          <button
            type="button"
            onClick={() => onClaim(claimKey, c.reward)}
            disabled={!done}
            aria-label={`${done ? "Claim" : "Not finished yet:"} ${c.reward} coins, ${c.desc}`}
            className="shrink-0 w-16 min-h-11 rounded-md bg-[#36D7B7] hover:bg-[#2bc4a6] text-[#0f1117] text-xs font-bold leading-tight disabled:bg-white/5 disabled:text-[#f5d24a]"
          >
            {done && <span className="block">Claim</span>}
            <span className="inline-flex items-center gap-0.5">+{c.reward} <Coin className="!w-2 !h-2" /></span>
          </button>
        )}
      </div>
    );
  };
  const daily = dailyChallenges(today).map((c) => ({ c, rows: dayRows, key: dailyClaimKey(today, c.id) }));
  const weekly = weeklyChallenges(week).map((c) => ({ c, rows: weekRows, key: eventClaimKey(week, c.id) }));
  const ready = [...daily, ...weekly].filter(({ c, rows, key }) => c.measure(rows) >= c.goal && !owned.includes(key));
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-[#0f1117]/95 backdrop-blur-sm px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)] flex items-start justify-center rounded-lg">
      <div className="w-full max-w-xs lg:max-w-md space-y-1.5 my-auto text-left">
        <div className="flex items-center justify-between pb-0.5">
          <h2 className="text-white font-black text-xl">Goals</h2>
          <div className="flex items-center gap-2">
            <span className="text-[#f5d24a] font-bold font-mono text-sm inline-flex items-center gap-1">{fmtCoins(coins)} <Coin /></span>
            <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 -my-2 -mr-3 text-gray-400 hover:text-white text-2xl leading-none">×</button>
          </div>
        </div>

        {/* Daily: one or two sittings, reset every day */}
        <p className="text-gray-400 text-[10px] font-semibold uppercase tracking-wide">Daily · {dailyResetLabel(today)}</p>
        {daily.map(({ c, rows, key }) => row(c, rows, key))}

        {/* Weekly: a few rounds, reset every week */}
        <p className="text-gray-400 text-[10px] font-semibold uppercase tracking-wide pt-0.5">Weekly · {weeklyResetLabel(week)}</p>
        {weekly.map(({ c, rows, key }) => row(c, rows, key))}

        {ready.length > 1 && (
          <button type="button" onClick={() => ready.forEach(({ c, key }) => onClaim(key, c.reward))} className="w-full min-h-11 !mt-3 rounded-lg bg-[#36D7B7] hover:bg-[#2bc4a6] text-[#0f1117] text-sm font-bold">
            Claim all {ready.length} · +{ready.reduce((n, { c }) => n + c.reward, 0)} <Coin />
          </button>
        )}

      </div>
    </div>
  );
}
