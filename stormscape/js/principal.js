// Assemble le monde, les points de vue et l'interface.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, smooth, Projection, astres } = O.util;
  const $ = (id) => document.getElementById(id);
  const U = O.rendu.U;

  const QUALITES = {
    legere: { ratio: 0.7, ms: 0, pas: 20, ciel: 0.3, effets: 0.45, arbres: 350 },
    normale: { ratio: 1, ms: 4, pas: 36, ciel: 0.45, effets: 0.8, arbres: 900 },
    haute: { ratio: 1.5, ms: 4, pas: 50, ciel: 0.6, effets: 1, arbres: 1400 },
    ultra: { ratio: 1.5, ms: 8, pas: 62, ciel: 0.75, effets: 1, arbres: 1500 }
  };
  const NOM_VUE = { survol: 'Survol', rue: 'Rue', voiture: 'Voiture', tente: 'Tente', fenetre: 'Fenêtre' };

  const lieuInitial = (() => {
    try { const l = JSON.parse(localStorage.getItem('orage.lieu')); if (l && Number.isFinite(l.lat) && Number.isFinite(l.lon)) return l; } catch (e) { /* stockage bloqué */ }
    return { nom: 'Marseille', detail: 'France', lat: 43.2965, lon: 5.3698 };
  })();

  class App {
    constructor() {
      this.lieu = lieuInitial;
      this.meteo = new O.Meteo();
      this.son = new O.Son();
      this.reelle = new O.FoudreReelle();
      this.vue = 'rue';
      this.jour = { mode: 'auto', heure: 23 };
      this.lampe = true;
      this.doux = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.qualite = 'normale';
      this.lacet = 0; this.tangage = 0.05;
      this.touches = new Set();
      this.chargement = 0;
      this.ctxt = { arbres: 0.3, urbain: 0.5, mer: 0, nuit: 0 };
      this.veille = null;
      this.prochain = 3;
      this.neigeSol = 0; this.mouille = 0;
      this.journal = '';

      const r = (this.rendu = new T.WebGLRenderer({ canvas: $('vue'), antialias: false, powerPreference: 'high-performance' }));
      r.outputColorSpace = T.LinearSRGBColorSpace;
      r.toneMapping = T.NoToneMapping;
      r.autoClear = true;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(62, 1, 0.3, 16000);
      this.camera.rotation.order = 'YXZ';
      const rt = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ type: T.HalfFloatType }, o));
      this.rtMonde = rt({ samples: 4 });
      this.rtFinal = rt({ samples: 4 });
      this.flous = [0, 1, 2, 3].map(() => rt({ depthBuffer: false }));
      O.obj.regler(r.capabilities.getMaxAnisotropy());
      this.terrain = new O.Terrain(this.scene, r.capabilities.getMaxAnisotropy());
      this.quartier = new O.Quartier(this.scene, this.terrain);
      this.ciel = new O.Ciel(this.scene);
      this.pluie = new O.Precipitations(this.scene, this.terrain, this.quartier);
      this.mobilier = new O.Mobilier(this.scene, this.terrain, this.quartier);
      this.quartier.surRues = (routes) => this.mobilier.garnir(routes);
      this.decor = new O.Decor(this.scene, this.terrain, this.quartier);
      this.grele = new O.Grele(this.scene, this.terrain, this.quartier);
      this.grele.surImpact = (x, y, z, taille, vitesse, m) => this.son.impact(x, y, z, taille, vitesse, m, this.camera);
      this.tornade = new O.Tornade(this.scene, this.terrain);
      this.environs = new O.Environs(this.terrain);
      this.artif = 1;
      this.sireneAuto = true;
      this.repos = 0;
      this.foudre = new O.Foudre(this.scene, this.terrain);
      this.hab = new O.Habitacles(this.scene, this.rtMonde.texture, this.flous[1].texture);
      this.hab.surEssuie = (d, retour) => this.son.essuieGlace(d, retour);
      this.passes();
      this.interface();
      this.regler('normale');
      addEventListener('resize', () => this.taille());
      this.changerLieu(this.lieu);
      this.dernier = performance.now();
      const boucle = (t) => { requestAnimationFrame(boucle); this.image(t); };
      requestAnimationFrame(boucle);
    }

    passes() {
      this.uFlou = { t: { value: null }, p: { value: new T.Vector2() } };
      this.pFlou = new O.Passe(`uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec3 c=vec3(0.); float s=0.;
        for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ float w=exp(-float(i*i+j*j)*.28); vec3 g=texture2D(t,vUv+vec2(i,j)*p).rgb; if(g.r<1e4&&g.g<1e4&&g.b<1e4) c+=min(g,vec3(40.))*w; s+=w; } gl_FragColor=vec4(c/s,1.); }`, this.uFlou);
      this.uFin = {
        t: { value: null }, a: { value: this.flous[1].texture }, b: { value: this.flous[2].texture }, c: { value: this.flous[3].texture },
        uExpo: { value: 1 }, uTemps: U.uTemps, uNuit: U.uNuit
      };
      this.pFin = new O.Passe(O.rendu.BRUIT + O.rendu.SORTIE + `uniform sampler2D t,a,b,c; uniform float uExpo,uTemps,uNuit; varying vec2 vUv;
        void main(){ vec3 x=texture2D(t,vUv).rgb; if(!(x.r<1e4&&x.g<1e4&&x.b<1e4)) x=texture2D(a,vUv).rgb; x=mix(x,texture2D(a,vUv).rgb*.3+texture2D(b,vUv).rgb*.4+texture2D(c,vUv).rgb*.3,.11);
          x*=uExpo; vec2 q=vUv-.5; x*=1.-dot(q,q)*.55;
          float l=dot(x,vec3(.25,.6,.15)); x=mix(x,vec3(l)*vec3(.88,.97,1.14),uNuit*.3*smoothstep(.35,0.,l));
   x=sortie(x); x+=(h21(gl_FragCoord.xy+fract(uTemps)*91.)-.5)*(.012+.018*uNuit); gl_FragColor=vec4(x,1.); }`, this.uFin);
    }

    regler(q) {
      this.qualite = q;
      const Q = QUALITES[q];
      this.rtMonde.samples = this.rtFinal.samples = Q.ms;
      this.rtMonde.dispose(); this.rtFinal.dispose();
      this.ciel.u.uPas.value = Q.pas;
      this.pluie.qualite = Q.effets;
      this.decor.regler(q);
      this.mobilier.regler(q);
      this.grele.qualite = Q.effets;
      this.quartier.maxArbres = Q.arbres;
      this.quartier.posLOD.set(1e9, 0, 0);
      this.taille();
    }

    taille() {
      const Q = QUALITES[this.qualite], l = Math.max(2, innerWidth), h = Math.max(2, innerHeight);
      this.rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * Q.ratio);
      this.rendu.setSize(l, h, false);
      const v = this.rendu.getDrawingBufferSize(new T.Vector2());
      this.rtMonde.setSize(v.x, v.y);
      this.rtFinal.setSize(v.x, v.y);
      this.flous.forEach((f, i) => f.setSize(Math.max(2, v.x >> (i + 1)), Math.max(2, v.y >> (i + 1))));
      this.ciel.taille(v.x, v.y, Q.ciel);
      this.hab.taille(v.x, v.y);
      this.camera.aspect = l / h;
      this.camera.fov = l < h ? 74 : 62;
      this.camera.updateProjectionMatrix();
      this.pluie.ecran(v.y, this.camera.fov);
      this.grele.uPixel.value = (2 * Math.tan(this.camera.fov * O.util.RAD / 2)) / v.y;
      this.foudre.u.uPixel.value = (2 * Math.tan(this.camera.fov * O.util.RAD / 2)) / v.y;
      this.hauteurPx = v.y;
    }

    async changerLieu(lieu) {
      const n = ++this.chargement, annule = () => n !== this.chargement;
      this.lieu = lieu;
      try { localStorage.setItem('orage.lieu', JSON.stringify(lieu)); } catch (e) { /* facultatif */ }
      $('lieu').textContent = lieu.nom;
      $('detail').textContent = lieu.detail || '';
      this.proj = new Projection(lieu.lat, lieu.lon);
      this.meteo.oublierReel(); this.reelle.oublier();
      this.etape('Relief et images satellite…');
      const meteo = this.actualiser();
      try {
        if (!(await this.terrain.charger(this.proj, annule))) return;
        this.decor.vider();
        this.mobilier.vider();
        this.etape('Bâtiments et arbres (OpenStreetMap)…');
 if (!(await this.quartier.charger(this.proj, annule))) return;
        this.analyser();
 this.son.arreterSirene();
 this.environs.charger(this.proj, annule);
 this.choisirVue(this.vue);
        await meteo;
      } catch (e) {
        console.error(e);
        if (!annule()) this.signaler('Chargement incomplet : ' + e.message);
      }
      if (!annule()) {
 this.etape('');
        const abs = [];
        if (this.terrain.source !== 'réel') abs.push('relief inventé');
        if (!this.terrain.satellite) abs.push('pas d\'image satellite');
        if (this.quartier.source !== 'OpenStreetMap') abs.push('bâtiments indisponibles');
        if (abs.length) this.signaler('Données manquantes : ' + abs.join(', ') + '.');
      }
    }

    async actualiser() {
      this.derniereMaj = performance.now();
      const l = this.lieu;
      const [al] = await Promise.all([this.environs.alertes(this.proj), this.meteo.actualiser(l), this.reelle.actualiser(this.proj)]);
      if (l === this.lieu) { this.meteo.tornadeReelle = al.tornade; this.meteo.cyclone = al.cyclone; }
      if (l === this.lieu) this.afficherEtat();
    }

    // Ce qui entoure le lieu : sert au son et à la lueur de la ville
    analyser() {
      let eau = 0, n = 0;
      const a = this.terrain.altitude;
      for (let i = 0; i < 300; i++) {
        const t = i * 2.4, d = 1500 * Math.sqrt(i / 300), x = Math.cos(t) * d, z = Math.sin(t) * d;
 if (this.terrain.hauteur(x, z) + a <= 0.4) eau++;
        n++;
      }
      this.ctxt.mer = this.terrain.source === 'réel' ? clamp((eau / n) * 2.2, 0, 1) : 0;
      this.ctxt.urbain = clamp(this.quartier.nbBatiments / 1400, 0.03, 1);
    }

    choisirVue(v) {
      this.vue = v;
      this.son.vue = v;
      const h = (x, z) => this.terrain.hauteur(x, z);
      let p;
      if (v === 'tente') {
        const t = this.quartier.placeTente(), a = Math.atan2(-t.z, -t.x) + 0.35;
 p = { x: t.x, z: t.z, dx: Math.cos(a), dz: Math.sin(a) };
        p.y = h(p.x, p.z) + 0.86;
      } else if (v === 'survol') {
        p = { x: 0, z: 90, dx: 0.35, dz: -0.94, y: Math.max(h(0, 90), h(0, 0)) + 75 };
      } else {
        p = this.quartier.placeRue(v === 'voiture');
        p.y = h(p.x, p.z) + { rue: 1.72, voiture: 1.28, fenetre: 8.5 }[v];
      }
      this.place = p;
      this.camera.position.set(p.x, p.y, p.z);
      this.lacet = Math.atan2(-p.dx, -p.dz);
      this.tangage = { survol: -0.16, rue: 0.1, voiture: 0.0, tente: 0.02, fenetre: 0.0 }[v];
      this.hab.choisir(v, p);
      const dans = (x, z) => { const a = x - p.x, b = z - p.z, av = a * p.dx + b * p.dz, co = -a * p.dz + b * p.dx; return (av > -1.3 && av < 1.4 && Math.abs(co) < 1.35) || nus.some(([a, b, r]) => Math.hypot(x - a, z - b) < r); };
      const nus = this.mobilier.camper(v === 'tente' ? p : null);
      this.grele.vider();
      this.tornade.vider();
      this.decor.placer(v === 'tente' ? dans : null);
      this.quartier.majDetails(this.camera.position, true);
      const pr = this.quartier.arbres.filter((a) => Math.hypot(a.x - p.x, a.z - p.z) < 90).length;
      this.ctxt.arbres = clamp(pr / 25, 0.08, 1);
      document.querySelectorAll('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vue === v));
      $('ligneEssuie').hidden = v !== 'voiture';
      $('ligneLampe').hidden = !(v in this.hab.groupes);
    }

    heure() {
      const d = new Date(Date.now() + (this.meteo.mode === 'reelle' ? this.meteo.echeance * 3600000 : 0));
      if (this.jour.mode === 'auto') return d;
      // heure choisie = heure solaire approchée du lieu
      const h = this.jour.mode === 'jour' ? 13 : this.jour.mode === 'nuit' ? 0.5 : this.jour.heure;
      const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      return new Date(base + (h - this.lieu.lon / 15) * 3600000);
    }

    // Teinte de l'éclair : elle dépend de ce que la lumière traverse
    teinte(d) {
      const e = this.meteo.etat, c = [0.72, 0.8, 1];
      const vers = (v, k) => v.forEach((x, i) => { c[i] = lerp(c[i], x, clamp(k, 0, 1)); });
      vers([0.76, 0.6, 1], smooth(12, 55, e.pluie) * (0.4 + 0.6 * Math.random()));
      vers([0.42, 0.64, 1], smooth(0.05, 0.6, e.grele));
      vers([1, 0.8, 0.46], smooth(60, 40, e.humidite) * smooth(2, 0.2, e.pluie));
      vers([0.95, 0.64, 0.92], smooth(0.2, 2, e.neige));
      vers([1, 0.6, 0.34], smooth(6000, 20000, d) * 0.8);
      return c;
    }

    eclair(x, z, o) {
      const loin = Math.hypot(x - this.camera.position.x, z - this.camera.position.z);
      const e = this.foudre.frapper(x, z, this.camera.position, Object.assign({ couleur: this.teinte(loin) }, o));
      this.son.tonnerre(e, this.camera.position.clone());
      if (e.distance < 26000) this.journal = `${O.NOM_ECLAIR[e.type]} à ${(e.distance / 1000).toFixed(1).replace('.', ',')} km, tonnerre ${Math.round(e.distance / 343)} s après${e.reel ? ' (détecté par satellite)' : ''}`;
      else this.journal = `Éclair lointain à ${Math.round(e.distance / 1000)} km, inaudible`;
      return e;
    }

    gererFoudre(dt, e) {
      const direct = this.meteo.mode === 'reelle' && this.meteo.echeance === 0 && this.reelle.etat === 'active';
      if (direct) {
        const r = this.reelle.suivant();
        if (r) this.eclair(r.x, r.z, { reel: true });
        return;
      }
      if (e.orage < 0.03) { this.prochain = Math.min(this.prochain, 4); return; }
      this.prochain -= dt * (0.12 + e.orage * e.orage * 1.1);
      if (this.prochain > 0) return;
      this.prochain = -Math.log(1 - Math.random() * 0.98) * 6 + 0.6;
      const a = Math.random() * 6.283, d = 250 + Math.pow(Math.random(), lerp(0.7, 1.7, e.orage)) * 9000;
      this.eclair(this.camera.position.x + Math.cos(a) * d, this.camera.position.z + Math.sin(a) * d);
    }

    deplacer(dt) {
      const c = this.camera;
      c.rotation.set(this.tangage, this.lacet, 0);
      if (this.vue !== 'rue' && this.vue !== 'survol') return;
      const k = (...n) => n.some((x) => this.touches.has(x));
      const av = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0), co = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
      const v = (this.vue === 'rue' ? 2.6 : 45) * (k('ShiftLeft', 'ShiftRight') ? 2.6 : 1) * dt, s = Math.sin(this.lacet), o = Math.cos(this.lacet);
      const p = c.position, L = this.terrain.demi ? this.terrain.demi * 0.6 : 500;
      const nx = clamp(p.x + (-s * av + o * co) * v, -L, L), nz = clamp(p.z + (-o * av - s * co) * v, -L, L);
      if (this.vue === 'rue') {
        if (this.quartier.libre(nx, p.z, 0.4)) p.x = nx;
        if (this.quartier.libre(p.x, nz, 0.4)) p.z = nz;
 p.y = lerp(p.y, this.terrain.hauteur(p.x, p.z) + 1.72, 1 - Math.exp(-dt * 10));
      } else {
 p.x = nx; p.z = nz;
 p.y += ((k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0)) * v * 0.7;
        p.y = clamp(p.y, this.terrain.hauteur(p.x, p.z) + 4, this.terrain.hauteur(p.x, p.z) + 700);
      }
    }

    image(t) {
      const dt = clamp((t - this.dernier) / 1000, 0, 0.1);
      this.dernier = t;
      if (document.hidden) return;
      this.simuler(dt);
      // la carte couvre tout l'écran : inutile de dessiner la 3D derrière
      if (!this.carte.ouverte) this.dessiner();
      this.tic = (this.tic || 0) + dt;
      if (this.tic > 0.4) { this.tic = 0; this.afficherEtat(); }
      if (performance.now() - this.derniereMaj > 300000) this.actualiser();
      if (this.veille && Date.now() > this.veille) { this.veille = null; $('veille').value = '0'; if (this.son.ctx) this.son.ctx.suspend(); this.signaler('Son arrêté par la minuterie. Touche le volume pour le relancer.'); }
      if (this.veille) this.son.fondu = clamp((this.veille - Date.now()) / 60000, 0, 1); else this.son.fondu = 1;
      this.son.volume = ($('volume').value / 100) * Math.sqrt(this.son.fondu);
    }

    simuler(dt) {
      const m = this.meteo;
      m.avancer(dt);
      const e = m.etat;
      this.tornade.maj(dt, e, this.camera.position, this.lacet, this.ciel);
      m.rafale += this.tornade.souffle;
      this.ctxt.tornade = this.tornade.proche;
      const ah = (e.dir + 180) * O.util.RAD, hx = Math.sin(ah), hz = -Math.cos(ah), H = U.uHoule.value;
      if (H.x * hx + H.y * hz < 0.82) H.set(hx, hz);
      this.repos -= dt;
      if (this.sireneAuto && this.repos < 0 && this.son.ctx && (e.tornade > 0.25 || e.rafales > 130)) { this.repos = 600; this.alarme(); }
      U.uTemps.value = (U.uTemps.value + dt) % 3600;
      const a = (e.dir + 180) * O.util.RAD, v = m.rafale / 3.6;
      U.uVent.value.set(Math.sin(a) * v, -Math.cos(a) * v);
      U.uPhase.value += dt * (1.1 + v * 0.09);
      U.uDerive.value.x += Math.sin(a) * v * dt * 0.28; U.uDerive.value.y -= Math.cos(a) * v * dt * 0.28;
      U.uPluie.value = clamp(e.pluie / 12, 0, 2);
      // le sol se mouille vite et sèche lentement
      const mv = smooth(0.02, 1.2, e.pluie) * 0.95 + (e.humidite > 96 ? 0.05 : 0);
      this.mouille = lerp(this.mouille, mv, 1 - Math.exp(-dt / (mv > this.mouille ? 5 : 45)));
      const ns = e.temp < 2.5 ? smooth(0.02, 2, e.neige) : 0;
      this.neigeSol = lerp(this.neigeSol, ns, 1 - Math.exp(-dt / (ns > this.neigeSol ? 14 : 30)));
      U.uMouille.value = this.mouille * (1 - this.neigeSol * 0.7);
      U.uNeigeSol.value = this.neigeSol;
      const date = this.heure();
      this.quartier.saison(date, this.lieu.lat);
      const L = this.ciel.regler(e, astres(date, this.lieu.lat, this.lieu.lon), dt, this.ctxt.urbain * this.artif);
      this.ctxt.nuit = L.nuit;
      U.uVille.value = U.uNuit.value * this.artif;
      this.deplacer(dt);
      this.camera.updateMatrixWorld();
      this.gererFoudre(dt, e);
      this.foudre.maj(dt, L.nuit, this.doux);
      if (this.place) this.grele.maj(dt, e, this.camera.position, this.vue, this.place);
      this.pluie.maj(dt, e, this.camera.position, { voiture: 2.3, tente: 1.5, fenetre: 1.2 }[this.vue] || 0.35);
      this.decor.saison(date, this.lieu.lat);
      this.decor.maj(dt, this.camera.position, m.rafale);
      this.quartier.majDetails(this.camera.position);
      this.mobilier.maj(this.camera.position);
      this.quartier.lampesProches(this.camera.position);
      if (this.quartier.uEcran) this.quartier.uEcran.value = this.hauteurPx / (2 * Math.tan(this.camera.fov * O.util.RAD / 2));
      this.hab.maj(dt, e, this.camera, this.lampe);
      this.son.maj(dt, e, m.rafale, this.camera, this.ctxt);
    }

    dessiner() {
      const r = this.rendu;
      this.ciel.rendre(r, this.camera);
      r.setRenderTarget(this.rtMonde);
      r.render(this.scene, this.camera);
      let src = this.rtMonde;
      const flou = (s) => { let x = s; for (const f of this.flous) { this.uFlou.t.value = x.texture; this.uFlou.p.value.set(1 / x.width, 1 / x.height); this.pFlou.rendre(r, f); x = f; } };
      flou(src);
      if (this.hab.mode) { r.setRenderTarget(this.rtFinal); r.render(this.hab.scene, this.hab.camera); src = this.rtFinal; flou(src); }
      this.uFin.t.value = src.texture;
      this.uFin.uExpo.value = this.ciel.expo;
      this.pFin.rendre(r, null);
    }

    alarme() {
      const p = this.proj, us = p.lat > 24 && p.lat < 50 && p.lon > -125 && p.lon < -66;
      return this.son.sirene(this.environs.sites, this.camera.position, us);
    }

    // Soleil assez bas, regard à l'opposé : conditions d'un arc-en-ciel
    viserArc(jour) {
      jour('heure');
      for (let h = 12.5; h < 23; h += 0.25) { this.jour.heure = h; if (astres(this.heure(), this.lieu.lat, this.lieu.lon).soleil.y < 0.36) break; }
      const s = astres(this.heure(), this.lieu.lat, this.lieu.lon).soleil;
      $('heure').value = this.jour.heure;
      $('vHeure').textContent = Math.floor(this.jour.heure) + ' h ' + String(Math.round((this.jour.heure % 1) * 60)).padStart(2, '0');
      this.lacet = Math.atan2(s.x, s.z);
      this.tangage = 0.28;
    }

    // ---------- Interface ----------
    etape(t) { $('etape').textContent = t; $('etape').hidden = !t; }
    signaler(t) { $('avis').textContent = t; $('avis').hidden = false; clearTimeout(this.tAvis); this.tAvis = setTimeout(() => { $('avis').hidden = true; }, 9000); }

    afficherEtat() {
      const m = this.meteo, e = m.etat, n = (x, d) => x.toFixed(d || 0).replace('.', ',');
      $('temps').textContent = m.libelle;
      $('mesures').textContent = [`${n(e.temp)} °C`, e.neige > 0.05 ? `neige ${n(e.neige, 1)} cm/h` : `pluie ${n(e.pluie, 1)} mm/h`, `vent ${n(e.vent)} km/h`, `rafales ${n(Math.max(e.rafales, e.vent))} km/h`].join('  ·  ');
      let f = '';
      if (m.mode === 'reelle' && m.echeance === 0) {
        const r = this.reelle;
        if (r.etat === 'active') f = r.nombre ? `Foudre en direct : activité à ${Math.round(r.proche / 1000)} km` : 'Foudre en direct : rien à moins de 90 km';
        else if (r.etat === 'hors zone') f = 'Foudre simulée (lieu hors de la zone du satellite)';
 else if (r.etat === 'indisponible') f = 'Foudre simulée (satellite injoignable)';
      } else f = 'Foudre simulée';
      $('foudre').textContent = f;
      $('journal').textContent = this.journal;
      const s = this.environs.sites[0], sonne = this.son.sirenes.length > 0;
      $('alerte').textContent = [this.meteo.mode === 'reelle' && this.environs.texte, e.tornade > 0.05 && `Tornade à ${Math.round(this.tornade.distance / 10) * 10} m`, sonne && `Sirène : ${s.nom}, à ${(s.d / 1000).toFixed(1).replace('.', ',')} km`].filter(Boolean).join('. ');
      $('sirene').textContent = sonne ? 'Arrêter la sirène' : 'Faire sonner la sirène';
    }

    interface() {
      const clic = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => f(b)));
      const presser = (sel, b) => document.querySelectorAll(sel).forEach((x) => x.setAttribute('aria-pressed', x === b));
      const mode = (v) => {
 this.meteo.mode = v;
        document.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.mode === v));
        document.querySelectorAll('[data-pour]').forEach((x) => { x.hidden = x.dataset.pour !== v; });
      };
      const jour = (v) => { this.jour.mode = v; document.querySelectorAll('[data-jour]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.jour === v)); $('ligneHeure').hidden = v !== 'heure'; };
      clic('[data-mode]', (b) => mode(b.dataset.mode));
      clic('[data-jour]', (b) => jour(b.dataset.jour));
      clic('[data-vue]', (b) => this.choisirVue(b.dataset.vue));

      const C = [['pluie', 'Pluie', 0, 150, 0.5, 'mm/h'], ['orage', 'Orage', 0, 1, 0.01, ''], ['vent', 'Vent', 0, 250, 1, 'km/h'], ['rafales', 'Rafales', 0, 320, 1, 'km/h'], ['dir', 'Direction', 0, 359, 1, '°'],
        ['nuages', 'Nuages', 0, 100, 1, '%'], ['visibilite', 'Visibilité', 50, 40000, 50, 'm'], ['neige', 'Neige', 0, 8, 0.1, 'cm/h'], ['grele', 'Grêle', 0, 1, 0.01, ''], ['tornade', 'Tornade', 0, 1, 0.01, ''], ['temp', 'Température', -20, 42, 1, '°C']];
      const maj = [];
      for (const [k, nom, a, b, p, un] of C) {
        const l = document.createElement('label'), s = document.createElement('span'), o = document.createElement('output'), i = document.createElement('input');
        l.className = 'curseur'; s.textContent = nom; Object.assign(i, { type: 'range', min: a, max: b, step: p });
        const voir = () => { const v = this.meteo.manuel[k]; i.value = v; o.textContent = un ? `${Math.round(v * 10) / 10} ${un}` : `${Math.round(v * 100)} %`; };
 i.addEventListener('input', () => { this.meteo.manuel[k] = +i.value; voir(); });
        l.append(s, o, i); $('curseurs').append(l); voir(); maj.push(voir);
      }
      for (const [k, a] of Object.entries(O.meteo.AMBIANCES)) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = a.nom;
 b.addEventListener('click', () => { this.meteo.ambiance(k); maj.forEach((f) => f()); presser('#ambiances button', b); if (a.nuit) jour('nuit'); if (a.arc) this.viserArc(jour); });
        $('ambiances').append(b);
      }
      const ech = () => { const h = +$('echeance').value; this.meteo.echeance = h; $('vEcheance').textContent = h ? `dans ${h} h` : 'maintenant'; };
      $('echeance').addEventListener('input', ech);
      $('vitesse').addEventListener('input', () => { this.meteo.vitesse = +$('vitesse').value; $('vVitesse').textContent = '× ' + $('vitesse').value; });
      $('heure').addEventListener('input', () => { this.jour.heure = +$('heure').value; $('vHeure').textContent = Math.floor(this.jour.heure) + ' h ' + String(Math.round((this.jour.heure % 1) * 60)).padStart(2, '0'); });
      $('qualite').addEventListener('change', () => this.regler($('qualite').value));
      $('doux').checked = this.doux;
      $('doux').addEventListener('change', () => { this.doux = $('doux').checked; });
      $('essuie').addEventListener('change', () => { this.hab.essuie = $('essuie').checked; });
      $('scenario').addEventListener('change', () => this.meteo.choisirScenario($('scenario').value));
      $('batiments').addEventListener('change', () => { this.quartier.montrerBatiments($('batiments').checked); this.decor.placer(this.decor.exclure); });
      $('artificielles').addEventListener('change', () => { this.artif = $('artificielles').checked ? 1 : 0; });
      $('sireneAuto').addEventListener('change', () => { this.sireneAuto = $('sireneAuto').checked; if (!this.sireneAuto) this.son.arreterSirene(); });
      $('sirene').addEventListener('click', async () => {
 if (this.son.sirenes.length) { this.son.arreterSirene(); return; }
        await this.son.demarrer();
 if (!this.environs.sites.length) this.signaler(this.environs.etat === 'chargement' ? 'Recherche des casernes en cours, réessaie dans quelques secondes.' : 'Ni caserne ni sirène connue à moins de 5 km.');
        else this.alarme();
      });
      $('lampe').addEventListener('change', () => { this.lampe = $('lampe').checked; });
      $('styleSon').addEventListener('change', () => this.son.choisirStyle($('styleSon').value));
      $('volume').addEventListener('input', () => this.son.demarrer());
      document.querySelectorAll('[data-mix]').forEach((i) => i.addEventListener('input', () => {
        this.son.mix[i.dataset.mix] = i.value / 100;
        i.previousElementSibling.textContent = i.value + ' %';
      }));
      $('sonPerso').addEventListener('change', async () => {
        const f = $('sonPerso').files[0];
        if (!f) return;
 try {
   await this.son.chargerPerso(f);
          $('nomPerso').textContent = 'actif';
   $('retirerPerso').hidden = false;
        } catch (e) { this.signaler('Fichier audio inutilisable : ' + e.message); }
      });
      $('retirerPerso').addEventListener('click', () => {
        this.son.retirerPerso();
        $('sonPerso').value = '';
        $('nomPerso').textContent = 'aucun';
 $('retirerPerso').hidden = true;
      });
      $('veille').addEventListener('change', () => { const v = +$('veille').value; this.veille = v ? Date.now() + v * 60000 : null; });
      $('declencher').addEventListener('click', () => { const a = this.lacet + (Math.random() - 0.5) * 0.7, d = 500 + Math.random() * 1800, p = this.camera.position; this.eclair(p.x - Math.sin(a) * d, p.z - Math.cos(a) * d, { sol: true }); });

      const panneau = (o) => { document.body.classList.toggle('ouvert', o); $('reglages').setAttribute('aria-expanded', o); };
      $('reglages').addEventListener('click', () => panneau(!document.body.classList.contains('ouvert')));
      $('entrer').addEventListener('click', async () => {
 $('accueil').hidden = true; panneau(innerWidth > 900);
 try { await this.son.demarrer(); } catch (e) { this.signaler('Son indisponible : ' + e.message); }
      });
      $('plein').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => this.signaler('Plein écran refusé par le navigateur.'))));
      $('photo').addEventListener('click', () => {
        this.dessiner();
        $('vue').toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `orage-${this.lieu.nom}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
      });

      const choix = (liste) => {
 $('resultats').replaceChildren(...liste.map((v) => {
   const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.textContent = v.nom; s.textContent = v.detail; b.append(s);
          b.addEventListener('click', () => { $('resultats').replaceChildren(); $('ville').value = ''; this.changerLieu(v); }); return b;
        }));
      };
      $('recherche').addEventListener('submit', async (ev) => {
 ev.preventDefault();
        const q = $('ville').value.trim(); if (!q) return;
 try { const r = await O.meteo.chercherVille(q); if (r.length === 1) this.changerLieu(r[0]); else choix(r); if (!r.length) this.signaler(`Aucune ville trouvée pour « ${q} ».`); } catch (e) { this.signaler('Recherche impossible : ' + e.message); }
      });
      $('chasse').addEventListener('click', async () => {
        this.signaler('Recherche d\'un orage en cours…');
 try { const r = await O.meteo.trouverOrage(); if (!r) return this.signaler('Ni orage ni pluie dans les villes suivies.'); mode('reelle'); $('echeance').value = 0; ech(); this.changerLieu(r); this.signaler(r.orage ? `Orage en cours à ${r.nom}.` : `Pas d'orage dans les villes suivies. La plus forte pluie est à ${r.nom}.`); } catch (e) { this.signaler('Recherche impossible : ' + e.message); }
      });
      this.carte = new O.Carte((l) => { mode('reelle'); $('echeance').value = 0; ech(); this.changerLieu(l); });
      $('ouvrirCarte').addEventListener('click', () => { this.touches.clear(); if (!this.carte.ouvrir(this.lieu)) this.signaler('La carte n\'a pas pu se charger.'); });
      $('position').addEventListener('click', () => {
        if (!navigator.geolocation) return this.signaler('Position indisponible dans ce navigateur.');
        navigator.geolocation.getCurrentPosition((p) => this.changerLieu({ nom: 'Ma position', detail: '', lat: p.coords.latitude, lon: p.coords.longitude }), () => this.signaler('Position refusée ou indisponible.'));
      });

      const v = $('vue'), doigts = new Map();
      let ecart = 0;
      v.addEventListener('pointerdown', (e) => { v.setPointerCapture(e.pointerId); doigts.set(e.pointerId, e); v.focus(); ecart = 0; });
      v.addEventListener('pointermove', (e) => {
        const a = doigts.get(e.pointerId); if (!a) return;
 if (doigts.size === 1) {
   const k = (this.camera.fov * O.util.RAD) / innerHeight;
          this.lacet += (e.clientX - a.clientX) * k; this.tangage = clamp(this.tangage + (e.clientY - a.clientY) * k, -1.45, 1.45);
        }
 doigts.set(e.pointerId, e);
        if (doigts.size === 2) { const [p, q] = [...doigts.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); if (ecart) avancer((d - ecart) * 0.02); ecart = d; }
      });
      const avancer = (n) => {
 if (this.vue !== 'survol' && this.vue !== 'rue') return;
        const k = this.vue === 'survol' ? 14 : 0.6, p = this.camera.position, x = p.x - Math.sin(this.lacet) * n * k, z = p.z - Math.cos(this.lacet) * n * k;
        if (this.vue === 'survol') { p.x = x; p.z = z; p.y += Math.sin(this.tangage) * n * k; } else if (this.quartier.libre(x, z, 0.4)) { p.x = x; p.z = z; }
      };
      for (const n of ['pointerup', 'pointercancel']) v.addEventListener(n, (e) => { doigts.delete(e.pointerId); ecart = 0; });
      v.addEventListener('wheel', (e) => { e.preventDefault(); avancer(-Math.sign(e.deltaY)); }, { passive: false });
      addEventListener('keydown', (e) => {
        if (this.carte.ouverte || /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return;
        if (e.code === 'KeyH') document.body.classList.toggle('nu');
        if (e.code.startsWith('Arrow')) e.preventDefault();
        this.touches.add(e.code);
      });
      addEventListener('keyup', (e) => this.touches.delete(e.code));
      addEventListener('blur', () => this.touches.clear());
      mode('reelle'); jour('auto');
    }
  }

  O.NOM_VUE = NOM_VUE;
  try {
    O.app = new App();
  } catch (e) {
    console.error(e);
    const a = $('accueil');
    a.querySelector('p').textContent = 'Le simulateur n\'a pas pu démarrer : ' + e.message + '. Il a besoin de WebGL 2 et de l\'accélération matérielle du navigateur.';
    $('entrer').hidden = true;
  }
})();
