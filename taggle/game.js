"use strict";
/* Taggle : l'hôte fait tourner la partie (G), les autres reçoivent une vue (V). */

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rnd = n => Math.floor(Math.random() * n);
const pickOne = a => a[rnd(a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const SECS = { deal: 20, pick: 15, attack: 20, reply: 20, vote: 30, result: 4, super: 5 };
const MIN = 3, MAX = 10, PREFIX = "taggle-jeu-";
const BOTS = ["Gérard", "Monique", "Kévin", "Josiane", "Norbert", "Ginette", "Raoul", "Brenda", "Marcel"];

/* ---------- Sons ---------- */
let audio, soundOn = localStorage.taggleSound !== "0", voiceOn = localStorage.taggleVoice === "1";
function tone(freq, at = 0, dur = .12, type = "triangle", vol = .15, to = freq) {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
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

/* ---------- Côté hôte ---------- */
let G = null, peer = null, link = null, V = null;
const newCode = () => Array.from({ length: 4 }, () => pickOne([..."ABCDEFGHJKLMNPQRSTUVWXYZ"])).join("");
const byId = id => G.players.find(p => p.id === id);
const auto = p => p.bot || !p.on;

function addPlayer(name, av, extra = {}) {
  av = cleanAv(av);
  const p = { id: "p" + G.next++, name: String(name || "Joueur").trim().slice(0, 14) || "Joueur", av, bot: false, on: true, got: 0, max: 0, sup: 0, hand: null, conn: null, key: null, ...extra };
  G.players.push(p);
  return p;
}

function host(name, av) {
  G = { code: newCode(), online: false, pub: false, phase: "lobby", players: [], next: 1, rounds: 3, round: 1, duel: 0, seq: 0, votes: {}, ready: {}, custom: { a: [], b: [] }, decks: {}, total: 0, deadline: 0, best: null };
  addPlayer(name, av);
  openPeer();
  push();
}

function openPeer(tries = 0) {
  if (!window.Peer) return toast("Connexion en ligne indisponible. Tu peux jouer avec des bots.");
  const mine = peer = new Peer(PREFIX + G.code);
  mine.on("open", () => { if (G && peer === mine) { G.online = true; push(); } });
  mine.on("disconnected", () => { if (G && peer === mine && !mine.destroyed) setTimeout(() => { if (peer === mine && !mine.destroyed) mine.reconnect(); }, 1500); });
  mine.on("error", e => {
    if (!G || peer !== mine) return;
    if (e.type === "unavailable-id" && !G.online && tries < 5) { mine.destroy(); G.code = newCode(); openPeer(tries + 1); push(); }
    else if (!G.online) toast("Le salon n'a pas pu passer en ligne. Vérifie ta connexion.");
  });
  mine.on("connection", conn => {
    let p = null;
    conn.on("data", m => {
      if (!G || !m || typeof m !== "object") return;
      if (m.t === "join" && !p) {
        const key = String(m.key || "");
 p = key && G.players.find(x => x.key === key);
 if (p) { p.conn = conn; p.on = true; return push(); }
 const no = G.phase !== "lobby" ? "La partie a déjà commencé." : G.players.length >= MAX ? "Le salon est complet." : "";
        if (no) { conn.send({ t: "no", why: no }); return; }
        p = addPlayer(m.name, m.av, { conn, key });
        push();
      } else if (p && p.conn === conn) act(p, m);
    });
    conn.on("close", () => {
      if (!G || !p || p.conn !== conn) return;
      p.on = false; p.conn = null;
      if (G.phase === "lobby") G.players = G.players.filter(x => x !== p);
      else { planBots(); checkAll(); }
      push();
    });
  });
}

function viewFor(p) {
  const shown = G.phase === "result";
  return {
    code: G.code, online: G.online, pub: G.pub, phase: G.phase, round: G.round, rounds: G.rounds, duel: G.duel, seq: G.seq,
    total: G.total, left: Math.max(0, G.deadline - Date.now()), atk: G.atk, def: G.def, l1: G.l1, l2: G.l2, sup: G.sup,
    best: G.phase === "end" ? G.best : null, me: p.id, host: p === G.players[0], hand: p.hand, custom: G.custom.a.length + G.custom.b.length,
    myVote: G.votes[p.id], ready: !!G.ready[p.id],
    players: G.players.map(x => ({ id: x.id, name: x.name, av: x.av, bot: x.bot, on: x.on, got: x.got, max: x.max, sup: x.sup, voted: x.id in G.votes, vote: shown ? !!G.votes[x.id] : null }))
  };
}
function push() {
  if (!G) return;
  for (const p of G.players) if (p.conn && p.conn.open) { try { p.conn.send({ t: "state", s: viewFor(p) }); } catch { /* fermeture gérée ailleurs */ } }
  // Copie : la vue ne doit pas partager d'objets avec l'état de l'hôte.
  receive(JSON.parse(JSON.stringify(viewFor(G.players[0]))));
}

function phase(name, secs) {
  G.phase = name; G.seq++;
  G.total = secs * 1000; G.deadline = Date.now() + G.total;
  planBots(); push();
}
function draw(type, hand) {
  for (;;) {
    if (!G.decks[type] || !G.decks[type].length) G.decks[type] = shuffle([...new Set([...(type === "a" ? PHRASES.reflexions : PHRASES.repliques), ...G.custom[type]])]);
    const t = G.decks[type].pop();
    if (!hand.has(t)) { hand.add(t); return { t, u: false }; }
  }
}
function dealTo(p, type) {
  const n = Math.max(1, Math.round(G.players.length / 3)), seen = new Set();
  p.hand[type] = Array.from({ length: n }, () => Array.from({ length: 4 }, () => draw(type, seen)));
}
function startRound() {
  G.ready = {}; G.votes = {}; G.duel = 0; G.def = null; G.l1 = G.l2 = null;
  for (const p of G.players) { p.hand = {}; dealTo(p, "a"); dealTo(p, "b"); }
  phase("deal", SECS.deal);
}
function startDuel() {
  G.votes = {}; G.l1 = G.l2 = null; G.def = null; G.sup = false;
  phase("pick", SECS.pick);
}
function choose(id) {
  G.def = id;
  const p = byId(G.atk);
  if (p.hand.a.flat().every(x => x.u)) dealTo(p, "a");
  phase("attack", SECS.attack);
}
function say(p, line) {
  line.u = true;
  if (G.phase === "attack") {
    G.l1 = line.t;
    const d = byId(G.def);
    if (d.hand.b.flat().every(x => x.u)) dealTo(d, "b");
    phase("reply", SECS.reply);
  } else { G.l2 = line.t; phase("vote", SECS.vote); }
}
const voters = () => G.players.filter(p => p.id !== G.def);
function checkAll() {
  if (G.phase === "deal" && G.players.every(p => auto(p) || G.ready[p.id])) startDuel();
  else if (G.phase === "vote" && voters().every(p => p.id in G.votes)) closeVote();
}
function closeVote() {
  const v = voters(), n = v.filter(p => G.votes[p.id]).length, d = byId(G.def);
  d.got += n; d.max += v.length;
  G.sup = n === v.length;
  if (G.sup) d.sup++;
  if (n && (!G.best || n > G.best.n)) G.best = { n, by: d.name, l1: G.l1, l2: G.l2 };
  phase("result", G.sup ? SECS.super : SECS.result);
}
function nextDuel() {
  G.atk = G.def; G.duel++;
  if (G.duel < G.players.length) return startDuel();
  if (G.round >= G.rounds) return finish();
  G.round++; startRound();
}
function finish() { G.phase = "end"; G.seq++; G.total = 0; push(); }
const others = () => G.players.filter(p => p.id !== G.atk);
const freeLine = (p, type) => pickOne(p.hand[type].flat().filter(x => !x.u));

function timeout() {
  switch (G.phase) {
    case "deal": return startDuel();
    case "pick": return choose(pickOne(others()).id);
    case "attack": return say(byId(G.atk), freeLine(byId(G.atk), "a"));
    case "reply": return say(byId(G.def), freeLine(byId(G.def), "b"));
    case "vote": return closeVote();
    case "result": return nextDuel();
  }
}
function planBots() {
  const seq = G.seq, later = (ms, fn) => setTimeout(() => { if (G && G.seq === seq) fn(); }, ms);
  const a = byId(G.atk), d = byId(G.def);
  if ((G.phase === "pick" || G.phase === "attack") && auto(a) || G.phase === "reply" && auto(d)) later(1800 + rnd(1800), timeout);
  if (G.phase === "vote") voters().filter(auto).forEach(p => later(1500 + rnd(4000), () => {
    if (p.id in G.votes) return;
    G.votes[p.id] = Math.random() < .65; push(); checkAll();
  }));
}
function act(p, m) {
  const boss = p === G.players[0];
  if (m.t === "ready" && G.phase === "deal") { G.ready[p.id] = true; push(); checkAll(); }
  else if (m.t === "pick" && G.phase === "pick" && p.id === G.atk && others().some(x => x.id === m.id)) choose(m.id);
  else if (m.t === "say" && (G.phase === "attack" && p.id === G.atk || G.phase === "reply" && p.id === G.def)) {
    const line = p.hand[G.phase === "attack" ? "a" : "b"][m.c]?.[m.i];
    if (line && !line.u) say(p, line);
  }
  else if (m.t === "vote" && G.phase === "vote" && p.id !== G.def) { G.votes[p.id] = !!m.v; push(); checkAll(); }
  else if (m.t === "look" && G.phase === "lobby") { p.av = cleanAv(m.av); push(); }
  else if (!boss) return;
  else if (m.t === "bot" && G.phase === "lobby" && G.players.length < MAX) {
    const names = BOTS.filter(n => !G.players.some(x => x.name === n));
    addPlayer(names[0] ? pickOne(names) : "Bot", randomAv(), { bot: true }); push();
  }
  else if (m.t === "kick" && G.phase === "lobby") {
    const x = byId(m.id);
    if (!x || x === p) return;
    G.players = G.players.filter(y => y !== x);
    if (x.conn) { const c = x.conn; c.send({ t: "no", why: "L'hôte t'a retiré du salon." }); setTimeout(() => c.close(), 400); }
    push();
  }
  else if (m.t === "pub" && G.phase === "lobby") { G.pub = !G.pub; push(); }
  else if (m.t === "rounds" && G.phase === "lobby") { G.rounds = Math.min(10, Math.max(1, G.rounds + m.d)); push(); }
  else if (m.t === "start" && G.phase === "lobby" && G.players.length >= MIN) {
    G.round = 1; G.best = null; G.decks = {};
    G.players.forEach(x => { x.got = x.max = x.sup = 0; });
    G.atk = pickOne(G.players).id;
    startRound();
  }
  else if (m.t === "end" && G.phase !== "lobby") finish();
  else if (m.t === "again" && G.phase === "end") {
    G.players = G.players.filter(x => x.on);
    G.phase = "lobby"; G.seq++; G.votes = {}; G.atk = G.def = null; push();
  }
}
setInterval(() => { if (G && G.total && !["lobby", "end"].includes(G.phase) && Date.now() >= G.deadline) timeout(); }, 150);

/* ---------- Salons publics ----------
   Pas de serveur : un hôte public garde la liste sous un identifiant connu (DIR),
   les autres s'y inscrivent. S'il part, le premier qui le remarque le remplace. */
const DIR = PREFIX + "annuaire";
const rooms = new Map();
let dir = null, dirLink = null, claiming = false;
const listed = () => !!G && G.pub && G.online && G.phase === "lobby" && G.players.length < MAX;
const roomInfo = () => ({ t: "room", name: G.players[0].name, n: G.players.length });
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
      else if (m.t === "room" && /^[A-Z]{4}$/.test(code)) rooms.set(code, { code, name: String(m.name || "").slice(0, 14), n: Math.min(MAX, Math.max(1, m.n | 0)) });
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
  $("roomList").innerHTML = ok.map(r => `<div class="room"><span><b>Salon de ${esc(String(r.name).slice(0, 14))}</b>${r.n | 0} joueur${(r.n | 0) > 1 ? "s" : ""} sur ${MAX}</span><button class="btn" data-room="${r.code}">Rejoindre</button></div>`).join("");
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

/* ---------- Côté invité ---------- */
function join(code, name, av) {
  if (!window.Peer) return homeMsg("La connexion en ligne n'a pas chargé. Vérifie Internet, puis recharge la page.");
  homeMsg(""); $("join").disabled = true; $("join").textContent = "Connexion…";
  const key = sessionStorage.taggleKey ||= Math.random().toString(36).slice(2) + Date.now().toString(36);
  const mine = peer = new Peer();
  const fail = why => { if (peer === mine) leave(why); };
  const timer = setTimeout(() => { if (!V) fail("Pas de réponse du salon. Votre réseau bloque peut-être la connexion."); }, 15000);
  mine.on("open", () => {
    link = mine.connect(PREFIX + code, { reliable: true });
    link.on("open", () => link.send({ t: "join", name, av, key }));
    link.on("data", m => {
      if (peer !== mine) return;
      clearTimeout(timer);
      if (m.t === "state") receive(m.s); else if (m.t === "no") fail(m.why);
    });
    link.on("close", () => {
      if (peer !== mine) return;
      const playing = !!V;
      fail("La connexion avec l'hôte est coupée.");
      // Téléphone verrouillé, réseau changé… : on tente de reprendre sa place.
      if (playing) setTimeout(() => { if (!peer) join(code, name, av); }, 800);
    });
  });
  mine.on("error", e => {
    if (e.type === "peer-unavailable") fail("Aucun salon ouvert avec ce code.");
    else if (!V) fail("Connexion impossible. Réessaie dans un instant.");
  });
}
function send(m) { if (G) act(G.players[0], m); else if (link && link.open) link.send(m); }
function leave(why = "") {
  const old = peer;
  stopDir();
  if (wake) wake.release();
  peer = link = G = V = null; seenPhase = ""; last.clear();
  if (old) old.destroy();
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  $("game").hidden = true; $("home").hidden = false; document.body.dataset.phase = "home";
  $("join").disabled = false; $("join").textContent = "Rejoindre";
  $("fx").className = "";
  homeMsg(why);
}

/* ---------- Affichage ---------- */
const last = new Map();
function put(id, html) { if (last.get(id) !== html) { last.set(id, html); $(id).innerHTML = html; } }
const homeMsg = t => { $("homeMsg").textContent = t; };
let toastTimer, seenPhase = "", endsAt = 0, lastTick = 0;
function toast(t) { $("toast").textContent = t; $("toast").classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3500); }
const pic = (p, mood) => `<div class="pic">${face(p.av, mood)}</div>`;
const ratio = p => p.max ? p.got / p.max : 0;
const fmt = n => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

function receive(s) {
  V = s; endsAt = Date.now() + s.left;
  const key = s.seq + s.phase, fresh = key !== seenPhase;
  seenPhase = key;
  $("home").hidden = true; $("game").hidden = false;
  document.body.dataset.phase = s.phase;
  render();
  if (fresh) onPhase();
}
function onPhase() {
  const mine = V.phase === "pick" || V.phase === "attack" ? V.me === V.atk : V.phase === "reply" ? V.me === V.def : V.phase === "vote" && V.me !== V.def;
  $("dCards").close();
  if (V.phase !== "lobby") $("dPerso").close();
  if (V.phase !== "lobby") scrollTo({ top: 0, behavior: "smooth" });
  if (V.phase === "deal") [0, .08, .16].forEach(t => tone(420, t, .06, "triangle", .1, 260));
  else if (mine) { sfx.turn(); navigator.vibrate?.(80); } else sfx.pop();
  keepAwake();
  if (V.phase === "reply") speak(V.l1);
  if (V.phase === "vote") speak(V.l2);
  $("fx").className = "";
  if (V.phase === "result") {
    if (V.sup) { $("fx").innerHTML = "<p>Super<br>Taggle</p>"; void $("fx").offsetWidth; $("fx").className = "go"; sfx.super(); }
    else V.players.filter(p => p.vote).forEach((_, i) => sfx.stamp(.3 + i * .16));
  }
}

function cards(hand, type, playable, from = 0) {
  if (!hand) return "";
  return hand[type].map((c, ci) => `<article class="card ${type}" style="--n:${from + ci}"><h3>${type === "a" ? "Réflexion" : "Réplique"}</h3>${c.map((l, i) => playable
    ? `<button class="line ${l.u ? "used" : ""}" data-do="say" data-c="${ci}" data-i="${i}" ${l.u ? "disabled" : ""}>${esc(l.t)}</button>`
    : `<p class="line ${l.u ? "used" : ""}">${esc(l.t)}</p>`).join("")}</article>`).join("");
}
function duel(a, d) {
  const ph = V.phase, done = ph === "result";
  const yes = done ? V.players.filter(p => p.vote) : [];
  const stamps = yes.map((p, i) => `<span class="stamp" style="--x:${(i * 37 + 4) % 72}%;--y:${(i * 29) % 62}%;--r:${(i % 2 ? 1 : -1) * (6 + i * 3 % 11)}deg;--d:${.3 + i * .16}s">Taggle</span>`).join("");
  return `<div class="duel">
    <div class="side ${ph !== "reply" ? "still" : ""}">
      ${V.l1 ? `<p class="bubble">${esc(V.l1)}</p>` : `<p class="bubble wait"><span class="dots">Cherche ses mots</span></p>`}
      ${pic(a, ph === "attack" ? "talk" : done && yes.length ? "shut" : "")}<p class="tag">${esc(a.name)}</p>
    </div>
    <div class="side ${done ? "still" : ""}">
      ${V.l2 ? `<p class="bubble">${esc(V.l2)}</p>` : `<p class="bubble wait">${ph === "reply" ? '<span class="dots">Prépare sa réplique</span>' : "Attend l'attaque"}</p>`}
      ${stamps ? `<div class="stamps">${stamps}</div>` : ""}
      ${pic(d, ph === "reply" ? "talk" : "")}<p class="tag">${esc(d.name)}</p>
    </div></div>`;
}

function render() {
  const s = V, me = s.players.find(p => p.id === s.me), a = s.players.find(p => p.id === s.atk), d = s.players.find(p => p.id === s.def);
  const playing = !["lobby", "end"].includes(s.phase);
  $("info").textContent = playing ? `Tour ${s.round} sur ${s.rounds}, duel ${s.duel + 1} sur ${s.players.length}` : s.phase === "end" ? "Partie terminée" : "";
  $("bCards").hidden = !playing; $("bEnd").hidden = !(playing && s.host); $("time").hidden = !playing;
  $("rail").hidden = !playing;
  put("allCards", playing ? cards(s.hand, "a", false) + cards(s.hand, "b", false) : "");
  put("rail", playing ? s.players.map(p => {
    const on = p.id === s.atk && ["pick", "attack"].includes(s.phase) || p.id === s.def && s.phase === "reply";
    const note = s.phase === "vote" && p.id !== s.def ? (p.voted ? "A voté" : "Réfléchit") : !p.on ? "Déconnecté" : `${p.got} Taggle${p.got > 1 ? "s" : ""}`;
    return `<li class="${on ? "on" : ""} ${p.on ? "" : "off"}">${pic(p)}<span>${esc(p.name)}</span><small>${note}</small></li>`;
  }).join("") : "");

  let stage = "", hand = "";
  if (s.phase === "lobby") {
    const miss = MIN - s.players.length;
    stage = `<div class="lobby"><p><b>${s.online ? "Code du salon" : "Ouverture du salon en ligne…"}</b></p><div class="bigcode">${s.code}</div>
      <div class="row"><button class="btn alt" data-do="copy">${location.protocol === "file:" ? "Copier le code" : "Copier l'invitation"}</button><button class="btn" data-do="look">Mon perso</button>
      ${s.host ? `<button class="btn" data-do="bot" ${s.players.length >= MAX ? "disabled" : ""}>Ajouter un bot</button><button class="btn" data-do="custom">Vos phrases${s.custom ? ` (${s.custom})` : ""}</button>` : ""}</div>
      <div class="crew">${s.players.map((p, i) => `<div class="p">${pic(p)}${esc(p.name)}${s.host && i ? `<br><button class="chip" data-do="kick" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">Retirer</button>` : ""}</div>`).join("")}</div>
      ${s.host ? `<div class="step">${s.pub ? "Salon public, visible par tous" : "Salon privé, sur invitation"}<button class="chip" data-do="pub">${s.pub ? "Rendre privé" : "Rendre public"}</button></div>` : ""}
      ${s.host ? `<div class="step"><button class="arrow" data-do="less" aria-label="Moins de tours">−</button>${s.rounds} tour${s.rounds > 1 ? "s" : ""}<button class="arrow" data-do="more" aria-label="Plus de tours">+</button></div>
      <button class="btn big" data-do="start" ${miss > 0 ? "disabled" : ""}>${miss > 0 ? `Encore ${miss} joueur${miss > 1 ? "s" : ""}` : "Lancer la partie"}</button>` : `<p>${s.rounds} tour${s.rounds > 1 ? "s" : ""} au programme. L'hôte va lancer la partie.</p>`}</div>`;
  } else if (s.phase === "deal") {
    stage = `<h2>Voici tes armes</h2><p>Lis bien tes cartes. ${s.duel === 0 && s.round === 1 ? `<b>${esc(a.name)}</b> a été tiré au sort pour ouvrir le bal.` : `<b>${esc(a.name)}</b> ouvre ce tour.`}</p>
      <button class="btn big" data-do="ready" ${s.ready ? "disabled" : ""}>${s.ready ? "On attend les autres" : "Je suis prêt"}</button>`;
    hand = cards(s.hand, "a", false) + cards(s.hand, "b", false, s.hand.a.length);
  } else if (s.phase === "pick") {
    stage = s.me === s.atk
      ? `<h2>Qui va prendre ?</h2><div class="targets">${s.players.filter(p => p.id !== s.me).map(p => `<button class="target" data-do="pick" data-id="${p.id}">${pic(p)}${esc(p.name)}</button>`).join("")}</div>`
      : `<div style="width:clamp(130px,22vw,230px)">${face(a.av, "talk")}</div><h2>${esc(a.name)} cherche sa cible</h2>`;
  } else if (s.phase === "end") {
    const r = [...s.players].sort((x, y) => ratio(y) - ratio(x) || y.sup - x.sup || y.got - x.got);
    const slots = [[r[1], 120], [r[0], 190], [r[2], 80]].filter(x => x[0]);
    stage = `<h2>${esc(r[0].name)} a le dernier mot</h2>
      <div class="podium">${slots.map(([p, h]) => `<div class="${p === r[0] ? "first" : ""}">${pic(p, p === r[0] ? "talk" : "")}${esc(p.name)}<div class="block" style="--h:${h}px">${fmt(ratio(p))}</div></div>`).join("")}</div>
      <table class="scores"><thead><tr><th>Joueur</th><th>Taggles</th><th>Super</th><th>Ratio</th></tr></thead><tbody>${r.map((p, i) => `<tr><td>${i + 1}. ${esc(p.name)}</td><td>${p.got} / ${p.max}</td><td>${p.sup}</td><td><b>${fmt(ratio(p))}</b></td></tr>`).join("")}</tbody></table>
      ${s.best ? `<div><p><b>La réplique de la partie, par ${esc(s.best.by)}</b></p><p>« ${esc(s.best.l1)} »</p><p class="display" style="font-size:1.5rem;margin-top:.5rem;max-width:26ch">« ${esc(s.best.l2)} »</p></div>` : ""}
      ${s.host ? `<button class="btn big" data-do="again">Rejouer</button>` : `<p>L'hôte peut relancer une partie.</p>`}`;
  } else {
    const n = s.players.filter(p => p.vote).length;
    stage = duel(a, d);
    if (s.phase === "attack" && s.me === s.atk) { stage = `<h2>Détruis ${esc(d.name)}</h2><p>Choisis ta phrase, puis dis-la à voix haute, les yeux dans les yeux.</p>`; hand = cards(s.hand, "a", true); }
    if (s.phase === "reply" && s.me === s.def) { stage = `<p class="bubble" style="font-size:clamp(1.3rem,3vw,2.1rem);line-height:1.2">${esc(s.l1)}</p><div style="width:110px">${face(a.av)}</div><h2>Réponds à ${esc(a.name)}</h2>`; hand = cards(s.hand, "b", true); }
    if (s.phase === "reply" && s.me === s.atk) stage = `<p class="aloud">Dis-la à voix haute !</p>` + stage;
    if (s.phase === "result") stage += `<h2>${n ? `${n} Taggle${n > 1 ? "s" : ""} pour ${esc(d.name)}` : "Silence dans la salle"}</h2>`;
  }
  // Pendant le vote, la zone du bas change seule pour ne pas rejouer l'animation du duel.
  if (s.phase === "vote") hand = s.me === s.def ? `<p class="aloud">Dis-la à voix haute, la salle te juge !</p>` : `<div class="votes">
    <button class="btn yes" data-do="yes" ${s.myVote !== undefined ? `aria-pressed="${s.myVote}"` : ""}>Taggle !</button>
    <button class="btn big" data-do="no" ${s.myVote !== undefined ? `aria-pressed="${!s.myVote}"` : ""}>Pas convaincu</button></div>`;
  put("stage", stage); put("hand", hand);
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
$("avRandom").onclick = () => setLook(randomAv());
drawAvatar();
$("heroA").innerHTML = face({ s: 4, c: "#ffd84a", p: 0, c2: "#ffffff", e: 4, m: 0, h: 5, g: 0, x: 4 }, "talk");
$("heroB").innerHTML = face({ s: 6, c: "#ff9fcb", p: 0, c2: "#ffffff", e: 1, m: 2, h: 3, g: 5, x: 2 });
$("name").value = localStorage.taggleName || "";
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
    default: send({ t: x.do, id: x.id });
  }
});
$("saveCustom").onclick = () => {
  const read = id => [...new Set($(id).value.split("\n").map(l => l.trim().slice(0, 140)).filter(Boolean))].slice(0, 200);
  if (G) { G.custom = { a: read("cA"), b: read("cB") }; push(); }
  $("dCustom").close();
};
$("bRules").onclick = () => $("dRules").showModal();
$("bCards").onclick = () => $("dCards").showModal();
$("bEnd").onclick = () => { if (confirm("Terminer la partie et afficher le classement ?")) send({ t: "end" }); };
$("bQuit").onclick = () => { if (confirm(G ? "Quitter ferme le salon pour tout le monde. Continuer ?" : "Quitter le salon ?")) leave(); };
const toggles = () => { $("bSound").setAttribute("aria-pressed", soundOn); $("bVoice").setAttribute("aria-pressed", voiceOn); };
$("bSound").onclick = () => { soundOn = !soundOn; localStorage.taggleSound = soundOn ? "1" : "0"; toggles(); sfx.pop(); };
$("bVoice").onclick = () => { voiceOn = !voiceOn; localStorage.taggleVoice = voiceOn ? "1" : "0"; if (!voiceOn) window.speechSynthesis?.cancel(); toggles(); };
toggles();
/* ---------- NSFW+ : réglage personnel, il ne change que ce que CE joueur voit ---------- */
const showNsfw = () => document.querySelectorAll("[data-nsfw]").forEach(b => b.setAttribute("aria-pressed", nsfwOn));
function toggleNsfw() {
  if (!nsfwOn && !confirm("NSFW+ affiche des cosmétiques osés sur tous les persos. Confirmes-tu avoir 18 ans ou plus ?")) return;
  nsfwOn = !nsfwOn;
  localStorage.taggleNsfw = nsfwOn ? "1" : "0";
  if (!nsfwOn) setLook(tame(av)); else sfx.pop();
  drawAvatar(); showNsfw();
  if (V) render();
  if ($("dPerso").open) { editor.av = { ...av }; editor.draw(); }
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
