import { useState } from "react";

// A view choice (the open tab, a filter) remembered on this device only.
export function useSaved<T extends string>(name: string, allowed: readonly T[], initial: T = allowed[0]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(`dga.view.${name}`) as T;
      return allowed.includes(v) ? v : initial;
    } catch { return initial; }
  });
  const save = (v: T) => {
    setValue(v);
    try { localStorage.setItem(`dga.view.${name}`, v); } catch { /* storage blocked: just this visit */ }
  };
  return [value, save] as const;
}
