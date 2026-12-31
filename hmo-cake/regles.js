"use strict";
/* Règles du jeu. Seul l'hôte les exécute ; les autres reçoivent l'état. Sans DOM, donc testable avec Node. */
const MAX_JOUEURS = 48;
const VOTES = { pic: 150, like: 50, bof: 10, nul: 5 };
const THEMES = ["Un méchant", "Un animal", "Un objet", "Un perso de dessin animé", "Un perso de jeu vidéo", "Une mascotte", "Un second rôle oublié", "Une créature bizarre", "Un perso de ton enfance", "Un robot ou une machine"];
const nouveauTour = (S, pid) => ({ pid, photo: null, procureur: null, theme: S.gateau.theme ? (S.graine + S.turnNo) % THEMES.length : null });

/* Sons acceptés : intégrés, fichiers de MyInstants, ou petit fichier importé. */
const sonValide = u => typeof u === "string" && u.length < 420000 && (/^synth:(violon|bravo|roulement|marteau)$/.test(u)
  || /^https:\/\/www\.myinstants\.com\/media\/sounds\/[^\s"'<>\/?#]+\.mp3$/i.test(u) || /^data:audio\/[\w.+-]+;base64,[A-Za-z0-9+\/=]+$/.test(u));

function nouvelEtat(code) {
  return { code, phase: "lobby", boss: null, tv: false, gateau: { gout: 0, deco: 0, etages: 1, fond: 0, theme: 0, tribunal: 1, sons: 0 }, graine: 0,
    players: [], photos: [], turn: null, turnNo: 0, last: null, jumped: null, queue: null, ask: null, stop: null };
}
const joueur = (S, id) => S.players.find(p => p.id === id);
const enLigne = S => S.players.filter(p => p.on);
/* 30 % des joueurs connectés, arrondi au-dessus. */
const seuil = S => Math.max(1, Math.ceil(enLigne(S).length * 3 / 10));
/* Un PicBuddy se recharge tous les (joueurs / 4, arrondi au-dessus) tours. */
const recharge = S => Math.max(1, Math.ceil(enLigne(S).length / 4));
const picRestant = (S, p) => p.picAt === null ? 0 : Math.max(0, p.picAt + recharge(S) - S.turnNo);

function suivant(S) {
  S.ask = null;
  if (S.queue && joueur(S, S.queue)?.on) {
    S.turn = nouveauTour(S, S.queue);
    S.jumped = S.queue; S.queue = null;
    return;
  }
  S.queue = null;
  const n = S.players.length, from = S.players.findIndex(p => p.id === S.last);
  for (let i = 1; i <= n * 2; i++) {
    const p = S.players[(from + i) % n];
    if (!p?.on) continue;
    // Celui qui a grillé la file ne rejoue pas juste après.
    if (p.id === S.jumped) { S.jumped = null; S.last = p.id; if (enLigne(S).length > 1) continue; }
    S.last = p.id; S.turn = nouveauTour(S, p.id);
    return;
  }
  S.turn = null;
}

function compte(photo) {
  const c = { pic: 0, like: 0, bof: 0, nul: 0 };
  for (const v of Object.values(photo.votes)) c[v]++;
  return c;
}

function finTour(S, events) {
  const photo = S.photos.find(x => x.id === S.turn?.photo);
  if (photo) {
    const c = compte(photo), pour = c.pic + c.like;
    photo.verdict = pour > c.nul ? "valide" : c.nul > pour ? "bucher" : "partage";
    events.push({ e: "verdict", id: photo.id, v: photo.verdict });
  }
  S.turnNo++;
  suivant(S);
  if (S.turn) events.push({ e: "tour", pid: S.turn.pid });
}

/* Le tour passe quand tous les autres joueurs connectés ont noté la photo : 4 s de délai, 12 s s'il y a un procureur. */
const votants = (S, photo) => enLigne(S).filter(p => p.id !== photo.pid);
function finAuto(S, now, events) {
  const photo = S.photos.find(x => x.id === S.turn?.photo);
  if (!photo || S.ask) return;
  if (!votants(S, photo).every(p => photo.votes[p.id])) S.turn.fin = null;
  else if (!S.turn.fin) S.turn.fin = now + (S.turn.procureur ? 12000 : 4000);
  else if (now >= S.turn.fin) finTour(S, events);
}

/* Clôt un vote dès que son issue est connue ou que le temps est écoulé. */
function depouille(S, now, events) {
  const n = enLigne(S);
  for (const key of ["ask", "stop"]) {
    const v = S[key];
    if (!v) continue;
    const oui = n.filter(p => v.votes[p.id] === true).length;
    const reste = n.filter(p => v.votes[p.id] === undefined && p.id !== v.pid).length;
    if (oui >= seuil(S)) {
      S[key] = null;
      if (key === "stop") { S.phase = "end"; S.turn = S.ask = S.queue = null; events.push({ e: "fin" }); return; }
      S.queue = v.pid; joueur(S, v.pid).bonus++; events.push({ e: "accepte", pid: v.pid });
    } else if (oui + reste < seuil(S) || now >= v.until) {
      S[key] = null; events.push({ e: "refuse", quoi: key });
    }
  }
}

/* Applique l'action d'un joueur et renvoie les évènements (effets et sons). */
function applique(S, pid, a, now = Date.now()) {
  const events = [], p = joueur(S, pid), boss = pid === S.boss;
  if (a.t === "start" && boss && S.phase === "lobby" && enLigne(S).length) {
    Object.assign(S, { phase: "play", turnNo: 0, last: null, queue: null, jumped: null, graine: now % THEMES.length });
    suivant(S); events.push({ e: "debut" }, { e: "tour", pid: S.turn.pid });
  } else if (a.t === "gateau" && boss) {
    for (const k in S.gateau) if (Number.isInteger(a[k]) && a[k] >= 0 && a[k] < 12) S.gateau[k] = a[k];
  } else if (a.t === "replay" && boss && S.phase === "end") {
    Object.assign(S, { phase: "lobby", photos: [], turn: null });
    for (const q of S.players) Object.assign(q, { picAt: null, bonus: 0 });
  } else if (a.t === "pose" && S.phase === "play" && S.turn?.pid === pid && !S.turn.photo) {
    const borne = (v, min, max, d) => Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d;
    const photo = { id: a.id, pid, forme: borne(a.forme | 0, 0, 4, 0), r: borne(a.r, .4, 2.5, 1), ri: borne(a.ri, .05, 20, 1), z: borne(a.z, 1, 4, 1), x: borne(a.x, -40, 40, 0), y: borne(a.y, -40, 40, 0), nom: String(a.nom || "").slice(0, 30), tige: p.tige, anim: p.anim, votes: {}, reac: 0, verdict: null };
    S.photos.push(photo); S.turn.photo = photo.id;
    events.push({ e: "pose", id: photo.id });
  } else if (a.t === "fini" && S.phase === "play" && S.turn && (boss || (S.turn.pid === pid && !S.turn.photo))) {
    finTour(S, events);
  } else if (a.t === "vote" && p && S.phase !== "lobby") {
    const photo = S.photos.find(x => x.id === a.id);
    if (!photo || photo.pid === pid || !(a.v in VOTES)) return events;
    const avant = photo.votes[pid];
    if (avant === a.v) return events;
    if (a.v === "pic") {
      if (S.phase !== "play" || picRestant(S, p)) return events;
      p.picAt = S.turnNo; events.push({ e: "pic", pid });
    } else if (avant === "pic") {
      if (S.phase !== "play") return events;
      p.picAt = null;
    }
    photo.votes[pid] = a.v;
    // L'avis s'affiche comme une réaction (sans permettre d'en faire pleuvoir en changeant sans arrêt).
    if (S.phase === "play" && now - (p.avisAt || 0) > 1500) { p.avisAt = now; events.push({ e: "avis", pid, v: a.v }); }
    // Tribunal : un jury divisé désigne un procureur parmi ceux qui ont voté « Nul ».
    if (S.gateau.tribunal && S.turn?.photo === photo.id && !S.turn.procureur) {
      const c = compte(photo), pour = c.pic + c.like;
      const contre = enLigne(S).filter(q => photo.votes[q.id] === "nul");
      if (pour && contre.length && Math.abs(pour - c.nul) <= 1) {
 const q = contre[now % contre.length];
        S.turn.procureur = q.id; q.bonus++; events.push({ e: "procureur", pid: q.id });
      }
    }
  } else if (a.t === "bruit" && p && S.phase === "play" && (S.gateau.sons || S.turn?.pid === pid) && sonValide(a.u)) {
    // Anti-spam : un seul son à la fois dans la partie, et 6 secondes d'attente par joueur.
    if (now < (S.bruitFin || 0) || now - (p.bruitAt || 0) < 6000) { events.push({ e: "occupe", pid }); return events; }
    const entre = (x, min, max, defaut) => Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : defaut;
    const v = entre(a.v, 0, 1, .3), d = entre(a.d, .3, 5, 5);
    S.bruitFin = now + d * 1000 + 300;
    p.bruitAt = now; events.push({ e: "bruit", pid, u: a.u, v, d });
  } else if (a.t === "ask" && p && S.phase === "play" && S.turn && S.turn.pid !== pid && !S.ask && !S.queue) {
    S.ask = { pid, votes: {}, until: now + 20000 }; events.push({ e: "ask", pid });
  } else if (a.t === "stopStart" && boss && S.phase === "play" && !S.stop) {
    S.stop = { votes: p ? { [pid]: true } : {}, until: now + 30000 }; events.push({ e: "stop" });
  } else if ((a.t === "askVote" || a.t === "stopVote") && p) {
    const v = a.t === "askVote" ? S.ask : S.stop;
    if (v && v.pid !== pid && v.votes[pid] === undefined) v.votes[pid] = !!a.ok;
  } else if (a.t === "react" && p && Number.isInteger(a.r) && a.r >= 0 && a.r < 8) {
    if (now - (p.reacAt || 0) < 600) return events;
    p.reacAt = now;
    const photo = S.photos.find(x => x.id === S.turn?.photo);
    if (photo && photo.pid !== pid) photo.reac++;
    events.push({ e: "react", pid, r: a.r });
  }
  if (S.phase === "play") {
    depouille(S, now, events);
    if (S.phase === "play") finAuto(S, now, events);
    if (S.phase === "play" && !S.turn) { suivant(S); if (S.turn) events.push({ e: "tour", pid: S.turn.pid }); }
  }
  return events;
}

/* Points : recalculés depuis les photos, donc les j'aime donnés après la partie comptent aussi. */
function classement(S) {
  return S.players.map(p => {
    let points = p.bonus * 25, pics = 0;
    for (const x of S.photos) {
      if (x.votes[p.id]) points += 10;
      if (x.pid !== p.id) continue;
      const c = compte(x);
      pics += c.pic;
      points += 100 + Math.min(x.reac, 30) + (x.verdict === "valide" ? 75 : x.verdict === "bucher" ? 40 : 0);
      for (const k in VOTES) points += c[k] * VOTES[k];
    }
    return { id: p.id, points, pics };
  }).sort((a, b) => b.points - a.points);
}

/* Titres de fin : un gagnant par titre, seulement s'il a au moins un point dans la catégorie. */
function titres(S) {
  const miennes = (p, v) => S.photos.filter(x => x.pid === p.id && x.verdict === v).length;
  return [
    ["😈", "L'avocat du diable", "choix au bûcher", p => miennes(p, "bucher")],
    ["👌", "Le goût sûr", "choix validés", p => miennes(p, "valide")],
    ["🧑‍⚖️", "Le juge impitoyable", "« Nul » distribués", p => S.photos.filter(x => x.votes[p.id] === "nul").length]
  ].flatMap(([emoji, titre, unite, score]) => {
    const [best] = S.players.map(p => ({ id: p.id, n: score(p) })).sort((a, b) => b.n - a.n);
    return best?.n ? [{ emoji, titre, unite, ...best }] : [];
  });
}

if (typeof module !== "undefined") module.exports = { titres, nouvelEtat, applique, classement, seuil, recharge, picRestant, compte, MAX_JOUEURS };
