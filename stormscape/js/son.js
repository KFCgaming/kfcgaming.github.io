// Son : vrais enregistrements (pluie, vitre, grêle, vent, tonnerre), jamais joués en boucle fixe.
// Chaque nappe enchaîne des extraits pris au hasard, fondus entre eux, différents à gauche et à droite.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp, smooth, lerp } = O.util;
  const R = Math.random;

  // nappe : prise de son faite dans cette situation précise
  const VUES = {
    survol: { coupe: 15000, ext: 0.9, feuille: 0.3, vent: 1.1, hurle: 0.2 },
    rue: { coupe: 19000, ext: 1, feuille: 0.45, vent: 0.9, hurle: 0.2 },
    voiture: { coupe: 600, ext: 0.45, feuille: 0, vent: 0.7, hurle: 0.5, mat: 'tole', nappe: 'mVoiture' },
    tente: { coupe: 6000, ext: 0.45, feuille: 0.3, vent: 0.85, hurle: 0.1, mat: 'toile', nappe: 'mTente' },
    fenetre: { coupe: 900, ext: 0.4, feuille: 0, vent: 0.6, hurle: 0.8, mat: 'vitre', nappe: 'mVitre' }
  };
  const MATIERES = ['', 'tole', 'bitume', 'herbe'];
  const NIVEAU = 0.1; // niveau moyen auquel chaque extrait est ramené
  const COURBES = [Math.sin, Math.cos].map((f) => Float32Array.from({ length: 65 }, (_, i) => f((i / 64) * Math.PI / 2)));

  // Enchaîne des extraits d'un même enregistrement, en stéréo d'origine, sans jamais refaire la même boucle
  class Nappe {
    constructor(son, buf, sortie, o) {
      this.ctx = son.ctx;
      this.buf = buf;
      this.o = Object.assign({ debut: 0.1, fin: buf.duration - 0.2, duree: 20, fondu: 4 }, o);
      const tri = son.niveaux(buf).sort((a, b) => a - b), g = this.ctx.createGain();
      // gain unique pour tout le fichier : les variations naturelles sont conservées
      this.k = clamp(NIVEAU / Math.max(tri[tri.length >> 1], 1e-5), 0.1, 14);
      g.gain.value = 0;
      g.connect(sortie);
      this.sortie = g;
      this.g = g.gain;
      this.prochain = 0;
      this.dernier = -99;
      this.prevoir();
    }

    prevoir() {
      const t = this.ctx.currentTime, o = this.o, place = o.fin - o.debut;
      if (this.prochain < t) this.prochain = t + 0.02;
      while (this.prochain < t + 5) {
        const rate = 0.97 + 0.06 * R(), lu = Math.min(o.duree * (0.75 + 0.5 * R()), place * 0.8), d = lu / rate, f = Math.min(o.fondu, d / 2.2);
        let off = o.debut, loin = -1;
 for (let i = 0; i < 4; i++) {
   const x = o.debut + R() * (place - lu), e = Math.abs(x - this.dernier);
          if (e > loin) { loin = e; off = x; }
        }
 this.dernier = off;
 const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
 s.buffer = this.buf;
        s.playbackRate.value = rate;
        g.gain.value = 0;
        g.gain.setValueCurveAtTime(COURBES[0].map((x) => x * this.k), this.prochain, f);
        g.gain.setValueCurveAtTime(COURBES[1].map((x) => x * this.k), this.prochain + d - f - 0.01, f);
        s.connect(g).connect(this.sortie);
        s.start(this.prochain, off, lu);
        this.prochain += d - f - 0.01;
      }
    }
  }

  class Son {
    constructor() {
      this.ctx = null; this.volume = 0.8; this.vue = 'survol'; this.reste = 0;
      this.n = {}; this.tonnerres = []; this.jetons = 0; this.erreurs = []; this.style = 'enregistre'; this.sirenes = []; this.mix = { pluie: 1, vent: 1, tonnerre: 1 };
    }

    async demarrer() {
      if (this.ctx) { await this.ctx.resume(); return; }
      const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
      this.sr = c.sampleRate;
      this.maitre = c.createGain();
      this.maitre.gain.value = 0;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.35;
      const doux = c.createWaveShaper(), courbe = new Float32Array(2049), avant = c.createGain();
      for (let i = 0; i < courbe.length; i++) courbe[i] = 0.95 * Math.tanh(((i / 1024) - 1) * 1.6);
      doux.curve = courbe;
      avant.gain.value = 0.6;
      this.sortie = doux;
      this.maitre.connect(comp).connect(avant).connect(doux).connect(c.destination);
      this.dehors = c.createBiquadFilter();
      this.dehors.type = 'lowpass'; this.dehors.Q.value = 0.3;
      this.gDehors = c.createGain();
      this.dehors.connect(this.gDehors).connect(this.maitre);

      const rose = this.bruit(1), brun = this.bruit(2), ext = this.dehors;
      this.s = {
        vent: this.source(brun, [['bandpass', 240, 0.6]], ext, 1.1),
        souffle: this.source(rose, [['bandpass', 620, 0.9]], ext, 0.83),
        claque: this.source(brun, [['bandpass', 150, 0.7], ['peaking', 900, 0.8, 8]], this.maitre, 1.3),
        mer: this.source(rose, [['lowpass', 1100, 0.4]], ext, 0.6),
        ville: this.source(brun, [['bandpass', 130, 0.5]], ext, 0.8),
        grillons: this.source(this.grillons(), [], ext),
        // tornade : grondement de train de marchandises
 train: this.source(brun, [['lowpass', 170, 0.8]], this.maitre, 0.7),
 rugit: this.source(rose, [['bandpass', 330, 0.5]], ext, 0.55)
      };
      this.impacts = this.fabriquerImpacts();
      // horloge séparée de l'image : le son continue onglet masqué
      setInterval(() => { if (c.state === 'running') Object.values(this.n).forEach((n) => n.prevoir()); }, 1000);
      this.pret = this.charger();
      this.pret.then(() => this.chargerTonnerres());
      await c.resume();
    }

    async charger() {
      const C = { mVoiture: { duree: 7, fondu: 2.2 }, mForte: { duree: 13, fondu: 4 }, mParapluie: { duree: 12, fondu: 3 }, mVitre: { duree: 15, fondu: 4 }, mVagues: { duree: 30, fondu: 6 } };
      const dedans = ['mVoiture', 'mTente', 'mVitre'];
      await Promise.all((O.listeSons || []).map(async (nom) => {
        try {
          await new Promise((ok, ko) => {
     const s = document.createElement('script');
     s.src = `sons/${nom}.js`; s.onload = ok; s.onerror = () => ko(new Error('fichier absent'));
     document.head.append(s);
   });
          const t = atob(O.sons[nom]), o = new Uint8Array(t.length);
          O.sons[nom] = null;
   for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i);
   const b = await this.ctx.decodeAudioData(o.buffer);
   if (/^ton|^mTonnerre/.test(nom)) this.decouperTonnerres(b, nom);
          else this.n[nom] = new Nappe(this, b, dedans.includes(nom) ? this.maitre : this.dehors, C[nom]);
 } catch (e) { this.erreurs.push(nom + ' : ' + e.message); console.error('Son', nom, e.message); }
      }));
      this.tonnerres.sort((a, b) => b.vif - a.vif);
    }

    // Pluie personnelle : le fichier reste sur l'ordinateur, il n'est envoyé nulle part
    async chargerPerso(fichier) {
      await this.demarrer();
      const b = await this.ctx.decodeAudioData(await fichier.arrayBuffer());
      if (b.duration < 8) throw new Error(O.t('il faut au moins 8 secondes'));
      this.retirerPerso();
      this.n.perso = new Nappe(this, b, this.maitre, {});
    }

    retirerPerso() {
      if (!this.n.perso) return;
      this.n.perso.sortie.disconnect();
      delete this.n.perso;
    }

    // 'enregistre' ou 'origine' (première version, calculée)
    choisirStyle(style) {
      this.style = style;
      if (!this.ctx) return;
      if (style === 'origine') this.creerOrigine(); else this.muetOrigine();
    }

    niveaux(b) { // niveau moyen de chaque seconde
      const d = b.getChannelData(0), sr = b.sampleRate, r = [];
      for (let i = 0; i < d.length; i += sr) {
        let s = 0;
        const z = Math.min(d.length, i + sr);
        for (let k = i; k < z; k++) s += d[k] * d[k];
        r.push(Math.sqrt(s / (z - i)));
      }
      return r;
    }

    decouperTonnerres(b, nom) {
      const d = b.getChannelData(0), sr = b.sampleRate, w = Math.floor(sr * 0.1), E = [], debuts = [];
      for (let i = 0; i + w <= d.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += d[k] * d[k]; E.push(Math.sqrt(s / w)); }
      const tri = E.slice().sort((x, y) => x - y), fond = Math.max(tri[Math.floor(tri.length * 0.25)], 0.0015), max = tri[tri.length - 1];
      for (let i = 1; i < E.length; i++) {
        const avant = E.slice(Math.max(0, i - 8), i).reduce((s, x) => s + x, 0) / Math.min(8, i);
 if (E[i] > 3.5 * fond && E[i] > max * 0.12 && E[i] > avant * 2.4 && (!debuts.length || i - debuts[debuts.length - 1] > 70)) debuts.push(i);
      }
      // un enregistrement peut commencer directement par un coup de tonnerre
      if (Math.max(...E.slice(0, 4)) > max * 0.12 && !(debuts[0] < 40)) debuts.unshift(0);
      debuts.forEach((i, q) => {
        let z = i + 20;
 const lim = Math.min(E.length, i + 220, (debuts[q + 1] || 1e9) - 4);
 while (z < lim && E.slice(z, z + 12).some((x) => x > fond * 1.8)) z++;
        const duree = (Math.min(z, lim) - i) / 10 + 0.15;
 if (duree < 3) return;
        const a = i * w, f = Math.min(d.length, a + Math.floor(2.5 * sr));
        let s = 0, h = 0, pic = 0;
        for (let k = a + 1; k < f; k++) { s += d[k] * d[k]; h += (d[k] - d[k - 1]) ** 2; pic = Math.max(pic, Math.abs(d[k])); }
 this.tonnerres.push({ b, nom, t: Math.max(0, i / 10 - 0.15), duree, pic, vif: Math.sqrt(h / s) });
      });
    }

    bruit(type) {
      const n = Math.floor(7 * this.sr), b = this.ctx.createBuffer(2, n, this.sr), m = Math.floor(this.sr * 0.3);
      for (let k = 0; k < 2; k++) {
        const x = new Float32Array(n + m), d = b.getChannelData(k);
        let p = 0, q = 0, r = 0, br = 0, som = 0;
        for (let i = 0; i < x.length; i++) {
          const w = R() * 2 - 1;
          p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; r = 0.57 * r + w * 1.0527; br = (br + 0.02 * w) / 1.02;
   x[i] = type === 1 ? p + q + r + w * 0.1848 : br;
          som += x[i] * x[i];
 }
        const g = 0.2 / Math.sqrt(som / x.length);
 // la fin se fond dans le début : pas de clic au bouclage
        for (let i = 0; i < n; i++) { const t = i / m; d[i] = g * (i < m ? x[i] * Math.sqrt(t) + x[n + i] * Math.sqrt(1 - t) : x[i]); }
      }
      return b;
    }

    grillons() {
      const n = 6 * this.sr, b = this.ctx.createBuffer(2, n, this.sr);
      for (let k = 0; k < 2; k++) for (let j = 0; j < 5; j++) {
        const d = b.getChannelData(k), f = 3900 + j * 230 + k * 60, per = 6 / Math.round(7 + j * 1.7), ph = R() * per, a = 0.05 / (1 + j * 0.4);
 for (let i = 0; i < n; i++) {
   const t = i / this.sr, q = (t + ph) % per;
          if (q < 0.16) d[i] += Math.sin(6.283 * f * t) * Math.pow(Math.max(0, Math.sin(q * 6.283 * 19)), 2) * a * Math.sin((Math.PI * q) / 0.16);
        }
      }
      return b;
    }

    // Chocs de glace : contact très bref, puis la matière touchée résonne et s'éteint vite
    fabriquerImpacts() {
      const M = {
        tole: { d: 0.16, n: 22, f: [150, 4200], am: [38, 130], br: 0.5, eb: 1500, k: 0.7, sourd: [95, 55, 0.7] },
        bitume: { d: 0.05, n: 7, f: [1800, 7800], am: [420, 1100], br: 1, eb: 800, k: 0.75, sourd: [330, 230, 0.35] },
        herbe: { d: 0.06, n: 0, f: [1, 1], am: [0, 0], br: 1, eb: 190, k: 0.13, sourd: [150, 120, 0.5] },
        toile: { d: 0.1, n: 5, f: [170, 900], am: [70, 190], br: 0.9, eb: 330, k: 0.35, sourd: [210, 75, 0.8] },
 vitre: { d: 0.1, n: 14, f: [700, 6200], am: [110, 360], br: 0.45, eb: 1700, k: 0.8, sourd: [240, 110, 0.4] }
      }, r = {};
      for (const [nom, m] of Object.entries(M)) r[nom] = Array.from({ length: 24 }, () => {
        const n = Math.floor(m.d * this.sr), b = this.ctx.createBuffer(1, n, this.sr), x = b.getChannelData(0);
        const modes = Array.from({ length: m.n }, () => {
          const u = R();
   return { w: 6.2832 * m.f[0] * Math.pow(m.f[1] / m.f[0], u), a: (0.3 + R()) / Math.pow(1 + u * 3, 0.9), e: lerp(m.am[0], m.am[1], clamp(u * 0.7 + R() * 0.3, 0, 1)), p: R() * 6.28 };
        });
        const fs = m.sourd[0] * (0.75 + 0.5 * R());
        let l = 0, pic = 1e-6;
        for (let i = 0; i < n; i++) {
   const t = i / this.sr;
   l += (R() * 2 - 1 - l) * m.k;
   let v = l * m.br * 2 * Math.exp(-t * m.eb) + Math.sin(6.2832 * fs * t) * m.sourd[2] * Math.exp(-t * m.sourd[1]);
          for (const o of modes) v += (Math.sin(o.w * t + o.p) * o.a * Math.exp(-t * o.e) * 1.6) / Math.sqrt(m.n);
   x[i] = v * Math.min(1, t / 0.00025) * Math.min(1, (n - i) / (this.sr * 0.01));
   pic = Math.max(pic, Math.abs(x[i]));
        }
        for (let i = 0; i < n; i++) x[i] /= pic;
        return b;
      });
      return r;
    }

    source(buf, filtres, sortie, rate) {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1; g.gain.value = 0;
      let n = s;
      const f = filtres.map(([type, fr, q, gain]) => {
        const b = c.createBiquadFilter();
        b.type = type; b.frequency.value = fr; b.Q.value = q;
        if (gain) b.gain.value = gain;
        n.connect(b); n = b;
        return b;
      });
      n.connect(g).connect(sortie);
      s.start(0, R() * buf.duration);
      return { g: g.gain, f };
    }

    coup(buf, off, duree, gain, rate, pan, sortie) {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + 0.01 + R() * 0.06;
      s.buffer = buf; s.playbackRate.value = rate;
      g.gain.setValueAtTime(gain, t);
      g.gain.setValueAtTime(gain, t + duree * 0.35);
      g.gain.linearRampToValueAtTime(0, t + duree);
      p.pan.value = pan;
      s.connect(g).connect(p).connect(sortie);
      s.start(t, off, duree * rate + 0.02);
    }

    // appelé par chaque grêlon proche qui touche quelque chose
    impact(x, y, z, taille, vitesse, m, camera) {
      if (!this.ctx || this.jetons < 1) return;
      const e = camera.matrixWorld.elements, dx = x - e[12], dy = y - e[13], dz = z - e[14], d = Math.hypot(dx, dy, dz);
      if (d > 16 || R() > 1.6 / (0.6 + d * 0.28)) return;
      this.jetons--;
      const nom = MATIERES[m] || 'bitume', l = this.impacts[nom], pan = clamp((dx * e[0] + dy * e[1] + dz * e[2]) / Math.max(d, 1), -1, 1);
      const gain = (clamp((Math.pow(taille / 0.008, 1.6) * vitesse) / 16, 0.03, 2) * 0.3) / (1 + d * 0.45);
      this.coup(l[Math.floor(R() * l.length)], 0, 0.15, gain * (nom === 'herbe' ? 0.6 : 1), clamp(Math.pow(0.008 / taille, 0.3), 0.7, 1.35) * (0.9 + 0.2 * R()), pan, nom === 'tole' ? this.maitre : this.dehors);
    }

    // contexte : { arbres, urbain, mer, nuit, tornade }, chacun de 0 à 1
    maj(dt, e, rafale, camera, ctxt) {
      if (!this.ctx) return;
      this.reste -= dt;
      if (this.reste > 0) return;
      this.reste = 0.05;
      const abri = ctxt.tunnel || 0;
      const t = this.ctx.currentTime, v = VUES[this.vue], s = this.s, n = this.n, origine = this.style === 'origine';
      if (origine) this.creerOrigine();
      const met = (p, x, tau) => p.setTargetAtTime(x, t, tau || 0.2);
      // un fichier personnel remplace toutes les pluies du simulateur
      const kPluie = n.perso ? 0 : this.mix.pluie, kVent = this.mix.vent;
      const dosage = (nom) => (/^m(Fine|Forte|Feuilles|Voiture|Tente|Vitre)$/.test(nom) ? kPluie : /^m(Arbres|Vent|Hurle)$/.test(nom) ? kVent : 1);
      const nappe = (nom, x, tau) => { if (n[nom]) met(n[nom].g, origine ? 0 : x * dosage(nom), tau || 0.5); };
      const metOrigine = (param, x, tau) => {
        const nom = Object.keys(this.o).find((k) => this.o[k].g === param);
        met(param, x * (!nom || nom === 'mer' ? 1 : /^(vent1|vent2|siffle|feuillage)$/.test(nom) ? kVent : kPluie), tau);
      };
      met(this.maitre.gain, this.volume * this.volume * (origine ? 1.25 : 1.7));
      const p = e.pluie < 0.03 ? 0 : clamp(Math.pow(e.pluie / 45, 0.48), 0.05, 1.3), w = clamp(rafale / 90, 0, 1.8);
      if (origine) this.majOrigine(e, rafale, ctxt, metOrigine);
      else {
 met(this.dehors.frequency, lerp(Math.min(v.coupe, this.sr * 0.45), 420, abri), 0.25);
        met(this.gDehors.gain, v.ext * (1 - 0.6 * abri), 0.25);
      }
      // dehors : pluie fine puis forte, jamais les deux à plein. À l'abri : la prise dédiée domine.
      const vague = 0.9 + 0.2 * smooth(e.vent, Math.max(e.rafales, e.vent + 1), rafale);
      const fort = smooth(0.3, 0.95, p);
      if (n.perso) met(n.perso.g, Math.pow(p, 0.8) * this.mix.pluie, 0.5);
      nappe('mFine', smooth(0, 0.3, p) * Math.cos(fort * Math.PI / 2) * 0.6 * vague);
      nappe('mForte', Math.sin(fort * Math.PI / 2) * (0.55 + 0.6 * p) * vague);
      nappe('mFeuilles', smooth(0, 0.4, p) * (1 - 0.7 * fort) * v.feuille * ctxt.arbres * 0.6);
      for (const nom of ['mVoiture', 'mTente', 'mVitre']) nappe(nom, v.nappe === nom ? Math.pow(p, 0.85) * 1.05 * vague : 0);

      // vent : bosquets, souffle grave, puis hurlement dans les fortes rafales
      nappe('mArbres', Math.pow(w, 1.3) * (0.3 + 0.7 * ctxt.arbres) * v.vent * 1.3, 0.35);
      nappe('mVent', Math.pow(w, 1.3) * v.vent * 1.1, 0.35);
      nappe('mHurle', Math.pow(smooth(0.35, 1.4, w), 1.2) * v.hurle * 1.7, 0.5);
      nappe('mVagues', ctxt.mer * (0.35 + w * 0.8), 0.8);
      // un peu de grave calculé, seulement pour les vents extrêmes
      const ext = smooth(0.9, 1.7, w);
      met(s.vent.g, ext * 0.9 * v.vent * kVent, 0.3); met(s.vent.f[0].frequency, 150 + 250 * w, 0.3);
      met(s.souffle.g, 0);
      met(s.claque.g, this.vue === 'tente' ? smooth(0.25, 1, w) * (0.2 + Math.pow(Math.abs(Math.sin(t * 5.3) * Math.sin(t * 8.9 + 1) * Math.sin(t * 1.27)), 2) * 1.3) : 0, 0.03);
      met(s.mer.g, 0);
      met(s.ville.g, ctxt.urbain * 0.08, 0.5);
      met(s.grillons.g, ctxt.nuit * smooth(14, 21, e.temp) * smooth(0.06, 0, p) * smooth(0.4, 0.12, w) * 0.3 * (1 - 0.6 * ctxt.urbain), 1);
      const to = ctxt.tornade || 0;
      met(s.train.g, to * 2.4 * (0.85 + 0.15 * Math.sin(t * 7.3)), 0.4);
      met(s.rugit.g, to * to * 1.5, 0.4);

      // grêle : fond d'impacts serrés, et chaque grêlon proche a son propre choc
      const g = e.grele < 0.01 ? 0 : clamp(e.grele, 0, 1);
      if (n.mParapluie) met(n.mParapluie.g, Math.pow(g, 0.7) * 0.8, 0.5);
      this.jetons = Math.min(6, this.jetons + 3);
      if (g && v.mat) {
 for (let k = (4 + 34 * g) * (v.mat === 'vitre' ? 0.3 : 1) * 0.05; k > 0; k--) {
   if (R() > k) continue;
          const l = this.impacts[v.mat], gros = Math.pow(R(), 3.5);
          this.coup(l[Math.floor(R() * l.length)], 0, 0.15, (0.03 + 0.34 * gros) * (0.7 + 0.5 * g), 1.25 - 0.5 * gros + 0.15 * R(), (R() - 0.5) * 1.6, this.maitre);
 }
      }

      const L = this.ctx.listener, q = camera.matrixWorld.elements;
      if (L.forwardX) {
        met(L.forwardX, -q[8], 0.05); met(L.forwardY, -q[9], 0.05); met(L.forwardZ, -q[10], 0.05);
 met(L.upX, q[4], 0.05); met(L.upY, q[5], 0.05); met(L.upZ, q[6], 0.05);
      } else L.setOrientation(-q[8], -q[9], -q[10], q[4], q[5], q[6]);
    }

    placer(dx, dy, dz) {
      const p = this.ctx.createPanner(), l = Math.hypot(dx, dy, dz) || 1;
      p.panningModel = 'HRTF'; p.rolloffFactor = 0;
      p.positionX.value = (dx / l) * 3; p.positionY.value = (dy / l) * 3; p.positionZ.value = (dz / l) * 3;
      return p;
    }

    // Un vrai coup de tonnerre, choisi selon la distance : claquant de près, sourd et roulant au loin
    tonnerre(ec, cam) {
      if (!this.mix.tonnerre) return;
      ec = { ...ec, force: ec.force * this.mix.tonnerre };
      if (this.ctx && this.o && this.style === 'origine' && ec.distance <= 26000) { this.tonnerreOrigine(ec, cam); return; }
      const T = this.tonnerres;
      if (!this.ctx || !T.length || ec.distance > 26000) return;
      let min = 1e9;
      for (const g of ec.segs) min = Math.min(min, Math.hypot(g.a.x - cam.x, g.a.y - cam.y, g.a.z - cam.z) / ec.k);
      const c = this.ctx, depart = c.currentTime + ec.coups[0].t + min / 343;
      const choisir = (rang) => {
        const l = T.map((x, i) => ({ x, e: Math.abs(i / Math.max(1, T.length - 1) - rang) + 0.25 * R() + (x === this.dernierT ? 9 : 0) })).sort((a, b) => a.e - b.e);
        return (this.dernierT = l[0].x);
      };
      const jouer = (x, quand, force) => {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), rate = 0.86 + 0.2 * R(), d = x.duree / rate, fin = Math.min(3.5, d * 0.45);
        s.buffer = x.b; s.playbackRate.value = rate;
 f.type = 'lowpass'; f.Q.value = 0.2; f.frequency.value = clamp(17000 * Math.exp(-min / 2600), 260, 17000);
        const a = (force * ec.force * clamp(1.7 / (1 + Math.pow(min / 2300, 1.25)), 0.04, 1.7)) / Math.max(x.pic, 0.05);
 g.gain.setValueAtTime(0, quand); g.gain.linearRampToValueAtTime(a, quand + 0.03);
 g.gain.setValueAtTime(a, quand + d - fin); g.gain.linearRampToValueAtTime(0, quand + d);
 s.connect(f).connect(g);
        g.connect(this.placer(ec.centre.x - cam.x, ec.centre.y - cam.y, ec.centre.z - cam.z)).connect(this.dehors);
        // les graves traversent murs et carrosserie
        const gr = c.createBiquadFilter(), gg = c.createGain();
        gr.type = 'lowpass'; gr.frequency.value = 110; gg.gain.value = 0.55;
        g.connect(gr).connect(gg).connect(this.maitre);
        s.start(quand, x.t, x.duree);
      };
      jouer(choisir(smooth(500, 8000, min)), depart, 1);
      // l'écho d'une autre partie de l'éclair prolonge le roulement
      if (R() < 0.6) jouer(choisir(0.5 + 0.5 * R()), depart + 1.2 + 3 * R(), 0.4);
    }

    // Sirènes à moteur : le rotor prend de la vitesse, donc la note et la force montent ensemble.
    // France : trois cycles modulés de 1 min 41. États-Unis : trois minutes de note tenue, pavillon tournant.
    sirene(sites, cam, americaine) {
      if (!this.ctx || !sites.length || this.sirenes.length) return false;
      const c = this.ctx;
      const onde = c.createPeriodicWave(new Float32Array(12), new Float32Array([0, 1, 0.5, 0.42, 0.2, 0.17, 0.09, 0.08, 0.05, 0.04, 0.03, 0.02]));
      const fin = americaine ? 180 : 313;
      sites.slice(0, 4).forEach((s) => {
 const d = Math.hypot(s.x - cam.x, s.z - cam.z), t0 = c.currentTime + 0.2 + d / 343 + R() * 0.8, haute = (americaine ? 465 : 385) * (0.98 + 0.04 * R());
 const osc = (americaine ? [1, 1.2] : [1]).map((k) => { const o = c.createOscillator(); o.setPeriodicWave(onde); o.frequency.value = 40 * k; return { o, k }; });
        const vol = c.createGain(), f = c.createBiquadFilter(), niv = c.createGain(), echo = c.createDelay(2), ge = c.createGain();
        vol.gain.value = 0;
        f.type = 'lowpass'; f.frequency.value = 500 + 5500 * Math.exp(-d / 1500);
        niv.gain.value = (0.42 / (1 + Math.pow(d / 700, 1.15))) / osc.length;
        echo.delayTime.value = 0.35 + 0.5 * R(); ge.gain.value = 0.36;
 const vers = (t, k, tau) => { osc.forEach((x) => x.o.frequency.setTargetAtTime(Math.max(40, haute * k) * x.k, t, tau)); vol.gain.setTargetAtTime(Math.pow(k, 2.2), t, tau); };
        if (americaine) {
   vers(t0, 1, 2.2);
          const tour = c.createOscillator(), prof = c.createGain();
   tour.frequency.value = 0.125; prof.gain.value = niv.gain.value * 0.55;
   tour.connect(prof).connect(niv.gain); tour.start(); tour.stop(t0 + fin + 20);
        } else {
   for (let cy = 0; cy < 3; cy++) for (let m = 0; m < 5; m++) { const t = t0 + cy * 106 + m * 20.2; vers(t, 1, 2.6); vers(t + 10.5, m === 4 ? 0 : 0.48, 5); }
        }
        vers(t0 + fin, 0, 5);
        osc.forEach((x) => { x.o.connect(vol); x.o.start(t0); x.o.stop(t0 + fin + 30); });
 vol.connect(f).connect(niv);
        const pan = this.placer(s.x - cam.x, 15, s.z - cam.z);
        niv.connect(pan).connect(this.dehors);
        niv.connect(echo).connect(ge).connect(this.dehors);
 ge.connect(echo);
 this.sirenes.push({ vers, osc, niv });
      });
      const lot = this.sirenes;
      this.finSirene = setTimeout(() => { if (this.sirenes === lot) this.sirenes = []; }, (fin + 30) * 1000);
      return true;
    }

    arreterSirene() {
      if (!this.sirenes.length) return;
      const t = this.ctx.currentTime;
      for (const s of this.sirenes) {
        s.niv.gain.cancelScheduledValues(t);
 s.niv.gain.setTargetAtTime(0, t, 0.9);
        s.osc.forEach((x) => { x.o.frequency.cancelScheduledValues(t); x.o.frequency.setTargetAtTime(60, t, 2); x.o.stop(t + 7); });
      }
      clearTimeout(this.finSirene);
      this.sirenes = [];
    }

    essuieGlace(duree, retour) {
      if (!this.ctx || this.vue !== 'voiture') return;
      const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      if (!this.bEssuie) this.bEssuie = this.bruit(1);
      const a = 0.1 * (0.8 + 0.4 * R()), k = 0.92 + 0.16 * R();
      s.buffer = this.bEssuie; f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime((retour ? 420 : 600) * k, t); f.frequency.linearRampToValueAtTime((retour ? 760 : 380) * k, t + duree);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + duree * 0.3); g.gain.linearRampToValueAtTime(0, t + duree);
      s.connect(f).connect(g).connect(this.maitre);
      s.start(t, R() * 4, duree + 0.05);
    }
  }

  O.Son = Son;
})();
