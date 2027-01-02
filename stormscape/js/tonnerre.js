// Tonnerre : chaque coup est composé pour l'éclair qui le produit.
// 1. un vrai enregistrement, tiré d'un sac mélangé (aucune répétition avant d'avoir entendu les autres)
// 2. l'onde calculée d'après la forme de cet éclair : chaque tronçon arrive à son heure
// 3. des fragments graves d'autres prises, posés là où l'éclair renvoie le plus d'énergie
// 4. l'écho du relief
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp, lerp, smooth } = O.util;
  const R = Math.random;
  const VIT = 343;

  Object.assign(O.Son.prototype, {
    async chargerTonnerres() {
      const petit = matchMedia('(pointer: coarse)').matches;
      const noms = (O.listeTonnerres || []).slice().sort(() => R() - 0.5).slice(0, petit ? 12 : 99);
      // l'un après l'autre : le premier éclair n'attend pas la fin du chargement
      for (const nom of noms) {
        try {
   await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = `sons/${nom}.js`; s.onload = ok; s.onerror = () => ko(new Error('fichier absent')); document.head.append(s); });
   const t = atob(O.sons[nom]), o = new Uint8Array(t.length);
   delete O.sons[nom];
   for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i);
   const b = await this.ctx.decodeAudioData(o.buffer), avant = this.tonnerres.length;
   const m = this.ctx.createBuffer(1, b.length, b.sampleRate), x = m.getChannelData(0);
   for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) x[i] += d[i] / b.numberOfChannels; }
          this.decouperTonnerres(m, nom);
          if (this.tonnerres.length === avant) this.priseEntiere(m, nom);
   // les longues prises ne doivent pas écraser les autres : trois coups au plus chacune
   this.tonnerres.splice(avant + 3);
          this.tonnerres.sort((a, c) => c.vif - a.vif);
          this.sac = null;
        } catch (e) { this.erreurs.push(nom + ' : ' + e.message); }
      }
    },

    priseEntiere(b, nom) {
      const d = b.getChannelData(0);
      let pic = 0, ou = 0, s = 1e-9, h = 0;
      for (let i = 1; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pic) { pic = a; ou = i; } s += d[i] * d[i]; h += (d[i] - d[i - 1]) ** 2; }
      const t = Math.max(0, ou / b.sampleRate - 1.2);
      this.tonnerres.push({ b, nom, t, duree: Math.min(20, b.duration - t), pic, vif: Math.sqrt(h / s) });
    },

    // rang 0 = claquant, 1 = sourd. Un même coup ne revient qu'une fois la plupart des autres entendus.
    tirer(rang) {
      const T = this.tonnerres, recents = (this.recents = this.recents || []);
      const l = T.map((x, i) => ({ x, e: Math.abs(i / Math.max(1, T.length - 1) - rang) + 0.5 * R() + (recents.includes(x) ? 3 : 0) + (recents.slice(-4).some((r) => r.nom === x.nom) ? 1 : 0) })).sort((a, b) => a.e - b.e);
      recents.push(l[0].x);
      if (recents.length > T.length * 0.7) recents.shift();
      return l[0].x;
    },

    // Heures d'arrivée du son de chaque tronçon du canal
    arrivees(ec, cam) {
      const k = ec.k, pas = Math.max(1, Math.floor(ec.segs.length / 600)), l = [];
      let min = 1e9, max = 0;
      for (let i = 0; i < ec.segs.length; i += pas) {
        const g = ec.segs[i], dx = (g.a.x - cam.x) / k, dy = (g.a.y - cam.y) / k, dz = (g.a.z - cam.z) / k, d = Math.hypot(dx, dy, dz) || 1;
        const sx = (g.b.x - g.a.x) / k, sy = (g.b.y - g.a.y) / k, sz = (g.b.z - g.a.z) / k, L = Math.hypot(sx, sy, sz) || 1;
        // un tronçon rayonne surtout sur les côtés : vu de bout, il gronde au lieu de claquer
        const bout = Math.abs(dx * sx + dy * sy + dz * sz) / (d * L);
        l.push({ d, a: g.f * Math.sqrt(L) * (1 - 0.8 * bout * bout), bout });
        min = Math.min(min, d); max = Math.max(max, d);
      }
      return { l, min, max };
    },

    // Onde en N de chaque tronçon, allongée par la distance et l'angle
    ondeCalculee(ar, ec) {
      const sr = this.sr, etal = clamp((ar.max - ar.min) / VIT, 0.3, 12), n = Math.floor((etal + 2.5) * sr), x = new Float32Array(n);
      for (const c of ec.coups) for (const s of ar.l) {
 const t = (s.d - ar.min) / VIT + (c.t - ec.coups[0].t) + 0.004 * R(), i0 = Math.floor(t * sr);
        const m = Math.floor(sr * (0.0022 + 0.006 * R() + 0.02 * s.bout * s.bout + Math.min(s.d / 500000, 0.02))), a = c.f * s.a * (ar.min / s.d) * (0.35 + R()) * (R() < 0.85 ? 1 : -1);
        for (let i = 0; i < m && i0 + i < n; i++) { const u = i / m; x[i0 + i] += a * (1 - 2 * u) * Math.min(1, u * 14) * Math.min(1, (1 - u) * 14); }
      }
      // l'air turbulent brouille légèrement l'onde : filtre à coupure variable
      let y = 0, z = 0, pic = 1e-6;
      for (let i = 0; i < n; i++) { const q = 0.5 + 0.35 * Math.sin(i / sr * 7 + 3 * Math.sin(i / sr * 2.3)); y += (x[i] - y) * q; z += (y - z) * 0.0016; x[i] = y - z; pic = Math.max(pic, Math.abs(x[i])); }
      const fin = Math.floor(sr * 0.8);
      for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] / pic * 2.2) * Math.min(1, (n - i) / fin);
      const b = this.ctx.createBuffer(1, n, sr);
      b.copyToChannel(x, 0);
      return b;
    },

    creerVallee() {
      const c = this.ctx, n = Math.floor(6 * this.sr), b = c.createBuffer(2, n, this.sr);
      for (let k = 0; k < 2; k++) {
        const d = b.getChannelData(k);
        // réflexions espacées : façades et versants, de plus en plus sourdes
        for (let e = 0; e < 34; e++) { const t = 0.12 + 5.2 * Math.pow(R(), 1.4), i0 = Math.floor(t * this.sr), m = Math.floor(this.sr * (0.02 + 0.09 * t)), a = Math.exp(-t * 0.75) * (0.3 + R()); let y = 0; for (let i = 0; i < m && i0 + i < n; i++) { y += (R() * 2 - 1 - y) * 0.3 * Math.exp(-t * 0.6); d[i0 + i] += y * a * Math.sin(Math.PI * i / m); } }
      }
      this.vallee = c.createConvolver();
      this.vallee.buffer = b;
      const g = c.createGain();
      g.gain.value = 0.9;
      this.vallee.connect(g).connect(this.dehors);
    },

    tonnerre(ec, cam) {
      if (!this.ctx || !this.mix.tonnerre || ec.distance > 26000) return;
      ec = { ...ec, force: ec.force * this.mix.tonnerre };
      if (this.o && this.style === 'origine') { this.tonnerreOrigine(ec, cam); return; }
      const depart0 = this.ctx.currentTime;
      // hors de l'image en cours : le calcul ne fait pas sauter l'affichage au moment du flash
      setTimeout(() => this.composer(ec, cam, depart0), 60);
    },

    composer(ec, cam, t0) {
      const c = this.ctx, ar = this.arrivees(ec, cam), min = ar.min, depart = Math.max(c.currentTime + 0.01, t0 + ec.coups[0].t + min / VIT);
      if (!this.vallee) this.creerVallee();
      const niveau = ec.force * clamp(1.7 / (1 + Math.pow(min / 2300, 1.25)), 0.04, 1.7), coupe = clamp(17000 * Math.exp(-min / 2600), 240, 17000);
      const sortie = c.createGain(), teinte = c.createBiquadFilter(), graves = c.createBiquadFilter(), gg = c.createGain(), ge = c.createGain();
      // l'air, le vent et le sol ne laissent jamais passer deux fois le même timbre
      teinte.type = 'peaking'; teinte.frequency.value = 90 * Math.pow(18, R()); teinte.Q.value = 0.5; teinte.gain.value = (R() - 0.5) * 9;
      graves.type = 'lowpass'; graves.frequency.value = 110; gg.gain.value = 0.55;
      ge.gain.value = lerp(0.12, 0.5, smooth(300, 6000, min));
      sortie.connect(teinte).connect(this.placer(ec.centre.x - cam.x, ec.centre.y - cam.y, ec.centre.z - cam.z)).connect(this.dehors);
      teinte.connect(ge).connect(this.vallee);
      // murs et carrosserie laissent passer les graves
      teinte.connect(graves).connect(gg).connect(this.maitre);

      const jouer = (b, quand, off, duree, a, rate, fc, montee, baisse) => {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), d = duree / rate;
 s.buffer = b; s.playbackRate.value = rate;
        f.type = 'lowpass'; f.Q.value = 0.2; f.frequency.setValueAtTime(fc, quand); f.frequency.exponentialRampToValueAtTime(Math.max(120, fc * 0.35), quand + d);
 g.gain.setValueAtTime(0, quand); g.gain.linearRampToValueAtTime(a, quand + montee);
        g.gain.setValueAtTime(a, Math.max(quand + montee, quand + d - baisse)); g.gain.linearRampToValueAtTime(0, quand + d);
        s.connect(f).connect(g).connect(sortie);
        s.start(quand, off, duree);
      };
      const T = this.tonnerres, rang = smooth(400, 8000, min), pres = smooth(3500, 200, min);
      if (T.length) {
 const x = this.tirer(rang), a = niveau / Math.max(x.pic, 0.05);
        jouer(x.b, depart, x.t, x.duree, a * 0.95, 0.94 + 0.12 * R(), coupe, 0.02, Math.min(3.5, x.duree * 0.45));
      }
      jouer(this.ondeCalculee(ar, ec), depart, 0, clamp((ar.max - ar.min) / VIT, 0.3, 12) + 2.4, niveau * lerp(0.3, 0.75, pres), 1, coupe, 0.001, 0.8);

      // roulement : là où beaucoup de tronçons arrivent ensemble
      if (T.length > 2) {
 const etal = clamp((ar.max - ar.min) / VIT, 0.8, 12), cases = new Float32Array(24);
        for (const s of ar.l) cases[Math.min(23, Math.floor((s.d - ar.min) / VIT / etal * 24))] += s.a * ar.min / s.d;
        const pics = [...cases].map((v, i) => ({ v: v * (0.5 + R()), t: (i + R()) / 24 * etal })).filter((p) => p.t > 0.5).sort((a, b) => b.v - a.v).slice(0, 2 + Math.floor(R() * 4));
        for (const p of pics) {
          const x = this.tirer(0.35 + 0.65 * R()), L = Math.min(x.duree * 0.75, 2 + 3.5 * R()), off = x.t + 0.5 + R() * Math.max(0, x.duree - L - 0.5);
          jouer(x.b, depart + p.t, off, Math.min(L, x.b.duration - off - 0.02), niveau / Math.max(x.pic, 0.05) * (0.25 + 0.4 * R()), 0.9 + 0.2 * R(), Math.min(coupe, 300 + 1500 * R()), L * 0.3, L * 0.5);
        }
      }
      setTimeout(() => sortie.disconnect(), (depart - c.currentTime + 34) * 1000);
      this.dernierCompose = { min: Math.round(min), prises: T.length };
    }
  });
})();
