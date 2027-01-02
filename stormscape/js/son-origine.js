// Ambiance « synthèse » : la première version du son, entièrement calculée.
// Se greffe sur la classe Son et n'est fabriquée que si on la choisit.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp, smooth, lerp } = O.util;
  const R = Math.random;
  const DUREE = 9;
  const VUES = {
    survol: { coupe: 15000, ext: 0.9, sol: 0.35, flaque: 0.05, tole: 0, toile: 0, vitre: 0, feuille: 0.5, vent: 1.15 },
    rue: { coupe: 19000, ext: 0.85, sol: 1, flaque: 0.55, tole: 0.05, toile: 0, vitre: 0, feuille: 0.6, vent: 0.9 },
    voiture: { coupe: 850, ext: 0.55, sol: 0.3, flaque: 0, tole: 1, toile: 0, vitre: 0.5, feuille: 0.1, vent: 0.75 },
    tente: { coupe: 6500, ext: 0.6, sol: 0.35, flaque: 0.1, tole: 0, toile: 1.05, vitre: 0, feuille: 0.7, vent: 0.85 },
    fenetre: { coupe: 1100, ext: 0.5, sol: 0.45, flaque: 0.1, tole: 0, toile: 0, vitre: 0.85, feuille: 0.2, vent: 0.65 }
  };

  Object.assign(O.Son.prototype, {
    creerOrigine() {
      if (this.o) return;
      const c = this.ctx, ext = this.dehors, int = this.maitre, rose = this.bruit(1), brun = this.bruit(2);
      this.echo = c.createConvolver();
      const n = Math.floor(4.5 * this.sr), b = c.createBuffer(2, n, this.sr);
      for (let k = 0; k < 2; k++) {
        const d = b.getChannelData(k);
        let x = 0;
 for (let i = 0; i < n; i++) {
   const t = i / this.sr;
          x += (R() * 2 - 1 - x) * (0.06 + 0.3 * Math.exp(-t * 2));
          d[i] = x * Math.exp(-t * 1.25) * (0.6 + 0.4 * Math.sin(t * 5.1 + Math.sin(t * 13)));
 }
      }
      this.echo.buffer = b;
      const gE = c.createGain();
      gE.gain.value = 0.5;
      this.echo.connect(gE).connect(ext);
      const g = (type, nb, sortie, rate) => this.source(this.gouttesCalculees(type, nb), [], sortie, rate);
      this.o = {
        souffle: this.source(rose, [['highpass', 1800, 0.4], ['peaking', 5200, 0.7, 5]], ext),
 nappe: this.source(rose, [['bandpass', 900, 0.45]], ext, 0.91),
        grave: this.source(brun, [['lowpass', 260, 0.5]], ext),
        solR: g('sol', 110, ext), solD: g('sol', 1500, ext, 0.97),
        flaque: g('flaque', 60, ext), feuille: g('feuille', 260, ext),
        toleR: g('tole', 45, int), toleD: g('tole', 620, int, 0.95),
        toileR: g('toile', 60, int), toileD: g('toile', 900, int, 1.03),
        vitre: g('vitre', 240, int),
        vent1: this.source(brun, [['bandpass', 240, 0.6]], ext, 1.1),
        vent2: this.source(rose, [['bandpass', 620, 1.3]], ext, 0.83),
 siffle: this.source(rose, [['bandpass', 900, 22]], ext),
        feuillage: this.source(rose, [['highpass', 1500, 0.4], ['lowpass', 7500, 0.4]], ext, 1.07),
 mer: this.source(rose, [['lowpass', 1100, 0.4]], ext, 0.6)
      };
    },

    gouttesCalculees(type, parSeconde) {
      const sr = this.sr, n = Math.floor(DUREE * sr), G = new Float32Array(n), D = new Float32Array(n);
      for (let k = 0; k < parSeconde * DUREE; k++) {
        const t0 = Math.floor(R() * n), pan = R(), f = Math.pow(R(), 2.6) * 0.9 + 0.1, gl = Math.cos(pan * 1.57) * f, gd = Math.sin(pan * 1.57) * f;
        let d, son, l = 0;
        if (type === 'flaque') {
          const fr = 900 + R() * 2300, ret = 0.003;
   d = 0.035;
          son = (t) => (t < ret ? (R() - 0.5) * 0.5 * (1 - t / ret) : Math.sin(6.283 * fr * (t - ret) * (1 + 9 * (t - ret))) * Math.exp(-(t - ret) * 130));
        } else if (type === 'tole') {
          const a = 170 + R() * 160, b = 520 + R() * 700, c = 1700 + R() * 1900;
   d = 0.07;
   son = (t) => Math.sin(6.283 * a * t) * Math.exp(-t * 60) * 0.9 + Math.sin(6.283 * b * t) * Math.exp(-t * 95) * 0.45 + Math.sin(6.283 * c * t) * Math.exp(-t * 210) * 0.16 + (R() - 0.5) * Math.exp(-t * 900) * 0.6;
        } else if (type === 'toile') {
          const a = 260 + R() * 330;
   d = 0.035;
   son = (t) => { l += (R() * 2 - 1 - l) * 0.33; return Math.sin(6.283 * a * t * (1 - t * 4)) * Math.exp(-t * 130) * 0.7 + l * Math.exp(-t * 260) * 1.1; };
        } else if (type === 'vitre') {
          const a = 1300 + R() * 1500;
   d = 0.025;
   son = (t) => Math.sin(6.283 * a * t) * Math.exp(-t * 300) * 0.5 + (R() - 0.5) * Math.exp(-t * 700) * 0.8;
        } else if (type === 'feuille') {
   d = 0.02;
   son = (t) => { l += (R() * 2 - 1 - l) * 0.5; return l * Math.exp(-t * 330); };
        } else {
          const q = 0.35 + R() * 0.6;
   d = 0.012;
   son = (t) => { l += (R() * 2 - 1 - l) * q; return l * Math.exp(-t * 520); };
        }
 const m = Math.floor(d * sr), att = sr * 0.0004;
        for (let i = 0; i < m; i++) { const v = son(i / sr) * Math.min(1, i / att), q = (t0 + i) % n; G[q] += v * gl; D[q] += v * gd; }
      }
      let s = 0;
      for (let i = 0; i < n; i++) s += G[i] * G[i] + D[i] * D[i];
      const g = Math.min(0.14, 0.045 + parSeconde / 9000) / Math.sqrt(s / (2 * n));
      const b = this.ctx.createBuffer(2, n, sr), x = b.getChannelData(0), y = b.getChannelData(1);
      for (let i = 0; i < n; i++) { x[i] = Math.tanh(G[i] * g); y[i] = Math.tanh(D[i] * g); }
      return b;
    },

    muetOrigine() {
      if (this.o) for (const x of Object.values(this.o)) x.g.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    },

    majOrigine(e, rafale, ctxt, met) {
      const v = VUES[this.vue], s = this.o, t = this.ctx.currentTime;
      met(this.dehors.frequency, Math.min(v.coupe, this.sr * 0.45), 0.25);
      met(this.gDehors.gain, v.ext, 0.25);
      const p = e.pluie < 0.03 ? 0 : clamp(Math.pow(e.pluie / 45, 0.48), 0.05, 1.2);
      const vague = p * (0.85 + 0.3 * smooth(e.vent, Math.max(e.rafales, e.vent + 1), rafale)), dense = smooth(0.25, 0.75, p), rare = p * (1 - 0.6 * dense);
      met(s.souffle.g, vague * vague * 0.75);
      met(s.nappe.g, vague * vague * 0.6);
      met(s.grave.g, p * p * 0.3);
      met(s.solR.g, rare * v.sol * 1.1); met(s.solD.g, dense * p * v.sol * 0.65);
      met(s.flaque.g, Math.min(p, 0.6) * v.flaque * 0.75);
      met(s.feuille.g, p * v.feuille * ctxt.arbres * 0.8);
      met(s.toleR.g, rare * v.tole * 1.9); met(s.toleD.g, dense * vague * v.tole * 1.35);
      met(s.toileR.g, rare * v.toile * 1.9); met(s.toileD.g, dense * vague * v.toile * 1.35);
      met(s.vitre.g, vague * v.vitre * 0.6);
      const w = clamp(rafale / 90, 0, 1.3);
      met(s.vent1.g, Math.pow(w, 1.35) * 2.1 * v.vent, 0.3); met(s.vent1.f[0].frequency, 150 + 330 * w, 0.3);
      met(s.vent2.g, Math.pow(w, 1.8) * 1.1 * v.vent, 0.25); met(s.vent2.f[0].frequency, 380 + 650 * w, 0.25);
      const bati = this.vue === 'survol' ? 0.3 : 0.5 + 0.5 * ctxt.urbain;
      met(s.siffle.g, Math.pow(smooth(0.38, 1, w), 1.5) * 0.9 * bati * v.vent, 0.35); met(s.siffle.f[0].frequency, 480 + 720 * w, 0.4);
      met(s.feuillage.g, Math.pow(w, 1.2) * ctxt.arbres * v.feuille * 1.5, 0.2);
      met(s.mer.g, ctxt.mer * (0.14 + w * 0.5) * (0.6 + 0.4 * Math.sin(t * 0.75)), 0.5);
    },

    // Chaque segment du canal émet une onde qui arrive à son heure : proche = claquement, loin = roulement
    tonnerreOrigine(ec, cam) {
      const depart = this.ctx.currentTime + ec.coups[0].t, sr = this.sr;
      setTimeout(() => {
        const k = ec.k, vit = 343, pas = Math.max(1, Math.floor(ec.segs.length / 700)), arr = [];
        let min = 1e9, max = 0;
        for (let i = 0; i < ec.segs.length; i += pas) {
          const g = ec.segs[i], d = Math.hypot((g.a.x - cam.x) / k, (g.a.y - cam.y) / k, (g.a.z - cam.z) / k);
          arr.push({ d, f: g.f, l: g.a.distanceTo(g.b) / k });
          min = Math.min(min, d); max = Math.max(max, d);
 }
        const etal = clamp((max - min) / vit, 0.4, 11), n = Math.floor((etal + 3.5) * sr), x = new Float32Array(n), pasE = Math.floor(sr / 100), env = new Float32Array(Math.ceil(n / pasE) + 2);
        for (const c of ec.coups) for (const a of arr) {
   const t = (a.d - min) / vit + (c.t - ec.coups[0].t), i0 = Math.floor(t * sr), am = c.f * a.f * Math.sqrt(a.l) * Math.min(1, 250 / a.d + (min / a.d) * 0.8) * (0.4 + R());
          const m = Math.floor(sr * (0.0025 + 0.009 * R() + Math.min(a.d / 900000, 0.014))), sg = R() < 0.8 ? 1 : -1;
          for (let i = 0; i < m && i0 + i < n; i++) x[i0 + i] += sg * am * (1 - (2 * i) / m) * Math.min(1, i / (m * 0.06));
          const q = Math.floor(i0 / pasE);
   if (q < env.length) env[q] += am;
 }
        let r = 0, b1 = 0, b2 = 0, cr = 1e-6, me = 1e-6, cx = 1e-6;
        for (let i = 0; i < env.length; i++) { r = Math.max(r * 0.988, r * 0.9 + env[i] * 0.3); env[i] = r; me = Math.max(me, r); }
        for (let i = 0; i < n; i++) cx = Math.max(cx, Math.abs(x[i]));
        const pres = smooth(4500, 250, min);
        for (let i = 0; i < n; i++) {
   const w = R() * 2 - 1;
   b1 += (w - b1) * 0.03; b2 += (b1 - b2) * 0.05;
   const q = i / pasE, j = Math.floor(q), en = lerp(env[j], env[j + 1], q - j) / me;
          x[i] = (x[i] / cx) * lerp(0.35, 1, pres) + (b2 * 9 + b1 * 1.6 * pres) * en;
   cr = Math.max(cr, Math.abs(x[i]));
        }
 const fin = Math.floor(sr * 1.2);
 for (let i = 0; i < n; i++) x[i] = Math.tanh((x[i] / cr) * 1.7) * Math.min(1, (n - i) / fin);
        const c = this.ctx, b = c.createBuffer(1, n, sr), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
 b.copyToChannel(x, 0);
        s.buffer = b;
 f.type = 'lowpass'; f.Q.value = 0.2; f.frequency.value = clamp(15000 * Math.exp(-min / 1100), 130, 16000);
        g.gain.value = ec.force * clamp(1.9 / (1 + Math.pow(min / 2300, 1.25)), 0.03, 1.9);
        s.connect(f).connect(g);
        g.connect(this.placer(ec.centre.x - cam.x, ec.centre.y - cam.y, ec.centre.z - cam.z)).connect(this.dehors);
        g.connect(this.echo);
        const gr = c.createBiquadFilter(), gg = c.createGain();
 gr.type = 'lowpass'; gr.frequency.value = 110; gg.gain.value = 0.5;
 g.connect(gr).connect(gg).connect(this.maitre);
        s.start(Math.max(c.currentTime, depart + min / vit));
      }, 40);
    }
  });
})();
