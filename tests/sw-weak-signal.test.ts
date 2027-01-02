import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Runs public/sw.js with a fake network and cache; timers fire at once and are recorded.
function worker(fetch: () => Promise<unknown>, saved: Record<string, string>) {
  const on: Record<string, (e: unknown) => void> = {}, timers: number[] = [];
  const url = (r: string | { url: string }) => (typeof r === "string" ? `https://x.test${r}` : r.url);
  const cache = { put: async (r: { url: string }, res: { body: string }) => void (saved[r.url] = res.body), keys: async () => [] };
  const caches = { open: async () => cache, match: async (r: string) => (saved[url(r)] ? { body: saved[url(r)] } : undefined) };
  new Function("self", "caches", "fetch", "location", "setTimeout", readFileSync("public/sw.js", "utf8"))(
    { addEventListener: (t: string, h: (e: unknown) => void) => (on[t] = h) }, caches, fetch, { origin: "https://x.test" },
    (fn: () => void, ms: number) => { timers.push(ms); setImmediate(fn); },
  );
  const ask = (path: string, ids: { clientId?: string; resultingClientId?: string } = {}) => {
    let answer!: Promise<{ body: string }>;
    const kept: Promise<unknown>[] = [];
    on.fetch({
      request: { method: "GET", url: `https://x.test${path}`, mode: ids.resultingClientId ? "navigate" : "no-cors" }, ...ids,
      waitUntil: (p: Promise<unknown>) => kept.push(p), respondWith: (p: Promise<{ body: string }>) => (answer = p),
    });
    return { answer, kept: () => Promise.all(kept) };
  };
  return { ask, timers };
}
const reply = (body: string) => ({ ok: true, body, clone: () => ({ body }) });

test("a network that doesn't answer opens the saved game, its files without a second wait", async () => {
  const saved: Record<string, string> = { "https://x.test/": "old page", "https://x.test/a.js": "old a" };
  const late: ((r: unknown) => void)[] = [];
  const { ask, timers } = worker(() => new Promise((ok) => late.push(ok)), saved);
  const page = ask("/?ch=1", { resultingClientId: "p" });
  expect((await page.answer).body).toBe("old page");
  const file = ask("/a.js", { clientId: "p" });
  expect((await file.answer).body).toBe("old a");
  expect(timers[0]).toBeGreaterThanOrEqual(1000);
  expect(timers[1]).toBe(0);
  // The late page isn't stored (its own files never loaded); a late file is.
  late[0](reply("new page"));
  late[1](reply("new a"));
  await Promise.all([page.kept(), file.kept()]);
  expect(saved).toEqual({ "https://x.test/": "old page", "https://x.test/a.js": "new a" });
  // Nothing saved: keep waiting for the network.
  const other = ask("/b.js", { clientId: "p" });
  await new Promise((ok) => setTimeout(ok, 20));
  late[2](reply("b"));
  expect((await other.answer).body).toBe("b");
});

test("a network that answers wins; one that fails uses the saved copy", async () => {
  const saved: Record<string, string> = { "https://x.test/": "old page" };
  const page = worker(async () => reply("new page"), saved).ask("/", { resultingClientId: "p" });
  expect((await page.answer).body).toBe("new page");
  await page.kept();
  const offline = worker(async () => { throw new TypeError("offline"); }, saved);
  expect((await offline.ask("/", { resultingClientId: "p" }).answer).body).toBe("new page");
  await expect(offline.ask("/b.js").answer).rejects.toThrow("offline");
});
