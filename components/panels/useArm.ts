import { useEffect, useState } from "react";

// Spending coins can't be undone, so it takes two taps: the first arms that button,
// the second (within 4 s) buys. Returns the armed key and the tap handler.
export function useArm(run: (key: string, price: number) => void) {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(id);
  }, [armed]);
  const tap = (key: string, price: number) => {
    if (armed === key) { setArmed(null); run(key, price); } else setArmed(key);
  };
  return [armed, tap] as const;
}
