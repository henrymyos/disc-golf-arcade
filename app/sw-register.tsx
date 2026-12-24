"use client";

import { useEffect } from "react";

// What the first visit loaded before the worker took over, so it never saw them:
// the page itself and the build files requested before `takeover`.
export function missedFiles(entries: { name: string; startTime: number }[], origin: string, takeover: number): string[] {
  const files = entries.filter((e) => e.startTime < takeover && e.name.startsWith(`${origin}/_next/static/`)).map((e) => e.name);
  return [...new Set(["/", ...files])];
}

// Registers the offline service worker (production only, so dev stays fresh).
export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    const sw = navigator.serviceWorker;
    // First visit: ask for those files again through the worker, which caches them (the
    // build files come from the browser's own cache). Without this, one visit wasn't
    // enough to play offline. `buffered` also reports the ones still loading at takeover.
    if (!sw.controller) {
      sw.addEventListener("controllerchange", () => {
        const takeover = performance.now(), asked = new Set<string>();
        const again = (entries: PerformanceEntryList) => {
          for (const f of missedFiles(entries, location.origin, takeover)) {
            if (asked.has(f)) continue;
            asked.add(f);
            fetch(f).catch(() => {});
          }
        };
        again([]);
        new PerformanceObserver((list) => again(list.getEntries())).observe({ type: "resource", buffered: true });
      }, { once: true });
    }
    sw.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
