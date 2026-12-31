// Wanikanify service worker — offline shell + update-on-reload.
// Bump VERSION on every deploy so clients detect and pull the new build.
const VERSION = "2026-12-31-radicals-listonly";
const CACHE = "wanikanify-" + VERSION;
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./torii.svg"];
const LIBS = [
  "https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js",
  "https://cdn.jsdelivr.net/npm/fzstd@0.1.1/umd/index.js",
  "https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js"
];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    for (const u of LIBS) { try { await c.add(u); } catch (_) {} }
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => { if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  // Live data: always hit the network, never cache (WaniKani API/images, Jotoba dictionary).
  if (/(^|\.)wanikani\.com$|(^|\.)jotoba\.de$|(^|\.)kanjiapi\.dev$/.test(url.hostname)) return;
  // App HTML: network-first so new deploys show immediately; fall back to cache offline.
  if (req.mode === "navigate" || req.destination === "document") {
    e.respondWith((async () => {
      try {
        const net = await fetch(req);
        const c = await caches.open(CACHE);
        c.put("./index.html", net.clone());
        return net;
      } catch (_) {
        return (await caches.match("./index.html")) || (await caches.match(req)) || Response.error();
      }
    })());
    return;
  }
  // Everything else (libraries, icons, manifest): cache-first.
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const net = await fetch(req);
      if (net && net.ok) { const c = await caches.open(CACHE); c.put(req, net.clone()); }
      return net;
    } catch (_) { return hit || Response.error(); }
  })());
});
