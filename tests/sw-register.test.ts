import { describe, it, expect } from "vitest";
import { missedFiles } from "@/app/sw-register";

describe("first visit offline files", () => {
  it("asks again for the page and the build files from before the worker took over", () => {
    const o = "https://game.test";
    const js = { name: `${o}/_next/static/chunks/a.js`, startTime: 10 };
    expect(missedFiles([
      js, js,
      { name: `${o}/_next/static/chunks/late.js`, startTime: 900 }, // the worker saw this one
      { name: `${o}/api/stats`, startTime: 20 },
      { name: "https://other.test/_next/static/x.js", startTime: 20 },
    ], o, 500)).toEqual(["/", js.name]);
  });
});
