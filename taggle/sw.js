"use strict";
/* Réseau d'abord : une mise à jour publiée arrive tout de suite. Sans réseau, on sert la copie. */
const CACHE = "taggle-v1";
const FILES = ["./", "style.css", "mobile.css", "anim.css", "cosmetiques.js", "perso.js", "boutique.js", "packs.js", "extras.js", "manette.js", "phrases.js", "partie.js", "vocal.js", "ecran.js", "sons.js", "game.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
const PEERJS = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
const CDN = ["unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, { cache: "reload" })));
  // Les bruitages aussi, sans bloquer l'installation s'il en manque un.
  const sons = ["cloche", "coup", "gong", "badum", "rires", "clown", "toon", "foule", "huees", "bravo", "clap", "ohhh", "ressort", "glisse", "magie", "disparait", "bisou", "tac", "prout1", "prout2", "prout3",
    "boom", "bruh", "cheh", "violon", "homernul", "rate", "chat", "ohnon", "glas", "alerte",
  "getout", "tousse", "amongus", "bombo", "uwu", "ayyy", "sensibilite", "okay", "batlec", "ouille", "aaugh", "mario", "glisse_chef", "buzzer", "windows", "fortnite",
  "animewow", "choc", "tir", "peter", "gogole", "dundun", "omg", "cena", "yay", "heehee", "discord", "toctoc", "coucou", "plustard",
    "tg_simple", "tg_cobra", "tg_homer", "tg_aller", "tg_ouvre", "tg_groland", "tg_fermer", "tg_moche", "tg_flanders", "tg_kassos", "tg_rhobalas", "tg_amixem", "tg_vilebrequin", "tg_vilebrequin2", "tg_faaah", "tg_perceval"];
  await Promise.allSettled(sons.map(n => cache.add(`sons/${n}.mp3`)));
  // Facultatif : l'installation ne doit pas échouer si ce site externe est en panne.
  try { await cache.put(PEERJS, await fetch(PEERJS, { mode: "no-cors" })); } catch { /* sera mis en cache plus tard */ }
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  // Le domaine héberge d'autres applis : on ne supprime que nos anciens caches.
  for (const k of await caches.keys()) if (k.startsWith("taggle-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (CDN.includes(url.hostname)) e.respondWith(cacheFirst(e, req));
  else if (req.url.startsWith(self.registration.scope)) e.respondWith(networkFirst(e, req));
});

async function cacheFirst(e, req) {
  const cache = await caches.open(CACHE), hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") e.waitUntil(cache.put(req, res.clone()));
  return res;
}
async function networkFirst(e, req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req.mode === "navigate" ? req : new Request(req, { cache: "no-cache" }));
    if (res.ok && !new URL(req.url).search) e.waitUntil(cache.put(req, res.clone()));
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === "navigate" && await cache.match("./"));
    if (hit) return hit;
    throw err;
  }
}
