"use strict";
/* Bruitages enregistrés (dossier sons/). Les petits bips restent dans game.js. */
const SONS = ["cloche", "coup", "gong", "badum", "rires", "clown", "toon", "foule", "huees", "bravo", "clap", "ohhh", "ressort", "glisse", "magie", "disparait", "bisou", "tac", "prout1", "prout2", "prout3",
  "boom", "bruh", "cheh", "violon", "homernul", "rate", "chat", "ohnon", "glas", "alerte",
  "getout", "tousse", "amongus", "bombo", "uwu", "ayyy", "sensibilite", "okay", "batlec", "ouille", "aaugh", "mario", "glisse_chef", "buzzer", "windows", "fortnite",
  "animewow", "choc", "tir", "peter", "gogole", "dundun", "omg", "cena", "yay", "heehee", "discord", "toctoc", "coucou", "plustard"];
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
    const c = audioCtx();
    if (soundLocked()) return;
    const s = c.createBufferSource(), g = c.createGain();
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

/* Les sons possibles à chaque moment : ajoute ou retire un nom pour changer l'ambiance.
   « reply » et « vote » : sons courts seulement, un joueur est en train de parler. */
const MOMENTS = {
  versus: ["gong", "glas", "dundun"],
  pick: ["glisse", "uwu", "dundun"],
  attack: ["cloche", "alerte", "peter", "gogole"],
  reply: ["coup", "boom", "tir", "choc"],
  vote: ["coup", "boom", "heehee"],
  zero: ["huees", "violon", "cheh", "homernul", "prout1", "rate", "getout", "tousse", "aaugh", "mario", "glisse_chef", "buzzer", "windows", "fortnite"],
  peu: ["badum", "bruh", "sensibilite", "okay", "batlec", "ouille"],
  bien: ["rires", "clown", "chat", "toon", "ohnon", "ohhh", "bombo", "animewow", "ayyy"],
  super: ["bravo", "omg", "ayyy", "yay"],
  fin: ["bravo", "yay"],
  arrivee: ["magie", "toctoc", "coucou", "discord"]
};
/* Tout le monde entend la même chose : l'ordre dépend du salon et n avance à chaque verdict.
   Chaque son d'une liste passe avant qu'un autre revienne. */
function pickSound(list, code, n) {
  const mix = x => [...code + x].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return list.slice().sort((a, b) => mix(a) - mix(b))[n % list.length];
}
const voice = s => pickSound(VOIX, s.code, s.nv || 0);
/* Un son par moment du jeu */
function ambiance() {
  hush();
  const s = V, cup = s.mode === "tournoi", one = k => pickSound(MOMENTS[k], s.code, s.nv || 0);
  if (s.phase === "deal") {
    [0, .09, .18, .27].forEach(t => play("tac", .35, t));
    play(s.round > 1 ? "plustard" : "amongus", .45, .5);
  }
  else if (s.phase === "versus") play(one("versus"), .5, .1);
  else if (s.phase === "pick") play(one("pick"), .35);
  else if (s.phase === "attack") play(one("attack"), .4, .15);
  else if (s.phase === "reply") play(one("reply"), .5, .5);
  else if (s.phase === "vote") play(one("vote"), .5, .5);
  else if (s.phase === "end") {
    if (cup) play("cena", .55, .2);
    else { play("gong", .45); play(one("fin"), .5, .7); }
  }
  else if (s.phase === "result") {
    const n = s.players.filter(p => p.vote).length, max = s.players.filter(p => !p.out).length - (cup ? 2 : 1), tg = n ? voice(s) : "", after = .5 + (buffers[tg]?.duration || .3);
    if (tg) play(tg, .9, .3, true); // les rires attendent la fin de la phrase
    if (s.sup) { play("foule", .45, after); play(one("super"), .5, after + .5); }
    else if (!n) { play("disparait", .35, .2); play(one("zero"), .5, .7); }
    else play(one(n * 2 >= max ? "bien" : "peu"), .45, after);
  }
}
/* Quelqu'un entre dans le salon, ou s'en va */
let crowd = 0;
function arrivals(s) {
  const n = s.phase === "lobby" ? s.players.length + s.specs.length : 0;
  if (crowd && n > crowd) play(s.players.at(-1).bot ? "magie" : pickSound(MOMENTS.arrivee, s.code, n), .35);
  else if (n && n < crowd) play("getout", .45);
  crowd = n;
}
const reactSound = i => play([pickOne(["rires", "toon", "chat"]), pickOne(["clap", "animewow"]), pickOne(["coup", "ouille"]), pickOne(["prout1", "prout2", "prout3", "fortnite"])][i], .3);

// Les navigateurs n'autorisent le son qu'après un premier geste.
addEventListener("pointerdown", loadSounds, { once: true });
addEventListener("keydown", loadSounds, { once: true });
