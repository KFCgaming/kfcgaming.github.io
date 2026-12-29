"use strict";
/* La partie : règles et réseau. L'hôte fait tourner G, chacun affiche sa vue V.
   Une copie de secours part chez un héritier : si l'hôte disparaît, il reprend la partie. */

let G = null, V = null, peer = null, link = null, saved = null, session = 0;
let ident = { name: "", av: null };
const token = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
let myKey = sessionStorage.taggleKey ||= token();      // reprendre sa place après une coupure
const myDevice = localStorage.taggleDevice ||= token(); // reconnaître un joueur exclu

const GAME_MODES = { libre: "Chacun pour soi", equipes: "Équipes", tournoi: "Tournoi" };
const SPEEDS = { rapide: ["Rapide", .6], normal: ["Normal", 1], tranquille: ["Tranquille", 1.6] };
const TEAMS = ["Gueules", "Vipères"];
const REACTS = ["😂", "👏", "🍅", "💀"];
const TONES = ["en chuchotant", "en chantant", "en pleurant", "comme un robot", "avec ta voix la plus sexy", "comme un commentateur de foot", "comme un méchant de film", "comme un prof déçu", "comme un bébé", "en grand bourgeois", "avec l'accent du Sud", "au ralenti", "comme une pub de parfum", "en hurlant tout bas", "comme un GPS", "comme si tu demandais en mariage", "la bouche pleine", "en rappant"];

/* ---------- Joueurs ---------- */
const newCode = () => Array.from({ length: 4 }, () => pickOne([..."ABCDEFGHJKLMNPQRSTUVWXYZ"])).join("");
const byId = id => G.players.find(p => p.id === id);
const anyone = id => byId(id) || G.specs.find(p => p.id === id);
const everyone = () => [...G.players, ...G.specs];
const live = () => G.players.filter(p => !p.out);
const auto = p => p.bot || p.out || (!p.on && Date.now() > G.grace);
const heir = () => G.players.find(p => p.id !== G.boss && p.conn && p.conn.open && !p.out);
const cleanName = n => String(n || "").trim().slice(0, 14) || "Joueur";
const blank = () => ({ got: 0, max: 0, sup: 0, lvl: 0, byes: 0, st: { def: 0, bide: 0, given: 0, yes: 0, kill: 0, mute: 0, acc: 0 } });
const lightTeam = () => G.players.filter(p => p.team === 0).length <= G.players.filter(p => p.team === 1).length ? 0 : 1;

function person(name, av, extra) {
  return { id: "p" + G.next++, name: cleanName(name), av: cleanAv(av), bot: false, on: true, out: false, mic: false, conn: null, key: null, dev: null, hand: null, ...extra };
}
function addPlayer(name, av, extra = {}) {
  const p = { ...person(name, av, extra), ...blank(), team: lightTeam() };
  G.players.push(p);
  return p;
}
function seat(s) { // du public à la table
  G.specs = G.specs.filter(x => x !== s);
  const { spec, late, ...rest } = s;
  G.players.push({ ...rest, ...blank(), team: lightTeam() });
}

function host(name, av) {
  session++;
  ident = { name, av };
  G = {
    code: newCode(), nextCode: newCode(), online: false, pub: false, boss: "p1", mode: "libre", speed: "normal", tones: true,
    phase: "lobby", players: [], specs: [], bans: [], next: 1, rounds: 3, round: 1, duel: 0, seq: 0, votes: {}, ready: {},
    packs: ["classique"], paris: true, bets: {}, custom: { a: [], b: [] }, decks: {}, total: 0, deadline: 0, grace: 0, best: null, tour: null, m: null, titles: {}, champ: null
  };
  addPlayer(name, av, { key: myKey, dev: myDevice, badge: myBadge() });
  openPeer();
  push();
}

/* ---------- Réseau de l'hôte ---------- */
function openPeer(tries = 0) {
  if (!window.Peer) return toast("Connexion en ligne indisponible. Tu peux jouer avec des bots.");
  const g = G, mine = peer = new Peer(PREFIX + g.code), mineNow = () => G === g && peer === mine;
  vocListen(mine);
  mine.on("open", () => { if (mineNow()) { g.online = true; push(); } });
  mine.on("disconnected", () => { if (mineNow() && !mine.destroyed) setTimeout(() => { if (mineNow() && !mine.destroyed) mine.reconnect(); }, 1500); });
  mine.on("error", e => {
    if (!mineNow() || g.online) return;
    if (e.type === "unavailable-id" && tries < 5) {
      mine.destroy();
      if (g.resumed) return setTimeout(() => { if (G === g) openPeer(tries + 1); }, 2000);
      g.code = newCode(); openPeer(tries + 1); push();
    } else toast("Le salon n'a pas pu passer en ligne. Vérifie ta connexion.");
  });
  mine.on("connection", conn => {
    let who = null;
    const p = () => who && anyone(who);
    conn.on("data", m => {
      if (!mineNow() || !m || typeof m !== "object") return;
      if (m.t === "join" && !who) who = welcome(conn, m);
      else if (p() && p().conn === conn) act(p(), m);
    });
    conn.on("close", () => {
      const x = mineNow() && p();
      if (!x || x.conn !== conn) return;
      x.on = false; x.conn = null; x.mic = false;
      if (x.spec) G.specs = G.specs.filter(y => y !== x);
      else if (G.phase === "lobby") G.players = G.players.filter(y => y !== x);
      else { planBots(); checkAll(); }
      push();
    });
  });
}
function welcome(conn, m) {
  const key = String(m.key || "").slice(0, 60), dev = String(m.dev || "").slice(0, 60);
  if (dev && G.bans.includes(dev)) { conn.send({ t: "no", why: "L'hôte t'a exclu de ce salon." }); return null; }
  let p = key && everyone().find(x => x.key === key);
  if (p) Object.assign(p, { conn, on: true, out: false, mic: false });
  else if (!m.watch && G.phase === "lobby" && G.players.length < MAX) p = addPlayer(m.name, m.av, { conn, key, dev, badge: cleanBadge(m.badge) });
  else if (G.specs.length < 20) G.specs.push(p = person(m.name, m.av, { conn, key, dev, badge: cleanBadge(m.badge), tv: !!m.tv, spec: true, late: !m.tv && G.phase !== "lobby" }));
  else { conn.send({ t: "no", why: "Le salon est complet." }); return null; }
  push();
  return p.id;
}
function tell(m) { for (const p of everyone()) if (p.conn && p.conn.open) { try { p.conn.send(m); } catch { /* fermeture gérée ailleurs */ } } }
function bye() { if (G) tell({ t: "bye" }); }
addEventListener("pagehide", bye);

function viewFor(p) {
  const h = heir(), end = G.phase === "end", pid = x => x.conn ? x.conn.peer : PREFIX + G.code;
  return {
    code: G.code, next: G.nextCode, online: G.online, pub: G.pub, mode: G.mode, speed: G.speed, tones: G.tones, phase: G.phase,
    round: G.round, rounds: G.rounds, duel: G.duel, duels: duels(), seq: G.seq, gid: G.gid, nv: G.nv, total: G.total, left: Math.max(0, G.deadline - Date.now()),
    atk: G.atk, def: G.def, l1: G.l1, l2: G.l2, a1: G.a1, a2: G.a2, sup: G.sup, m: G.m, stage: G.tour ? G.tour.name : "",
    best: end ? G.best : null, titles: end ? G.titles : {}, champ: end ? G.champ : null, issue: issue(),
    me: p.id, spec: !!p.spec, host: p.id === G.boss, heir: h ? h.id : null, hand: p.hand, custom: G.custom.a.length + G.custom.b.length,
    packs: G.packs, paris: G.paris, canBet: ["attack", "reply"].includes(G.phase) && bettors().includes(p), myBet: G.bets[p.id] || null,
    bets: G.phase === "result" ? Object.entries(G.bets).map(([id, b]) => ({ id, ...b })) : null,
    canVote: G.phase === "vote" && voters().includes(p), myVote: G.votes[p.id], ready: !!G.ready[p.id], targets: G.phase === "pick" ? targets().map(x => x.id) : [],
    mics: everyone().filter(x => x.mic).map(pid),
    specs: G.specs.map(x => ({ id: x.id, name: x.name })),
    players: G.players.map(x => ({
      id: x.id, name: x.name, av: x.av, badge: x.badge, bot: x.bot, on: x.on, out: x.out, mic: x.mic && pid(x), team: x.team, got: x.got, max: x.max, sup: x.sup, lvl: x.lvl,
      voted: x.id in G.votes, vote: G.phase === "result" ? !!G.votes[x.id] : null
    }))
  };
}
function push() {
  if (!G) return;
  for (const p of everyone()) if (p.conn && p.conn.open) { try { p.conn.send({ t: "state", s: viewFor(p) }); } catch { /* idem */ } }
  const h = heir(), bare = ({ conn, ...p }) => p;
  // La copie contient les mains de tout le monde : elle ne part que chez l'héritier.
  if (h) h.conn.send({ t: "save", s: JSON.stringify({ ...G, decks: {}, players: G.players.map(bare), specs: G.specs.map(bare), left: Math.max(0, G.deadline - Date.now()) }) });
  // Copie : la vue ne doit pas partager d'objets avec l'état de l'hôte.
  receive(JSON.parse(JSON.stringify(viewFor(byId(G.boss)))));
}

/* ---------- Déroulement ---------- */
const targets = () => live().filter(p => p.id !== G.atk && (G.mode !== "equipes" || p.team !== byId(G.atk).team));
const voters = () => live().filter(p => p.id !== G.def && (G.mode !== "tournoi" || p.id !== G.atk));
// L'attaquant ne parie pas, et il faut au moins un autre votant pour que le résultat lui échappe.
const bettors = () => G.paris && voters().length > 1 ? voters().filter(p => p.id !== G.atk) : [];
// En équipes, un nombre pair de duels : chaque camp réplique autant que l'autre.
const duels = () => { const n = live().length; return G.mode === "equipes" ? n + n % 2 : n; };
function issue() {
  const n = G.players.length;
  if (n < MIN) return `Encore ${MIN - n} joueur${MIN - n > 1 ? "s" : ""}`;
  if (G.mode === "equipes" && [0, 1].some(t => G.players.filter(p => p.team === t).length < 2)) return "Il faut 2 joueurs par équipe";
  return "";
}

function phase(name, secs) {
  G.phase = name; G.seq++;
  G.total = secs * 1000; G.deadline = Date.now() + G.total;
  planBots(); push();
}
const timed = name => phase(name, SECS[name] * SPEEDS[G.speed][1]);
function draw(type, hand) {
  for (;;) {
    if (!G.decks[type] || !G.decks[type].length) G.decks[type] = shuffle([...new Set([...G.packs.flatMap(k => PACKS[k][type]), ...G.custom[type]])]);
    const t = G.decks[type].pop();
    if (!hand.has(t)) { hand.add(t); return { t, u: false, ac: G.tones && Math.random() < .22 ? pickOne(TONES) : "" }; }
  }
}
function dealTo(p, type) {
  const n = Math.max(1, Math.round(G.players.length / 3)), seen = new Set();
  p.hand[type] = Array.from({ length: n }, () => Array.from({ length: 4 }, () => draw(type, seen)));
}
function clearDuel() { G.votes = {}; G.bets = {}; G.l1 = G.l2 = null; G.a1 = G.a2 = ""; G.sup = false; }
function startRound() {
  clearDuel();
  G.ready = {}; G.duel = 0; G.def = null;
  for (const p of live()) { p.hand = {}; dealTo(p, "a"); dealTo(p, "b"); }
  timed("deal");
}
function startDuel() {
  if (G.mode === "tournoi") return nextMatch();
  clearDuel(); G.def = null;
  if (byId(G.atk).out && live().length) G.atk = pickOne(live()).id;
  if (live().length < 2 || !targets().length) return finish();
  timed("pick");
}
function choose(id) {
  G.def = id;
  const p = byId(G.atk);
  if (p.hand.a.flat().every(x => x.u)) dealTo(p, "a");
  timed("attack");
}
function say(p, line) {
  line.u = true;
  if (line.ac) p.st.acc++;
  if (G.phase === "attack") {
    G.l1 = line.t; G.a1 = line.ac;
    const d = byId(G.def);
    if (d.hand.b.flat().every(x => x.u)) dealTo(d, "b");
    timed("reply");
  } else { G.l2 = line.t; G.a2 = line.ac; timed("vote"); }
}
function checkAll() {
  if (G.phase === "deal" && live().every(p => auto(p) || G.ready[p.id])) startDuel();
  else if (G.phase === "vote" && voters().every(p => p.id in G.votes)) closeVote();
}
function closeVote() {
  const v = voters(), yes = v.filter(p => G.votes[p.id]), n = yes.length, d = byId(G.def), a = byId(G.atk);
  d.got += n; d.max += v.length; d.st.def++;
  if (!n) d.st.bide++;
  a.st.kill += v.length - n;
  v.forEach(p => { p.st.given++; }); yes.forEach(p => { p.st.yes++; });
  if (G.m) G.m.s[G.def === G.m.a ? 0 : 1] += n;
  G.sup = v.length > 1 && n === v.length;
  if (G.sup) d.sup++;
  if (n && (!G.best || n > G.best.n)) G.best = { n, by: d.name, l1: G.l1, l2: G.l2 };
  G.nv = (G.nv || 0) + 1; // numéro du verdict : choisit la voix, voir sons.js
  phase("result", G.sup ? SECS.super : SECS.result);
}
function nextDuel() {
  if (G.mode === "tournoi") return nextLeg();
  G.atk = G.def; G.duel++;
  if (G.duel < duels()) return startDuel();
  if (G.round >= G.rounds) return finish();
  G.round++; startRound();
}

/* Tournoi : un match, c'est une attaque chacun. Les autres votent, le plus de Taggles passe. */
function startStage(ids) {
  const alive = shuffle(ids.filter(id => !byId(id).out));
  if (alive.length < 2) { G.champ = alive[0] || null; return finish(); }
  const win = [], queue = [];
  if (alive.length % 2) { // un exempté, jamais le même tant que possible
    const least = Math.min(...alive.map(id => byId(id).byes)), i = alive.findIndex(id => byId(id).byes === least), [free] = alive.splice(i, 1);
    byId(free).byes++; byId(free).lvl = G.round; win.push(free);
  }
  while (alive.length) queue.push(alive.splice(0, 2));
  const n = win.length + queue.length * 2;
  G.tour = { queue, win, name: n === 2 ? "Finale" : n <= 4 ? "Demi-finales" : n <= 8 ? "Quarts de finale" : "Premier tour" };
  G.m = null; G.atk = queue[0][0];
  startRound();
}
function nextMatch() {
  const pair = G.tour.queue.shift();
  if (!pair) { G.round++; return startStage(G.tour.win); }
  clearDuel(); G.duel++;
  G.m = { a: pair[0], b: pair[1], s: [0, 0], leg: 0 };
  [G.atk, G.def] = pair;
  if (pair.some(id => byId(id).out)) return closeMatch();
  phase("versus", 5);
}
function startLeg() {
  const { a, b, leg } = G.m;
  clearDuel();
  G.atk = leg % 2 ? b : a;
  choose(leg % 2 ? a : b);
}
function nextLeg() {
  const m = G.m;
  m.leg++;
  if ([m.a, m.b].some(id => byId(id).out)) return closeMatch();
  if (m.leg % 2 || (m.leg === 2 && m.s[0] === m.s[1])) return startLeg(); // égalité : une manche de plus
  closeMatch();
}
function closeMatch() {
  const { a, b, s } = G.m, aOut = byId(a).out, bOut = byId(b).out;
  const first = aOut !== bOut ? bOut : s[0] !== s[1] ? s[0] > s[1] : Math.random() < .5;
  const w = first ? a : b;
  byId(w === a ? b : a).lvl = G.round - .5; byId(w).lvl = G.round;
  G.tour.win.push(w);
  nextMatch();
}

/* Un titre par joueur, du plus drôle au plus consolant. */
function giveTitles() {
  const T = [
    ["Roi du bide", p => p.st.bide], ["Plus grande gueule", p => p.got], ["Victime officielle", p => p.st.def > 1 ? p.st.def : 0],
    ["A perdu sa langue", p => p.st.mute], ["Bourreau en chef", p => p.st.kill], ["Oscar du pire accent", p => p.st.acc],
    ["Juge sans pitié", p => p.st.given > 1 ? 1.01 - p.st.yes / p.st.given : 0], ["Public en or", p => p.st.given ? p.st.yes / p.st.given : 0]
  ];
  G.titles = {};
  for (const [name, score] of T) {
    const p = live().filter(x => !G.titles[x.id]).sort((x, y) => score(y) - score(x))[0];
    if (p && score(p) > 0) G.titles[p.id] = name;
  }
  for (const p of live()) G.titles[p.id] ||= "Était là aussi";
}
function finish() { giveTitles(); G.phase = "end"; G.seq++; G.total = 0; push(); }
const freeLine = (p, type) => pickOne(p.hand[type].flat().filter(x => !x.u));

function timeout() {
  const who = byId(G.phase === "reply" ? G.def : G.atk);
  if (["pick", "attack", "reply"].includes(G.phase) && !auto(who)) who.st.mute++;
  switch (G.phase) {
    case "deal": return startDuel();
    case "versus": return startLeg();
    case "pick": { const t = targets(); return t.length ? choose(pickOne(t).id) : finish(); }
    case "attack": return say(who, freeLine(who, "a"));
    case "reply": return say(who, freeLine(who, "b"));
    case "vote": return closeVote();
    case "result": return nextDuel();
  }
}
function planBots() {
  const g = G, seq = G.seq, later = (ms, fn) => setTimeout(() => { if (G === g && G.seq === seq) fn(); }, ms);
  const a = byId(G.atk), d = byId(G.def);
  if ((G.phase === "pick" || G.phase === "attack") && auto(a) || G.phase === "reply" && auto(d)) later(1800 + rnd(1800), timeout);
  if (G.phase === "result" && Math.random() < .5) {
    const p = pickOne(live().filter(x => x.bot));
    if (p) later(1200, () => emote(p, p.id === G.def ? (Object.values(G.votes).some(Boolean) ? "danse" : "pleure") : pickOne(["rire", "rire", "doigt", "dodo", "bisou"])));
  }
  if (G.phase === "vote") voters().filter(auto).forEach(p => later(1500 + rnd(4000), () => {
    if (p.id in G.votes || !auto(p)) return;
    G.votes[p.id] = Math.random() < .65; push(); checkAll();
  }));
}
setInterval(() => { if (G && G.total && !["lobby", "end"].includes(G.phase) && Date.now() >= G.deadline) timeout(); }, 150);

function emote(p, k) { tell({ t: "emote", id: p.id, k }); showEmote(p.id, k); }
function kick(x) {
  const c = x.conn;
  if (x.dev) G.bans.push(x.dev);
  x.conn = null; x.on = false; x.mic = false;
  if (c) { c.send({ t: "no", why: "L'hôte t'a exclu du salon." }); setTimeout(() => c.close(), 400); }
  if (x.spec) G.specs = G.specs.filter(y => y !== x);
  else if (G.phase === "lobby") G.players = G.players.filter(y => y !== x);
  else { x.out = true; planBots(); checkAll(); }
  push();
}
function act(p, m) {
  const lobby = G.phase === "lobby", x = m.id && anyone(m.id);
  // Tout le monde, public compris
  if (m.t === "mic") { p.mic = !!m.on; return push(); }
  if (m.t === "react" && p.spec && REACTS[m.i] && Date.now() - (p.last || 0) > 250) { p.last = Date.now(); tell({ t: "fx", i: m.i }); return showReact(m.i); }
  if (m.t === "badge" && lobby) { p.badge = cleanBadge(m.b); return push(); }
  if (m.t === "look" && lobby) { p.av = cleanAv(m.av); return push(); }
  if (m.t === "seat" && lobby && !p.tv && p.id !== G.boss) {
    if (!p.spec) { G.players = G.players.filter(y => y !== p); G.specs.push({ ...p, spec: true, late: false }); }
    else if (G.players.length < MAX) seat(p);
    return push();
  }
  if (p.spec) return;
  // Joueurs
  if (m.t === "emote" && Object.hasOwn(EMOTES, m.k) && Date.now() - (p.last || 0) > 700) { p.last = Date.now(); return emote(p, m.k); }
  if (m.t === "bet" && ["attack", "reply"].includes(G.phase) && bettors().includes(p)) {
    if (!m.k) delete G.bets[p.id];
    else if (Object.hasOwn(BETS, m.k) && STAKES.includes(m.n)) G.bets[p.id] = { k: m.k, n: m.n };
    return push();
  }
  if (m.t === "ready" && G.phase === "deal") { G.ready[p.id] = true; push(); return checkAll(); }
  if (m.t === "pick" && G.phase === "pick" && p.id === G.atk && targets().includes(x)) return choose(m.id);
  if (m.t === "say" && (G.phase === "attack" && p.id === G.atk || G.phase === "reply" && p.id === G.def)) {
    const line = p.hand[G.phase === "attack" ? "a" : "b"][m.c]?.[m.i];
    return line && !line.u ? say(p, line) : undefined;
  }
  if (m.t === "vote" && G.phase === "vote" && voters().includes(p)) { G.votes[p.id] = !!m.v; push(); return checkAll(); }
  if (m.t === "team" && lobby && x && !x.spec && (x === p || p.id === G.boss)) { x.team = 1 - x.team; return push(); }
  // Hôte seulement
  if (p.id !== G.boss) return;
  if (m.t === "kick" && x && x !== p && !x.out) return kick(x);
  if (m.t === "end" && !lobby && G.phase !== "end") return finish();
  if (m.t === "again" && G.phase === "end") {
    G.players = G.players.filter(y => y.on && !y.out);
    for (const s of G.specs.filter(y => y.late)) if (G.players.length < MAX) seat(s);
    Object.assign(G, { phase: "lobby", votes: {}, atk: null, def: null, tour: null, m: null, seq: G.seq + 1 });
    return push();
  }
  if (!lobby) return;
  if (m.t === "bot" && G.players.length < MAX) {
    const names = BOTS.filter(n => !G.players.some(y => y.name === n));
    addPlayer(names[0] ? pickOne(names) : "Bot", randomAv(true), { bot: true, badge: { n: 1 + rnd(12), t: pickOne(TITRES) } });
  }
  else if (m.t === "pub") G.pub = !G.pub;
  else if (m.t === "tones") G.tones = !G.tones;
  else if (m.t === "paris") G.paris = !G.paris;
  else if (m.t === "pack" && Object.hasOwn(PACKS, m.v)) { const on = G.packs.includes(m.v) ? G.packs.filter(k => k !== m.v) : [...G.packs, m.v]; if (on.length) G.packs = on; else toast("Garde au moins un pack de phrases."); }
  else if (m.t === "mode" && Object.hasOwn(GAME_MODES, m.v)) G.mode = m.v;
  else if (m.t === "speed" && Object.hasOwn(SPEEDS, m.v)) G.speed = m.v;
  else if (m.t === "rounds") G.rounds = Math.min(10, Math.max(1, G.rounds + (m.d > 0 ? 1 : -1)));
  else if (m.t === "start" && !issue()) {
    Object.assign(G, { gid: Date.now().toString(36) + rnd(1e6).toString(36), round: 1, best: null, decks: {}, tour: null, m: null, champ: null, titles: {} });
    G.players.forEach(y => Object.assign(y, blank()));
    if (G.mode === "tournoi") return startStage(G.players.map(y => y.id));
    G.atk = pickOne(G.players).id;
    return startRound();
  }
  push();
}

/* ---------- Côté invité ---------- */
/* Se connecte à un salon. Rend "" si on est dedans, sinon la raison de l'échec. */
function dial(code, watch) {
  return new Promise(done => {
    const mine = peer = new Peer();
    let inside = false;
    const end = why => { clearTimeout(timer); if (peer === mine) peer = link = null; if (!mine.destroyed) mine.destroy(); done(why); };
    const timer = setTimeout(() => { if (!inside) end("timeout"); }, 12000);
    const drop = left => { if (peer !== mine) return; peer = link = null; vocDrop(); mine.destroy(); recover(left); };
    vocListen(mine);
    mine.on("open", () => {
      if (peer !== mine) return;
      const l = link = mine.connect(PREFIX + code, { reliable: true });
      l.on("open", () => l.send({ t: "join", ...ident, badge: myBadge(), key: myKey, dev: myDevice, watch: watch || tvOn, tv: tvOn }));
      l.on("data", m => {
 if (peer !== mine || !m) return;
 if (m.t === "state") {
   const first = !inside;
   inside = true; clearTimeout(timer);
          receive(m.s);
   if (first) { if (voc.on) send({ t: "mic", on: true }); done(""); }
        } else if (m.t === "save") saved = m.s;
 else if (m.t === "fx") showReact(m.i);
  else if (m.t === "emote") showEmote(m.id, m.k);
        else if (m.t === "bye") drop(true);
 else if (m.t === "no") { if (inside) leave(m.why); else end("no:" + m.why); }
      });
      l.on("close", () => { if (inside) drop(false); else if (peer === mine) end("gone"); });
    });
    mine.on("error", e => { if (!inside && peer === mine) end(e.type === "peer-unavailable" ? "gone" : "error"); });
  });
}
const WHY = { gone: "Aucun salon ouvert avec ce code.", timeout: "Pas de réponse du salon. Votre réseau bloque peut-être la connexion.", error: "Connexion impossible. Réessaie dans un instant." };
async function join(code, name, av, watch = false) {
  if (!window.Peer) return homeMsg("La connexion en ligne n'a pas chargé. Vérifie Internet, puis recharge la page.");
  if (peer || V) leave();
  homeMsg(""); $("join").disabled = true; $("join").textContent = "Connexion…";
  ident = { name, av };
  const s = ++session, why = await dial(code, watch);
  if (s === session && why) leave(why.startsWith("no:") ? why.slice(3) : WHY[why]);
}
/* Connexion perdue : on retente l'hôte, puis on passe chez l'héritier (ou on le devient). */
async function recover(left) {
  const s = session, v = V, pause = ms => new Promise(k => setTimeout(k, ms));
  toast("Connexion perdue, on reprend la partie…");
  if (!left) {
    const why = await dial(v.code);
    if (s !== session || !why) return;
    if (why.startsWith("no:")) return leave(why.slice(3));
  }
  if (v.heir === v.me && saved) return takeover(left);
  for (let i = 0; i < 12 && v.heir; i++) {
    await pause(1500);
    if (s !== session) return;
    const why = await dial(v.next);
    if (s !== session) return;
    if (!why) return toast("C'est reparti ! Nouveau code du salon : " + v.next);
    if (why.startsWith("no:")) return leave(why.slice(3));
  }
  leave("L'hôte est parti et la partie n'a pas pu reprendre.");
}
function takeover(left) {
  const g = G = JSON.parse(saved), old = byId(g.boss), me = V.me;
  saved = null;
  for (const p of G.players) Object.assign(p, { conn: null, mic: false, on: p.bot || p.id === me });
  G.specs = []; // le public se reconnecte tout seul
  if (left && old) old.out = true;
  Object.assign(G, { boss: me, code: G.nextCode, nextCode: newCode(), online: false, resumed: true, seq: G.seq + 1, grace: Date.now() + 20000 });
  if (G.total) { G.total = Math.max(G.total, 20000); G.deadline = Date.now() + Math.max(G.left, 20000); }
  byId(me).mic = voc.on;
  if (G.phase === "lobby") G.players = G.players.filter(p => !p.out);
  setTimeout(() => {
    if (G !== g) return;
    if (G.phase === "lobby") G.players = G.players.filter(p => p.on);
    else { planBots(); checkAll(); }
    push();
  }, 20500);
  openPeer(); planBots(); push();
  toast("L'hôte est parti : c'est toi qui reprends la partie !");
}
/* Un hôte dont le téléphone s'est endormi rejoint la partie reprise sans lui. */
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!G || Date.now() - hiddenAt < 10000) return;
  const g = G;
  setTimeout(() => {
    if (G !== g) return;
    const guests = G.players.filter(p => !p.bot && !p.out && p.id !== G.boss);
    if (guests.length && guests.every(p => !p.on)) join(G.nextCode, ident.name, ident.av);
  }, 5000);
});

function send(m) { if (G) act(byId(G.boss), m); else if (link && link.open) link.send(m); }
function leave(why = "") {
  const old = peer, wasHost = !!G;
  session++;
  bye(); stopDir(); vocStop(); setTv(false); emoting.clear();
  if (wake) wake.release();
  peer = link = G = V = saved = null; seenPhase = ""; last.clear();
  if (old) setTimeout(() => old.destroy(), wasHost ? 500 : 0); // laisse partir le message d'adieu
  document.querySelectorAll("dialog[open]").forEach(d => d.close());
  $("game").hidden = true; $("home").hidden = false; document.body.dataset.phase = "home";
  $("join").disabled = false; $("join").textContent = "Rejoindre";
  $("fx").className = "";
  homeMsg(why);
}
