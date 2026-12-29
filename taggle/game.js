"use strict";
/* Outils, sons, salons publics et boutons. Règles : partie.js. Affichage : ecran.js. */

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rnd = n => Math.floor(Math.random() * n);
const pickOne = a => a[rnd(a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const SECS = { deal: 80, pick: 60, attack: 80, reply: 80, vote: 120, result: 4, super: 5 };
const MIN = 3, MAX = 10, PREFIX = "taggle-jeu-";
const BOTS = ["Gérard", "Monique", "Kévin", "Josiane", "Norbert", "Ginette", "Raoul", "Brenda", "Marcel"];

/* ---------- Sons ---------- */
let audio, soundOn = localStorage.taggleSound !== "0", voiceOn = localStorage.taggleVoice === "1";
/* Sans geste reconnu (une manette n'en est pas un), le navigateur garde le son bloqué : on n'empile rien. */
const soundLocked = () => (!audio || audio.state === "suspended") && navigator.userActivation?.hasBeenActive === false;
function tone(freq, at = 0, dur = .12, type = "triangle", vol = .15, to = freq) {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    if (soundLocked()) return;
    const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* le jeu reste jouable sans son */ }
}
const sfx = {
  pop: () => tone(320, 0, .12, "sine", .2, 720),
  turn: () => { tone(520, 0, .12); tone(780, .12, .2); },
  tick: () => tone(900, 0, .05, "square", .04),
  stamp: (at = 0) => tone(170, at, .16, "square", .16, 45),
  super: () => { [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, .1 + i * .1, .35, "sawtooth", .08)); [523, 659, 784, 1047].forEach(f => tone(f, .8, 1.5, "triangle", .1)); sfx.stamp(.1); }
};
function speak(text) {
  if (!voiceOn || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "fr-FR"; u.rate = 1.05;
  speechSynthesis.speak(u);
}

/* ---------- Salons publics ----------
   Pas de serveur : un hôte public garde la liste sous un identifiant connu (DIR),
   les autres s'y inscrivent. S'il part, le premier qui le remarque le remplace. */
const DIR = PREFIX + "annuaire";
const rooms = new Map();
let dir = null, dirLink = null, claiming = false;
const listed = () => !!G && G.pub && G.online;
const roomInfo = () => ({ t: "room", name: byId(G.boss).name, n: live().length, live: G.phase !== "lobby" });
const roomList = () => [...(listed() ? [{ ...roomInfo(), code: G.code }] : []), ...rooms.values()].slice(0, 50);

function stopDir() {
  if (dir) dir.destroy();
  if (dirLink) dirLink.close();
  dir = dirLink = null; rooms.clear();
}
function claimDir() {
  claiming = true;
  const d = new Peer(DIR);
  const drop = () => { claiming = false; if (dir === d) { dir = null; rooms.clear(); } if (!d.destroyed) d.destroy(); };
  d.on("open", () => { claiming = false; if (G && G.pub) dir = d; else drop(); });
  d.on("disconnected", drop);
  d.on("error", e => { drop(); if (e.type === "unavailable-id" && listed()) linkDir(); });
  d.on("connection", conn => {
    // Le code vient de l'identifiant de connexion : personne ne peut inscrire le salon d'un autre.
    const code = conn.peer.startsWith(PREFIX) ? conn.peer.slice(PREFIX.length) : "";
    conn.on("data", m => {
      if (!m || typeof m !== "object") return;
      if (m.t === "list") conn.send({ t: "rooms", list: roomList() });
      else if (m.t === "room" && /^[A-Z]{4}$/.test(code)) rooms.set(code, { code, name: String(m.name || "").slice(0, 14), n: Math.min(MAX, Math.max(1, m.n | 0)), live: !!m.live });
    });
    conn.on("close", () => rooms.delete(code));
  });
}
function linkDir() {
  if (!peer || peer.disconnected || peer.destroyed) return;
  const l = dirLink = peer.connect(DIR, { reliable: true });
  if (!l) { dirLink = null; return; }
  const lost = () => { if (dirLink === l) dirLink = null; };
  l.on("open", () => { if (listed()) l.send(roomInfo()); });
  l.on("close", lost); l.on("error", lost);
  setTimeout(() => { if (!l.open) { lost(); l.close(); } }, 10000);
}
setInterval(() => {
  if (!window.Peer) return;
  if (!G || !G.pub) { if (dir || dirLink) stopDir(); return; }
  if (!listed()) { if (dirLink) { dirLink.close(); dirLink = null; } return; }
  if (dirLink) { if (dirLink.open) dirLink.send(roomInfo()); }
  else if (!dir && !claiming) claimDir();
}, 3000);

/* Liste affichée depuis l'accueil */
let browse = null, browseTimer;
const roomsMsg = t => { $("roomList").innerHTML = `<p>${t}</p>`; };
const NO_ROOM = "Aucune partie publique ouverte pour l'instant. Crée un salon, puis rends-le public.";
function showRooms(list) {
  const ok = (Array.isArray(list) ? list : []).filter(r => r && /^[A-Z]{4}$/.test(r.code));
  if (!ok.length) return roomsMsg(NO_ROOM);
  $("roomList").innerHTML = ok.map(r => `<div class="room"><span><b>Salon de ${esc(String(r.name).slice(0, 14))}</b>${r.n | 0} joueur${(r.n | 0) > 1 ? "s" : ""} sur ${MAX}${r.live ? ", partie en cours" : ""}</span><button class="btn" data-room="${r.code}">${r.live || r.n >= MAX ? "Regarder" : "Rejoindre"}</button></div>`).join("");
}
function stopBrowse() { clearInterval(browseTimer); if (browse) browse.destroy(); browse = null; }
function searchRooms() {
  stopBrowse();
  if (!window.Peer) return roomsMsg("La connexion en ligne n'a pas chargé. Vérifie Internet, puis recharge la page.");
  roomsMsg("Recherche des parties…");
  const b = browse = new Peer();
  const retry = t => { if (browse !== b) return; stopBrowse(); roomsMsg(t); browseTimer = setInterval(searchRooms, 8000); };
  let got = false;
  b.on("open", () => {
    const l = b.connect(DIR, { reliable: true }), ask = () => { if (l.open) l.send({ t: "list" }); };
    l.on("open", () => { ask(); if (browse === b) browseTimer = setInterval(ask, 4000); });
    l.on("data", m => { if (browse === b && m && m.t === "rooms") { got = true; showRooms(m.list); } });
    l.on("close", () => retry("Mise à jour de la liste…"));
  });
  b.on("error", e => retry(e.type === "peer-unavailable" ? NO_ROOM : "Liste indisponible. Nouvel essai dans un instant."));
  setTimeout(() => { if (!got) retry("Liste indisponible. Nouvel essai dans un instant."); }, 15000);
}

/* ---------- Affichage ---------- */
const last = new Map();
function put(id, html) { if (last.get(id) !== html) { last.set(id, html); $(id).innerHTML = html; } }
const homeMsg = t => { $("homeMsg").textContent = t; };
let toastTimer, seenPhase = "", endsAt = 0, lastTick = 0;
function toast(t) { $("toast").textContent = t; $("toast").classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3500); }
const pic = (p, mood) => `<div class="pic" data-who="${p.id}">${face(p.av, mood)}</div>`;
const ratio = p => p.max ? p.got / p.max : 0;
const fmt = n => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function receive(s) {
  const back = V && V.phase === "end" && s.phase === "lobby";
  V = s; endsAt = Date.now() + s.left;
  const key = s.seq + s.phase, fresh = key !== seenPhase;
  seenPhase = key;
  $("home").hidden = true; $("game").hidden = false;
  document.body.dataset.phase = s.phase;
  earn(s); settle(s);
  render();
  vocSync();
  arrivals(s);
  if (fresh) onPhase();
  // Un perso changé sur l'écran de fin est envoyé au retour dans le salon.
  if (back && s.players.some(p => p.id === s.me)) { send({ t: "look", av }); shareBadge(); }
}
/* ---------- Animations (le reste est dans anim.css) ---------- */
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const WIPES = { deal: "Aux armes !", attack: "À l'attaque !", reply: "Réplique !", vote: "Au vote !" };
function sweep(name) {
  const w = $("wipe");
  w.className = "";
  if (!WIPES[name] || calm.matches) return;
  w.dataset.w = name;
  w.firstElementChild.textContent = WIPES[name];
  void w.offsetWidth; // relance l'animation
  w.className = "go";
}
function confetti() {
  if (calm.matches) return;
  $("confetti").innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="--x:${rnd(100)}%;--c:var(--${["tomato", "cobalt", "paper"][i % 3]});--t:${2.4 + Math.random() * 2}s;--d:${.8 + Math.random() * 1.6}s;--dx:${rnd(160) - 80}px;--r:${rnd(1400) - 700}deg"></i>`).join("");
  setTimeout(() => { $("confetti").innerHTML = ""; }, 7000);
}
// Les persos de l'accueil suivent la souris des yeux.
$("home").addEventListener("pointermove", e => {
  if (calm.matches) return;
  for (const f of document.querySelectorAll("#home .face")) {
    const r = f.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 120) * 4;
    f.style.setProperty("--lx", (x / d * k).toFixed(1) + "px");
    f.style.setProperty("--ly", (y / d * k).toFixed(1) + "px");
  }
});

function onPhase() {
  const mine = V.phase === "pick" || V.phase === "attack" ? V.me === V.atk : V.phase === "reply" ? V.me === V.def : V.canVote;
  $("dCards").close(); if (V.phase !== "lobby") $("dSetup").close();
  if (V.phase !== "lobby") $("dPerso").close();
  if (V.phase !== "lobby") scrollTo({ top: 0, behavior: "smooth" });
  if (V.phase === "deal") [0, .08, .16].forEach(t => tone(420, t, .06, "triangle", .1, 260));
  else if (mine) { sfx.turn(); navigator.vibrate?.(80); rumble(); } else sfx.pop();
  keepAwake();
  sweep(V.phase);
  ambiance();
  if (V.phase === "end") confetti();
  if (V.phase === "reply") speak(V.l1);
  if (V.phase === "vote") speak(V.l2);
  $("fx").className = "";
  if (V.phase === "result") {
    if (V.sup) { $("fx").innerHTML = "<p>Super<br>Taggle</p>"; void $("fx").offsetWidth; $("fx").className = "go"; sfx.super(); }
    else V.players.filter(p => p.vote).forEach((_, i) => sfx.stamp(.3 + i * .16));
  }
}

setInterval(() => {
  if (!V || $("time").hidden) return;
  const left = Math.max(0, endsAt - Date.now()), sec = Math.ceil(left / 1000), hot = sec <= 5 && V.phase !== "result";
  $("time").style.setProperty("--p", V.total ? left / V.total : 0);
  $("time").lastElementChild.textContent = sec;
  $("time").classList.toggle("hot", hot);
  if (hot && sec && sec !== lastTick) sfx.tick();
  lastTick = sec;
}, 100);

/* ---------- Commandes ---------- */
let av;
try { av = cleanAv(JSON.parse(localStorage.taggleAv)); } catch { av = randomAv(); }
function drawAvatar() { $("avatar").innerHTML = face(av); localStorage.taggleAv = JSON.stringify(av); }
function setLook(next) { av = next; drawAvatar(); sfx.pop(); if (V && V.phase === "lobby") send({ t: "look", av }); }
function openEditor() { editor.open(av, setLook); }
$("avEdit").onclick = openEditor;
$("avRandom").onclick = () => { setLook(randomAv()); play(pickOne(["ressort", "ressort", "uwu"]), .3); };
$("pRandom").addEventListener("click", () => play(pickOne(["ressort", "ressort", "uwu"]), .3));
drawAvatar();
$("heroA").innerHTML = face({ s: 4, c: "#ffd84a", p: 0, c2: "#ffffff", e: 4, m: 0, h: 5, g: 0, x: 4 }, "talk");
$("heroB").innerHTML = face({ s: 6, c: "#ff9fcb", p: 0, c2: "#ffffff", e: 1, m: 2, h: 3, g: 5, x: 2 });
if (/^teste? ?2$/i.test(localStorage.taggleName)) localStorage.removeItem("taggleName"); // vieux pseudo d'essai
$("name").value = localStorage.taggleName || "";
$("name").addEventListener("input", e => { localStorage.taggleName = e.target.value.trim(); }); // vidé = oublié
$("code").value = /^#[a-z]{4}$/i.test(location.hash) ? location.hash.slice(1).toUpperCase() : "";

function myName() {
  const n = $("name").value.trim();
  if (!n) { homeMsg("Choisis d'abord un pseudo."); $("name").focus(); return ""; }
  return localStorage.taggleName = n;
}
$("create").onclick = () => { const n = myName(); if (n) { if (peer) leave(); homeMsg(""); host(n, av); } };
$("joinForm").onsubmit = e => {
  e.preventDefault();
  const n = myName(), c = $("code").value.trim().toUpperCase();
  if (!n) return;
  if (!/^[A-Z]{4}$/.test(c)) { homeMsg("Le code du salon contient 4 lettres."); return $("code").focus(); }
  join(c, n, av);
};

$("bRooms").onclick = () => { if (!myName()) return; homeMsg(""); $("dRooms").showModal(); searchRooms(); };
$("dRooms").addEventListener("close", stopBrowse);
$("roomList").onclick = e => {
  const b = e.target.closest("[data-room]");
  if (b) { $("dRooms").close(); join(b.dataset.room, myName(), av); }
};

async function copyInvite() {
  const text = location.protocol === "file:" ? V.code : location.href.split("#")[0] + "#" + V.code;
  try { await navigator.clipboard.writeText(text); toast("Copié. Envoie-le à tes amis."); } catch { toast("Copie impossible. Code : " + V.code); }
}
$("game").addEventListener("click", e => {
  const b = e.target.closest("[data-do]");
  if (!b || b.disabled) return;
  const x = b.dataset;
  switch (x.do) {
    case "copy": return copyInvite();
    case "look": return openEditor();
    case "custom": $("cA").value = G.custom.a.join("\n"); $("cB").value = G.custom.b.join("\n"); return $("dCustom").showModal();
    case "less": return send({ t: "rounds", d: -1 });
    case "more": return send({ t: "rounds", d: 1 });
    case "yes": sfx.stamp(); return send({ t: "vote", v: true });
    case "no": return send({ t: "vote", v: false });
    case "say": return send({ t: "say", c: +x.c, i: +x.i });
    case "react": return send({ t: "react", i: +x.i });
    case "rules": return openRules();
    case "setup": $("dSetup").showModal(); $("dSetup").scrollTop = 0; return;
    case "stake": return setStake(+x.v);
    case "bet": return placeBet(x.v);
    case "voc": return vocToggle();
    case "share": return sharePodium();
    default: send({ t: x.do, id: x.id, v: x.v });
  }
});
$("saveCustom").onclick = () => {
  const read = id => [...new Set($(id).value.split("\n").map(l => l.trim().slice(0, 140)).filter(Boolean))].slice(0, 200);
  if (G) { G.custom = { a: read("cA"), b: read("cB") }; push(); }
  $("dCustom").close();
};
const openRules = () => { $("dRules").showModal(); $("dRules").scrollTop = 0; };
$("bRules").onclick = $("bRulesHome").onclick = openRules;
$("bCards").onclick = () => $("dCards").showModal();
$("bEnd").onclick = () => { sure("Terminer la partie et afficher le classement ?", () => send({ t: "end" })); };
$("bQuit").onclick = () => {
  const h = G && heir();
  sure(h ? `Quitter le salon ? ${h.name} deviendra l'hôte.` : "Quitter le salon ?", leave);
};
$("bVoc").onclick = vocToggle;
$("bMute").onclick = vocMute;
$("bMic").onclick = () => { if (voc.on) vocMute(); else vocToggle(); };
$("bPlayers").onclick = () => $("dPlayers").showModal();
$("playerList").onclick = e => {
  const b = e.target.closest("[data-kick]");
  if (b) sure(`Exclure ${b.dataset.name} ? Il ne pourra pas revenir dans ce salon.`, () => send({ t: "kick", id: b.dataset.kick }));
};
const toggles = () => { $("bSound").setAttribute("aria-pressed", soundOn); $("bVoice").setAttribute("aria-pressed", voiceOn); };
$("bSound").onclick = () => { soundOn = !soundOn; hush(); localStorage.taggleSound = soundOn ? "1" : "0"; toggles(); sfx.pop(); };
$("bVoice").onclick = () => { voiceOn = !voiceOn; localStorage.taggleVoice = voiceOn ? "1" : "0"; if (!voiceOn) window.speechSynthesis?.cancel(); toggles(); };
toggles();
/* ---------- NSFW+ : réglage personnel, il ne change que ce que CE joueur voit ---------- */
const showNsfw = () => document.querySelectorAll("[data-nsfw]").forEach(b => b.setAttribute("aria-pressed", nsfwOn));
function toggleNsfw() {
  if (nsfwOn) switchNsfw();
  else sure("NSFW+ affiche des cosmétiques osés sur tous les persos. Confirmes-tu avoir 18 ans ou plus ?", switchNsfw);
}
function switchNsfw() {
  nsfwOn = !nsfwOn;
  localStorage.taggleNsfw = nsfwOn ? "1" : "0";
  if (!nsfwOn) setLook(tame(av)); else play(pickOne(["bisou", "heehee"]), .5);
  drawAvatar(); showNsfw();
  if (V) render();
  if ($("dPerso").open) { editor.av = { ...av }; editor.trying = null; editor.draw(); }
  showPurse();
}
document.querySelectorAll("[data-nsfw]").forEach(b => { b.onclick = toggleNsfw; });
showNsfw();

/* ---------- Téléphone ---------- */
let wake = null;
/* Empêche l'écran de se mettre en veille pendant qu'on est dans un salon. */
async function keepAwake() {
  if (!V || wake || document.hidden || !navigator.wakeLock) return;
  try {
    wake = await navigator.wakeLock.request("screen");
    wake.addEventListener("release", () => { wake = null; });
  } catch { /* refusé, par exemple en économie d'énergie */ }
}
document.addEventListener("visibilitychange", keepAwake);
function menu(open) { $("nav").classList.toggle("open", open); $("bMenu").setAttribute("aria-expanded", open); }
document.addEventListener("click", e => menu(!!e.target.closest("#bMenu") && !$("nav").classList.contains("open")));

/* ---------- Application installable ---------- */
let installer = null;
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => { /* le jeu marche aussi sans */ });
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; $("bInstall").hidden = false; });
addEventListener("appinstalled", () => { installer = null; $("bInstall").hidden = true; toast("Taggle est installé."); });
$("bInstall").onclick = () => { if (installer) installer.prompt(); installer = null; $("bInstall").hidden = true; };

/* ---------- Thèmes ---------- */
// Nom, puis sous-titre facultatif. Les couleurs sont dans style.css.
const THEMES = { ring: ["Ring"], neon: ["Néon"], miami: ["Miami", "Meghan"], spritz: ["Spritz", "Meghan"] };
const MODES = { auto: "Auto", light: "Clair", dark: "Sombre" };
const sysDark = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const root = document.documentElement;
  const theme = THEMES[localStorage.taggleTheme] ? localStorage.taggleTheme : "ring";
  const mode = MODES[localStorage.taggleMode] ? localStorage.taggleMode : "auto";
  root.dataset.theme = theme;
  root.dataset.mode = mode === "auto" ? (sysDark.matches ? "dark" : "light") : mode;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--tomato").trim();
  document.querySelectorAll("[data-set]").forEach(b => b.setAttribute("aria-pressed", b.value === (b.dataset.set === "taggleTheme" ? theme : mode)));
}
$("modes").innerHTML = Object.entries(MODES).map(([k, n]) => `<button data-set="taggleMode" value="${k}">${n}</button>`).join("");
$("themes").innerHTML = Object.entries(THEMES).map(([k, [n, sub]]) => `<button data-set="taggleTheme" value="${k}"><span class="swatch" data-theme="${k}"></span>${n}${sub ? `<small>${sub}</small>` : ""}</button>`).join("");
document.querySelectorAll("[data-set]").forEach(b => { b.onclick = () => { localStorage[b.dataset.set] = b.value; applyTheme(); sfx.pop(); }; });
document.querySelectorAll("[data-theme-open]").forEach(b => { b.onclick = () => $("dTheme").showModal(); });
sysDark.addEventListener("change", applyTheme);
applyTheme();

document.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => b.closest("dialog").close(); });
addEventListener("beforeunload", e => { if (G && G.phase !== "lobby" && G.phase !== "end") e.preventDefault(); });
