import { useEffect, useRef } from "react";

// next build type-checks with TypeScript 6, which has no CloseWatcher type yet.
declare class CloseWatcher { onclose: (() => void) | null; destroy(): void }

// Android's Back button / gesture (Chrome's CloseWatcher). `action` says what Back
// does right now, or null to let it leave the site as usual. Asked again after every
// render, whenever the page's elements change (a lazy panel mounts, a panel opens its own
// popup: the caller doesn't render for those), and after each Back.
// shortcut: Safari has no CloseWatcher, so an iPhone's back swipe still leaves; add it there if Safari ships one.
export function useBackButton(action: () => (() => void) | null) {
  const actionRef = useRef(action);
  const watcher = useRef<CloseWatcher | null>(null);
  const sync = useRef(() => {
    if (typeof CloseWatcher === "undefined" || !matchMedia("(pointer: coarse)").matches) return;
    if (!actionRef.current()) { watcher.current?.destroy(); watcher.current = null; return; }
    if (watcher.current) return;
    const w = watcher.current = new CloseWatcher();
    w.onclose = () => {
      watcher.current = null;
      actionRef.current()?.();
      requestAnimationFrame(() => sync.current());
    };
  });
  useEffect(() => { actionRef.current = action; sync.current(); });
  useEffect(() => {
    // A tablet's Esc key fires the watcher too; the keydown handlers already act on it.
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape" && watcher.current) e.preventDefault(); };
    window.addEventListener("keydown", onEsc, true);
    const dom = new MutationObserver(() => sync.current());
    dom.observe(document.body, { childList: true, subtree: true });
    return () => { dom.disconnect(); window.removeEventListener("keydown", onEsc, true); watcher.current?.destroy(); watcher.current = null; };
  }, []);
}
