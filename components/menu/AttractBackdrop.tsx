"use client";

import { useEffect, useRef } from "react";
import { createDemoHole, DEMO_W, DEMO_H } from "../game/demoHole";

// The How to Play demo hole as the title screen's hero: a muted loop of a disc
// flying from the tee to the basket, so a first visit shows a course and a
// throw. Upright like the real game (tee at the bottom, throwing up the screen)
// and trimmed to the fairway (most of the empty rough either side is dropped),
// so the whole hole reads as a narrow column under the title instead of hiding
// behind the menu. It stops drawing while the tab is hidden, and under
// prefers-reduced-motion it paints a single still frame (mid-approach).
const STILL_AT_MS = 6_600;
// The part of the demo canvas that holds the hole: x 56..184 (fairway + trees +
// pond, a little rough each side) by y 4..268 (room past the basket so its ring
// clears the edge feather, to just behind the tee).
const SRC = { x0: 56, x1: 184, y0: 4, y1: 268 };
const STRIP_W = SRC.x1 - SRC.x0; // 128
const STRIP_H = SRC.y1 - SRC.y0; // 264: the hole's length runs bottom → top

export function AttractBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const off = document.createElement("canvas");
    off.width = DEMO_W;
    off.height = DEMO_H;
    const offCtx = off.getContext("2d");
    if (!offCtx) return;
    const demo = createDemoHole(offCtx, { teach: false });
    ctx.imageSmoothingEnabled = false;
    const paint = (tt: number, now: number) => {
      demo.frame(tt, now, false);
      ctx.drawImage(off, -SRC.x0, -SRC.y0);
    };
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      paint(STILL_AT_MS, 0);
      return;
    }
    let raf = 0;
    let offset = 0;      // ms of loop already played before the last pause
    let startT = 0;
    const render = (now: number) => {
      // Hidden on short phones (CSS below): keep the loop clock, skip the draw.
      if (cv.clientWidth) paint((offset + now - startT) % demo.total, now);
      raf = requestAnimationFrame(render);
    };
    const start = () => {
      if (raf) return;
      startT = performance.now();
      raf = requestAnimationFrame(render);
    };
    const stop = () => {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
      offset += performance.now() - startT;
    };
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    if (!document.hidden) start();
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stop();
    };
  }, []);
  const feather = "linear-gradient(to right, transparent, #000 14%, #000 86%, transparent), linear-gradient(to bottom, transparent, #000 6%, #000 94%, transparent)";
  return (
    <canvas
      ref={canvasRef}
      width={STRIP_W}
      height={STRIP_H}
      data-attract
      aria-hidden
      // Phones keep the old sideways strip's 122 px height so the 390x844 home still fits
      // with the Support link; short phones (<= 760 px tall) drop it entirely.
      className="pointer-events-none block h-[122px] lg:h-[300px] w-auto max-lg:[@media(max-height:760px)]:hidden"
      style={{
        imageRendering: "pixelated",
        aspectRatio: `${STRIP_W} / ${STRIP_H}`,
        // Feather every edge so the strip melts into the menu background.
        maskImage: feather,
        WebkitMaskImage: feather,
        maskComposite: "intersect",
        WebkitMaskComposite: "source-in",
      }}
    />
  );
}
