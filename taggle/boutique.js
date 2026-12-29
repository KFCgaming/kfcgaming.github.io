"use strict";
/* Points, défis et boutique. Tout est gardé sur l'appareil du joueur (purse, dans cosmetiques.js).
   Les achats se font dans l'éditeur de perso (perso.js). */
const GAINS = { play: 20, taggle: 15, sup: 25, win: 50, daily: 50 };
// [identifiant, nom, consigne, statistique, objectif, points]
const DEFIS = [
  ["g1", "Premiers mots", "Termine une partie", "games", 1, 50],
  ["g10", "Habitué", "Termine 10 parties", "games", 10, 200],
  ["g50", "Pilier de comptoir", "Termine 50 parties", "games", 50, 800],
  ["t10", "Langue pendue", "Reçois 10 Taggles", "got", 10, 60],
  ["t100", "Grande gueule", "Reçois 100 Taggles", "got", 100, 300],
  ["t500", "Légende du clash", "Reçois 500 Taggles", "got", 500, 1200],
  ["s1", "Salle en feu", "Réussis un Super-Taggle", "sup", 1, 60],
  ["s10", "Pyromane", "Réussis 10 Super-Taggles", "sup", 10, 300],
  ["w1", "Dernier mot", "Gagne une partie", "wins", 1, 80],
  ["w10", "Imbattable", "Gagne 10 parties", "wins", 10, 400],
  ["c1", "Champion", "Gagne un tournoi", "cups", 1, 150],
  ["e1", "Esprit d'équipe", "Gagne une partie en équipes", "teams", 1, 100],
  ["z1", "Le bide", "Finis une partie sans aucun Taggle", "zeros", 1, 40],
  ["f1", "Grosse tablée", "Termine une partie à 6 joueurs ou plus, sans compter les bots", "crowds", 1, 150],
  ["b1", "Première emplette", "Achète un cosmétique", "bought", 1, 30],
  ["b15", "Fashion victim", "Achète 15 cosmétiques", "bought", 15, 300],
  ["k1", "Curieux", "Ouvre un coffre surprise", "chests", 1, 30],
  ["k10", "Accro aux coffres", "Ouvre 10 coffres surprise", "chests", 10, 200]
];
/* Niveaux : calculés depuis les statistiques, donc jamais perdus. Un défi réussi donne aussi son nom comme titre. */
const NIVEAUX = [[1, "Petite bouche"], [2, "Pipelette"], [3, "Insolent"], [5, "Fouteur de merde"], [7, "Langue de vipère"], [10, "Sniper verbal"], [13, "Avocat du diable"], [16, "Bourreau des tympans"], [20, "Terreur des repas de famille"], [25, "Dieu de la mauvaise foi"]];
const TITRES = [...NIVEAUX.map(x => x[1]), ...DEFIS.map(d => d[1])];
const myXp = () => { const s = purse.stats, n = k => s[k] || 0; return n("games") * GAINS.play + n("got") * GAINS.taggle + n("sup") * GAINS.sup + n("wins") * GAINS.win; };
const xpFor = n => 50 * n * (n - 1);
const myLevel = () => Math.min(99, Math.floor((1 + Math.sqrt(1 + 4 * myXp() / 50)) / 2));
const myTitles = () => [...NIVEAUX.filter(x => x[0] <= myLevel()).map(x => x[1]), ...DEFIS.filter(d => purse.done.includes(d[0])).map(d => d[1])];
const myBadge = () => { const all = myTitles(); return { n: myLevel(), t: all.includes(purse.title) ? purse.title : NIVEAUX.filter(x => x[0] <= myLevel()).at(-1)[1] }; };
const cleanBadge = b => ({ n: Math.min(99, Math.max(1, b?.n | 0)), t: TITRES.includes(b?.t) ? b.t : "" });
const badge = p => p.badge ? `<small class="badge">Niv. ${p.badge.n | 0}${p.badge.t ? `<br>${esc(p.badge.t)}` : ""}</small>` : "";
const shareBadge = () => { if (V && V.phase === "lobby") send({ t: "badge", b: myBadge() }); };
let lastGain = null;
const bump = (k, n = 1) => { purse.stats[k] = (purse.stats[k] || 0) + n; };
/* Valide les défis atteints et renvoie ceux qui viennent de l'être. */
function claimDefis() {
  const won = DEFIS.filter(d => !purse.done.includes(d[0]) && (purse.stats[d[3]] || 0) >= d[4]);
  for (const d of won) { purse.done.push(d[0]); purse.coins += d[5]; }
  return won;
}
function hasWon(s, me) {
  if (!me.got) return false;
  if (s.mode === "tournoi") return s.champ === me.id;
  if (s.mode === "equipes") return teamScore(s.players, me.team).r > teamScore(s.players, 1 - me.team).r;
  return ranking(s)[0]?.id === me.id;
}
/* Fin de partie : une seule récompense par partie, même si la page est rechargée. */
function earn(s) {
  const me = s.phase === "end" && s.players.find(p => p.id === s.me), gid = s.gid || s.code + s.seq;
  if (!me || me.out || !me.max || purse.games.includes(gid)) return;
  const level = myLevel(), humans = s.players.filter(p => !p.bot && !p.out).length, win = hasWon(s, me), today = new Date().toLocaleDateString("fr-CA");
  const rows = [["Partie terminée", GAINS.play], [plural(me.got, "Taggle"), me.got * GAINS.taggle], [plural(me.sup, "Super-Taggle"), me.sup * GAINS.sup], ["Victoire", win ? GAINS.win : 0]].filter(r => r[1]);
  if (humans < 2) for (const r of rows) r[1] = Math.ceil(r[1] / 2);
  if (purse.day !== today) { rows.push(["Première partie du jour", GAINS.daily]); purse.day = today; }
  purse.games = [...purse.games, gid].slice(-20);
  purse.coins += rows.reduce((n, r) => n + r[1], 0);
  bump("games"); bump("got", me.got); bump("sup", me.sup);
  if (win) bump("wins");
  if (win && s.mode === "tournoi") bump("cups");
  if (win && s.mode === "equipes") bump("teams");
  if (!me.got) bump("zeros");
  if (humans >= 6) bump("crowds");
  lastGain = { gid, solo: humans < 2, rows, won: claimDefis(), level: myLevel() > level ? myLevel() : 0 };
  savePurse(); showPurse();
}
function gainView(s) {
  const g = lastGain;
  if (!g || g.gid !== (s.gid || s.code + s.seq)) return "";
  const all = [...g.rows, ...g.won.map(d => [`Défi « ${d[1]} »`, d[5]])];
  return `<section class="gain"><h3 class="display">+${all.reduce((n, r) => n + r[1], 0)} points</h3>
    ${g.level ? `<p><b>Niveau ${g.level} atteint !</b></p>` : ""}<ul>${all.map(r => `<li><span>${esc(r[0])}</span><b>+${r[1]}</b></li>`).join("")}</ul>
    ${g.solo ? "<p>Seul avec des bots, les gains de partie sont divisés par deux.</p>" : ""}
    <button class="btn" data-shop>Dépenser mes points</button></section>`;
}

/* Achat depuis l'éditeur */
function buy(k, i) {
  const p = PARTS[k][i];
  if (owned(k, i) || purse.coins < p[4]) return false;
  purse.coins -= p[4]; purse.own.push(k + i); bump("bought");
  const won = claimDefis();
  savePurse(); showPurse();
  [660, 880, 1320].forEach((f, n) => tone(f, n * .08, .18, "triangle", .14));
  toast(won.length ? `Défi « ${won[0][1]} » réussi : +${won[0][5]} points` : `${p[0]} est à toi.`);
  return true;
}

/* Fenêtre des points et des défis */
function showPurse() {
  document.querySelectorAll("[data-coins]").forEach(e => { e.textContent = plural(purse.coins, "point"); });
  const shop = Object.entries(PARTS).flatMap(([k, l]) => l.map((p, i) => [k, i, p])).filter(([, , p]) => p[4] && allowed(p));
  $("purseBox").innerHTML = `<p>Tu possèdes ${shop.filter(([k, i]) => owned(k, i)).length} des ${shop.length} cosmétiques de la boutique.</p>
    <div class="row"><button class="btn alt" data-shop>Ouvrir la boutique</button><button class="btn" data-chest ${purse.coins < 100 || !shop.some(([k, i]) => !owned(k, i)) ? "disabled" : ""}>Coffre surprise, 100 pts</button><button class="btn" data-save>Code de sauvegarde</button></div>
    <p>Un coffre contient un cosmétique que tu n'as pas encore. Commun 50 %, rare 30 %, épique 15 %, légendaire 5 %.</p>
    <h3>Niveau ${myLevel()}</h3>
    <div class="defis lvl"><i style="--p:${(myXp() - xpFor(myLevel())) / (xpFor(myLevel() + 1) - xpFor(myLevel()))}"></i></div>
    <p>Encore ${xpFor(myLevel() + 1) - myXp()} d'expérience avant le niveau ${myLevel() + 1}. Choisis le titre affiché sous ton pseudo :</p>
    <div class="tpick" role="group" aria-label="Titre">${myTitles().map(t => `<button data-title="${esc(t)}" aria-pressed="${t === myBadge().t}">${esc(t)}</button>`).join("")}</div>
    <h3>Gagner des points</h3>
    <ul class="earn">${[["Terminer une partie", GAINS.play], ["Chaque Taggle reçu", GAINS.taggle], ["Chaque Super-Taggle", GAINS.sup], ["Gagner la partie", GAINS.win], ["Première partie du jour", GAINS.daily]].map(r => `<li><span>${r[0]}</span><b>+${r[1]}</b></li>`).join("")}</ul>
    <h3>Défis, ${purse.done.length} sur ${DEFIS.length}</h3>
    <ul class="defis">${DEFIS.map(([id, n, d, k, goal, pts]) => {
      const ok = purse.done.includes(id), v = ok ? goal : Math.min(goal, purse.stats[k] || 0);
      return `<li class="${ok ? "ok" : ""}"><span><b>${n}</b>${d}</span><em>${ok ? "Réussi" : "+" + pts}</em><i style="--p:${v / goal}" role="img" aria-label="${v} sur ${goal}"></i></li>`;
    }).join("")}</ul>
    <p>Tes points et tes achats sont gardés sur cet appareil. Effacer les données du navigateur les supprime : garde un code de sauvegarde.</p>`;
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-purse]")) { showPurse(); if (!$("dPurse").open) $("dPurse").showModal(); $("dPurse").scrollTop = 0; }
  if (e.target.closest("[data-shop]")) { $("dPurse").close(); if (!$("dPerso").open) openEditor(); }
});
showPurse();
