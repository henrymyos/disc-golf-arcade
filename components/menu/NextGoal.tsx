"use client";

// A short toast for goal news (shown over whatever screen is up).
export function GoalToast({ emoji, text }: { emoji: string; text: string }) {
  return (
    <div role="status" className="pointer-events-none fixed left-1/2 top-[max(env(safe-area-inset-top),0.75rem)] z-[70] w-max max-w-[calc(100vw-1rem)] -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-full border border-[#f5d24a]/60 bg-[#1a1d23] px-4 py-2 shadow-lg">
        <span aria-hidden>{emoji}</span>
        <span className="text-[13px] sm:text-sm font-bold text-white">{text}</span>
      </div>
    </div>
  );
}
