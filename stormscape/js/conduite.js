// Conduite : adhérence selon la route, transfert de masse, moteur et bruits de roulement.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, smooth } = O.util;
  const G = 9.81, EMPATTEMENT = 2.62, RAPPORTS = [3.6, 2.05, 1.38, 1.03, 0.82, 0.68];

  class Conduite {
    constructor(app) {
      this.app = app;
      this.actif = false;
      this.phares = true;
      this.cmd = { gaz: 0, frein: 0, volant: 0, main: 0 };
      this.raz();
    }

    raz() { Object.assign(this, { v: 0, derive: 0, volant: 0, cap: 0, x: 0, y: 0, z: 0, assiette: 0, devers: 0, tangue: 0, roule: 0, regime: 800, rapport: 1, patine: 0, choc: 0, tremble: 0, distance: 0 }); }

    // place : œil du conducteur, tourné vers (dx, dz)
    partir(place) {
      this.raz();
      this.actif = true;
      this.cap = Math.atan2(-place.dx, -place.dz);
      const c = 0.37, dx = -Math.sin(this.cap), dz = -Math.cos(this.cap);
      // le centre de l'auto est à droite du conducteur et un peu en arrière
      this.x = place.x - dz * c - dx * 0.25; this.z = place.z + dx * c - dz * 0.25;
      this.y = this.sol(this.x, this.z).h;
      this.poser(1);
    }
    arreter() { this.actif = false; this.v = 0; }

    sol(x, z) {
      const q = this.app.quartier, ouvrage = q.ouvrage ? q.ouvrage(x, z, this.y) : null;
      if (ouvrage) return { h: ouvrage.h, route: true, tunnel: ouvrage.tunnel, ouv: ouvrage };
      const r = q.estRoute(x, z);
      return { h: this.app.terrain.hauteur(x, z) + (r ? 0.1 : 0.02), route: r, tunnel: false };
    }

    maj(dt) {
      if (!this.actif) return;
      const a = this.app, e = a.meteo.etat, c = this.cmd, U = O.rendu.U, s0 = this.sol(this.x, this.z);
      // adhérence : sec, mouillé, neige, herbe
      const mu = (s0.route ? 0.95 : 0.5) * lerp(1, s0.tunnel ? 0.95 : 0.66, U.uMouille.value) * lerp(1, s0.tunnel ? 0.9 : 0.34, U.uNeigeSol.value);
      const aqua = smooth(20, 32, Math.abs(this.v)) * smooth(0.9, 2, U.uPluie.value) * (s0.tunnel ? 0 : 1);
      const grip = mu * (1 - 0.55 * aqua);

      this.volant = lerp(this.volant, c.volant, 1 - Math.exp(-dt * (c.volant ? 4.2 : 6.5)));
      const braq = this.volant * lerp(0.6, 0.055, smooth(0, 32, Math.abs(this.v)));
      const sens = this.v < -0.3 ? -1 : 1, veutReculer = c.frein > 0.1 && this.v < 0.4 && !c.gaz;
      const moteur = c.gaz * Math.min(5.2, 88 / Math.max(6, Math.abs(this.v))) * (this.v > -0.5 ? 1 : 1.6) - (veutReculer && this.v > -7 ? c.frein * 2.6 : 0);
      const pousse = clamp(moteur, -grip * G * 0.6, grip * G * 0.6);
      this.patine = Math.max(0, Math.abs(moteur) - Math.abs(pousse)) / 5;
      const frein = veutReculer ? 0 : Math.min(c.frein * 9.5 + c.main * 5, grip * G);
      const roul = (s0.route ? 0.14 : 0.9) + 0.0011 * this.v * this.v + U.uNeigeSol.value * 0.5;
      // pente le long de la voiture
      const dx = -Math.sin(this.cap), dz = -Math.cos(this.cap), av = this.sol(this.x + dx * 1.3, this.z + dz * 1.3).h, ar = this.sol(this.x - dx * 1.3, this.z - dz * 1.3).h;
      const pente = clamp((av - ar) / 2.6, -0.6, 0.6);
      let v = this.v + (pousse - G * pente * 0.9) * dt;
      const ral = (frein + roul) * dt;
      v = Math.abs(v) <= ral ? 0 : v - Math.sign(v) * ral;
      this.acc = (v - this.v) / Math.max(dt, 1e-3);
      this.v = clamp(v, -8, 56);

      // virage limité par l'adhérence : au-delà, l'auto élargit sa trajectoire puis dérape
      const lacet = (this.v * Math.tan(braq)) / EMPATTEMENT, lat = Math.abs(lacet * this.v), lim = grip * G * (c.main ? 0.5 : 1);
      const k = lat > lim ? lim / lat : 1;
      this.glisse = smooth(0.85, 1.6, lat / Math.max(lim, 0.1)) * Math.min(1, Math.abs(this.v) / 4);
      const capAvant = this.cap;
      this.cap -= lacet * lerp(k, 1, 0.12 + 0.4 * c.main) * dt;
      this.derive = lerp(this.derive, -lacet * (1 - k) * 0.5 * sens, 1 - Math.exp(-dt * 3));
      // le vent de côté pousse la carrosserie
      const V = U.uVent.value, coteVent = V.x * -dz + V.y * dx;
      const pouss = s0.tunnel ? 0 : coteVent * Math.abs(coteVent) * 0.00022 * smooth(0, 12, Math.abs(this.v));
      const angle = this.cap + this.derive, mx = -Math.sin(angle) * this.v * dt - dz * pouss * dt, mz = -Math.cos(angle) * this.v * dt + dx * pouss * dt;

      const q = a.quartier;
      const pose = (x, z, cap, l, t) => { if (s0.ouv) return true; const ux = -Math.sin(cap), uz = -Math.cos(cap); for (const m of [l, 0, -l]) for (const n of [-t, t]) { const px = x + ux * m - uz * n, pz = z + uz * m + ux * n; if (q.estBati(px, pz) || (a.mobilier && a.mobilier.bloque(px, pz))) return false; } return true; };
      if (!pose(this.x, this.z, this.cap, 1.8, 0.66) && pose(this.x, this.z, capAvant, 1.8, 0.66)) this.cap = capAvant;
      const net = pose(this.x, this.z, this.cap, 1.9, 0.75), presque = net || pose(this.x, this.z, this.cap, 1.8, 0.66);
      // déjà au contact : on tolère les derniers centimètres ; pris dans un obstacle : on laisse sortir au pas
      if (!presque) this.v = clamp(this.v, -2.5, 2.5);
      const libre = (x, z) => !presque || (net ? pose(x, z, this.cap, 1.9, 0.75) : pose(x, z, this.cap, 1.8, 0.66));
      let nx = this.x + mx, nz = this.z + mz;
      // parois d'un tunnel, garde-corps d'un pont : la voiture frotte mais ne traverse pas
      if (s0.ouv && s0.ouv.sortie > 9) {
 const o = q.ouvrage(nx, nz, this.y) || s0.ouv, marge = Math.max(0.15, o.demi - 0.95);
        const lat = o === s0.ouv ? o.lat + mx * o.nx + mz * o.nz : o.lat;
        if (Math.abs(lat) > marge) {
   const d = lat - Math.sign(lat) * marge; nx -= o.nx * d; nz -= o.nz * d;
   const choc = Math.min(1, Math.abs(d) / Math.max(dt, 1e-3) / 9);
          if (choc > 0.15 && a.son.choc) { this.choc = choc; a.son.choc(choc); }
   // la paroi redresse la trajectoire
   const long = dx * o.nz - dz * o.nx, vise = Math.atan2(-o.nz * Math.sign(long || 1), o.nx * Math.sign(long || 1));
   this.cap += Math.atan2(Math.sin(vise - this.cap), Math.cos(vise - this.cap)) * Math.min(1, dt * 2.5);
   this.v *= 1 - Math.min(0.9, dt * 0.7 + choc * 0.1);
        }
      }
      if (!libre(nx, nz)) {
 this.choc = Math.min(1, Math.abs(this.v) / 9);
 if (this.choc > 0.12 && a.son.choc) a.son.choc(this.choc);
        // glisse le long de l'obstacle si c'est possible, sinon rebondit
        if (libre(nx, this.z)) { nz = this.z; this.v *= 0.6; } else if (libre(this.x, nz)) { nx = this.x; this.v *= 0.6; } else { nx = this.x; nz = this.z; this.v *= -0.18; }
      }
      if (s0.ouv || !q.estEau(nx, nz) || q.estRoute(nx, nz)) { this.x = nx; this.z = nz; } else this.v *= 0.2;
      this.distance += Math.abs(this.v) * dt;

      // boîte automatique
      const tr = Math.abs(this.v) / (6.2832 * 0.315) * 60 * 3.9, vise = (r) => tr * RAPPORTS[r - 1];
      if (vise(this.rapport) > 3100 + 2600 * c.gaz && this.rapport < 6) this.rapport++;
      else if (this.rapport > 1 && vise(this.rapport) < 1400 + 900 * c.gaz) this.rapport--;
      this.regime = lerp(this.regime, clamp(Math.max(820, vise(this.rapport)) + this.patine * 1800 + (Math.abs(this.v) < 2 ? c.gaz * 1500 : 0), 800, 6400), 1 - Math.exp(-dt * 7));

      this.choc *= Math.exp(-dt * 6);
      this.poser(dt);
    }

    poser(dt) {
      const a = this.app, dx = -Math.sin(this.cap), dz = -Math.cos(this.cap), h = (l, t) => this.sol(this.x + dx * l - dz * t, this.z + dz * l + dx * t).h;
      const ag = h(1.3, -0.75), ad = h(1.3, 0.75), rg = h(-1.3, -0.75), rd = h(-1.3, 0.75), k = 1 - Math.exp(-dt * 11);
      const s = this.sol(this.x, this.z), vib = smooth(1, 22, Math.abs(this.v)) * (s.route ? 0.25 : 1.3), t = this.distance;
      this.y = lerp(this.y, (ag + ad + rg + rd) / 4, dt === 1 ? 1 : k);
      this.assiette = lerp(this.assiette, Math.atan2((ag + ad - rg - rd) / 2, 2.6), dt === 1 ? 1 : k);
      this.devers = lerp(this.devers, Math.atan2((ad + rd - ag - rg) / 2, 1.5), dt === 1 ? 1 : k);
      // la caisse plonge au freinage et penche en virage
      this.tangue = lerp(this.tangue, clamp((this.acc || 0) * 0.0042, -0.045, 0.03) - this.choc * 0.04, 1 - Math.exp(-dt * 5));
      const braq = this.volant * lerp(0.6, 0.055, smooth(0, 32, Math.abs(this.v)));
      this.roule = lerp(this.roule, clamp(this.v * this.v * Math.tan(braq) / EMPATTEMENT * 0.006, -0.06, 0.06), 1 - Math.exp(-dt * 5));
      this.tremble = vib * (Math.sin(t * 5.1) * Math.sin(t * 2.3) * 0.006 + Math.sin(t * 13.7) * 0.0018);
      this.tunnel = s.tunnel;

      const p = a.place, c = 0.37;
      this.rot = this.rot || new T.Quaternion();
      this.rot.setFromEuler(new T.Euler(this.assiette + this.tangue, this.cap, this.devers + this.roule, 'YXZ'));
      const oeil = new T.Vector3(-c, 1.28 + this.tremble, -0.25).applyQuaternion(this.rot);
      p.x = this.x + oeil.x; p.y = this.y + oeil.y; p.z = this.z + oeil.z; p.dx = dx; p.dz = dz;
      a.camera.position.set(p.x, p.y, p.z);
      a.hab.orienter(this.rot, p);
      if (a.hab.volant) a.hab.volant.rotation.z = -this.volant * 5.2;
      // phares : au ras de la calandre, légèrement plongeants
      const U = O.rendu.U, f = new T.Vector3(0, 0.66, -2.1).applyQuaternion(this.rot), d = new T.Vector3(0, -0.055, -1).applyQuaternion(this.rot);
      U.uPhare.value.set(this.x + f.x, this.y + f.y, this.z + f.z, this.phares ? 1 : 0);
      U.uPhareDir.value.copy(d.normalize());
    }

    get kmh() { return Math.round(Math.abs(this.v) * 3.6); }
  }

  // ---------- Sons de la voiture ----------
  Object.assign(O.Son.prototype, {
    creerMoteur() {
      const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(), caisse = c.createBiquadFilter(), sat = c.createWaveShaper();
      const courbe = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) courbe[i] = Math.tanh((i / 512 - 1) * 2.1);
      sat.curve = courbe;
      g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.7; caisse.type = 'peaking'; caisse.frequency.value = 95; caisse.Q.value = 1.1; caisse.gain.value = 9;
      // quatre cylindres : deux explosions par tour, plus les demi-ordres qui donnent le grain
      const os = [[0.5, 0.22], [1, 0.3], [2, 1], [3, 0.16], [4, 0.5], [6, 0.24], [8, 0.13]].map(([k, a]) => { const o = c.createOscillator(), q = c.createGain(); o.type = k < 3 ? 'triangle' : 'sawtooth'; q.gain.value = a * 0.3; o.detune.value = (Math.random() - 0.5) * 8; o.connect(q).connect(sat); o.start(); return { o, k }; });
      sat.connect(lp).connect(caisse).connect(g).connect(this.maitre);
      const rose = this.bruit(1), brun = this.bruit(2);
      this.mot = {
 g: g.gain, lp: lp.frequency, os,
 roule: this.source(brun, [['lowpass', 260, 0.6]], this.maitre, 1.2), air: this.source(rose, [['bandpass', 700, 0.4]], this.maitre, 0.9),
        eau: this.source(rose, [['bandpass', 2600, 0.5]], this.maitre, 1.1), crisse: this.source(rose, [['bandpass', 950, 9]], this.maitre, 1), gravier: this.source(rose, [['bandpass', 420, 0.8]], this.maitre, 0.5)
      };
    },

    majMoteur(c, etat) {
      if (!this.ctx) return;
      const on = c && c.actif;
      if (!this.mot) { if (!on) return; this.creerMoteur(); }
      const m = this.mot, t = this.ctx.currentTime, met = (p, x, tau) => p.setTargetAtTime(x, t, tau || 0.08);
      if (!on) { met(m.g, 0, 0.2); for (const k of ['roule', 'air', 'eau', 'crisse', 'gravier']) met(m[k].g, 0, 0.2); return; }
      const f = c.regime / 60, charge = c.cmd.gaz, v = Math.abs(c.v), s = smooth(0, 38, v), route = etat.route;
      m.os.forEach((o) => met(o.o.frequency, f * o.k * (1 + 0.006 * Math.sin(t * 9 + o.k)), 0.05));
      met(m.g, 0.07 + 0.11 * charge + 0.05 * smooth(1000, 6000, c.regime)); met(m.lp, 170 + 0.16 * c.regime + 700 * charge);
      met(m.roule.g, s * (route ? 0.75 : 1.5)); met(m.roule.f[0].frequency, 130 + 260 * s);
      met(m.air.g, s * s * 0.5 * (c.tunnel ? 1.7 : 1)); met(m.gravier.g, route ? 0 : s * 1.1);
      met(m.eau.g, c.tunnel ? 0 : smooth(2, 24, v) * etat.mouille * 0.55); met(m.crisse.g, route ? (c.glisse || 0) * 0.5 * (1 - 0.7 * etat.mouille) + c.patine * 0.15 : 0);
    },

    choc(force) {
      if (!this.ctx || this.ctx.currentTime - (this.dChoc || 0) < 0.35) return;
      this.dChoc = this.ctx.currentTime;
      const l = this.impacts.tole;
      for (let i = 0; i < 5; i++) this.coup(l[Math.floor(Math.random() * l.length)], 0, 0.16, force * (1 - i * 0.13), 0.28 + 0.3 * Math.random(), (Math.random() - 0.5) * 0.6, this.maitre);
    }
  });

  O.Conduite = Conduite;
})();
