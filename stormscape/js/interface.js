// Interface : cinq rubriques, un seul panneau à la fois, état du temps toujours lisible.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp, astres } = O.util;
  const t = O.t, n = (x, d) => O.langue.nombre(x, d);
  const $ = (id) => document.getElementById(id);
  const TITRES = { lieu: 'Lieu', meteo: 'Météo', heure: 'Heure', son: 'Son', affichage: 'Affichage' };
  const CONSEILS = [['Annecy', 'France', 45.8992, 6.1294], ['Monaco', '', 43.7384, 7.4246], ['Tokyo', 'Japan', 35.6595, 139.7005], ['Singapore', '', 1.2838, 103.8591], ['New York', 'USA', 40.7536, -73.9832], ['Miami', 'USA', 25.7743, -80.1902], ['Hong Kong', '', 22.2803, 114.1588], ['Reykjavik', 'Iceland', 64.1466, -21.9426]];
  const lireStock = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const ecrireStock = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage bloqué */ } };
  const heureTexte = (h) => Math.floor(h) + (O.langue.code === 'fr' ? ' h ' : ':') + String(Math.round((h % 1) * 60)).padStart(2, '0');

  O.stock = { lire: lireStock, ecrire: ecrireStock };
  O.appInterface = {
    etape(x) { this.etapeEnCours = !!x; $('etape').textContent = x; $('etape').hidden = !x; },
    signaler(x) { $('avis').textContent = x; $('avis').hidden = false; clearTimeout(this.tAvis); this.tAvis = setTimeout(() => { $('avis').hidden = true; }, 7000); },
    masquer(oui) { document.body.classList.toggle('nu', oui); if (oui) this.ouvrirPanneau(null); },
    basculer(id) { const e = $(id); if (e.closest('.choix').hidden) return; e.checked = !e.checked; e.dispatchEvent(new Event('change')); },

    ouvrirPanneau(nom) {
      this.panneau = nom || null;
      $('panneau').hidden = !nom;
      document.body.classList.toggle('ouvert', !!nom);
      document.querySelectorAll('[data-panneau]').forEach((e) => { e.hidden = e.dataset.panneau !== nom; });
      document.querySelectorAll('[data-onglet]').forEach((e) => e.setAttribute('aria-expanded', e.dataset.onglet === nom));
      if (nom) { $('titrePanneau').textContent = t(TITRES[nom]); $('panneau').scrollTop = 0; }
    },

    afficherLieu() {
      const l = this.lieu;
      $('lieu').textContent = l.nom;
      $('detail').textContent = l.detail || '';
    },

    retenirLieu(l) {
      const s = [l, ...(lireStock('stormscape.recents') || []).filter((x) => x.nom !== l.nom)].slice(0, 6);
      ecrireStock('stormscape.recents', s);
      ecrireStock('orage.lieu', l);
      this.listerRecents();
    },
    boutonLieu(v) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = v.nom;
      if (v.detail) { const s = document.createElement('small'); s.textContent = v.detail; b.append(s); }
      b.addEventListener('click', () => { $('resultats').replaceChildren(); $('ville').value = ''; this.changerLieu(v); });
      return b;
    },
    listerRecents() {
      const l = (lireStock('stormscape.recents') || []).filter((x) => x.nom !== this.lieu.nom).slice(0, 5);
      $('recents').replaceChildren(...l.map((v) => this.boutonLieu(v)));
      $('blocRecents').hidden = !l.length;
    },

    afficherEtat() {
      const m = this.meteo, e = m.etat, r = this.reelle, direct = m.mode === 'reelle' && m.echeance === 0;
      $('temps').textContent = `${n(e.temp).replace('-0', '0')} °C, ${m.libelle}`;
      $('mesures').textContent = [e.neige > 0.05 ? `${t('neige')} ${n(e.neige, 1)} cm/h` : `${t('pluie')} ${n(e.pluie, 1)} mm/h`, `${t('vent')} ${n(e.vent)} km/h`, `${t('rafales')} ${n(Math.max(e.rafales, e.vent))} km/h`].join(', ');
      let f = t('Foudre simulée');
      if (direct && r.etat === 'active') f = r.nombre ? t('Foudre en direct : activité à {d} km', { d: Math.round(r.proche / 1000) }) : t('Foudre en direct : rien à moins de 90 km');
      else if (direct && r.etat === 'radar') f = r.nombre ? t('Foudre placée sur les vraies cellules orageuses, la plus proche à {d} km', { d: Math.round(r.proche / 1000) }) : t('Aucune cellule orageuse à moins de 90 km');
      $('foudre').textContent = f;
      $('journal').textContent = Date.now() - (this.tJournal || 0) < 12000 ? this.journal : '';
      const src = m.mode !== 'reelle' ? [] : [...((m.reel && m.reel.sources) || []), direct && this.radar.pluie !== null && 'RainViewer', direct && this.satellite.voulu && this.satellite.pret && this.satellite.nom, direct && r.etat === 'active' && 'EUMETSAT MTG'].filter(Boolean);
      $('sources').textContent = src.join(', ').replace(/(\d+) modèles/, O.langue.code === 'fr' ? '$1 modèles' : '$1 models') || t('Réglage manuel');
      const s = this.environs.sites[0], sonne = this.son.sirenes.length > 0;
      $('alerte').textContent = [m.mode === 'reelle' && this.environs.texte, e.tornade > 0.05 && t('Tornade à {d} m', { d: Math.round(this.tornade.distance / 10) * 10 }), sonne && s && t('Sirène : {n}, à {d} km', { n: t(s.nom), d: n(s.d / 1000, 1) })].filter(Boolean).join('. ');
      $('sirene').textContent = sonne ? t('Arrêter la sirène') : t('Faire sonner la sirène');
    },

    // Soleil assez bas, regard à l'opposé : conditions d'un arc-en-ciel
    viserArc(jour) {
      jour('heure');
      const s = () => astres(this.heure(), this.lieu.lat, this.lieu.lon).soleil;
      for (let h = 12.5; h < 23; h += 0.25) { this.jour.heure = h; if (s().y < 0.36) break; }
      $('heure').value = this.jour.heure; $('vHeure').textContent = heureTexte(this.jour.heure);
      this.lacet = Math.atan2(s().x, s().z) - (this.conduite.actif ? this.conduite.cap : 0);
      this.tangage = 0.28;
    },

    interface() {
      const clic = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => f(b)));
      const sur = (id, ev, f) => $(id).addEventListener(ev, f);
      const presser = (attr, v) => document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', x.dataset[attr] === v));
      const mode = (v) => { this.meteo.mode = v; presser('mode', v); document.querySelectorAll('[data-pour]').forEach((x) => { x.hidden = x.dataset.pour !== v; }); };
      const jour = (v) => { this.jour.mode = v; presser('jour', v); $('ligneHeure').hidden = v !== 'heure'; $('aideHeure').hidden = v !== 'auto'; };
      clic('[data-mode]', (b) => mode(b.dataset.mode));
      clic('[data-jour]', (b) => jour(b.dataset.jour));
      clic('[data-vue]', (b) => this.choisirVue(b.dataset.vue));
      clic('[data-onglet]', (b) => this.ouvrirPanneau(this.panneau === b.dataset.onglet ? null : b.dataset.onglet));
      sur('fermerPanneau', 'click', () => this.ouvrirPanneau(null));
      sur('cacher', 'click', () => this.masquer(true));
      sur('montrer', 'click', () => this.masquer(false));

      // ---------- Météo ----------
      const C = [['pluie', 'Pluie', 0, 150, 0.5, 'mm/h'], ['orage', 'Orage', 0, 1, 0.01, ''], ['vent', 'Vent', 0, 250, 1, 'km/h'], ['rafales', 'Rafales', 0, 320, 1, 'km/h'], ['dir', 'Direction', 0, 359, 1, '°'],
 ['nuages', 'Nuages', 0, 100, 1, '%'], ['visibilite', 'Visibilité', 50, 40000, 50, 'm'], ['neige', 'Neige', 0, 8, 0.1, 'cm/h'], ['grele', 'Grêle', 0, 1, 0.01, ''], ['tornade', 'Tornade', 0, 1, 0.01, ''], ['temp', 'Température', -20, 42, 1, '°C']];
      const voirs = C.map(([k, nom, a, b, p, un]) => {
        const l = document.createElement('label'), s = document.createElement('span'), o = document.createElement('output'), i = document.createElement('input');
 l.className = 'curseur'; s.dataset.t = nom; Object.assign(i, { type: 'range', min: a, max: b, step: p });
        const voir = () => { const v = this.meteo.manuel[k]; i.value = v; o.textContent = un ? `${n(v, v % 1 ? 1 : 0)} ${un}` : `${Math.round(v * 100)} %`; };
        i.addEventListener('input', () => { this.meteo.manuel[k] = +i.value; voir(); });
 l.append(s, o, i); $('curseurs').append(l);
        return voir;
      });
      for (const [k, a] of Object.entries(O.meteo.AMBIANCES)) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.t = a.nom;
 b.addEventListener('click', () => {
 this.meteo.ambiance(k); voirs.forEach((f) => f());
   document.querySelectorAll('#ambiances button').forEach((x) => x.setAttribute('aria-pressed', x === b));
          if (a.nuit) jour('nuit'); if (a.arc) this.viserArc(jour);
        });
 $('ambiances').append(b);
      }
      const ech = () => { const h = +$('echeance').value; this.meteo.echeance = h; $('vEcheance').textContent = h ? t('dans {n} h', { n: h }) : t('maintenant'); };
      const direct = () => { mode('reelle'); $('echeance').value = 0; ech(); };
      sur('echeance', 'input', ech);
      sur('satellite', 'change', () => { this.satellite.voulu = $('satellite').checked; });
      sur('scenario', 'change', () => this.meteo.choisirScenario($('scenario').value));
      sur('vitesse', 'input', () => { this.meteo.vitesse = +$('vitesse').value; $('vVitesse').textContent = '× ' + $('vitesse').value; });
      sur('declencher', 'click', () => this.declencher());
      const hh = () => { this.jour.heure = +$('heure').value; $('vHeure').textContent = heureTexte(this.jour.heure); };
      sur('heure', 'input', hh);

      // ---------- Lieu ----------
      const aller = (l) => { direct(); this.changerLieu(l); };
      $('conseils').append(...CONSEILS.map(([nom, detail, lat, lon]) => { const b = this.boutonLieu({ nom, detail, lat, lon }); if (b.lastElementChild) b.lastElementChild.remove(); return b; }));
      sur('recherche', 'submit', async (ev) => {
        ev.preventDefault();
 const q = $('ville').value.trim(); if (!q) return;
        try {
   const r = await O.meteo.chercherVille(q);
          $('resultats').replaceChildren(...r.map((v) => this.boutonLieu(v)));
   if (!r.length) this.signaler(t('Aucune ville trouvée pour « {q} ».', { q }));
        } catch (e) { this.signaler(t('Recherche impossible : {e}', { e: e.message })); }
      });
      sur('chasse', 'click', async () => {
        this.signaler(t('Recherche d\'un orage en cours…'));
        try {
          const r = await O.meteo.trouverOrage(); if (!r) return this.signaler(t('Ni orage ni pluie dans les villes suivies.'));
   r.detail = '';
   aller(r);
   this.signaler(t(r.orage ? 'Orage en cours à {n}.' : 'Pas d\'orage dans les villes suivies. La plus forte pluie est à {n}.', { n: r.nom }));
        } catch (e) { this.signaler(t('Recherche impossible : {e}', { e: e.message })); }
      });
      sur('position', 'click', () => {
        if (!navigator.geolocation) return this.signaler(t('Position indisponible dans ce navigateur.'));
 navigator.geolocation.getCurrentPosition((p) => this.changerLieu({ nom: t('Ma position'), detail: '', lat: p.coords.latitude, lon: p.coords.longitude }), () => this.signaler(t('Position refusée ou indisponible.')));
      });
      this.carte = new O.Carte(aller);
      sur('ouvrirCarte', 'click', () => { this.cmds.vider(); this.ouvrirPanneau(null); if (!this.carte.ouvrir(this.lieu)) this.signaler(t('La carte n\'a pas pu se charger.')); });

      // ---------- Son ----------
      const vol = () => { $('vVolume').textContent = $('volume').value + ' %'; };
      sur('volume', 'input', () => { vol(); this.son.demarrer(); });
      document.querySelectorAll('[data-mix]').forEach((i) => i.addEventListener('input', () => { this.son.mix[i.dataset.mix] = i.value / 100; i.previousElementSibling.textContent = i.value + ' %'; }));
      sur('styleSon', 'change', () => this.son.choisirStyle($('styleSon').value));
      const perso = () => { const on = !!this.son.n.perso; $('nomPerso').textContent = t(on ? 'actif' : 'aucun'); $('retirerPerso').hidden = !on; };
      sur('sonPerso', 'change', async () => {
        const f = $('sonPerso').files[0]; if (!f) return;
        try { await this.son.chargerPerso(f); } catch (e) { this.signaler(t('Fichier audio inutilisable : {e}', { e: e.message })); }
        perso();
      });
      sur('retirerPerso', 'click', () => { this.son.retirerPerso(); $('sonPerso').value = ''; perso(); });
      sur('veille', 'change', () => { const v = +$('veille').value; this.veille = v ? Date.now() + v * 60000 : null; });
      sur('sireneAuto', 'change', () => { this.sireneAuto = $('sireneAuto').checked; if (!this.sireneAuto) this.son.arreterSirene(); });
      sur('sirene', 'click', async () => {
        if (this.son.sirenes.length) { this.son.arreterSirene(); return; }
        await this.son.demarrer();
        if (!this.environs.sites.length) this.signaler(t(this.environs.etat === 'chargement' ? 'Recherche des casernes en cours, réessaie dans quelques secondes.' : 'Ni caserne ni sirène connue à moins de 5 km.'));
        else this.alarme();
      });

      // ---------- Affichage ----------
      const coche = (id, f) => sur(id, 'change', () => f($(id).checked));
      $('doux').checked = this.doux; coche('doux', (v) => { this.doux = v; });
      coche('essuie', (v) => { this.hab.essuie = v; });
      coche('lampe', (v) => { this.lampe = v; });
      coche('phares', (v) => { this.conduite.phares = v; });
      coche('batiments', (v) => { this.quartier.montrerBatiments(v); this.decor.placer(this.decor.exclure); });
      coche('artificielles', (v) => { this.artif = v ? 1 : 0; });
      $('qualite').value = this.qualite;
      sur('qualite', 'change', () => { ecrireStock('stormscape.qualite', $('qualite').value); this.regler($('qualite').value); });
      sur('plein', 'click', () => { const d = document, e = d.documentElement; if (d.fullscreenElement) d.exitFullscreen(); else if (e.requestFullscreen) e.requestFullscreen().catch(() => this.signaler(t('Plein écran refusé par le navigateur.'))); else this.signaler(t('Plein écran refusé par le navigateur.')); });
      sur('photo', 'click', () => {
 this.dessiner();
        $('vue').toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `stormscape-${this.lieu.nom}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
      });
      this.preparerVR($('vr'));
      clic('[data-ouvre-credits]', () => $('credits').showModal());
      sur('fermerCredits', 'click', () => $('credits').close());
      sur('credits', 'click', (e) => { if (e.target === $('credits')) $('credits').close(); });
      document.querySelectorAll('#credits a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });

      // ---------- Langue ----------
      const langue = () => {
        $('langue').value = O.langue.code;
        document.querySelectorAll('[data-langue]').forEach((b) => { b.textContent = O.langue.code === 'fr' ? 'English' : 'Français'; b.lang = O.langue.code === 'fr' ? 'en' : 'fr'; });
        ech(); hh(); perso(); voirs.forEach((f) => f());
        if (this.panneau) $('titrePanneau').textContent = t(TITRES[this.panneau]);
        this.afficherEtat();
      };
      sur('langue', 'change', () => O.langue.choisir($('langue').value));
      clic('[data-langue]', () => O.langue.choisir(O.langue.code === 'fr' ? 'en' : 'fr'));
      O.langue.surChangement(langue);
      O.langue.poser();

      // ---------- Application installable (demande une adresse https ou localhost) ----------
      if (/^http/.test(location.protocol)) {
 const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
        if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Cache hors ligne indisponible :', e.message));
 let demande = null;
        addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); demande = e; $('installer').hidden = false; });
        addEventListener('appinstalled', () => { $('installer').hidden = true; });
        sur('installer', 'click', async () => { if (demande) { demande.prompt(); await demande.userChoice; demande = null; $('installer').hidden = true; } });
      }

      sur('entrer', 'click', async () => {
 $('accueil').hidden = true; $('vue').focus();
        try { await this.son.demarrer(); } catch (e) { this.signaler(t('Son indisponible : {e}', { e: e.message })); }
      });
      mode('reelle'); jour('auto'); langue(); this.listerRecents();
      this.ouvrirPanneau(null);
    }
  };
  O.clampAngle = (a) => clamp(a, -1.45, 1.45);
})();
