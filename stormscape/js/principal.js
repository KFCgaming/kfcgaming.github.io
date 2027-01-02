// Assemble le monde, les points de vue et la boucle d'images. L'interface est dans interface.js.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, smooth, Projection, astres, RAD } = O.util;
  const $ = (id) => document.getElementById(id);
  const U = O.rendu.U, t = O.t;

  const QUALITES = {
    legere: { ratio: 0.7, ms: 0, pas: 20, ciel: 0.3, effets: 0.45, arbres: 350 },
    normale: { ratio: 1, ms: 4, pas: 36, ciel: 0.45, effets: 0.8, arbres: 900 },
    haute: { ratio: 1.5, ms: 4, pas: 50, ciel: 0.6, effets: 1, arbres: 1400 },
    ultra: { ratio: 1.5, ms: 8, pas: 62, ciel: 0.75, effets: 1, arbres: 1500 }
  };

  const lieuInitial = (() => {
    const l = O.stock.lire('orage.lieu');
    return l && Number.isFinite(l.lat) && Number.isFinite(l.lon) ? l : { nom: 'Annecy', detail: 'France', lat: 45.8992, lon: 6.1294 };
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
      const q = O.stock.lire('stormscape.qualite');
      this.qualite = QUALITES[q] ? q : matchMedia('(pointer: coarse)').matches ? 'legere' : 'normale';
      this.lacet = 0; this.tangage = 0.05;
      this.chargement = 0;
      this.ctxt = { arbres: 0.3, urbain: 0.5, mer: 0, nuit: 0 };
      this.veille = null;
      this.prochain = 3;
      this.neigeSol = 0; this.mouille = 0; this.abri = 0;
      this.journal = '';
      this.pas = { x: 0, z: 0 };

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
      this.satellite = new O.Satellite(this.ciel);
      this.radar = new O.Radar();
      this.meteo.radar = this.radar;
      this.pluie = new O.Precipitations(this.scene, this.terrain, this.quartier);
      this.mobilier = new O.Mobilier(this.scene, this.terrain, this.quartier);
      this.quartier.surRues = (routes) => this.mobilier.garnir(routes);
      this.decor = new O.Decor(this.scene, this.terrain, this.quartier);
      this.grele = new O.Grele(this.scene, this.terrain, this.quartier);
      this.grele.surImpact = (x, y, z, taille, vitesse, m) => this.son.impact(x, y, z, taille, vitesse, m, this.camera);
      this.tornade = new O.Tornade(this.scene, this.terrain, this.ciel);
      this.environs = new O.Environs(this.terrain);
      this.artif = 1;
      this.sireneAuto = true;
      this.repos = 0;
      this.foudre = new O.Foudre(this.scene, this.terrain);
      this.hab = new O.Habitacles(this.scene, this.rtMonde.texture, this.flous[1].texture);
      this.hab.surEssuie = (d, retour) => this.son.essuieGlace(d, retour);
      this.conduite = new O.Conduite(this);
      this.passes();
      this.cmds = new O.Commandes(this);
      this.interface();
      this.regler(this.qualite);
      addEventListener('resize', () => { if (!this.vr) this.taille(); });
      this.changerLieu(this.lieu);
      this.dernier = 0;
      this.relancer();
    }

    relancer() {
      const boucle = (ms) => { if (this.vr) return; requestAnimationFrame(boucle); this.image(ms); };
      requestAnimationFrame(boucle);
    }

    passes() {
      this.uFlou = { t: { value: null }, p: { value: new T.Vector2() } };
      this.pFlou = new O.Passe(`uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec3 c=vec3(0.); float s=0.;
 for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ float w=exp(-float(i*i+j*j)*.28); vec3 g=texture2D(t,vUv+vec2(i,j)*p).rgb; if(g.r<1e4&&g.g<1e4&&g.b<1e4) c+=min(g,vec3(40.))*w; s+=w; } gl_FragColor=vec4(c/s,1.); }`, this.uFlou);
      this.uFin = {
        t: { value: null }, a: { value: this.flous[1].texture }, b: { value: this.flous[2].texture }, c: { value: this.flous[3].texture },
        uExpo: { value: 1 }, uVig: { value: 0.55 }, uTemps: U.uTemps, uNuit: U.uNuit
      };
      this.pFin = new O.Passe(O.rendu.BRUIT + O.rendu.SORTIE + `uniform sampler2D t,a,b,c; uniform float uExpo,uTemps,uNuit,uVig; varying vec2 vUv;
        void main(){ vec3 x=texture2D(t,vUv).rgb; if(!(x.r<1e4&&x.g<1e4&&x.b<1e4)) x=texture2D(a,vUv).rgb; x=mix(x,texture2D(a,vUv).rgb*.3+texture2D(b,vUv).rgb*.4+texture2D(c,vUv).rgb*.3,.11);
          x*=uExpo; vec2 q=vUv-.5; x*=1.-dot(q,q)*uVig;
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
      if (this.vr) this.vr.l = 0; else this.taille();
    }

    taille() {
      const l = Math.max(2, innerWidth), h = Math.max(2, innerHeight);
      this.rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * QUALITES[this.qualite].ratio);
      this.rendu.setSize(l, h, false);
      const v = this.rendu.getDrawingBufferSize(new T.Vector2());
      this.camera.aspect = l / h;
      this.camera.fov = l < h ? 74 : 62;
      this.camera.updateProjectionMatrix();
      this.tailleRendu(v.x, v.y, this.camera.fov * RAD);
    }

    // Tampons et finesse des particules, pour l'écran ou pour un œil du casque
    tailleRendu(l, h, fov) {
      this.rtMonde.setSize(l, h);
      this.rtFinal.setSize(l, h);
      this.flous.forEach((f, i) => f.setSize(Math.max(2, l >> (i + 1)), Math.max(2, h >> (i + 1))));
      this.ciel.taille(l, h, QUALITES[this.qualite].ciel);
      this.hab.taille(l, h);
      this.pluie.ecran(h, fov / RAD);
      this.grele.uPixel.value = this.foudre.u.uPixel.value = (2 * Math.tan(fov / 2)) / h;
      this.ecran = h / (2 * Math.tan(fov / 2));
      this.uFin.uVig.value = this.vr ? 0 : 0.55;
    }

    async changerLieu(lieu) {
      const n = ++this.chargement, annule = () => n !== this.chargement;
      this.lieu = lieu;
      this.parcouru = 0; this.relaisApres = 0;
      this.retenirLieu(lieu);
      this.afficherLieu();
      this.proj = new Projection(lieu.lat, lieu.lon);
      this.meteo.oublierReel(); this.reelle.oublier(); this.radar.oublier(); this.satellite.oublier();
      this.etape(t('Relief et images satellite…'));
      const meteo = this.actualiser();
      try {
        if (!(await this.terrain.charger(this.proj, annule))) return;
        this.decor.vider();
        this.mobilier.vider();
 this.etape(t('Bâtiments et arbres (OpenStreetMap)…'));
        if (!(await this.quartier.charger(this.proj, annule))) return;
        this.quartier.montrerBatiments(!this.quartier.sansBat);
        this.analyser();
        this.son.arreterSirene();
        this.environs.charger(this.proj, annule);
        this.choisirVue(this.vue);
 await meteo;
      } catch (e) {
 console.error(e);
 if (!annule()) this.signaler(t('Chargement incomplet : {e}', { e: e.message }));
      }
      if (!annule()) {
        this.etape('');
 const abs = [];
        if (this.terrain.source !== 'réel') abs.push(t('relief inventé'));
        if (!this.terrain.satellite) abs.push(t('pas d\'image satellite'));
        if (this.quartier.source !== 'OpenStreetMap') abs.push(t('bâtiments indisponibles'));
        if (abs.length) this.signaler(t('Données manquantes : {l}.', { l: abs.join(', ') }));
      }
    }

    async actualiser() {
      this.derniereMaj = Date.now();
      const n = this.chargement, p = this.proj, rien = (nom) => (e) => console.warn(nom, e.message), haut = astres(new Date(), p.lat, p.lon).soleil.y;
      const [al] = await Promise.all([this.environs.alertes(p), this.meteo.actualiser(this.lieu), this.reelle.actualiser(p), this.radar.actualiser(p).catch(rien('Radar')), this.satellite.actualiser(p, haut).catch(rien('Satellite'))]);
      if (n !== this.chargement) return;
      this.meteo.tornadeReelle = al.tornade; this.meteo.cyclone = al.cyclone;
      const a = this.meteo.reel && this.meteo.reel.actuel;
      this.reelle.parRadar(this.radar, a ? a.orage : 0, a ? a.cape : 0);
      this.afficherEtat();
    }

    // Ce qui entoure le lieu : sert au son et à la lueur de la ville
    analyser() {
      let eau = 0;
      const a = this.terrain.altitude;
      for (let i = 0; i < 300; i++) {
        const w = i * 2.4, d = 1500 * Math.sqrt(i / 300);
 if (this.terrain.hauteur(Math.cos(w) * d, Math.sin(w) * d) + a <= 0.4) eau++;
      }
      this.ctxt.mer = this.terrain.source === 'réel' ? clamp((eau / 300) * 2.2, 0, 1) : 0;
      this.ctxt.urbain = clamp(this.quartier.nbBatiments / 1400, 0.03, 1);
    }
    compterArbres() {
      const p = this.camera.position;
      this.ctxt.arbres = clamp(this.quartier.arbres.filter((a) => Math.hypot(a.x - p.x, a.z - p.z) < 90).length / 25, 0.08, 1);
    }

    choisirVue(v) {
      this.vue = v;
      this.son.vue = v;
      const h = (x, z) => this.terrain.hauteur(x, z);
      let p;
      if (v === 'tente') {
        const e = this.quartier.placeTente(), a = Math.atan2(-e.z, -e.x) + 0.35;
        p = { x: e.x, z: e.z, dx: Math.cos(a), dz: Math.sin(a) };
 p.y = h(p.x, p.z) + 0.86;
      } else if (v === 'survol') {
 p = { x: 0, z: 90, dx: 0.35, dz: -0.94, y: Math.max(h(0, 90), h(0, 0)) + 75 };
      } else {
 p = this.quartier.placeRue(v === 'voiture');
        p.y = h(p.x, p.z) + { rue: 1.72, voiture: 1.28, fenetre: 8.5 }[v];
      }
      this.place = p;
      this.pas.x = this.pas.z = 0;
      this.camera.position.set(p.x, p.y, p.z);
      this.tangage = { survol: -0.16, rue: 0.1, voiture: -0.05, tente: 0.02, fenetre: 0.0 }[v];
      this.conduite.arreter();
      U.uPhare.value.w = 0;
      this.hab.choisir(v, p);
      // en voiture, le regard est relatif à la caisse
      if (v === 'voiture') { this.mobilier.degager(p.x, p.z, 9); this.conduite.partir(p); this.lacet = 0; } else this.lacet = Math.atan2(-p.dx, -p.dz);
      const nus = this.mobilier.camper(v === 'tente' ? p : null);
      const dans = (x, z) => { const a = x - p.x, b = z - p.z, av = a * p.dx + b * p.dz, co = -a * p.dz + b * p.dx; return (av > -1.3 && av < 1.4 && Math.abs(co) < 1.35) || nus.some(([i, j, r]) => Math.hypot(x - i, z - j) < r); };
      this.grele.vider();
      this.tornade.vider();
      this.decor.placer(v === 'tente' ? dans : null);
      this.quartier.majDetails(this.camera.position, true);
      this.compterArbres();
      this.cmds.vider();
      document.querySelectorAll('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vue === v));
      for (const k of O.VUES) document.body.classList.toggle('v-' + k, k === v);
      $('ligneEssuie').hidden = $('lignePhares').hidden = v !== 'voiture';
      $('allure').hidden = v !== 'voiture';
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

    // ---------- Foudre ----------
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
      const km = e.distance / 1000;
      this.tJournal = Date.now();
      this.journal = e.distance < 26000
        ? t('{n} à {d} km, tonnerre {s} s après', { n: t(O.NOM_ECLAIR[e.type]), d: O.langue.nombre(km, 1), s: Math.round(e.distance / 343) }) + (e.reel ? t(this.reelle.etat === 'radar' ? ' (placé d\'après le radar)' : ' (détecté par satellite)') : '')
 : t('Éclair lointain à {d} km, inaudible', { d: Math.round(km) });
      return e;
    }
    declencher() {
      const a = this.cap + (Math.random() - 0.5) * 0.7, d = 500 + Math.random() * 1800, p = this.camera.position;
      this.eclair(p.x - Math.sin(a) * d, p.z - Math.cos(a) * d, { sol: true });
    }

    gererFoudre(dt, e) {
      const direct = this.meteo.mode === 'reelle' && this.meteo.echeance === 0 && /^(active|radar)$/.test(this.reelle.etat);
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

    // ---------- Déplacements ----------
    get cap() { return this.lacet + (this.conduite.actif ? this.conduite.cap : 0); }
    regarder(dl, dt) {
      this.lacet += dl; this.tangage = O.clampAngle(this.tangage + dt);
      if (this.conduite.actif) this.lacet = clamp(this.lacet, -2.6, 2.6);
    }
    recentrer() { this.tangage = 0; if (this.conduite.actif) this.lacet = 0; }

    // Hauteur où l'on marche : pont et tunnel compris
    sol(x, z, y) { const o = this.quartier.ouvrage(x, z, y); return o ? { h: o.h, ouv: o } : { h: this.terrain.hauteur(x, z), ouv: null }; }
    marcher(nx, nz) {
      const p = this.camera.position, pied = p.y - 1.72, ici = this.sol(p.x, p.z, pied).ouv;
      const ok = (x, z) => (ici && ici.sortie > 6 ? !!this.sol(x, z, pied).ouv : ici ? true : this.quartier.libre(x, z, 0.4));
      if (ok(nx, p.z)) p.x = nx;
      if (ok(p.x, nz)) p.z = nz;
    }
    // Molette ou pincement
    avancer(n) {
      const p = this.camera.position, k = this.vue === 'survol' ? 14 : 0.6, x = p.x - Math.sin(this.lacet) * n * k, z = p.z - Math.cos(this.lacet) * n * k;
      if (this.vue === 'survol') { p.x = x; p.z = z; p.y += Math.sin(this.tangage) * n * k; } else if (this.vue === 'rue') this.marcher(x, z);
    }

    deplacer(dt) {
      if (this.vr) this.lireVR();
      const c = this.camera, p = c.position, o = this.cmds.lire(dt), x0 = p.x, z0 = p.z;
      if (this.conduite.actif) {
        Object.assign(this.conduite.cmd, { gaz: o.gaz, frein: o.frein, volant: o.volant, main: o.main });
 this.conduite.maj(dt);
        c.quaternion.setFromEuler(new T.Euler(this.tangage, this.lacet, 0, 'YXZ')).premultiply(this.conduite.rot);
      } else {
        c.rotation.set(this.tangage, this.lacet, 0);
 if (this.vue !== 'rue' && this.vue !== 'survol') return;
        const v = (this.vue === 'rue' ? 2.6 : 45) * (o.vite ? 2.6 : 1) * dt, s = Math.sin(this.lacet), k = Math.cos(this.lacet);
 const nx = p.x + (-s * o.avant + k * o.cote) * v, nz = p.z + (-k * o.avant - s * o.cote) * v;
        if (this.vue === 'rue') {
   this.marcher(nx, nz);
          p.y = lerp(p.y, this.sol(p.x, p.z, p.y - 1.72).h + 1.72, 1 - Math.exp(-dt * 10));
        } else {
          p.x = nx; p.z = nz;
   p.y += o.monte * v * 0.7;
   const h = this.terrain.hauteur(p.x, p.z);
   p.y = clamp(p.y, h + 4, h + 700);
 }
      }
      if (p.x !== x0 || p.z !== z0) { this.pas.x = p.x - x0; this.pas.z = p.z - z0; }
      this.surveiller();
    }

    // Compteurs et écran de navigation de la voiture
    tableau(dt) {
      if (!this.conduite.actif || !this.hab.texCadrans) return;
      const c = this.conduite, h = this.hab;
      this.tCad = (this.tCad || 0) - dt; this.tGps = (this.tGps || 0) - dt;
      c.temp = this.meteo.etat.temp;
      if (this.tCad < 0) {
        this.tCad = 0.1;
 const i = h.texCadrans.image; O.bord.cadrans(i.getContext('2d'), i.width, i.height, c); h.texCadrans.needsUpdate = true;
        $('allure').textContent = c.kmh + ' km/h';
      }
      if (this.tGps < 0) {
        this.tGps = 0.16;
 const i = h.texGPS.image; O.bord.gps(i.getContext('2d'), i.width, i.height, this.quartier, c, this.lieu); h.texGPS.needsUpdate = true;
      }
    }

    // ---------- Boucle ----------
    image(ms, frame) {
      const dt = clamp((ms - (this.dernier || ms)) / 1000, 0, 0.1);
      this.dernier = ms;
      if (document.hidden && !this.vr) return;
      this.simuler(dt);
      // la carte couvre tout l'écran : inutile de dessiner la 3D derrière
      if (frame) this.dessinerVR(frame); else if (!this.carte.ouverte) this.dessiner();
      this.tic = (this.tic || 0) + dt;
      if (this.tic > 0.4) { this.tic = 0; this.afficherEtat(); }
      if (Date.now() - this.derniereMaj > 300000) this.actualiser();
      if (this.veille && Date.now() > this.veille) { this.veille = null; $('veille').value = '0'; if (this.son.ctx) this.son.ctx.suspend(); this.signaler(t('Son arrêté par la minuterie. Touche le volume pour le relancer.')); }
      this.son.fondu = this.veille ? clamp((this.veille - Date.now()) / 60000, 0, 1) : 1;
      this.son.volume = ($('volume').value / 100) * Math.sqrt(this.son.fondu);
    }

    simuler(dt) {
      const m = this.meteo;
      m.avancer(dt);
      const e = m.etat;
      this.tornade.maj(dt, e, this.camera.position, this.cap, this.ciel);
      m.rafale += this.tornade.souffle;
      this.ctxt.tornade = this.tornade.proche;
      const a = (e.dir + 180) * RAD, hx = Math.sin(a), hz = -Math.cos(a), H = U.uHoule.value, v = m.rafale / 3.6;
      if (H.x * hx + H.y * hz < 0.82) H.set(hx, hz);
      this.repos -= dt;
      if (this.sireneAuto && this.repos < 0 && this.son.ctx && (e.tornade > 0.25 || e.rafales > 130)) { this.repos = 600; this.alarme(); }
      U.uTemps.value = (U.uTemps.value + dt) % 3600;
      U.uVent.value.set(hx * v, hz * v);
      U.uPhase.value += dt * (1.1 + v * 0.09);
      U.uDerive.value.x += hx * v * dt * 0.28; U.uDerive.value.y += hz * v * dt * 0.28;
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
      this.satellite.maj(dt, m);
      const L = this.ciel.regler(e, astres(date, this.lieu.lat, this.lieu.lon), dt, this.ctxt.urbain * this.artif);
      this.ctxt.nuit = L.nuit;
      U.uVille.value = U.uNuit.value * this.artif;
      if (this.place) this.deplacer(dt);
      this.camera.updateMatrixWorld();
      const p = this.camera.position;
      this.gererFoudre(dt, e);
      this.foudre.maj(dt, L.nuit, this.doux);

      // sous un tunnel, ni pluie, ni grêle, ni vent : le son s'étouffe à l'entrée et revient à la sortie
      const couvert = this.conduite.actif ? this.conduite.tunnel : this.vue === 'rue' && this.place && (this.sol(p.x, p.z, p.y - 1.72).ouv || {}).tunnel;
      this.abri = lerp(this.abri, couvert ? 1 : 0, 1 - Math.exp(-dt * 5));
      this.ctxt.tunnel = this.abri;
      const k = 1 - this.abri, ab = this.abri < 0.01 ? e : Object.assign({}, e, { pluie: e.pluie * k, neige: e.neige * k, grele: couvert ? 0 : e.grele, vent: e.vent * (0.2 + 0.8 * k) });

      if (this.place) this.grele.maj(dt, ab, p, this.vue, this.place);
      this.pluie.maj(dt, ab, p, { voiture: 2.3, tente: 1.5, fenetre: 1.2 }[this.vue] || 0.35);
      this.decor.saison(date, this.lieu.lat);
      this.decor.maj(dt, p, m.rafale);
      this.quartier.majDetails(p);
      this.mobilier.maj(p);
      this.quartier.lampesProches(p);
      if (this.quartier.uEcran) this.quartier.uEcran.value = this.ecran;
      this.hab.maj(dt, ab, this.camera, this.lampe);
      this.tableau(dt);
      this.son.maj(dt, ab, m.rafale * (0.2 + 0.8 * k), this.camera, this.ctxt);
      this.son.majMoteur(this.conduite, { route: this.conduite.actif && this.conduite.sol(this.conduite.x, this.conduite.z).route, mouille: U.uMouille.value });
    }

    dessiner(cible) {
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
      this.pFin.rendre(r, cible || null);
    }

    alarme() {
      const p = this.proj, us = p.lat > 24 && p.lat < 50 && p.lon > -125 && p.lon < -66;
      return this.son.sirene(this.environs.sites, this.camera.position, us);
    }
  }

  // les accesseurs n'existent pas dans ces modules : une copie simple suffit
  Object.assign(App.prototype, O.appInterface, O.appVR, O.appRelais);

  try {
    O.app = new App();
  } catch (e) {
    console.error(e);
    const p = $('accueil').querySelector('p');
    O.langue.poser();
    p.textContent = t('Le simulateur n\'a pas pu démarrer : {e}. Il a besoin de WebGL 2 et de l\'accélération matérielle du navigateur.', { e: e.message });
    $('entrer').hidden = true;
  }
})();
