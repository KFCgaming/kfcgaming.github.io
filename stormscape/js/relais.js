// Monde sans fin : en roulant ou en survolant, le décor suivant se construit à côté de l'ancien,
// par petites étapes, puis les deux sont échangés en une image sans que rien ne change de place.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { Projection, pause } = O.util;
  const SEUIL = 300, DEVANT = 260;

  // Copie de travail : ce qu'elle écrit ne touche pas l'original
  const doublure = (o, props) => Object.assign(Object.create(o), props);
  const portant = () => ({ objets: [], add(o) { this.objets.push(o); }, remove(o) { this.objets = this.objets.filter((x) => x !== o); } });

  O.appRelais = {
    surveiller() {
      if (this.relaisEnCours || this.etapeEnCours || !this.place || Date.now() < (this.relaisApres || 0)) return;
      const p = this.camera.position, d = Math.hypot(p.x, p.z);
      if (d < SEUIL) return;
      // inutile si l'on revient vers le centre
      const l = Math.hypot(this.pas.x, this.pas.z);
      if (l < 1e-3 || (this.pas.x * p.x + this.pas.z * p.z) / (l * d) < 0.1) return;
      this.relayer(p.x + this.pas.x / l * DEVANT, p.z + this.pas.z / l * DEVANT);
    },

    async relayer(x, z) {
      // déplacement d'un nombre entier de cases d'herbe : la végétation proche est conservée
      const C = this.decor.pas; x = Math.round(x / C) * C; z = Math.round(z / C) * C;
      const n = this.chargement, annule = () => n !== this.chargement, g = this.proj.versGeo(x, z), proj = new Projection(g.lat, g.lon), v = (value) => ({ value });
      const scene = portant(), ter = this.terrain, qua = this.quartier, mob = this.mobilier;
      this.relaisEnCours = true;
      this.etape(O.t('La suite de la route charge…'));
      try {
 const [d] = await Promise.all([ter.preparer(proj), O.quartierDonnees(proj)]);
        if (annule()) return;
 const t2 = doublure(ter, { scene, maille: null, uMasque: v(ter.noir), uMasqueOk: v(0), uCar: v(ter.noir), uVilC: v(new T.Vector2()) });
        await t2.installer(d, true, true);
 const vide = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); vide.needsUpdate = true;
        const q2 = doublure(qua, { scene, terrain: t2, groupe: null, mBat: null, maillesArbres: null, uCar: v(vide) }), m2 = doublure(mob, { terrain: t2, quartier: q2 });
        q2.surRues = (routes) => m2.garnir(routes);
 await pause();
        const ok = await q2.charger(proj, annule, true);
        // les grandes images partent vers la carte graphique une par une
        if (ok) for (const t of [t2.texLoin, t2.texPres, t2.uMasque.value, q2.uCar.value]) { await pause(); this.rendu.initTexture(t); }
 await pause();
        if (!ok || annule()) { t2.detruire(true); q2.detruire(); return; }

        // ---------- Échange, sans rendre la main ----------
        const garde = { scene: this.scene };
        this.decaler(x, t2.altitude - ter.altitude, z);
        t2.uVilC.value.copy(ter.uVilC.value);
 const villes = ter.uVilles;
        ter.detruire(true); qua.detruire();
        Object.assign(ter, t2, garde, { uVilles: villes });
        Object.assign(qua, q2, garde, { terrain: ter, surRues: (r) => mob.garnir(r) });
        mob.objets = m2.objets; mob.grille = m2.grille; mob.pos.set(1e9, 0, 0);
        for (const o of scene.objets) this.scene.add(o);
 this.proj = proj;
 qua.montrerBatiments(!qua.sansBat);
        if (this.conduite.actif) mob.degager(this.conduite.x, this.conduite.z, 9);
        this.decor.decaler(x, this.dyRelais, z);
        qua.majDetails(this.camera.position, true);
 this.analyser(); this.compterArbres();

        // le même lieu, un peu plus loin : la météo et le satellite suivent
        this.parcouru = (this.parcouru || 0) + Math.hypot(x, z);
        const l = Object.assign({}, this.lieu, { lat: g.lat, lon: g.lon });
        this.lieu = l;
        if (this.parcouru > 2500) {
          this.parcouru = 0;
   this.environs.charger(proj, annule);
   this.actualiser();
   this.carte.nommer(g.lat, g.lon).then((k) => { if (this.lieu === l && !/;/.test(k.nom)) { Object.assign(l, k); this.afficherLieu(); } });
 }
      } catch (e) {
        console.warn('Relais', e.message);
 if (!annule()) this.signaler(O.t('Impossible de charger la suite de la route.'));
 this.relaisApres = Date.now() + 45000;
      } finally {
        this.relaisEnCours = false;
        if (!annule()) this.etape('');
      }
    },

    // Change l'origine du repère : tout ce qui est en coordonnées locales recule d'autant
    decaler(dx, dy, dz) {
      const c = this.ciel.u, t = this.terrain;
      this.dyRelais = dy;
      const p = this.camera.position; p.x -= dx; p.y -= dy; p.z -= dz;
      if (this.place) { this.place.x -= dx; this.place.y -= dy; this.place.z -= dz; }
      const v = this.conduite; v.x -= dx; v.y -= dy; v.z -= dz;
      c.uDefile.value.x -= dx; c.uDefile.value.y -= dz;
      c.uSatDer.value.x -= dx; c.uSatDer.value.y -= dz;
      this.satellite.decaler(dx, dz);
      t.uVilC.value.x -= dx; t.uVilC.value.y -= dz;
      this.environs.decaler(dx, dz);
      for (const o of [...this.reelle.file, ...this.radar.cellules]) { o.x -= dx; o.z -= dz; }
      this.tornade.pos.x -= dx; this.tornade.pos.z -= dz;
      if (this.tornade.but) { this.tornade.but.x -= dx; this.tornade.but.z -= dz; }
      this.foudre.actifs = []; this.grele.vider();
    }
  };
})();
