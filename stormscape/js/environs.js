// Autour du lieu : vraies zones habitées (lumières lointaines), casernes et sirènes, alertes officielles.
(function () {
  'use strict';
  const O = window.Orage;
  const { chargerJSON } = O.util;
  const SERVEURS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
  const DEMI = 9000;
  O.cyclones = [];

  class Environs {
    constructor(terrain) { this.terrain = terrain; this.sites = []; this.etat = ''; this.al = null; }

    get texte() {
      const r = this.al; if (!r) return '';
      return [r.tornade && O.t('Alerte tornade officielle en cours ici'), r.cyclone && O.t('Cyclone {n} à {d} km', { n: r.cyclone.nom, d: Math.round(r.cyclone.d) })].filter(Boolean).join('. ');
    }

    decaler(dx, dz) { for (const s of this.sites) { s.x -= dx; s.z -= dz; s.d = Math.hypot(s.x, s.z); } }

    async charger(proj, annule) {
      this.sites = [];
      this.etat = 'chargement';
      const a = (r) => `(around:${r},${proj.lat.toFixed(5)},${proj.lon.toFixed(5)})`, L = '["landuse"~"^(residential|commercial|industrial|retail)$"]';
      const q = `[out:json][timeout:25];(node["amenity"="fire_station"]${a(5000)};way["amenity"="fire_station"]${a(5000)};node["emergency"="siren"]${a(5000)};);out center 40;(way${L}${a(8500)};relation${L}${a(8500)};);out geom 5000;`;
      let el = null;
      for (const s of SERVEURS) {
 try {
          el = (await chargerJSON(s, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }, 30000)).elements;
   break;
        } catch (e) { /* serveur suivant */ }
        if (annule()) return;
      }
      if (annule()) return;
      if (!el) { this.etat = 'indisponible'; return; }
      const c = document.createElement('canvas'), n = (c.width = c.height = 1024), x = c.getContext('2d');
      x.fillRect(0, 0, n, n);
      x.fillStyle = '#fff';
      for (const e of el) {
        const t = e.tags || {};
 if (t.amenity === 'fire_station' || t.emergency === 'siren') {
          const p = proj.versLocal(e.lat || e.center.lat, e.lon || e.center.lon);
          this.sites.push({ x: p.x, z: p.z, d: Math.hypot(p.x, p.z), nom: t.name || (t.emergency ? 'sirène' : 'caserne de pompiers') });
   continue;
 }
        const g = e.geometry ? [e.geometry] : (e.members || []).filter((m) => m.geometry && m.role !== 'inner').map((m) => m.geometry);
 for (const l of g) {
          x.beginPath();
   for (const p of l) { if (!p) continue; const o = proj.versLocal(p.lat, p.lon); x.lineTo((o.x / DEMI + 1) * n / 2, (o.z / DEMI + 1) * n / 2); }
   x.fill();
 }
      }
      this.sites.sort((u, v) => u.d - v.d);
      this.terrain.poserVilles(c);
      this.etat = 'chargé';
    }

    // Alertes tornade du NWS (États-Unis) et cyclones en cours dans le monde (GDACS)
    async alertes(proj) {
      const r = { tornade: false, cyclone: null };
      const nws = async () => {
        if (proj.lon > -64 || proj.lat < 17 || proj.lat > 72) return;
        const j = await chargerJSON(`https://api.weather.gov/alerts/active?point=${proj.lat.toFixed(4)},${proj.lon.toFixed(4)}`);
        r.tornade = (j.features || []).some((f) => f.properties.event === 'Tornado Warning');
      };
      const gdacs = async () => {
        const jour = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
        const j = await chargerJSON(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC&fromDate=${jour(-10)}&toDate=${jour(1)}&alertlevel=Green;Orange;Red`, {}, 30000);
        O.cyclones = (j.features || []).filter((f) => f.geometry?.type === 'Point' && f.properties.eventtype === 'TC' && String(f.properties.iscurrent) === 'true')
   .map((f) => ({ nom: f.properties.eventname || f.properties.name, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], vent: Math.round(f.properties.severitydata?.severity || 0) }));
        for (const c of O.cyclones) {
   const p = proj.versLocal(c.lat, c.lon), d = Math.hypot(p.x, p.z) / 1000;
   if (d < 600 && (!r.cyclone || d < r.cyclone.d)) r.cyclone = { ...c, d };
        }
      };
      await Promise.all([nws().catch(() => {}), gdacs().catch(() => {})]);
      this.al = r;
      return r;
    }
  }

  O.Environs = Environs;
})();
