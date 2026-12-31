// Génère ../avatars.js à partir des personnages de Taggle, sans les pièces NSFW.
// Usage : node gen-avatars.js [--liste]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = path.join(__dirname, "../../taggle");
const perso = fs.readFileSync(path.join(src, "perso.js"), "utf8");
const boutique = fs.readFileSync(path.join(src, "cosmetiques.js"), "utf8");

const base = perso.slice(perso.indexOf("const INK"), perso.indexOf("/* Pièces NSFW+"));
const start = boutique.indexOf("const BOUTIQUE");
const end = boutique.indexOf("\n};", start) + 3;
const { PARTS, SHOP, COLORS } = vm.runInNewContext(
  'const GAP = "";\n' + base + boutique.slice(start, end) + "\n;({ PARTS, SHOP: BOUTIQUE(), COLORS })"
);

// Pièces retirées en plus de celles marquées NSFW : allusions sexuelles, alcool, tabac, drogue, armes.
const BANNIS = /zizi|string|slip|sein|téton|fesse|capote|soutif|culotte|sexe|suçon|clope|cigar|pipe|joint|bière|vin\b|alcool|cocktail|défoncé|seringue|pétard|beuh|flingue|pistolet|couteau|doigt d'honneur/i;

const out = {};
for (const k of new Set([...Object.keys(PARTS), ...Object.keys(SHOP)])) {
  const own = (PARTS[k] || []).map(([n, d, hat = 0]) => [n, d, hat]);
  const shop = (SHOP[k] || []).filter(p => !p[4]).map(([n, d, , hat = 0]) => [n, d, hat]);
  // Les listes propres à la boutique n'ont pas forcément de choix vide : on en ajoute un.
  const list = [...own, ...shop];
  if (!PARTS[k] && list[0]?.[1]) list.unshift(["Rien", "", 0]);
  out[k] = list.filter(p => !BANNIS.test(p[0]));
}

if (process.argv.includes("--liste")) {
  for (const k in out) console.log(k + " (" + out[k].length + ") : " + out[k].map(p => p[0]).join(", "));
} else {
  fs.writeFileSync(
    path.join(__dirname, "../avatars.js"),
    "// Fichier généré par outils/gen-avatars.js\n" +
      "const COLORS = " + JSON.stringify(COLORS) + ";\n" +
      "const PARTS = " + JSON.stringify(out) + ";\n"
  );
  console.log("avatars.js écrit");
}
