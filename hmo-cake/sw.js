// Réseau d'abord (les mises à jour arrivent tout de suite), cache en secours.
const CACHE = "hmo-v8";
const FICHIERS = ["./", "index.html", "style.css", "soundboard.js", "catalogue.js", "animations.js", "avatars.js", "regles.js", "sons.js", "scene.js", "reseau.js", "bonus.js", "photo.js", "ambiance.js", "app.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
