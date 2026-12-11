import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// ARIA 1.2 forbids naming generic elements: screen readers skip aria-label on a
// plain span/div/p, so star ratings and chips read as "★★☆" or nothing.
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });

describe("aria-label needs a role on generic elements", () => {
  it("every span/div/p with aria-label also sets role", () => {
    const bad = ["components", "app"].flatMap(files).flatMap((f) =>
      (readFileSync(f, "utf8").match(/<(span|div|p)\b[^>]*aria-label=[^>]*>/g) ?? [])
        .filter((tag) => !/\brole=/.test(tag))
        .map((tag) => `${f}: ${tag.slice(0, 80)}`),
    );
    expect(bad).toEqual([]);
  });
});
