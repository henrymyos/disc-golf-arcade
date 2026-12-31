"use client";

import { useEffect, useRef, useState } from "react";
import { TUTORIAL_STEPS, type TutorialTarget } from "@/lib/discgolf/tutorial";

type Box = { x: number; y: number; w: number; h: number };
const CARD_W = 320;
const GAP = 10;

// The first-visit lesson's coach card: a ring around the real control the step
// is about (the board, disc rack, angle, stance or the wind arrow) and a short
// card beside it. Neither blocks the game; the player uses the real controls.
export function TutorialCoach({ step, locate, onNext, onSkip }: {
  step: number;
  locate: (t: TutorialTarget) => Box | null; // viewport box of a target, or null if it isn't on screen
  onNext: () => void;
  onSkip: () => void;
}) {
  const s = TUTORIAL_STEPS[step];
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const locateRef = useRef(locate);
  useEffect(() => { locateRef.current = locate; });
  // Follow the target: layouts settle, the minimap (wind arrow) swaps sides.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const b = s?.target ? locateRef.current(s.target) : null;
      setBox((p) => (p && b && p.x === b.x && p.y === b.y && p.w === b.w && p.h === b.h) || (!p && !b) ? p : b);
      setVp((p) => (p.w === window.innerWidth && p.h === window.innerHeight ? p : { w: window.innerWidth, h: window.innerHeight }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s]);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const shown = vp.w > 0; // the card renders a frame after mount: focus Next once it exists
  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [step, shown]);
  if (!s || !vp.w) return null;

  const last = step === TUTORIAL_STEPS.length - 1;
  const w = Math.min(CARD_W, vp.w - 24);
  // Never over the board on board steps (that's where you drag): beside it when
  // there's room (desktop), else over the control bar. Controls: just above
  // them. Wind arrow: below it. The last card sits low so the hole score shows.
  let pos: React.CSSProperties;
  let left = (vp.w - w) / 2;
  const low = { bottom: "max(env(safe-area-inset-bottom), 12px)" };
  if (vp.h < 500 && (box || last)) { // a phone held sideways: no room above or below, so beside the target
    pos = low;
    left = box && box.x > vp.w / 2 ? Math.max(box.x - w - 16, 12) : vp.w - w - 12;
  } else if (s.target === "board" && box && box.x >= w + 36) { pos = { bottom: Math.max(vp.h - box.y - box.h, 12) }; left = box.x - w - 24; } // low in the side column, under its hole info
  else if (s.target === "board" || last) pos = low;
  else if (!box) pos = { top: "50%", transform: "translateY(-50%)" };
  else {
    pos = box.y + box.h / 2 > vp.h / 2 ? { bottom: vp.h - box.y + GAP } : { top: box.y + box.h + GAP };
    left = Math.min(Math.max(box.x + box.w / 2 - w / 2, 12), vp.w - w - 12);
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40" data-testid="tutorial">
      {box ? (
        <div
          aria-hidden
          className="absolute rounded-xl border-2 border-[#36D7B7] motion-safe:animate-pulse"
          style={{
            left: box.x - 4, top: box.y - 4, width: box.w + 8, height: box.h + 8,
            // Dim everything but the target (the board step dims nothing: it's all target).
            boxShadow: s.target === "board" ? "0 0 0 3px rgba(54,215,183,0.25)" : "0 0 0 9999px rgba(8,10,14,0.55)",
          }}
        />
      ) : !last && (
        <div aria-hidden className="absolute inset-0 bg-[#080a0e]/55" />
      )}
      <div
        role="dialog"
        aria-labelledby="tut-title"
        aria-describedby="tut-body"
        className="pointer-events-auto absolute rounded-xl border border-[#36D7B7]/50 bg-[#13161b]/95 px-4 py-3 text-left shadow-2xl"
        style={{ ...pos, left, width: w }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#36D7B7]">
          {last ? "Lesson complete" : `Lesson · ${step + 1} of ${TUTORIAL_STEPS.length - 1}`}
        </p>
        <h2 id="tut-title" className="mt-0.5 text-white font-black text-base leading-tight">{s.title}</h2>
        <p id="tut-body" className="mt-1 text-gray-200 text-sm leading-snug">{s.body}</p>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {last ? <span /> : (
            <button type="button" onClick={onSkip} className="min-h-11 px-2 -ml-2 text-sm text-gray-400 hover:text-white underline underline-offset-4">
              Skip tutorial
            </button>
          )}
          {s.waitFor ? (
            <span className="text-xs font-semibold text-[#f5d24a]">{s.waitFor === "throw" ? "Your turn: throw" : "Your turn: hole out"}</span>
          ) : (
            <button ref={nextRef} type="button" onClick={onNext} className="min-h-11 rounded-lg bg-[#36D7B7] hover:bg-[#2fc4a6] px-5 text-sm font-bold text-[#0f1117] transition">
              {last ? "Start playing" : step === 0 ? "Show me" : "Next"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
