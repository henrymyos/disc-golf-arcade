import { describe, it, expect } from "vitest";
import { rateLimited } from "../lib/rate-limit";

describe("rateLimited", () => {
  it("allows 10 hits a minute per key, then refuses", () => {
    for (let i = 0; i < 10; i++) expect(rateLimited("t:a")).toBe(false);
    expect(rateLimited("t:a")).toBe(true);
  });
  it("keeps keys apart (replay shares don't eat the score budget)", () => {
    for (let i = 0; i < 10; i++) rateLimited("t:b");
    expect(rateLimited("replay:t:b")).toBe(false);
  });
});
