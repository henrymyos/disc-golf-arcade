// "Removed Buzzz · Undo" for 5 s after something you can take back. Low on the menus;
// under the board's own numbers during a round, where the bottom is the disc rack.
export type Undo = { text: string; run: () => void; on: "title" | "playing" };
export function UndoToast({ undo, onUndo }: { undo: Undo; onUndo: () => void }) {
  return (
    <div role="status" data-testid="undo" className={`fixed left-1/2 z-[70] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 ${undo.on === "title" ? "bottom-[max(env(safe-area-inset-bottom),1rem)]" : "top-[calc(max(env(safe-area-inset-top),0.75rem)+4rem)]"}`}>
      <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-[#1a1d23] pl-4 pr-1 shadow-lg shadow-black/50">
        <span className="py-2 text-sm text-white">{undo.text}</span>
        <button type="button" onClick={onUndo} className="min-h-11 shrink-0 px-3 text-sm font-bold text-[#36D7B7] hover:text-white">Undo</button>
      </div>
    </div>
  );
}
