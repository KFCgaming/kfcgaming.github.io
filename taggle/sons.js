"use strict";
/* Bruitages enregistrés (dossier sons/). Les petits bips restent dans game.js. */
const SONS = ["cloche", "coup", "gong", "badum", "rires", "clown", "toon", "foule", "huees", "bravo", "clap", "ohhh", "ressort", "glisse", "magie", "disparait", "bisou", "tac", "prout1", "prout2", "prout3",
  "boom", "bruh", "cheh", "violon", "homernul", "rate", "chat", "ohnon", "glas", "alerte"];
/* Une de ces voix à chaque verdict avec au moins un Taggle. Pour en ajouter une : sons/nom.mp3, puis son nom ici et dans sw.js. */
const VOIX = ["tg_simple", "tg_cobra", "tg_homer", "tg_aller", "tg_ouvre", "tg_groland", "tg_fermer", "tg_moche", "tg_flanders", "tg_kassos", "tg_rhobalas", "tg_amixem", "tg_vilebrequin", "tg_vilebrequin2", "tg_faaah", "tg_perceval"];
const buffers = {}, playing = new Set();
let soundsReady = null;

function audioCtx() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume();
  return audio;
}
function loadSounds() {
  return soundsReady ||= Promise.all([...SONS, ...VOIX].map(async n => {
    try {
      const data = await (await fetch(`sons/${n}.mp3`)).arrayBuffer();
      buffers[n] = await new Promise((ok, ko) => audioCtx().decodeAudioData(data, ok, ko));
    } catch { /* un son manquant n'empêche pas de jouer */ }
  }));
}
function play(name, vol = .5, delay = 0, keep = false) {
  if (!soundOn || !buffers[name] || playing.size > 7) return;
  try {
    const c = audioCtx(), s = c.createBufferSource(), g = c.createGain();
    s.buffer = buffers[name];
    if (!keep) s.playbackRate.value = .96 + Math.random() * .08; // jamais tout à fait le même
    g.gain.value = vol;
    s.connect(g).connect(c.destination);
    const me = { s, g, keep };
    playing.add(me);
    s.onended = () => playing.delete(me);
    s.start(c.currentTime + delay);
  } catch { /* le jeu reste jouable sans son */ }
}
/* Coupe en douceur : personne ne doit parler par-dessus des applaudissements. */
function hush() {
  for (const { s, g, keep } of playing) {
    if (keep && V && V.phase !== "lobby") continue; // une voix lancée finit sa phrase
    try { g.gain.setTargetAtTime(0, audio.currentTime, .07); s.stop(audio.currentTime + .35); } catch { /* déjà fini */ }
  }
}

/* Tout le monde entend la même chose : le choix dépend du salon et du numéro du verdict, pas du hasard de chacun.
   Les voix passent toutes avant qu'une revienne. */
function voice(s) {
  const mix = n => [...s.code + n].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return VOIX.slice().sort((a, b) => mix(a) - mix(b))[(s.nv || 0) % VOIX.length];
}
/* Un son par moment du jeu */
function ambiance() {
  hush();
  const s = V, cup = s.mode === "tournoi", one = list => list[(s.nv || 0) % list.length];
  if (s.phase === "deal") [0, .09, .18, .27].forEach(t => play("tac", .35, t));
  else if (s.phase === "versus") play(one(["gong", "glas"]), .5, .1);
  else if (s.phase === "pick") play("glisse", .3);
  else if (s.phase === "attack") play(one(["cloche", "cloche", "alerte"]), .4, .15);
  else if (s.phase === "reply") play(one(["coup", "boom"]), .5, .5);
  else if (s.phase === "vote") play("coup", .5, .5);
  else if (s.phase === "end") { play("gong", .45); play("bravo", .5, .7); }
  else if (s.phase === "result") {
    const n = s.players.filter(p => p.vote).length, max = s.players.filter(p => !p.out).length - (cup ? 2 : 1), tg = n ? voice(s) : "", after = .5 + (buffers[tg]?.duration || .3);
    if (tg) play(tg, .9, .3, true); // les rires attendent la fin de la phrase
    if (s.sup) { play("foule", .5, after); play("bravo", .45, after + .6); }
    else if (!n) { play("disparait", .35, .2); play(one(["huees", "violon", "cheh", "homernul", "prout1", "rate"]), .5, .7); }
    else if (n * 2 >= max) play(one(["rires", "clown", "chat", "toon", "ohnon", "ohhh"]), .45, after);
    else play(one(["badum", "bruh"]), .45, after);
  }
}
/* Quelqu'un entre dans le salon */
let crowd = 0;
function arrivals(s) {
  const n = s.phase === "lobby" ? s.players.length + s.specs.length : 0;
  if (crowd && n > crowd) play("magie", .3);
  crowd = n;
}
const reactSound = i => play([pickOne(["rires", "toon"]), "clap", "coup", pickOne(["prout1", "prout2", "prout3"])][i], .3);

// Les navigateurs n'autorisent le son qu'après un premier geste.
addEventListener("pointerdown", loadSounds, { once: true });
addEventListener("keydown", loadSounds, { once: true });
