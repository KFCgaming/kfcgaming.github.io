// Garde l'application, ses modèles et ses sons sur l'appareil. Les données en direct ne sont jamais gardées.
const CACHE = 'stormscape-1';
const BASE = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/icone-512.png', 'lib/three.min.js', 'lib/leaflet.js', 'lib/leaflet.css'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(BASE);
    // tous les scripts de la page : l'application s'ouvre sans réseau dès la deuxième visite
    const page = await (await c.match('index.html')).text();
    await c.addAll([...page.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((u) => !BASE.includes(u)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('stormscape-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  const lourd = /\/(sons|modeles|lib|icones)\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(CACHE), garde = await c.match(e.request, { ignoreSearch: true });
    // fichiers lourds : la copie locale suffit ; code et page : la version en ligne d'abord
    if (garde && lourd) return garde;
    try {
      const r = await fetch(e.request);
      if (r.ok && r.status === 200) c.put(e.request, r.clone()).catch(() => {});
      return r;
    } catch (err) {
      if (garde) return garde;
      if (e.request.mode === 'navigate') { const p = await c.match('index.html'); if (p) return p; }
      throw err;
    }
  })());
});
