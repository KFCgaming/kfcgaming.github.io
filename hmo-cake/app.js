"use strict";
/* Interface : écrans, personnage, préparation de la photo, swipe, réactions, podiums. */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMOJIS = ["😂", "😱", "🤨", "😍", "🍅", "💀", "🔥", "🎉"];
const NOTES = [["pic", "🌟", "PicBuddy"], ["like", "❤️", "J'aime"], ["bof", "😐", "Bof"], ["nul", "🤮", "Nul"]];
const VERDICTS = { valide: "✅ VALIDÉ !", bucher: "🔥 AU BÛCHER !", partage: "⚖️ JURY PARTAGÉ" };

/* ---------- Personnage ---------- */
const any = n => Math.floor(Math.random() * n);
function cleanAv(a) {
  const out = {};
  for (const k in PARTS) out[k] = Number.isInteger(a?.[k]) && PARTS[k][a[k]] ? a[k] : 0;
  out.c = /^#[0-9a-f]{6}$/i.test(a?.c) ? a.c : COLORS[0];
  out.c2 = /^#[0-9a-f]{6}$/i.test(a?.c2) ? a.c2 : COLORS[4];
  return out;
}
const hasard = () => cleanAv({ s: any(PARTS.s.length), e: any(PARTS.e.length), m: any(PARTS.m.length), h: any(PARTS.h.length), c: COLORS[any(COLORS.length)], c2: COLORS[any(COLORS.length)] });
function face(raw) {
  const a = cleanAv(raw), shape = PARTS.s[a.s];
  return `<svg class="face" viewBox="0 -26 100 126" aria-hidden="true" color="${a.c}">${PARTS.a[a.a][1]}<g fill="${a.c}" stroke="${a.c}" stroke-width="0">${shape[1]}</g>${a.p ? `<g mask="url(#forme${a.s})" fill="${a.c2}">${PARTS.p[a.p][1]}</g>` : ""}${a.v ? `<g mask="url(#forme${a.s})">${PARTS.v[a.v][1]}</g>` : ""}<g fill="#24111f">${PARTS.e[a.e][1]}${PARTS.m[a.m][1]}</g>${PARTS.x[a.x][1]}${PARTS.g[a.g][1]}${a.h ? `<g transform="translate(50 ${shape[2]})">${PARTS.h[a.h][1]}</g>` : ""}${PARTS.o[a.o][1]}</svg>`;
}
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${PARTS.s.map((s, i) => `<mask id="forme${i}" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120"><g fill="#fff" stroke="#fff" stroke-width="0">${s[1]}</g></mask>`).join("")}</defs></svg>`);

let profil;
try { profil = JSON.parse(localStorage.hmoProfil); } catch {}
profil = { name: "", tige: 0, anim: 0, ...profil, av: profil ? cleanAv(profil.av) : hasard() };
const garde = () => { localStorage.hmoProfil = JSON.stringify(profil); };

/* ---------- Fenêtres ---------- */
function ouvre(html) { const d = $("fenetre"); d.innerHTML = `<button class="ferme" data-ferme aria-label="Fermer">✕</button>${html}`; if (!d.open) d.showModal(); }
const ferme = () => $("fenetre").close();
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3000); }

const ONGLETS = { s: "Forme", c: "Couleurs", p: "Motif", e: "Yeux", m: "Bouche", h: "Chapeau", g: "Lunettes", v: "Tenue", o: "Objet", a: "Aura", x: "Détail", tige: "Ma tige", anim: "Ma pose" };
let onglet = "s";
function editeur() {
  const a = profil.av, k = onglet;
  const couleurs = (c, titre) => `<p>${titre}</p><div class="rangee">${COLORS.map(x => `<button class="pastille" style="background:${x}" data-av="${c}" data-v="${x}" aria-label="${titre} ${x}" aria-pressed="${a[c] === x}"></button>`).join("")}</div>`;
  const liste = (cle, noms) => `<div class="rangee">${noms.map((n, i) => `<button class="puce" data-pref="${cle}" data-v="${i}" aria-pressed="${profil[cle] === i}">${n}</button>`).join("")}</div>`;
  const corps = k === "c" ? couleurs("c", "Corps") + couleurs("c2", "Motif") : k === "tige" ? liste("tige", TIGES) : k === "anim" ? liste("anim", ANIMS)
    : `<div class="pieces">${PARTS[k].map((p, i) => `<button data-av="${k}" data-v="${i}" aria-pressed="${a[k] === i}">${face({ ...a, [k]: i })}<span>${p[0]}</span></button>`).join("")}</div>`;
  const y = $("fenetre").querySelector(".defile")?.scrollTop || 0;
  ouvre(`<h2>Ton personnage</h2>${k === "tige" || k === "anim" ? plateau("essayage") : `<div class="apercu">${face(a)}</div>`}
    <div class="onglets">${Object.entries(ONGLETS).map(([id, n]) => `<button class="puce" data-onglet="${id}" aria-pressed="${id === k}">${n}</button>`).join("")}</div>
    <div class="defile">${corps}</div><div class="rangee"><button class="btn sec" data-hasard>🎲 Au hasard</button><button class="btn" data-ferme>C'est bon !</button></div>`);
  $("fenetre").querySelector(".defile").scrollTop = y;
}
function profilModifie() { garde(); $("monAvatar").innerHTML = face(profil.av); if (Reseau.code) Reseau.profilChange(); }

/* ---------- Envoi de la photo ---------- */
function pose() {
  if (!prete) return;
  Son.joue("swipe");
  Reseau.action({ t: "pose", ...prete });
}

/* ---------- État reçu ---------- */
let S = null, voirGateau = false, dernierPanneau = "", etapePodium = 0;
const moi = () => S.players.find(p => p.id === Reseau.moi);
const chef = () => S.boss === Reseau.moi;
const nom = id => esc(S.players.find(p => p.id === id)?.name || "?");
let ecranActuel = "", connus = new Set(), tourVu = "";
function montre(id) {
  if (id === ecranActuel) return;
  if (ecranActuel) scrollTo(0, 0);
  ecranActuel = id;
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== id;
}

Reseau.cb.profil = () => profil;
Reseau.cb.statut = m => { $("statut").textContent = m; $("statut").hidden = !m; };
Reseau.cb.fin = m => { retour(); toast(m); };
Reseau.cb.etat = (etat, events) => {
  const avant = S?.phase;
  S = etat;
  if (avant !== S.phase) {
    dernierPanneau = ""; etapePodium = 0; podiumVu = -1; finRevele = 0; minuteursPodium.forEach(clearTimeout); ferme();
    if (S.phase === "lobby") { Scene.vide(); prete = null; }
  }
  for (const ev of events) effet(ev);
  rendu();
};

function effet(ev) {
  const p = S.players.find(x => x.id === ev.pid);
  // Avec une TV, les sons communs ne sortent que d'elle.
  const commun = nom => { if (!S.tv || Reseau.ecran) Son.joue(nom); };
  if (ev.e === "bruit") { Son.externe(ev.u, false, ev.v); bloqueSons(ev.pid === Reseau.moi ? 6000 : ev.d * 1000 + 300); }
  if (ev.e === "occupe" && ev.pid === Reseau.moi) toast("Doucement ! Attends quelques secondes.");
  // Ces sons viennent d'habitude du téléphone du joueur : avec une TV, c'est elle qui les joue.
  if (Reseau.ecran && ev.e === "pose") Son.joue("swipe");
  if (Reseau.ecran && ev.e === "tour") setTimeout(() => Son.joue("tour"), 1600);
  if (ev.e === "procureur") { commun("marteau"); banniere(`⚖️ ${p?.name} est le procureur !`); }
  if (ev.e === "arrive") Son.joue("arrive");
  if (ev.e === "tour" && ev.pid === Reseau.moi) { Son.joue("tour"); navigator.vibrate?.(200); banniere("À toi de jouer !"); }
  if (ev.e === "pose") {
    Scene.arrive(ev.id); setTimeout(() => { commun("pose"); impact(); annonce(S?.photos.find(x => x.id === ev.id)?.nom); }, 1150);
    if (S.turn?.pid === Reseau.moi) prete = null;
  }
  if (ev.e === "verdict") { commun(ev.v); banniere(VERDICTS[ev.v]); if (ev.v === "valide") { confettis(); $("plateauJeu").classList.remove("secoue"); relance($("plateauJeu"), "saute"); } if (ev.v === "bucher") flammes(); }
  if (ev.e === "pic") { commun("pic"); banniere(`🌟 ${p?.name} a lâché un PicBuddy !`); }
  if (ev.e === "ask") { Son.joue("ask"); toast(`✋ ${p?.name} demande : « Je peux ?! »`); }
  if (ev.e === "accepte") toast(`${p?.name} passera juste après !`);
  if (ev.e === "refuse") toast(ev.quoi === "stop" ? "La partie continue !" : "Pas cette fois !");
  if (ev.e === "stop") commun("stop");
  if (ev.e === "fin") commun("fin");
  if (ev.e === "react" && p) reaction(ev.r, p);
  if (ev.e === "avis" && p) reaction({ pic: 7, like: 3, bof: 2, nul: 5 }[ev.v], p, NOTES.find(n => n[0] === ev.v)[1]);
}
/* Messages courts, l'un après l'autre pour ne jamais se superposer. */
const messages = [];
function banniere(texte) { if (messages.push(texte) === 1) messageSuivant(); }
function messageSuivant() {
  const b = document.createElement("div"); b.className = "banniere"; b.textContent = messages[0];
  document.body.append(b);
  setTimeout(() => { b.remove(); messages.shift(); if (messages.length) messageSuivant(); }, 1700);
}
/* « Qui est-ce ? » : affiché quelques secondes quand la photo se plante, puis seulement en la touchant. */
function annonce(texte) {
  if (!texte) return;
  $("plateauJeu").querySelector(".annonce")?.remove();
  const a = document.createElement("div"); a.className = "annonce"; a.textContent = texte;
  $("plateauJeu").append(a); setTimeout(() => a.remove(), 4000);
}
/* Sur la TV (ou sans TV), les réactions traversent l'écran ; la tomate s'écrase. */
function reaction(r, p, emoji = EMOJIS[r]) {
  if (S.tv && !Reseau.ecran && !voirGateau) return;
  Son.joue("r" + r);
  const d = document.createElement("div");
  d.className = r === 4 ? "reac splat" : "reac";
  d.style.left = 8 + Math.random() * 78 + "%";
  if (r === 4) d.style.top = 15 + Math.random() * 55 + "%";
  d.innerHTML = `<span>${emoji}</span><figure>${face(p.av)}<figcaption>${esc(p.name)}</figcaption></figure>`;
  if ($("reactions").childElementCount < 30) { $("reactions").append(d); setTimeout(() => d.remove(), 2600); }
}

/* ---------- Rendu ---------- */
// Page ouverte en local (file://) : le lien et le QR code visent le site publié, sinon personne ne peut rejoindre.
const adresse = () => location.protocol === "file:" ? "https://kfcgaming.github.io/hmo-cake/" : location.origin + location.pathname;
const lien = () => `${adresse()}?party=${S.code}`;
function qr() {
  if (!window.qrcode) return "";
  const q = qrcode(0, "M"); q.addData(lien()); q.make();
  return `<div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`;
}
const vignettes = () => S.players.map(p => `<div class="joueur ${connus.has(p.id) ? "" : "neuf"} ${p.on ? "" : "absent"} ${S.turn?.pid === p.id ? "actif" : ""}">${face(p.av)}<span>${p.id === S.boss ? "👑 " : ""}${esc(p.name)}</span></div>`).join("");

function rendu() {
  document.body.classList.toggle("tv", Reseau.ecran);
  document.body.classList.toggle("manettes", S.tv && !Reseau.ecran);
  if (S.phase === "lobby") {
    montre(Reseau.ecran ? "tvSalon" : "salon");
    if (Reseau.ecran) salonTv();
    $("codeSalon").textContent = S.code;
    if ($("qrSalon").dataset.code !== S.code) { $("qrSalon").innerHTML = qr(); $("qrSalon").dataset.code = S.code; }
    const gens = vignettes();
    if ($("membres").html !== gens) $("membres").innerHTML = $("membres").html = gens;
    connus = new Set(S.players.map(p => p.id));
    $("nb").textContent = `${S.players.filter(p => p.on).length} / ${MAX_JOUEURS}`;
    reglagesGateau();
    $("lancer").hidden = !chef();
    $("attente").hidden = chef();
  } else if (S.phase === "play") {
    montre("jeu");
    const manette = S.tv && !Reseau.ecran;
    $("jeu").classList.toggle("manette", manette && !voirGateau);
    const qui = S.turn ? (S.turn.pid === Reseau.moi ? "<span>⭐ À toi !</span>" : `${Reseau.ecran ? face(S.players.find(p => p.id === S.turn.pid)?.av) : ""}<span>Au tour de <b>${nom(S.turn.pid)}</b></span>`) : "En attente…";
    if ($("qui").html !== qui) $("qui").innerHTML = $("qui").html = qui;
    $("salonCode").textContent = S.code;
    $("bStop").hidden = !chef();
    $("bVue").hidden = !manette;
    $("bVue").textContent = voirGateau ? "🎮 Manette" : "🎂 Gâteau";
    panneau();
  } else {
    montre("bilan");
    bilan();
  }
  votes();
}

/* Accueil de la TV : QR code, code et joueurs, rien d'autre. */
function salonTv() {
  $("adresseTv").textContent = adresse().replace(/^https?:\/\//, "").replace(/\/(index\.html)?$/, "");
  if ($("codeTv").textContent !== S.code) { $("codeTv").textContent = S.code; $("codeTv").style.fontSize = S.code.length > 5 ? "6vw" : ""; $("qrTv").innerHTML = qr(); }
  const h = vignettes(), chefTv = S.players.find(p => p.id === S.boss);
  if ($("membresTv").html !== h) $("membresTv").innerHTML = $("membresTv").html = h;
  $("membresTv").classList.toggle("foule", S.players.length > 14);
  $("infoTv").innerHTML = chefTv ? `👑 <b>${esc(chefTv.name)}</b> lance la partie depuis son téléphone` : "Le premier à rejoindre devient l'hôte 👑";
}

function panneau() {
  if (!S || S.phase !== "play" || Reseau.ecran) return;
  const p = moi(), photo = S.photos.find(x => x.id === S.turn?.photo), aMoi = S.turn?.pid === Reseau.moi;
  let h = "";
  const carte = prete ? vignette(prete, prete.img) : "";
  if (aMoi && !photo) {
    h = prete ? `<div id="swipe">${carte}<b>⬆ Glisse vers le haut ⬆</b></div><div class="rangee"><button class="btn sec" data-recadre>Changer</button><button class="btn" data-pose>Poser</button></div>`
      : `<button class="btn enorme" data-recadre>📷 Choisir ma photo</button>`;
    h += `<button class="lienbtn" data-a="fini">Passer mon tour</button>`;
  } else if (aMoi) {
    h = `<p class="gros">🎤 Défends ton choix !</p>`;
  } else {
    if (photo) h += `<p>Alors, ce choix de <b>${nom(S.turn.pid)}</b> ?</p>${boutonsVote(photo)}`;
    else h += `<p>${S.turn ? nom(S.turn.pid) + " prépare son coup…" : ""}</p>`;
    h += `<div class="rangee"><button class="btn sec" data-recadre>${prete ? "✔ Photo prête" : "📷 Préparer ma photo"}</button>
      <button class="btn" data-a="ask" ${S.ask || S.queue ? "disabled" : ""}>✋ Je peux ?!</button></div>`;
    if (chef() && S.turn && !photo && !S.players.find(x => x.id === S.turn.pid)?.on) h += `<button class="lienbtn" data-a="fini">Sauter ce joueur absent</button>`;
  }
  if (photo) h += avancement(photo);
  if (photo && (aMoi || S.gateau.sons)) h += planche();
  if (S.turn?.procureur) h = `<p>⚖️ Procureur : <b>${nom(S.turn.procureur)}</b>, à toi d'accuser !</p>` + h;
  if (S.turn?.theme != null && !photo) h = `<p>🎯 Thème (facultatif) : <b>${THEMES[S.turn.theme]}</b></p>` + h;
  if (p) h += `<div class="emojis">${EMOJIS.map((e, i) => `<button data-react="${i}" aria-label="Réaction ${e}">${e}</button>`).join("")}</div>`;
  // Entrée animée à chaque nouvelle étape seulement, pas à chaque vote.
  const etape = S.turnNo + "|" + S.turn?.photo, nouvelle = etape !== tourVu;
  tourVu = etape;
  if (nouvelle) relance($("panneau"), "entre"); else if (h !== dernierPanneau) $("panneau").classList.remove("entre");
  if (h !== dernierPanneau) { $("panneau").innerHTML = dernierPanneau = h; branchSwipe(); chrono(); }
}
/* Où en sont les votes ; l'hôte peut passer si quelqu'un ne vote pas. */
function avancement(photo) {
  const v = votants(S, photo), faits = v.filter(p => photo.votes[p.id]).length;
  if (S.turn.fin) return '<p><b>Tout le monde a voté !</b> Suite dans <span id="finTour"></span></p>';
  return `<p>🗳️ <b>${faits} / ${v.length}</b> ont voté</p>${chef() ? '<button class="lienbtn" data-a="fini">Passer sans attendre</button>' : ""}`;
}
function boutonsVote(photo) {
  const p = moi();
  if (!p || photo.pid === Reseau.moi) return "";
  const reste = picRestant(S, p), mien = photo.votes[p.id];
  return `<div class="votes">${NOTES.filter(n => S.phase === "play" || n[0] === "like").map(([v, e, t]) => `<button data-note="${v}" data-id="${photo.id}" aria-pressed="${mien === v}" ${v === "pic" && reste && mien !== "pic" ? "disabled" : ""}>${e}<span>${v === "pic" && reste && mien !== "pic" ? `dans ${reste} tour${reste > 1 ? "s" : ""}` : t}</span></button>`).join("")}</div>`;
}
function branchSwipe() {
  const z = $("swipe");
  if (!z) return;
  const img = z.querySelector(".vg");
  let depart = null;
  const lache = () => { depart = null; img.style.transform = ""; };
  z.onpointerdown = e => { depart = e.clientY; z.setPointerCapture(e.pointerId); };
  z.onpointermove = e => { if (depart !== null) { const d = Math.min(0, e.clientY - depart); img.style.transform = `translateY(${d}px) rotate(${d / 25}deg)`; } };
  z.onpointercancel = lache;
  z.onpointerup = e => {
    if (depart === null) return;
    if (depart - e.clientY > 110) { depart = null; img.classList.add("envol"); pose(); setTimeout(lache, 1500); } else lache();
  };
}

/* Fenêtre de vote « Je peux ?! » et « Stop ? ». */
function votes() {
  const b = $("vote"), v = S.phase === "play" && (S.stop || S.ask);
  if (!v || Reseau.ecran) { b.hidden = true; return; }
  const stop = v === S.stop, deja = v.votes[Reseau.moi] !== undefined || v.pid === Reseau.moi || !moi();
  const oui = Object.values(v.votes).filter(Boolean).length;
  b.hidden = false;
  b.innerHTML = `<p>${stop ? "🛑 On arrête la partie ?" : `✋ <b>${nom(v.pid)}</b> : « Je peux ?! »`}</p><small>${oui} / ${seuil(S)} voix nécessaires · <span id="chrono"></span></small>
    ${deja ? "" : `<div class="rangee"><button class="btn" data-bulletin="1">Oui</button><button class="btn sec" data-bulletin="0">Non</button></div>`}`;
  chrono();
}
function chrono() {
  const v = S && (S.stop || S.ask), e = $("chrono"), f = $("finTour");
  if (f && S?.turn?.fin) f.textContent = Math.max(0, Math.ceil((S.turn.fin - Date.now()) / 1000)) + " s";
  if (v && e) e.textContent = Math.max(0, Math.ceil((v.until - Date.now()) / 1000)) + " s";
}
setInterval(chrono, 500);

/* ---------- Bilan ---------- */
/* Révélation 3e, 2e, puis 1er. La TV enchaîne les podiums seule et finit sur les champions. */
let podiumVu = -1, finRevele = 0, minuteursPodium = [];
function revele() {
  const dans = (ms, f) => minuteursPodium.push(setTimeout(() => { if (S?.phase === "end") f(); }, ms));
  finRevele = Date.now() + 5000;
  if (!S.tv || Reseau.ecran) {
    dans(2600, () => Son.joue("roulement"));
    dans(4100, () => { Son.joue("valide"); confettis(120); });
  }
  dans(5050, bilan);
  if (Reseau.ecran) dans(11000, () => { etapePodium++; bilan(); });
}
function podium({ titre, rangs, unite }) {
  const places = [1, 0, 2].map(i => rangs[i] ? `<div class="marche m${i + 1}">${rangs[i].html}<b>${rangs[i].nom}</b><i>${rangs[i].score} ${unite}</i><em>${i + 1}</em></div>` : "").join("");
  return `<h3>${titre}</h3><div class="podium">${places || "<p>Personne sur ce podium.</p>"}</div>`;
}
function bilan() {
  const c = classement(S), j = id => S.players.find(p => p.id === id);
  const gens = (liste, cle) => liste.filter(x => x[cle]).slice(0, 3).map(x => ({ html: face(j(x.id).av), nom: nom(x.id), score: x[cle] }));
  const photos = sortes => S.photos.map(p => ({ p, n: sortes.reduce((s, k) => s + compte(p)[k], 0) })).filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 3)
    .map(x => ({ html: vignette(x.p, Reseau.imgs[x.p.id]), nom: esc(x.p.nom) || "de " + nom(x.p.pid), score: x.n }));
  const etapes = [
    { titre: "🏆 Champions", rangs: gens(c, "points"), unite: "pts" },
    { titre: "😍 Photos les plus aimées", rangs: photos(["like", "pic"]), unite: "❤️" },
    { titre: "🤮 Photos les plus détestées", rangs: photos(["nul"]), unite: "votes" },
    { titre: "🌟 Rois des PicBuddy", rangs: gens([...c].sort((a, b) => b.pics - a.pics), "pics"), unite: "🌟" }
  ].filter((e, i) => !i || e.rangs.length);
  const neuf = podiumVu !== etapePodium, premiereFois = etapePodium < etapes.length;
  // Un vote reçu pendant la révélation ne doit pas la gâcher : on attend la fin.
  if (neuf || Date.now() >= finRevele) {
    const h = podium(etapes[etapePodium % etapes.length]), e = $("podiums");
    if (neuf || e.html !== h) { e.className = neuf && premiereFois ? "revele" : ""; e.innerHTML = e.html = h; }
  }
  if (neuf) {
    podiumVu = etapePodium; minuteursPodium.forEach(clearTimeout); minuteursPodium = [];
    if (premiereFois) { revele(); compteurs(); }
  }
  $("suite").hidden = etapes.length < 2;
  const rang = c.findIndex(x => x.id === Reseau.moi), su = etapePodium > 0 || Date.now() >= finRevele;
  $("monRang").hidden = rang < 0 || (!su && !S.tv);
  if (rang >= 0) $("monRang").innerHTML = su ? `${face(moi().av)}<p>Tu finis ${rang + 1}${rang ? "e" : "er"} sur ${c.length}<br>${c[rang].points} pts</p>` : "👀 Regarde la TV !";
  $("galerie").innerHTML = S.photos.map(p => `<button data-voir="${p.id}">${vignette(p, Reseau.imgs[p.id])}<span>${compte(p).like + compte(p).pic} ❤️</span></button>`).join("");
  $("rejouer").hidden = !chef();
  $("titres").innerHTML = titres(S).map(t => `<p>${t.emoji} <b>${t.titre}</b> : ${nom(t.id)} (${t.n} ${t.unite})</p>`).join("");
}
function voir(id) {
  const p = S.photos.find(x => x.id === id);
  if (!p) return;
  const c = compte(p);
  ouvre(`<div class="grande" style="width:min(100%,${Math.round(380 * Math.min(1.6, p.r))}px)">${vignette(p, Reseau.imgs[id])}</div><h2>${esc(p.nom)}</h2><p>Posée par <b>${nom(p.pid)}</b> · 🌟 ${c.pic} · ❤️ ${c.like} · 😐 ${c.bof} · 🤮 ${c.nul}</p>${boutonsVote(p)}`);
  $("fenetre").dataset.photo = id;
}
function telecharge() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1600;
  Scene.dessine(cv, S, Reseau.imgs);
  cv.toBlob(b => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `hear-me-out-${S.code}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}

const demo = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#ffd84a"/><text x="100" y="140" font-size="120" text-anchor="middle">😍</text></svg>');
const pique = (id, forme, tige, anim, r = 1) => ({ id, forme, tige, anim, r, ri: 1, z: 1, x: 0, y: 0, nom: "", votes: {} });
const vitrine = { gateau: { gout: 2, deco: 1, etages: 2, fond: 0 }, photos: [pique("v1", 2, 3, 0), pique("v2", 1, 2, 0), pique("v3", 3, 5, 0)] };
const plateau = id => `<div class="plateau" id="${id}"><canvas width="800" height="800"></canvas><div class="calque"></div></div>`;
const presse = b => { for (const x of b.parentNode.children) x.setAttribute("aria-pressed", x === b); };

function reglagesGateau() {
  const g = S.gateau, off = chef() ? "" : "disabled";
  const groupe = (cle, titre, choix) => `<div class="groupe"><small>${titre}</small><div class="rangee">${choix.map(([v, contenu, style = ""]) => `<button class="puce" data-gateau="${cle}" data-v="${v}" style="${style}" aria-pressed="${g[cle] === v}" ${off}>${contenu}</button>`).join("")}</div></div>`;
  const h = groupe("gout", "Parfum", GOUTS.map(([n, pate, glace], i) => [i, `<i class="boule" style="background:linear-gradient(${glace} 45%,${pate} 45%)"></i>${n}`]))
    + groupe("deco", "Décoration", DECOS.map(([e, n], i) => [i, e + " " + n]))
    + groupe("etages", "Étages", [[1, "🍰 Un"], [2, "🎂 Deux"]])
    + groupe("fond", "Ambiance", FONDS.map(([n, haut, bas, m], i) => [i, m + " " + n, `--a:${haut};--b:${bas}`]))
    + groupe("theme", "Thèmes de tour", [[0, "Sans"], [1, "🎯 Avec"]]) + groupe("tribunal", "Mode tribunal", [[0, "Sans"], [1, "⚖️ Avec"]])
    + groupe("sons", "Soundboard", [[0, "Celui qui défend"], [1, "🔊 Tous"]]);
  if ($("reglages").html !== h) $("reglages").innerHTML = $("reglages").html = h;
}

(function anime(t) {
  const montrer = (id, etat, imgs) => { const e = $(id); if (e?.offsetParent) Scene.affiche(e, etat, imgs, t); };
  ambiance(S ? S.gateau.fond : 0);
  montrer("vitrine", vitrine, { v1: demo, v2: demo, v3: demo });
  if (S) {
    montrer({ lobby: "apercuSalon", play: "plateauJeu", end: "plateauFin" }[S.phase], S, Reseau.imgs);
  }
  if ($("essayage")) Scene.affiche($("essayage"), { gateau: S?.gateau || vitrine.gateau, photos: [pique("demo", 1, profil.tige, profil.anim)] }, { demo }, t);
  requestAnimationFrame(anime);
})(performance["now"]());

/* ---------- Accueil ---------- */
function retour() {
  Reseau.quitte(); Scene.vide(); S = null; prete = null; dernierPanneau = ""; voirGateau = false;
  $("vote").hidden = $("statut").hidden = true; $("qrSalon").dataset.code = "";
  document.body.classList.remove("tv", "manettes"); ferme(); montre("accueil");
  history.replaceState(null, "", location.pathname);
}
function pseudo() {
  profil.name = $("pseudo").value.trim().slice(0, 14); garde();
  if (!profil.name) { toast("Choisis d'abord ton pseudo."); $("pseudo").focus(); }
  return profil.name;
}
const codeSaisi = () => $("code").value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
const nouveauCode = () => Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[any(24)]).join("");
function demarre(mode) {
  if (!window.Peer) return toast("La connexion en ligne n'a pas chargé. Vérifie Internet puis recharge.");
  const tv = mode.endsWith("tv");
  if (!tv && !pseudo()) return;
  const code = codeSaisi();
  if (mode.startsWith("rejoint")) { if (code.length < 3) return toast("Entre le code du salon."); Reseau.rejoint(code, tv); }
  else Reseau.cree(code.length >= 3 ? code : nouveauCode(), tv);
}

document.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (!("react" in d)) Son.joue("clic");
  if (d.react) eclats(b, EMOJIS[+d.react], 4);
  if (d.note) eclats(b, NOTES.find(n => n[0] === d.note)[1], d.note === "pic" ? 9 : 4);
  if (d.gateau) relance($("apercuSalon"), "secoue");
  if (d.go) demarre(d.go);
  else if ("ferme" in d) ferme();
  else if ("perso" in d) editeur();
  else if (d.onglet) { onglet = d.onglet; editeur(); }
  else if (d.av) { profil.av[d.av] = d.av[0] === "c" ? d.v : +d.v; profilModifie(); editeur(); }
  else if (d.pref) { profil[d.pref] = +d.v; profilModifie(); editeur(); Scene.arrive("demo"); }
  else if (d.gateau) Reseau.action({ t: "gateau", [d.gateau]: +d.v });
  else if (d.ratio) { choisitRatio(+d.ratio); presse(b); }
  else if ("hasard" in d) { profil.av = hasard(); profilModifie(); editeur(); }
  else if ("recadre" in d) recadre();
  else if (d.forme) { choisitForme(+d.forme); presse(b); }
  else if ("pret" in d) gardePhoto();
  else if ("pose" in d) pose();
  else if (d.a) Reseau.action({ t: d.a });
  else if (d.react) Reseau.action({ t: "react", r: +d.react });
  else if (d.note) { Reseau.action({ t: "vote", id: d.id, v: d.note }); if ($("fenetre").open) setTimeout(() => voir(d.id), 400); }
  else if (d.bulletin) Reseau.action({ t: S.stop ? "stopVote" : "askVote", ok: d.bulletin === "1" });
  else if (d.voir) voir(d.voir);
  else if (d.bruit) { const s = board[+d.bruit]; Reseau.action({ t: "bruit", u: s.u, v: s.v, d: s.d ?? 2 }); }
  else if (b.id === "replay") replay();
  else if (b.id === "affiche") affiche();
  else if (b.id === "partage") (navigator.share ? navigator.share({ title: "Hear Me Out Cake", url: lien() }) : navigator.clipboard.writeText(lien()).then(() => toast("Lien copié !"))).catch(() => {});
  else if (b.id === "lancer") Reseau.action({ t: "start" });
  else if (b.id === "bStop") Reseau.action({ t: "stopStart" });
  else if (b.id === "bVue") { voirGateau = !voirGateau; rendu(); }
  else if (b.id === "bSon") { Son.bascule(); b.textContent = Son.muet ? "🔇" : "🔊"; }
  else if (b.id === "suite") { etapePodium++; bilan(); }
  else if (d.volet) { for (const v of document.querySelectorAll(".volet")) v.hidden = v.id !== d.volet; presse(b); }
  else if (b.id === "telecharge") telecharge();
  else if (b.id === "rejouer") Reseau.action({ t: "replay" });
  else if ("quitter" in d && confirm(Reseau.hote ? "Cet appareil fait tourner le salon : quitter le ferme pour tout le monde. Continuer ?" : "Quitter le salon ?")) retour();
});
addEventListener("beforeunload", e => { if (Reseau.hote && S) e.preventDefault(); });

/* ---------- PWA ---------- */
let invite;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); invite = e; $("installer").hidden = false; });
$("installer").onclick = () => { invite.prompt(); $("installer").hidden = true; };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

$("pseudo").value = profil.name;
$("monAvatar").innerHTML = face(profil.av);
$("bSon").textContent = Son.muet ? "🔇" : "🔊";
const party = new URLSearchParams(location.search).get("party");
if (party) $("code").value = party.toUpperCase().slice(0, 8);
const ancien = JSON.parse(sessionStorage.hmoSalon || "null");
if (!ancien || (party && ancien.code !== party.toUpperCase()) || !window.Peer || !Reseau.reprend()) montre("accueil");
