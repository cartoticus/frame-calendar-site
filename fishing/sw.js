// Keeps the app working offline. App files: network first so updates show at once, cache when offline.
// Weather and river data are not cached here; the page keeps its own last readings.
const CACHE = "fishing-v11";
const FILES = ["./", "index.html", "app.js", "fishing.js", "style.css", "notes.html", "notes.js", "gtasks.js", "ask.html", "ask.js", "learn.html", "learn.js", "knots.js", "fishing-guide.json", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(caches.open(CACHE).then(async c => {
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});
