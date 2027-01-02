// Observations mondiales : nuages vus par les satellites géostationnaires, pluie vue par les radars.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, smooth, chargerImage, chargerJSON, RAD } = O.util;
  const N = 192, DEMI = 0.75; // pixels, demi-largeur en degrés de latitude
  const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi', EUM = 'https://view.eumetsat.int/geoserver/wms';
  // satellite le mieux placé selon la longitude ; ir = infrarouge, vis = visible (de jour)
  const SAT = [
    { nom: 'Meteosat MTG', de: -38, a: 52, url: EUM, ir: 'mtg_fd:ir105_hrfi', vis: 'mtg_fd:vis06_hrfi' },
    { nom: 'Meteosat IODC', de: 52, a: 88, url: EUM, ir: 'msg_iodc:ir108', vis: 'msg_iodc:vis006' },
    { nom: 'Himawari', de: 88, a: 180, url: GIBS, ir: 'Himawari_AHI_Band13_Clean_Infrared', vis: 'Himawari_AHI_Band3_Red_Visible_1km' },
    { nom: 'Himawari', de: -180, a: -165, url: GIBS, ir: 'Himawari_AHI_Band13_Clean_Infrared', vis: 'Himawari_AHI_Band3_Red_Visible_1km' },
    { nom: 'GOES West', de: -165, a: -108, url: GIBS, ir: 'GOES-West_ABI_Band13_Clean_Infrared', vis: 'GOES-West_ABI_Band2_Red_Visible_1km' },
    { nom: 'GOES East', de: -108, a: -38, url: GIBS, ir: 'GOES-East_ABI_Band13_Clean_Infrared', vis: 'GOES-East_ABI_Band2_Red_Visible_1km' }
  ];

  class Satellite {
    constructor(ciel) {
      this.ciel = ciel;
      this.nom = ''; this.pret = false; this.demande = 0; this.voulu = true;
      const vide = new T.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1); vide.needsUpdate = true;
      Object.assign(ciel.u, { tSat: { value: vide }, uSatZone: { value: new T.Vector4(0, 0, 1, 1) }, uSatDer: { value: new T.Vector2() }, uSat: { value: 0 } });
    }

    oublier() { this.demande++; this.pret = false; this.nom = ''; this.brut = null; }

    async lire(s, couche, b) {
      const im = await chargerImage(`${s.url}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${couche}&STYLES=&CRS=EPSG:4326&BBOX=${b.join(',')}&WIDTH=${N}&HEIGHT=${N}&FORMAT=image/png&_=${Math.floor(Date.now() / 300000)}`, 25000);
      const c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, v = new Float32Array(N * N);
      let plein = 0, mi = 1e9, ma = 0;
      for (let i = 0; i < v.length; i++) {
        const r = d[i * 4], g = d[i * 4 + 1], bl = d[i * 4 + 2], sat = Math.max(r, g, bl) - Math.min(r, g, bl);
 // les palettes réservent la couleur aux sommets très froids : au-delà du blanc
        v[i] = sat > 40 ? 1 + 0.25 * (sat / 255) : (0.3 * r + 0.59 * g + 0.11 * bl) / 255;
        if (d[i * 4 + 3] > 100) plein++;
        mi = Math.min(mi, v[i]); ma = Math.max(ma, v[i]);
      }
      if (plein < N * N * 0.6 || ma - mi < 0.012) throw new Error('image vide');
      return v;
    }

    async actualiser(proj, soleilHaut) {
      const n = ++this.demande, dl = DEMI / Math.cos(proj.lat * RAD), b = [proj.lat - DEMI, proj.lon - dl, proj.lat + DEMI, proj.lon + dl];
      const s = SAT.find((x) => proj.lon >= x.de && proj.lon < x.a) || SAT[0];
      let ir = null, nom = s.nom;
      if (Math.abs(proj.lat) < 68) ir = await this.lire(s, s.ir, b).catch(() => null);
      if (!ir) { ir = await this.lire({ url: EUM }, 'mumi:worldcloudmap_ir108', b).catch(() => null); nom = 'EUMETSAT'; }
      const vis = ir && soleilHaut > 0.28 && nom === s.nom ? await this.lire(s, s.vis, b).catch(() => null) : null;
      if (n !== this.demande) return;
      if (!ir) { this.pret = false; this.nom = ''; return; }
      const a = proj.versLocal(b[2], b[1]), c = proj.versLocal(b[0], b[3]);
      this.ciel.u.uSatZone.value.set(a.x, a.z, c.x - a.x, c.z - a.z);
      this.ciel.u.uSatDer.value.copy(this.ciel.u.uDefile.value);
      this.brut = { ir, vis };
      this.nom = nom;
      this.cale = -1;
      this.pret = true;
    }

    // L'image dit où sont les nuages, la météo dit combien : le seuil est réglé pour que les deux s'accordent
    caler(couv) {
      if (!this.pret || Math.abs(couv - this.cale) < 0.03) return;
      this.cale = couv;
      const { ir, vis } = this.brut, v = new Float32Array(N * N), rang = (t) => { const s = Float32Array.from(t).sort(); return [s[Math.floor(s.length * 0.03)], s[Math.floor(s.length * 0.97)]]; };
      const [i0, i1] = rang(ir), [v0, v1] = vis ? rang(vis) : [0, 1];
      for (let i = 0; i < v.length; i++) { const a = (ir[i] - i0) / Math.max(i1 - i0, 0.03); v[i] = vis ? a * 0.45 + 0.55 * (vis[i] - v0) / Math.max(v1 - v0, 0.03) : a; }
      const tri = Float32Array.from(v).sort(), seuil = tri[Math.floor(clamp(1 - couv, 0.002, 0.998) * (tri.length - 1))], d = new Uint8Array(N * N * 4);
      // une scène uniforme ne dit rien de la répartition : on garde alors la couverture moyenne
      const contraste = smooth(0.03, 0.12, i1 - i0);
      for (let i = 0; i < v.length; i++) { const c = smooth(seuil - 0.16, seuil + 0.2, v[i]); d[i * 4] = 255 * (couv + (c - couv) * contraste); d[i * 4 + 1] = 255 * clamp(ir[i], 0, 1); d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; }
      const t = new T.DataTexture(d, N, N); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
      this.ciel.u.tSat.value.dispose();
      this.ciel.u.tSat.value = t;
    }

    maj(dt, meteo) {
      const on = this.voulu && this.pret && meteo.mode === 'reelle' && meteo.echeance === 0, u = this.ciel.u.uSat;
      if (on) this.caler(Math.round(clamp(meteo.etat.nuages / 100, 0, 1) * 25) / 25);
      u.value += ((on ? 1 : 0) - u.value) * (1 - Math.exp(-dt / 2));
    }

    decaler(dx, dz) { const z = this.ciel.u.uSatZone.value; z.x -= dx; z.y -= dz; }
  }

  // ---------- Radar de pluie mondial (RainViewer) ----------
  const PALETTE = [[136, 221, 238, 14], [0, 153, 204, 24], [0, 119, 170, 28], [0, 85, 136, 32], [255, 238, 0, 37], [255, 170, 0, 42], [255, 119, 0, 45], [255, 68, 0, 48], [193, 0, 0, 53], [255, 170, 255, 60]];
  class Radar {
    constructor() { this.oublier(); }
    oublier() { this.pluie = null; this.cellules = []; this.demande = (this.demande || 0) + 1; }

    async actualiser(proj) {
      const n = ++this.demande, j = await chargerJSON('https://api.rainviewer.com/public/weather-maps.json'), f = j.radar.past[j.radar.past.length - 1];
      const g = proj.grille(7, 3), c = document.createElement('canvas'); c.width = c.height = 768;
      const x = c.getContext('2d', { willReadFrequently: true });
      let ok = 0;
      await Promise.all(Array.from({ length: 9 }, (_, k) => { const i = k % 3, q = Math.floor(k / 3), tx = (((g.x0 + i) % g.total) + g.total) % g.total; return chargerImage(`${j.host}${f.path}/256/7/${tx}/${g.y0 + q}/2/0_0.png`).then((im) => { x.drawImage(im, i * 256, q * 256); ok++; }).catch(() => {}); }));
      if (n !== this.demande || !ok) return;
      const d = x.getImageData(0, 0, 768, 768).data, m = g.cote / 768, cel = [];
      let pres = 0, nb = 0, echos = 0;
      for (let b = 0; b < 768; b++) for (let a = 0; a < 768; a++) {
        const k = (b * 768 + a) * 4;
 if (d[k + 3] < 100) continue;
 const px = g.minX + (a + 0.5) * m, pz = g.minZ + (b + 0.5) * m, r = Math.hypot(px, pz);
        if (r > 95000) continue;
        echos++;
 let best = 1e9, dbz = 0;
        for (const p of PALETTE) { const e = (p[0] - d[k]) ** 2 + (p[1] - d[k + 1]) ** 2 + (p[2] - d[k + 2]) ** 2; if (e < best) { best = e; dbz = p[3]; } }
        if (r < 2200) { pres += Math.pow(Math.pow(10, dbz / 10) / 200, 0.625); }
 if (dbz >= 42) cel.push({ x: px, z: pz, d: r, dbz });
      }
      for (let b = -2200; b <= 2200; b += m) for (let a = -2200; a <= 2200; a += m) if (Math.hypot(a, b) < 2200) nb++;
      // sans le moindre écho alentour, on ne sait pas si la zone est couverte : on ne conclut rien
      this.pluie = echos ? pres / Math.max(nb, 1) : null;
      this.cellules = cel; this.pas = m; this.heure = f.time;
    }

    // Éclairs répartis sur les vraies cellules les plus intenses
    eclairs(orage, cape) {
      const seuil = orage > 0 || cape > 400 ? 42 : 48, l = this.cellules.filter((c) => c.dbz >= seuil), tot = l.reduce((s, c) => s + Math.pow(1.35, c.dbz - 42), 0), file = [];
      const voulu = Math.min(140, Math.round(Math.sqrt(tot) * 2.2)), t0 = performance.now() / 1000;
      for (let i = 0; i < voulu; i++) { let r = Math.random() * tot, k = 0; while (k < l.length - 1 && (r -= Math.pow(1.35, l[k].dbz - 42)) > 0) k++; file.push({ t: t0 + Math.random() * 295, x: l[k].x + (Math.random() - 0.5) * this.pas, z: l[k].z + (Math.random() - 0.5) * this.pas }); }
      return { file: file.sort((a, b) => a.t - b.t), nombre: l.length, proche: l.length ? Math.min(...l.map((c) => c.d)) : null };
    }
  }

  O.Satellite = Satellite;
  O.Radar = Radar;
})();
