"use strict";
/* Salons en pair à pair (PeerJS). L'hôte fait autorité ; les photos ne passent sur aucun serveur de stockage. */
const PREFIXE = "hmocake-v1-";
const alea = () => Math.random().toString(36).slice(2, 10);

const Reseau = (() => {
  let peer = null, lien = null, S = null, imgs = {}, clients = new Map(), cles = {}, moi = null, code = null;
  let hote = false, ecran = false, timers = [], essai = 0, vu = 0;
  const cb = {};

  /* Identité d'invité, gardée dans le navigateur pour pouvoir reprendre sa place. */
  const identite = () => {
    let i; try { i = JSON.parse(localStorage.hmoId); } catch {}
    if (!i) localStorage.hmoId = JSON.stringify(i = { id: alea(), cle: alea() + alea() });
    return i;
  };
  const envoie = (c, m) => { try { if (c.open) c.send(m); } catch {} };
  const diffuse = m => clients.forEach(x => envoie(x.conn, m));
  /* Sauvegarde de l'hôte pour survivre à un rechargement ; effacée à la fermeture de l'onglet. */
  const sauve = () => { try { sessionStorage.hmoHote = JSON.stringify({ S, cles, ecran }); } catch {} };
  // Chaque photo est rangée à part : une grosse image ne doit pas empêcher de sauvegarder la partie.
  const range = (id, img) => { try { sessionStorage["hmoImg" + id] = img; } catch {} };
  const jette = () => Object.keys(sessionStorage).filter(k => k.startsWith("hmoImg")).forEach(k => sessionStorage.removeItem(k));

  function publie(events = []) {
    const msg = { t: "etat", S, events, maintenant: Date.now() };
    // Avec une TV, inutile d'envoyer les sons aux téléphones : ils ne les jouent pas.
    const leger = S.tv ? { ...msg, events: events.map(e => e.e === "bruit" ? { e: e.e, pid: e.pid, d: e.d } : e) } : msg;
    clients.forEach(x => envoie(x.conn, x.id === null ? msg : leger)); sauve(); cb.etat(S, events);
  }
  function agit(pid, a) {
    if (a.t === "pose") {
      if (typeof a.img !== "string" || a.img.length > 5700000 || !/^data:image\/(jpeg|png|gif|webp|apng);base64,[A-Za-z0-9+/=]+$/.test(a.img)) return;
      a = { ...a, id: alea() };
      const events = applique(S, pid, a);
      if (!events.length) return;
      imgs[a.id] = a.img; range(a.id, a.img); diffuse({ t: "photo", id: a.id, img: a.img });
      return publie(events);
    }
    const events = applique(S, pid, a);
    if (a.t === "replay" && S.phase === "lobby") { imgs = {}; jette(); }
    publie(events);
  }

  function inscrit(conn, m) {
    const id = String(m.id || "").slice(0, 20), cle = String(m.cle || "").slice(0, 40);
    if (m.ecran) {
      clients.set(conn.peer, { conn, id: null, vu: Date.now() }); S.tv = true;
    } else {
      if (!id || id === "tv" || (cles[id] && cles[id] !== cle)) return envoie(conn, { t: "refus", raison: "Identité refusée." });
      let p = S.players.find(x => x.id === id);
      if (!p) {
        if (S.players.length >= MAX_JOUEURS) return envoie(conn, { t: "refus", raison: "Ce salon est complet." });
        cles[id] = cle; S.players.push(p = { id, picAt: null, bonus: 0 });
      }
      Object.assign(p, profilPropre(m.profil), { on: true });
      clients.forEach((x, k) => { if (x.id === id) { clients.delete(k); x.conn.close(); } });
      clients.set(conn.peer, { conn, id, vu: Date.now() });
      // Le premier arrivé est l'hôte ; il récupère son rôle s'il revient après une coupure.
      S.premier ||= S.boss || id;
      if (id === S.premier || !S.players.find(x => x.id === S.boss)?.on) S.boss = id;
    }
    envoie(conn, { t: "bienvenue" });
    const deja = new Set(Array.isArray(m.deja) ? m.deja : []);
    for (const k in imgs) if (!deja.has(k)) envoie(conn, { t: "photo", id: k, img: imgs[k] });
    publie(m.ecran ? [] : [{ e: "arrive", pid: id }]);
  }

  const profilPropre = p => ({
    name: String(p?.name || "").trim().slice(0, 14) || "Invité",
    av: cleanAv(p?.av),
    tige: p?.tige >= 0 && p.tige < TIGES.length ? p.tige | 0 : 0,
    anim: p?.anim >= 0 && p.anim < ANIMS.length ? p.anim | 0 : 0
  });

  function perdu(peerId) {
    const x = clients.get(peerId);
    if (!x) return;
    clients.delete(peerId); x.conn.close();
    const p = S.players.find(q => q.id === x.id);
    if (!p) { // une TV est partie : les téléphones réaffichent le gâteau s'il n'en reste aucune
      S.tv = ecran || [...clients.values()].some(c => c.id === null);
      return publie();
    }
    p.on = false;
    if (S.boss === p.id) S.boss = S.players.find(q => q.on)?.id || null;
    publie(applique(S, p.id, { t: "rien" }));
  }

  function ouvreHote(tries = 0) {
    peer = new Peer(PREFIXE + code);
    peer.on("open", () => { cb.statut(""); publie(); });
    peer.on("connection", conn => {
      conn.on("data", m => {
        if (!m || typeof m !== "object") return;
 const x = clients.get(conn.peer);
        if (x) x.vu = Date.now();
        if (m.t === "salut") inscrit(conn, m);
        else if (m.t === "ping") envoie(conn, { t: "pong" });
 else if (m.t === "quitte") perdu(conn.peer);
 else if (x?.id && m.t === "profil") { Object.assign(S.players.find(p => p.id === x.id), profilPropre(m.profil)); publie(); }
        else if (x?.id && m.t === "action") agit(x.id, m.a || {});
      });
      conn.on("close", () => perdu(conn.peer));
    });
    peer.on("disconnected", () => { if (!peer.destroyed) peer.reconnect(); });
    peer.on("error", e => {
      if (e.type !== "unavailable-id") return;
      // Après un rechargement, le serveur met quelques secondes à libérer le code.
      if (tries < 8 && (S.players.length > 1 || S.tv)) { peer.destroy(); setTimeout(() => ouvreHote(tries + 1), 2000); }
      else { quitte(); cb.fin("Ce code de salon est déjà pris. Choisis-en un autre."); }
    });
  }

  function lanceHote(profil) {
    hote = true; moi = ecran ? "tv" : identite().id;
    ouvreHote();
    timers.push(setInterval(() => {
      for (const [k, x] of clients) if (Date.now() - x.vu > 60000) perdu(k);
      if (S.ask || S.stop || S.turn?.fin) { const ev = applique(S, moi, { t: "rien" }); if (ev.length) publie(ev); }
    }, 1000));
    cb.etat(S, []);
  }

  function connecte() {
    if (hote || !code) return;
    clearTimeout(essai); lien = null;
    peer?.destroy(); const mine = peer = new Peer();
    const rate = () => {
      if (peer !== mine) return;
      peer = lien = null; mine.destroy();
      cb.statut("Reconnexion au salon…"); essai = setTimeout(connecte, 2500);
    };
    mine.on("open", () => {
      const l = mine.connect(PREFIXE + code, { reliable: true });
      l.on("open", () => { if (peer !== mine) return; lien = l; vu = Date.now(); const i = identite(); envoie(l, { t: "salut", ...i, ecran, profil: cb.profil(), deja: Object.keys(imgs) }); });
      l.on("data", m => {
        if (peer !== mine) return;
        vu = Date.now();
        if (m.t === "photo") imgs[m.id] = m.img;
        else if (m.t === "etat") { S = m.S; const d = Date.now() - m.maintenant; for (const v of [S.ask, S.stop]) if (v) v.until += d; if (S.turn?.fin) S.turn.fin += d; cb.statut(""); cb.etat(S, m.events); }
        else if (m.t === "refus") { quitte(); cb.fin(m.raison); }
      });
      l.on("close", rate);
    });
    mine.on("error", e => { if (e.type === "peer-unavailable") cb.statut("Salon introuvable, nouvel essai…"); rate(); });
    essai = setTimeout(() => { if (peer === mine && !lien) rate(); }, 9000);
  }

  function quitte() {
    if (lien) envoie(lien, { t: "quitte" });
    timers.forEach(clearInterval); timers = []; clearTimeout(essai);
    const p = peer; peer = lien = null; code = null; setTimeout(() => p?.destroy(), 200);
    S = null; imgs = {}; cles = {}; clients = new Map(); hote = false;
    jette(); sessionStorage.removeItem("hmoHote"); sessionStorage.removeItem("hmoSalon");
  }

  addEventListener("visibilitychange", () => {
    if (document.hidden || hote || !code) return;
    if (!lien?.open || Date.now() - vu > 45000) connecte(); else envoie(lien, { t: "ping" });
  });
  setInterval(() => {
    if (hote || !lien) return;
    if (Date.now() - vu > 45000) connecte(); else envoie(lien, { t: "ping" });
  }, 5000);

  return {
    cb,
    get moi() { return moi; }, get imgs() { return imgs; }, get hote() { return hote; }, get ecran() { return ecran; }, get code() { return code; },
    cree(c, enTv) {
      code = c; ecran = enTv; S = nouvelEtat(c); S.tv = enTv; imgs = {}; cles = {};
      if (!enTv) { const i = identite(); cles[i.id] = i.cle; S.players.push({ id: i.id, picAt: null, bonus: 0, on: true, ...profilPropre(cb.profil()) }); S.boss = i.id; }
      sessionStorage.hmoSalon = JSON.stringify({ code, ecran, hote: true });
      lanceHote();
    },
    rejoint(c, enTv) {
      code = c; ecran = enTv; moi = enTv ? "tv" : identite().id; S = null; imgs = {};
      sessionStorage.hmoSalon = JSON.stringify({ code, ecran, hote: false });
      cb.statut("Connexion au salon…"); connecte();
    },
    /* Reprend le salon après un rechargement de page. */
    reprend() {
      let s, h;
      try { s = JSON.parse(sessionStorage.hmoSalon); h = JSON.parse(sessionStorage.hmoHote || "null"); } catch { return false; }
      if (!s.hote) { this.rejoint(s.code, s.ecran); return true; }
      if (!h) return false;
      ({ S, cles, ecran } = h); code = S.code; imgs = {};
      for (const p of S.photos) imgs[p.id] = sessionStorage["hmoImg" + p.id] || "";
      for (const p of S.players) p.on = !ecran && p.id === identite().id;
      lanceHote(); return true;
    },
    action(a) { if (hote) agit(moi, a); else if (lien) envoie(lien, { t: "action", a }); },
    profilChange() {
      if (hote) { const p = S.players.find(x => x.id === moi); if (p) { Object.assign(p, profilPropre(cb.profil())); publie(); } }
      else if (lien) envoie(lien, { t: "profil", profil: cb.profil() });
    },
    quitte
  };
})();
