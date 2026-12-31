// Relais de recherche MyInstants, à déployer sur Cloudflare Workers (facultatif).
// 1. dash.cloudflare.com > Workers > créer un Worker, coller ce fichier, déployer.
// 2. Copier l'adresse obtenue dans RELAIS, en haut de ../soundboard.js.
// Il ne renvoie que des noms et des liens, une recherche à la fois, gardée un jour en cache.
export default {
  async fetch(requete) {
    const entetes = { "content-type": "application/json", "access-control-allow-origin": "https://kfcgaming.github.io" };
    const q = (new URL(requete.url).searchParams.get("q") || "").trim().slice(0, 60);
    if (q.length < 2) return new Response("[]", { headers: entetes });
    const r = await fetch("https://www.myinstants.com/fr/search/?name=" + encodeURIComponent(q), { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!r.ok) return new Response("[]", { status: 502, headers: entetes });
    const html = await r.text(), sons = new Map();
    const texte = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim();
    for (const bloc of html.split('<div class="instant">').slice(1)) {
      const f = bloc.match(/onclick="play\('\/media\/sounds\/([^'&]+\.mp3)'/)?.[1], n = bloc.match(/class="instant-link[^"]*"[^>]*>([^<]+)</)?.[1];
      if (f && n && !sons.has(f)) sons.set(f, texte(n));
    }
    return new Response(JSON.stringify([...sons].map(([f, n]) => [n, f])), { headers: entetes });
  }
};
