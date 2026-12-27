"use strict";
/* Bruitages enregistrés (dossier sons/). Les petits bips restent dans game.js. */
const SONS = ["cloche", "coup", "gong", "badum", "rires", "clown", "toon", "foule", "huees", "bravo", "clap", "ohhh", "ressort", "glisse", "magie", "disparait", "bisou", "tac", "prout1", "prout2", "prout3"];
const buffers = {}, playing = new Set();
let soundsReady = null;

function audioCtx() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume();
  return audio;
}
function loadSounds() {
  return soundsReady ||= Promise.all(SONS.map(async n => {
    try {
      const data = await (await fetch(`sons/${n}.mp3`)).arrayBuffer();
      buffers[n] = await new Promise((ok, ko) => audioCtx().decodeAudioData(data, ok, ko));
    } catch { /* un son manquant n'empêche pas de jouer */ }
  }));
}
function play(name, vol = .5, delay = 0) {
  if (!soundOn || !buffers[name] || playing.size > 7) return;
  try {
    const c = audioCtx(), s = c.createBufferSource(), g = c.createGain();
    s.buffer = buffers[name];
    s.playbackRate.value = .96 + Math.random() * .08; // jamais tout à fait le même
    g.gain.value = vol;
    s.connect(g).connect(c.destination);
    const me = { s, g };
    playing.add(me);
    s.onended = () => playing.delete(me);
    s.start(c.currentTime + delay);
  } catch { /* le jeu reste jouable sans son */ }
}
/* Coupe en douceur : personne ne doit parler par-dessus des applaudissements. */
function hush() {
  for (const { s, g } of playing) {
    try { g.gain.setTargetAtTime(0, audio.currentTime, .07); s.stop(audio.currentTime + .35); } catch { /* déjà fini */ }
  }
}

/* Un son par moment du jeu */
function ambiance() {
  hush();
  const s = V, cup = s.mode === "tournoi";
  if (s.phase === "deal") [0, .09, .18, .27].forEach(t => play("tac", .35, t));
  else if (s.phase === "versus") play("gong", .5, .1);
  else if (s.phase === "pick") play("glisse", .3);
  else if (s.phase === "attack") play("cloche", .4, .15);
  else if (s.phase === "reply") play("coup", .5, .5);
  else if (s.phase === "vote") play("coup", .5, .5);
  else if (s.phase === "end") { play("gong", .45); play("bravo", .5, .7); }
  else if (s.phase === "result") {
    const n = s.players.filter(p => p.vote).length, max = s.players.filter(p => !p.out).length - (cup ? 2 : 1), after = .35 + n * .16;
    if (s.sup) { play("foule", .55, .5); play("bravo", .5, 1.4); }
    else if (!n) { play("disparait", .35, .2); play(pickOne(["huees", "huees", "prout1"]), .5, .7); }
    else if (n * 2 >= max) play(pickOne(["rires", "clown", "toon", "ohhh"]), .5, after);
    else play("badum", .5, after);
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
