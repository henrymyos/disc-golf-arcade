// Offline support that always prefers fresh content so deploys land immediately:
// network-first for every same-origin GET, falling back to the cache when offline
// or when a weak signal takes longer than PATIENCE to answer. The previous build was cache-first for static assets, which could
// pin an old JS bundle across deploys — hence this rewrite. Bump CACHE to purge
// any stale cache from older service workers on the next activation.
const CACHE = "dga-v3";
const PATIENCE = 3000; // ms
// Every deploy renames the hashed /_next/static chunks, so without a cap the
// cache keeps every old build forever. One build is ~45 files; keep ~3 builds.
const MAX_ENTRIES = 150;

// Cache keys are in insertion order and put() re-appends a key, so files the
// current build still uses stay at the end; trim the oldest from the front.
function trim(cache) {
  return cache.keys().then((keys) =>
    Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((k) => cache.delete(k))),
  );
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Pages opened from the saved copy: their files come from it too, without a second wait.
const savedPages = new Set();

// The saved file, or the app shell for a navigation; undefined when there is none.
async function savedCopy(event) {
  const { request } = event;
  const page = request.mode === "navigate";
  const saved = (await caches.match(request)) || (page ? await caches.match("/") : undefined);
  if (saved && page) savedPages.add(event.resultingClientId);
  return saved;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  const { pathname } = new URL(request.url);
  // Never let the worker serve a cached copy of itself — lets updates land.
  if (pathname === "/sw.js") return;
  // API responses are no-store and can carry a token in the URL; keep them out of Cache Storage.
  if (pathname.startsWith("/api/")) return;

  let answered = false, usedSaved = false;
  const live = fetch(request).then((res) => { answered = true; return res; });
  // waitUntil keeps the worker alive until the copy is stored; without it the
  // browser may stop the worker once the response is sent and drop the write.
  event.waitUntil(
    live
      .then((res) => {
        // A page that lost to the saved copy isn't stored: its build's files were never
        // loaded, so offline it would open without them.
        if (!res.ok || (usedSaved && request.mode === "navigate")) return;
        const copy = res.clone();
        return caches.open(CACHE).then((c) => c.put(request, copy).then(() => trim(c)));
      })
      .catch(() => {}),
  );
  // shortcut: times the wait for the first byte only; a download that stalls halfway still waits for the browser.
  const slow = new Promise((ok) => setTimeout(ok, savedPages.has(event.clientId) ? 0 : PATIENCE)).then(async () => {
    const saved = answered ? undefined : await savedCopy(event);
    // The network may have answered while the cache was read.
    if (!saved || answered) return live;
    usedSaved = true;
    return saved;
  });
  event.respondWith(
    Promise.race([live, slow]).catch(async (err) => {
      const saved = await savedCopy(event);
      if (saved) return saved;
      throw err;
    }),
  );
});
