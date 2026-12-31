import type { ComponentProps } from "react";

export const GAMES_URL = "https://game-drawer-ae1cf530.vercel.app";

// Top-left of the screen: the mirror image of the title's ⚙ (same frame, same 44 px).
export const gamesCorner = "absolute z-10 w-11 h-11 top-[max(env(safe-area-inset-top),0.5rem)] left-[max(0.75rem,calc(50%_-_240px_+_0.75rem))] lg:left-[max(1.25rem,calc(50%_-_560px_+_1.25rem))]";

// The way back to the Game Drawer (all the games). In a round, pass an onClick that asks first.
export function GamesLink({ className = "", ...props }: ComponentProps<"a">) {
  return (
    <a href={GAMES_URL} title="All games" data-testid="games" {...props}
      className={`shrink-0 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 active:bg-white/15 text-gray-300 hover:text-white font-bold leading-none transition ${className || gamesCorner} ${className.includes("flex-row") ? "gap-1.5 text-sm" : "flex-col gap-0.5 text-[10px]"}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
        <path d="m3 11 9-8 9 8M5.5 9v11h13V9" />
      </svg>
      Games
    </a>
  );
}
