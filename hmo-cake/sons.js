"use strict";
/* Sons fabriqués par le navigateur. Pour les remplacer : poser un MP3 libre de droits dans sons/
   et l'ajouter ici, par exemple { pose: "sons/plop.mp3" }. */
const FICHIERS = {};
const Son = (() => {
  let ctx, muet = localStorage.hmoMuet === "1";
  const audio = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; };
  // Un seul lecteur pour les fichiers, débloqué au premier appui (les téléphones l'exigent).
  const lecteur = new Audio();
  let coupure;
  addEventListener("pointerdown", () => { audio(); lecteur.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="; lecteur.play().catch(() => {}); }, { once: true, capture: true });
  // Avec une TV, elle seule fait du bruit : les téléphones restent muets.
  const silencieux = () => muet || !!(S?.tv && !Reseau.ecran);
  function note(f, t, d, type = "triangle", vol = .2, fin = f) {
    const c = audio(), o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(fin, s + d);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(.001, s + d);
    o.connect(g).connect(c.destination); o.start(s); o.stop(s + d);
  }
  function bruit(t, d, freq, vol = .3) {
    const c = audio(), buf = c.createBuffer(1, c.sampleRate * d, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination); src.start(c.currentTime + t);
  }
  const SONS = {
    violon: () => [440, 415, 392, 330].forEach((f, i) => note(f, i * .45, .5, "sawtooth", .08, f * .98)),
    bravo: () => { for (let i = 0; i < 40; i++) bruit(Math.random() * 1.4, .05, 1200 + Math.random() * 1500, .5); },
    roulement: () => { for (let i = 0; i < 28; i++) bruit(i * .045, .06, 300, .15 + i * .015); note(120, 1.3, .4, "sine", .4, 50); },
    marteau: () => [0, .28].forEach(t => { bruit(t, .08, 700, .9); note(190, t, .15, "square", .2, 80); }),
    clic: () => note(500, 0, .08, "square", .08, 800),
    arrive: () => { note(520, 0, .1); note(780, .09, .15); },
    tour: () => { note(660, 0, .15, "sine"); note(990, .15, .35, "sine"); },
    swipe: () => bruit(0, .35, 1800, .5),
    pose: () => { note(300, 0, .2, "sine", .4, 70); bruit(.02, .15, 500); },
    valide: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .3)),
    bucher: () => [311, 294, 277, 233].forEach((f, i) => note(f, i * .3, i === 3 ? .8 : .28, "sawtooth", .15, i === 3 ? 200 : f)),
    partage: () => { note(400, 0, .2); note(400, .25, .2); },
    pic: () => [880, 1175, 1568, 2093].forEach((f, i) => note(f, i * .07, .25, "sine", .15)),
    ask: () => { note(700, 0, .1, "square", .1); note(1050, .12, .2, "square", .1); },
    stop: () => { for (let i = 0; i < 3; i++) note(440, i * .25, .18, "square", .12); },
    fin: () => { for (let i = 0; i < 24; i++) bruit(i * .05, .08, 300, .15 + i * .015); [523, 659, 784, 1047].forEach(f => note(f, 1.25, 1, "sawtooth", .08)); },
    r0: () => [500, 650, 500, 650].forEach((f, i) => note(f, i * .09, .09)),
    r1: () => note(400, 0, .4, "sawtooth", .12, 1400),
    r2: () => note(220, 0, .4, "triangle", .2, 180),
    r3: () => { note(700, 0, .15, "sine"); note(1050, .12, .3, "sine"); },
    r4: () => { bruit(0, .25, 350, .8); note(160, 0, .2, "sine", .3, 50); },
    r5: () => note(180, 0, .5, "sawtooth", .15, 45),
    r6: () => bruit(0, .6, 900, .4),
    r7: () => [700, 900, 1100].forEach((f, i) => note(f, i * .08, .2, "square", .07))
  };
  return {
    get muet() { return muet; },
    bascule() { muet = !muet; localStorage.hmoMuet = muet ? "1" : "0"; },
    lecteur,
    /* Son du soundboard ; « essai » sert à l'écouter en le choisissant, même avec une TV. */
    externe(u, essai = false, volume = .3) {
      if (!sonValide(u) || (essai ? muet : silencieux())) return;
      clearTimeout(coupure); lecteur.pause();
      if (u.startsWith("synth:")) { try { SONS[u.slice(6)](); } catch {} return; }
      // 5 secondes au plus, dont un court fondu, comptées à partir du vrai début du son.
      const baisse = reste => { lecteur.volume = volume * reste / 6; if (reste) coupure = setTimeout(baisse, 50, reste - 1); else lecteur.pause(); };
      lecteur.onplaying = () => { lecteur.onplaying = null; clearTimeout(coupure); coupure = setTimeout(baisse, 4650, 6); };
      lecteur.volume = volume; lecteur.src = u; lecteur.play().catch(() => {});
    },
    joue(nom) {
      if (silencieux()) return;
      try { if (FICHIERS[nom]) new Audio(FICHIERS[nom]).play().catch(() => {}); else SONS[nom]?.(); } catch {}
    }
  };
})();
