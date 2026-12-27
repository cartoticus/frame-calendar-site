// Keeps the app working offline. App files: network first so updates show at once, cache when offline.
// Weather, scores and Google data are not cached here; pages keep their own last readings where useful.
const CACHE = "frame-v28";
const FILES = ["./", "index.html", "home.js", "common.js", "holidays-data.js", "holidays.html", "holidays.js", "holiday_info.json", "sports-data.js", "sports.html", "sports.js", "team.html", "team.js", "playoff.js", "ice.html", "ice.js", "near.js", "fly.html", "fly.js", "fly.json", "lakes.html", "lakes.js", "lakes.json", "records.html", "records.js", "fish-records.json", "weather.html", "weather.js", "workout.html", "workout.js", "workouts.json", "settings.html", "settings.js", "fishing.html", "app.js", "fishing.js", "style.css", "notes.html", "notes.js", "gtasks.js", "ask.html", "ask.js", "learn.html", "learn.js", "knots.js", "fishing-guide.json", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
// Only this app's own old caches are removed: other sites on cartoticus.github.io share this origin.
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^(frame|fishing)-v\d+$/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(caches.open(CACHE).then(async c => {
    try {
      const r = await fetch(e.request, { cache: "no-cache" }); // revalidate with GitHub Pages so a fix shows at once
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});
