// Met à jour ../catalogue.js : nom, lien, volume conseillé et durée des sons populaires de MyInstants.
// Les fichiers sont lus une fois pour mesurer leur volume, puis jetés : seuls les liens sont gardés.
// Usage : node gen-sons.js (il faut Edge)
const fs = require("fs"), path = require("path");
const pages = [
  ...Array.from({ length: 15 }, (_, i) => `https://www.myinstants.com/fr/index/fr/?page=${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `https://www.myinstants.com/fr/index/us/?page=${i + 1}`)
];
const pause = ms => new Promise(r => setTimeout(r, ms));
const texte = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

async function liste() {
  const sons = new Map();
  let ecartes = 0;
  for (const url of pages) {
    const r = await fetch(url);
    if (!r.ok) { console.log(r.status, url); continue; }
    // Un bloc par son : le nom et le fichier ne peuvent plus venir de deux sons différents.
    for (const bloc of (await r.text()).split('<div class="instant">').slice(1)) {
      const f = bloc.match(/onclick="play\('\/media\/sounds\/([^'&]+\.mp3)'/)?.[1], n = bloc.match(/class="instant-link[^"]*"[^>]*>([^<]+)</)?.[1];
      const partage = bloc.match(/onclick="share\([^>]*?'\/media\/sounds\/([^'&]+\.mp3)'/)?.[1];
      if (!f || !n || (partage && partage !== f)) { ecartes++; continue; }
      if (!sons.has(f)) sons.set(f, texte(n));
    }
    await pause(500);
  }
  if (sons.size < 50) throw new Error("Trop peu de sons trouvés : la page de MyInstants a sans doute changé.");
  console.log(sons.size + " sons listés, " + ecartes + " écartés");
  return [...sons];
}

async function mesureTout(sons, page) {
  const sortie = new Array(sons.length);
  let i = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (i < sons.length) {
      const k = i++, [f, n] = sons[k];
      try {
 const r = await fetch("https://www.myinstants.com/media/sounds/" + f, { signal: AbortSignal.timeout(20000) });
        const b = Buffer.from(await r.arrayBuffer());
        if (!r.ok || b.length > 3e6) continue;
        const m = await page.js(`mesure(Uint8Array.from(atob("${b.toString("base64")}"), c => c.charCodeAt(0)).buffer)`);
        if (m && m.v) sortie[k] = [n, f, m.v, m.d];
      } catch { /* son illisible : on l'écarte */ }
      await pause(100);
    }
  }));
  return sortie.filter(Boolean);
}
function ecrit(sons) {
  if (sons.length < 50) throw new Error("Trop peu de sons mesurés, catalogue inchangé.");
  fs.writeFileSync(path.join(__dirname, "../catalogue.js"), "// Généré par outils/gen-sons.js : [nom, fichier, volume, durée]\nconst CATALOGUE = " + JSON.stringify(sons) + ";\n");
  const v = sons.map(s => s[2]).sort((a, b) => a - b);
  console.log(sons.length + " sons mesurés ; volume de " + v[0] + " à " + v[v.length - 1] + ", médian " + v[v.length >> 1]);
  console.log(sons.slice(0, 6).map(s => s[0] + " -> " + s[1]).join("\n"));
}

// Réutilise le navigateur de test pour décoder les MP3.
const source = fs.readFileSync(path.join(__dirname, "essai-navigateur.js"), "utf8");
const debut = source.slice(0, source.indexOf("  const h = await onglet"));
liste().then(sons => new Function("require", "__dirname", "process", "sons", "mesureTout", "ecrit", debut + `
  try { ecrit(await mesureTout(sons, await onglet("mesure"))); } catch (e) { console.log(e.message); process.exitCode = 1; }
  nav.kill(); serveur.close(); process.exit();
})();`)(require, __dirname, process, sons, mesureTout, ecrit));
