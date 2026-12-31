"use strict";
/* Soundboard personnel : sons intégrés, catalogue de liens MyInstants, lien direct ou fichier audio.
   Pour chercher dans TOUT MyInstants, déployer outils/relais-myinstants.js et coller son adresse ici. */
const RELAIS = "";
const MEDIA = "https://www.myinstants.com/media/sounds/";
const MAX_SONS = 12, TEINTES = ["#e23c1d", "#2743e3", "#0d8059", "#b8327d", "#7a3fd1", "#c96a00"];

let board;
try { board = JSON.parse(localStorage.hmoBoard).filter(s => sonValide(s.u)).slice(0, MAX_SONS); } catch {}
board ||= [["violon", "Violon triste"], ["bravo", "Bravo"], ["roulement", "Roulement"], ["marteau", "Marteau"]].map(([u, n]) => ({ u: "synth:" + u, n }));
// Le catalogue est un script et non un JSON : il se charge aussi quand la page est ouverte en file://.
const catalogue = (typeof CATALOGUE === "undefined" ? [] : CATALOGUE).map(([n, f, v, d]) => ({ n, u: MEDIA + f, v, d }));
// Remet le bon nom et le bon volume sur les sons déjà choisis ; ceux dont le nom n'est pas sûr sont retirés.
const connu = new Map(catalogue.map(s => [s.u, s]));
board = board.filter(s => connu.has(s.u) || s.v || !s.u.startsWith(MEDIA)).map(s => connu.get(s.u) || s);

/* Volume conseillé et durée : on vise la même force pour tous, d'après le passage le plus fort des 5 premières secondes. */
async function mesure(donnees) {
  const a = await new OfflineAudioContext(1, 44100, 44100).decodeAudioData(donnees), pas = Math.round(a.sampleRate * .3);
  const fin = Math.min(a.length, a.sampleRate * 5);
  let fort = 0;
  for (let c = 0; c < a.numberOfChannels; c++) {
    const x = a.getChannelData(c);
    for (let i = 0; i < fin; i += pas) {
      let somme = 0;
      const n = Math.min(pas, fin - i);
      for (let k = i; k < i + n; k++) somme += x[k] * x[k];
      fort = Math.max(fort, Math.sqrt(somme / pas));
    }
  }
  return { v: +Math.max(.04, Math.min(1, .11 / (fort || 1))).toFixed(2), d: +Math.min(5, Math.max(.3, a.duration)).toFixed(1) };
}

/* Anti-spam visible : la planche se grise pendant un son, et 6 secondes pour celui qui l'a lancé. */
let finBlocage = 0, minuteurBlocage;
function bloqueSons(ms) {
  finBlocage = Math.max(finBlocage, Date.now() + ms);
  document.body.classList.add("sons-bloques");
  clearTimeout(minuteurBlocage);
  minuteurBlocage = setTimeout(() => document.body.classList.remove("sons-bloques"), finBlocage - Date.now());
}
let trouves = [], recherche = 0;

const planche = () => `<div class="planche">${board.map((s, i) => `<button data-bruit="${i}" style="--c:${TEINTES[i % TEINTES.length]}"><i>♪</i><span>${esc(s.n)}</span></button>`).join("")}<button data-sons style="--c:#24111f"><i>+</i><span>Mes sons</span></button></div>`;
const ligneSon = (s, i, action, signe, verbe) => `<div class="ligne-son"><button data-ecoute="${action}${i}" aria-label="Écouter ${esc(s.n)}">▶</button><span>${esc(s.n)}</span><button data-${action}="${i}" aria-label="${verbe} ${esc(s.n)}">${signe}</button></div>`;

function fenetreSons() {
  ouvre(`<h2>Mes sons</h2><small id="nbSons"></small><div class="liste-sons" id="mesSons"></div>
    <input id="chercheSon" placeholder="Chercher sur MyInstants…" aria-label="Chercher un son"><div class="liste-sons" id="resultats"></div>
    <div class="duo"><input id="lienSon" placeholder="Ou un lien .mp3 MyInstants" aria-label="Lien du son"><button class="btn" data-lien-son>Ajouter</button></div>
    <label class="btn vert">📁 Importer un son<input type="file" id="fichierSon" accept="audio/*" hidden></label><small>300 Ko maximum. Tous les sons sont coupés à 5 secondes.</small>`);
  $("chercheSon").oninput = e => cherche(e.target.value);
  $("fichierSon").onchange = e => importe(e.target.files[0]);
  mesSons(); cherche("");
}
function mesSons() {
  $("nbSons").textContent = `${board.length} sur ${MAX_SONS}`;
  $("mesSons").innerHTML = board.map((s, i) => ligneSon(s, i, "retire", "✕", "Retirer")).join("");
}
function enregistre(suivant) {
  try { localStorage.hmoBoard = JSON.stringify(suivant); } catch { return toast("Plus de place pour ce fichier : retire un son importé."); }
  board = suivant;
  if ($("mesSons")) mesSons();
  panneau();
}
function ajoute(s) {
  if (board.some(x => x.u === s.u)) return toast("Tu as déjà ce son.");
  if (board.length >= MAX_SONS) return toast(`${MAX_SONS} sons maximum : retires-en un d'abord.`);
  enregistre([...board, { u: s.u, n: s.n.slice(0, 40), v: s.v || .3, d: s.d || 5 }]);
}

async function cherche(texte) {
  const tour = ++recherche, net = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), q = net(texte.trim());
  const affiche = liste => {
    if (tour !== recherche || !$("resultats")) return;
    trouves = liste.slice(0, 60);
    $("resultats").innerHTML = trouves.map((s, i) => ligneSon(s, i, "ajout", "+", "Ajouter")).join("") || "<p>Aucun son trouvé.</p>";
  };
  const locaux = catalogue.filter(s => q.split(/\s+/).every(m => net(s.n).includes(m)));
  affiche(locaux);
  if (!RELAIS || q.length < 2) return;
  await new Promise(r => setTimeout(r, 400));
  if (tour !== recherche) return;
  try {
    const plus = (await (await fetch(`${RELAIS}?q=${encodeURIComponent(texte.trim())}`)).json()).map(([n, f]) => ({ n, u: MEDIA + f }));
    affiche([...plus, ...locaux.filter(s => !plus.some(p => p.u === s.u))]);
  } catch { /* le catalogue reste affiché */ }
}
function ajouteLien() {
  const u = $("lienSon").value.trim().replace("https://myinstants.com", "https://www.myinstants.com");
  if (!sonValide(u) || !u.startsWith("https:")) return toast("Il faut le lien du fichier .mp3 : sur MyInstants, copie l'adresse du bouton de téléchargement.");
  ajoute({ u, n: decodeURIComponent(u.split("/").pop()).replace(/\.mp3$/i, "").replace(/[-_]+/g, " ") });
  $("lienSon").value = "";
}
async function importe(f) {
  if (!f) return;
  if (f.size > 300 * 1024) return toast("Fichier trop lourd : 300 Ko maximum.");
  const u = await lit(f);
  if (!sonValide(u)) return toast("Ce fichier n'est pas un son reconnu.");
  let m;
  try { m = await mesure(await f.arrayBuffer()); } catch { return toast("Ce son ne peut pas être lu."); }
  ajoute({ u, n: f.name.replace(/\.\w+$/, ""), ...m });
}

document.addEventListener("click", e => {
  const d = e.target.closest("button")?.dataset;
  if (!d) return;
  if ("sons" in d) fenetreSons();
  else if (d.ajout) ajoute(trouves[+d.ajout]);
  else if (d.retire) enregistre(board.filter((_, i) => i !== +d.retire));
  else if (d.ecoute) { const s = (d.ecoute.startsWith("ajout") ? trouves : board)[parseInt(d.ecoute.replace(/\D/g, ""), 10)]; Son.externe(s.u, true, s.v); }
  else if ("lienSon" in d) ajouteLien();
});
