// Carte météo mondiale : radar de pluie animé, nuages, foudre, température et vent.
// Un clic sur la carte montre la météo du point et permet de s'y rendre.
(function () {
  'use strict';
  const O = window.Orage;
  const { chargerJSON } = O.util;
  const $ = (id) => document.getElementById(id);
  const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_';
  const WMS = 'https://view.eumetsat.int/geoserver/wms';
  const IMAGES = 7; // une heure de radar, une image toutes les 10 minutes
  const MAX_POINTS = 30;
  const virgule = (x, d) => O.langue.nombre(x, d), t = O.t;

  class Carte {
    // aller(lieu) : appelé quand l'utilisateur choisit un point
    constructor(aller) {
      this.aller = aller;
      this.ouverte = false;
      this.m = null;
      this.images = [];
      this.rang = 0;
      this.releves = new Map();
      this.apercu = 0;
      $('fermerCarte').addEventListener('click', () => this.fermer());
      $('carte').addEventListener('keydown', (e) => { if (e.key === 'Escape') this.fermer(); });
      document.querySelectorAll('[data-couche]').forEach((c) => c.addEventListener('change', () => this.basculer(c.dataset.couche, c.checked)));
      $('instant').addEventListener('input', () => { this.pause(); this.montrer(+$('instant').value); });
      $('lecture').addEventListener('click', () => (this.minuteur ? this.pause() : this.jouer()));
      $('rechercheCarte').addEventListener('submit', (e) => { e.preventDefault(); this.chercher($('villeCarte').value.trim()); });
    }

    ouvrir(lieu) {
      if (!window.L) return false;
      this.ouverte = true;
      this.retour = document.activeElement;
      $('carte').hidden = false;
      if (!this.m) this.creer(lieu);
      this.m.invalidateSize();
      this.m.setView([lieu.lat, lieu.lon], Math.max(this.m.getZoom(), 6), { animate: false });
      this.ici.setLatLng([lieu.lat, lieu.lon]);
      this.montrerCyclones();
      this.chargerRadar();
      this.rafraichir = setInterval(() => this.chargerRadar(), 300000);
      $('fermerCarte').focus();
      return true;
    }

    montrerCyclones() {
      const L = window.L;
      if (!this.cyclones) this.cyclones = L.layerGroup().addTo(this.m);
      this.cyclones.clearLayers();
      for (const c of O.cyclones || []) {
        const bulle = document.createElement('span');
 bulle.textContent = `Cyclone ${c.nom}${c.vent ? `, ${c.vent} km/h` : ''}`;
        L.circleMarker([c.lat, c.lon], { radius: 13, color: '#ff5a4a', weight: 3, fillOpacity: 0.2, bubblingMouseEvents: true }).bindTooltip(bulle, { permanent: true, direction: 'right' }).addTo(this.cyclones);
      }
    }

    fermer() {
      this.ouverte = false;
      this.pause();
      clearInterval(this.rafraichir);
      this.m.closePopup();
      $('carte').hidden = true;
      if (this.retour) this.retour.focus();
    }

    creer(lieu) {
      const L = window.L;
      const m = (this.m = L.map('fondCarte', { minZoom: 3, maxZoom: 13, zoomControl: false, worldCopyJump: true, maxBounds: [[-84, -100000], [84, 100000]] }).setView([lieu.lat, lieu.lon], 6));
      L.control.zoom({ position: 'bottomright', zoomInTitle: t('Zoomer'), zoomOutTitle: t('Dézoomer') }).addTo(m);
      m.attributionControl.setPrefix('Leaflet');
      [['nuages', 250], ['radar', 300], ['foudre', 350], ['noms', 450]].forEach(([n, z]) => {
        const p = m.createPane(n);
        p.style.zIndex = z;
        p.style.pointerEvents = 'none';
      });
      L.tileLayer(ESRI + 'Base/MapServer/tile/{z}/{y}/{x}', { attribution: t('Fond Esri') }).addTo(m);
      L.tileLayer(ESRI + 'Reference/MapServer/tile/{z}/{y}/{x}', { pane: 'noms' }).addTo(m);
      const wms = (layers, pane, opacity) => L.tileLayer.wms(WMS, { layers, pane, opacity, format: 'image/png', transparent: true, version: '1.3.0', attribution: 'EUMETSAT' });
      this.couches = {
        nuages: wms('mumi:worldcloudmap_ir108', 'nuages', 0.45),
 foudre: wms('mtg_fd:li_afa', 'foudre', 0.95),
 radar: L.layerGroup(),
        mesures: L.layerGroup()
      };
      document.querySelectorAll('[data-couche]').forEach((c) => { if (c.checked) this.couches[c.dataset.couche].addTo(m); });
      this.ici = L.circleMarker([lieu.lat, lieu.lon], { radius: 8, color: '#f2c14e', weight: 3, fillOpacity: 0.25, interactive: false }).addTo(m);
      m.on('click', (e) => this.montrerPoint(e.latlng));
      m.on('moveend', () => { clearTimeout(this.attente); this.attente = setTimeout(() => this.chargerMesures(), 500); });
      this.chargerMesures();
    }

    basculer(nom, oui) {
      if (!this.m) return;
      if (oui) this.couches[nom].addTo(this.m); else this.couches[nom].remove();
      if (nom === 'mesures' && oui) this.chargerMesures();
      if (nom === 'radar') { if (!oui) this.pause(); $('temporel').hidden = !oui; }
    }

    // ---------- Radar ----------
    async chargerRadar() {
      try {
 const d = await chargerJSON('https://api.rainviewer.com/public/weather-maps.json');
        const liste = d.radar.past.slice(-IMAGES);
        if (this.images.length && this.images[this.images.length - 1].time === liste[liste.length - 1].time) return;
        this.couches.radar.clearLayers();
        this.images = liste.map((f) => ({ time: f.time, url: `${d.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, couche: null }));
 $('instant').max = this.images.length - 1;
        this.montrer(this.images.length - 1);
 $('lecture').disabled = false;
      } catch (e) {
        $('heureRadar').textContent = t('Radar indisponible');
        $('lecture').disabled = true;
      }
    }

    montrer(i) {
      const f = this.images[i];
      if (!f) return;
      if (!f.couche) {
        // le radar n'existe pas au-delà du zoom 7 : il est agrandi ensuite
        f.couche = window.L.tileLayer(f.url, { pane: 'radar', opacity: 0, maxNativeZoom: 7, attribution: 'Radar RainViewer' });
 this.couches.radar.addLayer(f.couche);
      }
      this.rang = i;
      this.images.forEach((x, k) => { if (x.couche) x.couche.setOpacity(k === i ? 0.8 : 0); });
      $('instant').value = i;
      $('heureRadar').textContent = new Date(f.time * 1000).toLocaleTimeString(O.langue.region, { hour: '2-digit', minute: '2-digit' });
    }

    jouer() {
      $('lecture').textContent = t('Pause');
      this.minuteur = setInterval(() => this.montrer((this.rang + 1) % this.images.length), 750);
    }

    pause() {
      clearInterval(this.minuteur);
      this.minuteur = null;
      $('lecture').textContent = t('Lecture');
    }

    // ---------- Température et vent ----------
    async chargerMesures() {
      const m = this.m, L = window.L;
      if (!this.ouverte || !m.hasLayer(this.couches.mesures)) return;
      const z = m.getZoom(), b = m.getBounds(), pas = (360 / Math.pow(2, z)) * 0.62;
      const pasLat = pas * Math.max(0.3, Math.cos(m.getCenter().lat * O.util.RAD)) * 0.8;
      // grille calée sur des degrés fixes : en glissant, les points connus resservent
      const k = Math.max(1, Math.round(pasLat / pas * 10)) / 10 * pas;
      const pts = [];
      for (let la = Math.ceil(b.getSouth() / k) * k; la < b.getNorth(); la += k) {
 for (let lo = Math.ceil(b.getWest() / pas) * pas; lo < b.getEast(); lo += pas) if (Math.abs(la) < 84) pts.push({ la, lo, cle: z + '/' + la.toFixed(3) + '/' + (((lo + 540) % 360) - 180).toFixed(3) });
      }
      const c = m.getCenter();
      pts.sort((p, q) => Math.hypot(p.la - c.lat, p.lo - c.lng) - Math.hypot(q.la - c.lat, q.lo - c.lng));
      pts.length = Math.min(pts.length, MAX_POINTS);
      const t = Date.now(), manque = pts.filter((p) => !(this.releves.get(p.cle) && t - this.releves.get(p.cle).t < 600000));
      if (manque.length) {
 try {
          const j = await chargerJSON('https://api.open-meteo.com/v1/forecast?latitude=' + manque.map((p) => p.la.toFixed(3)).join(',') +
     '&longitude=' + manque.map((p) => (((p.lo + 540) % 360) - 180).toFixed(3)).join(',') + '&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m');
   (Array.isArray(j) ? j : [j]).forEach((r, i) => this.releves.set(manque[i].cle, { t, d: r.current }));
        } catch (e) { /* les points déjà connus restent affichés */ }
      }
      if (this.m.getZoom() !== z) return;
      if (this.releves.size > 1500) this.releves.clear();
      this.couches.mesures.clearLayers();
      for (const p of pts) {
        const r = this.releves.get(p.cle);
 if (!r) continue;
        const d = r.d, sens = Math.round(d.wind_direction_10m + 180);
 L.marker([p.la, p.lo], {
   interactive: false, keyboard: false,
   icon: L.divIcon({
     className: 'releve', iconSize: [64, 40],
     html: `<b>${Math.round(d.temperature_2m)}°</b><span><svg viewBox="0 0 12 12" style="transform:rotate(${sens}deg)"><path d="M6 1 10 11 6 8.5 2 11Z"/></svg>${Math.round(d.wind_speed_10m)}</span>`
   })
 }).addTo(this.couches.mesures);
      }
    }

    // ---------- Choix d'un lieu ----------
    async nommer(lat, lon) {
      try {
 const j = await chargerJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=${O.langue.code}&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`, {}, 8000);
        const a = j.address || {}, nom = a.city || a.town || a.village || a.municipality || a.county || a.state || j.name;
        if (nom) return { nom, detail: [a.state !== nom && a.state, a.country].filter(Boolean).join(', ') };
      } catch (e) { /* en mer ou service injoignable */ }
      return { nom: `${virgule(lat, 2)} ; ${virgule(lon, 2)}`, detail: t('Point choisi sur la carte') };
    }

    async montrerPoint(pos, connu) {
      const n = ++this.apercu, w = pos.wrap(), L = window.L;
      const boite = document.createElement('div'), titre = document.createElement('strong'), detail = document.createElement('small'), texte = document.createElement('p'), b = document.createElement('button');
      boite.className = 'apercu';
      titre.textContent = connu ? connu.nom : t('Recherche du lieu…');
      detail.textContent = connu ? connu.detail : '';
      texte.textContent = t('Chargement de la météo…');
      b.type = 'button';
      b.textContent = t('Aller ici en 3D');
      let lieu = connu || null;
      b.addEventListener('click', () => {
 const l = lieu || { nom: `${virgule(w.lat, 2)} ; ${virgule(w.lng, 2)}`, detail: t('Point choisi sur la carte') };
        this.fermer();
        this.aller({ nom: l.nom, detail: l.detail, lat: w.lat, lon: w.lng });
      });
      boite.append(titre, detail, texte, b);
      L.popup({ minWidth: 210 }).setLatLng(pos).setContent(boite).openOn(this.m);
      const nom = connu ? null : this.nommer(w.lat, w.lng).then((l) => { lieu = l; if (n === this.apercu) { titre.textContent = l.nom; detail.textContent = l.detail; } });
      try {
        const j = await chargerJSON(`https://api.open-meteo.com/v1/forecast?latitude=${w.lat.toFixed(4)}&longitude=${w.lng.toFixed(4)}&current=temperature_2m,weather_code,rain,showers,wind_speed_10m,wind_gusts_10m,cloud_cover`);
        const c = j.current, pluie = (c.rain + c.showers) * 3600 / (c.interval || 900);
 texte.textContent = t('{c}, {t} °C. Pluie {p} mm/h, vent {v} km/h, rafales {r} km/h.', { c: t(O.meteo.LIBELLES[c.weather_code] || 'Conditions variables'), t: virgule(c.temperature_2m), p: virgule(pluie, 1), v: virgule(c.wind_speed_10m), r: virgule(c.wind_gusts_10m) });
      } catch (e) {
 texte.textContent = t('Météo indisponible pour ce point.');
      }
      await nom;
    }

    async chercher(q) {
      if (!q) return;
      const info = $('infoCarte');
      info.textContent = '';
      try {
        const r = await O.meteo.chercherVille(q);
 if (!r.length) { info.textContent = t('Aucune ville trouvée.'); return; }
        const p = window.L.latLng(r[0].lat, r[0].lon);
        this.m.setView(p, 8);
        this.montrerPoint(p, r[0]);
      } catch (e) { info.textContent = t('Recherche impossible.'); }
    }
  }

  O.Carte = Carte;
})();
