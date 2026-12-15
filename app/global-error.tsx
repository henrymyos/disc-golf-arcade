"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import "./globals.css";

// Only shows if the root layout itself throws (app/error.tsx covers everything
// below it). Without it Next falls back to a bare page that turns white on a
// light-mode phone; this keeps the dark "Hit a tree" screen. It replaces the
// layout, so it brings its own <html>/<body> and styles.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#0f1117]">
        <title>Disc Golf Arcade</title>
        <main className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
          <p className="text-5xl" aria-hidden>🌳</p>
          <h1 className="mt-4 text-2xl font-black text-white">Hit a tree</h1>
          <p className="mt-2 text-sm text-white/60">Something went wrong. Try again, or reload the page if it keeps happening.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 rounded-lg bg-[#36D7B7] px-5 py-2 text-sm font-bold text-[#0f1117] transition hover:bg-[#2ec2a6]"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
