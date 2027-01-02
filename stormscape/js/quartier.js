// Quartier en 3D depuis OpenStreetMap : bâtiments, rues, lampadaires et arbres.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { hasard, hash2, clamp, chargerJSON } = O.util;
  const RAYON = 600;
  const DEMI_MASQUE = 700;
  const SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const LARGEURS = {
    motorway: 14, trunk: 12, primary: 10, secondary: 8.5, tertiary: 7.5, residential: 6, unclassified: 6,
    living_street: 5.5, pedestrian: 6, service: 3.6, motorway_link: 6, trunk_link: 6, primary_link: 6,
    secondary_link: 6, tertiary_link: 6, footway: 2, path: 1.6, cycleway: 2, steps: 2, track: 3
  };
  const RUES = /^(primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$/;
  const cache = new Map();

  async function telecharger(lat, lon) {
    const cle = lat.toFixed(4) + ',' + lon.toFixed(4);
    if (cache.has(cle)) return cache.get(cle);
    const a = `(around:${RAYON},${lat.toFixed(5)},${lon.toFixed(5)})`;
    const e = `(around:950,${lat.toFixed(5)},${lon.toFixed(5)})`;
    const q = `[out:json][timeout:25];(way["natural"="water"]${e};relation["natural"="water"]${e};node["highway"="street_lamp"]${a};);out geom 3000;(way["building"]${a};relation["building"]${a};way["highway"]${a};node["natural"="tree"]${a};);out geom 9000;`;
    let derniere;
    for (const s of SERVEURS) {
      try {
 const j = await chargerJSON(s, {
   method: 'POST',
   headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
   body: 'data=' + encodeURIComponent(q)
        }, 30000);
        cache.set(cle, j.elements);
 if (cache.size > 6) cache.delete(cache.keys().next().value);
 return j.elements;
      } catch (e) { derniere = e; }
    }
    throw derniere;
  }

  const aire = (p) => {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      s += a.x * b.z - b.x * a.z;
    }
    return s / 2;
  };

  function nettoyer(pts) {
    const r = [];
    for (const p of pts) {
      const d = r[r.length - 1];
      if (!d || Math.hypot(d.x - p.x, d.z - p.z) > 0.08) r.push(p);
    }
    while (r.length > 1 && Math.hypot(r[0].x - r[r.length - 1].x, r[0].z - r[r.length - 1].z) < 0.08) r.pop();
    return r;
  }

  // Recolle les morceaux de contour d'une relation
  function anneaux(morceaux) {
    const reste = morceaux.map((m) => m.slice());
    const fini = [];
    const pareil = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.05;
    while (reste.length) {
      const c = reste.pop();
      let change = true;
      while (change && !pareil(c[0], c[c.length - 1])) {
        change = false;
 for (let i = 0; i < reste.length; i++) {
          const m = reste[i], f = c[c.length - 1];
   if (pareil(m[0], f)) c.push(...m.slice(1));
   else if (pareil(m[m.length - 1], f)) c.push(...m.slice(0, -1).reverse());
   else continue;
   reste.splice(i, 1);
   change = true;
   break;
        }
      }
      if (c.length > 3 && pareil(c[0], c[c.length - 1])) fini.push(c);
    }
    return fini;
  }

  const lerpN = (a, b, t) => a + (b - a) * t;
  function nombre(v) {
    const n = parseFloat(String(v || '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }

  // ---------- Quartier ----------
  class Quartier {
    constructor(scene, terrain) {
      this.scene = scene;
      this.terrain = terrain;
      this.groupe = null;
      this.arbres = [];
      this.lampes = [];
      this.rues = [];
      this.nbBatiments = 0;
      this.source = '';
      this.uFeuillage = { value: 1 };
      this.maxArbres = 1100;
      this.posLOD = new T.Vector3(1e9, 0, 0);
      this.tx = {};
      for (const k of ['asphalt_02', 'concrete_pavement', 'plastered_wall_04', 'brick_wall_10', 'clay_roof_tiles_02', 'bark_brown_02', 'pine_bark']) (this.tx[k] = O.obj.texture(k)).charger();
      const { geoArbre, textureFeuilles, matArbre } = O.arbres, f1 = textureFeuilles(false, 5), f2 = textureFeuilles(false, 23), f3 = textureFeuilles(true, 8);
      const essence = (g, t, e, c) => ({ conifere: c, pres: geoArbre(g, true, c), loin: geoArbre(g, false, c), mat: matArbre(t, this.uFeuillage, e) });
      this.modeles = [essence(11, f1, 'bark_brown_02', false), essence(29, f2, 'bark_brown_02', false), essence(17, f3, 'pine_bark', true)];
      const vide = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); vide.needsUpdate = true;
      this.uCar = { value: vide };
    }

    async charger(proj, annule) {
      let el = null;
      try { el = await telecharger(proj.lat, proj.lon); } catch (e) { el = null; }
      if (annule()) return false;
      this.detruire();
      this.source = el ? 'OpenStreetMap' : 'indisponible';
      this.groupe = new T.Group();
      this.scene.add(this.groupe);
      const bat = [], routes = [], troncs = [], eaux = [], reverberes = [];
      const loc = (g) => g.filter(Boolean).map((p) => proj.versLocal(p.lat, p.lon));
      for (const e of el || []) {
        const t = e.tags || {};
 if (e.type === 'node') { const p = proj.versLocal(e.lat, e.lon); p.tags = t; (t.highway === 'street_lamp' ? reverberes : troncs).push(p); }
 else if (t.natural === 'water') {
          const m = e.geometry ? null : (e.members || []).filter((k) => k.geometry);
   const cherche = (role) => anneaux(m.filter((k) => (k.role || 'outer') === role).map((k) => loc(k.geometry)));
          eaux.push(m ? [...cherche('outer'), ...cherche('inner')] : [loc(e.geometry)]);
        }
 else if (t.building && t.building !== 'no') {
          if (e.type === 'way' && e.geometry) bat.push({ ext: nettoyer(loc(e.geometry)), trous: [], t });
          else if (e.members) {
     const pris = (role) => anneaux(e.members.filter((m) => m.geometry && (m.role || 'outer') === role).map((m) => loc(m.geometry))).map(nettoyer);
     const ext = pris('outer'), trous = pris('inner');
     ext.forEach((x) => bat.push({ ext: x, trous: ext.length === 1 ? trous : [], t }));
   }
 } else if (t.highway && e.geometry && t.tunnel !== 'yes' && t.area !== 'yes' && LARGEURS[t.highway]) {
   routes.push({ p: nettoyer(loc(e.geometry)), type: t.highway, l: LARGEURS[t.highway], nom: t.name || '', lit: t.lit });
 }
      }
      if (!routes.some((r) => RUES.test(r.type))) {
 routes.push({ p: [{ x: -420, z: 6 }, { x: 420, z: 6 }], type: 'residential', l: 6, nom: '', invente: true });
      }
      this.eaux = eaux;
      this.reverberes = reverberes;
      this.dessinerMasque(bat, routes);
      this.dessinerCarrefours(routes);
      this.construireBatiments(bat);
      this.construireRues(routes);
      this.construireLampes(routes);
      this.planter(troncs, proj);
      if (this.surRues) this.surRues(routes);
      return true;
    }

    dessinerMasque(bat, routes) {
      const c = document.createElement('canvas'), n = DEMI_MASQUE * 2;
      c.width = c.height = n;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(DEMI_MASQUE, DEMI_MASQUE);
      x.globalCompositeOperation = 'lighter';
      x.strokeStyle = '#00ff00';
      x.lineJoin = 'round';
      for (const r of routes) {
 x.lineWidth = r.l + 1.5;
        x.beginPath();
        r.p.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z)));
        x.stroke();
      }
      x.fillStyle = '#ff0000';
      for (const b of bat) {
        x.beginPath();
 for (const a of [b.ext, ...b.trous]) { a.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); x.closePath(); }
 x.fill('evenodd');
      }
      x.fillStyle = '#0000ff';
      for (const e of this.eaux) {
 x.beginPath();
        for (const a of e) { a.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); x.closePath(); }
        x.fill('evenodd');
      }
      this.masque = x.getImageData(0, 0, n, n).data;
      this.terrain.poserMasque(c);
    }

    // Là où deux chaussées se superposent : ni bordure ni objet
    dessinerCarrefours(routes) {
      const n = 2048, c = document.createElement('canvas'), k = n / (DEMI_MASQUE * 2);
      c.width = c.height = n;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
      x.setTransform(k, 0, 0, k, n / 2, n / 2);
      x.globalCompositeOperation = 'lighter';
      x.strokeStyle = 'rgb(80,0,0)';
      for (const r of routes) {
        if (r.l <= 3 || r.type === 'pedestrian' || r.type === 'track') continue;
 x.lineWidth = r.l + 0.5;
        x.beginPath();
        r.p.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z)));
        x.stroke();
      }
      const d = x.getImageData(0, 0, n, n).data;
      this.car = new Uint8Array(n * n);
      for (let i = 0; i < this.car.length; i++) this.car[i] = d[i * 4];
      const t = new T.DataTexture(this.car, n, n, T.RedFormat);
      t.minFilter = t.magFilter = T.LinearFilter;
      t.needsUpdate = true;
      this.uCar.value.dispose();
      this.uCar.value = t;
    }
    carrefour(x, z, r) {
      const n = 2048, k = n / (DEMI_MASQUE * 2);
      for (let a = 0; a < 6.3; a += 0.785) {
        const i = Math.floor((x + Math.cos(a) * r + DEMI_MASQUE) * k), j = Math.floor((z + Math.sin(a) * r + DEMI_MASQUE) * k);
        if (i >= 0 && j >= 0 && i < n && j < n && this.car[j * n + i] > 120) return true;
      }
      return false;
    }

    lireMasque(px, pz, canal) {
      const i = Math.floor(px + DEMI_MASQUE), j = Math.floor(pz + DEMI_MASQUE), n = DEMI_MASQUE * 2;
      if (!this.masque || i < 0 || j < 0 || i >= n || j >= n) return 0;
      return this.masque[(j * n + i) * 4 + canal];
    }
    estEau(x, z) { return this.lireMasque(x, z, 2) > 100 || this.terrain.estEau(x, z); }
    // vrai si des bâtiments entourent ce point : un éclairage public y est plausible
    habite(x, z) {
      if (this.nbBatiments < 25) return false;
      let n = 0;
      for (let i = 0; i < 24; i++) { const a = i * 2.4, d = 8 + i * 1.3; if (this.lireMasque(x + Math.cos(a) * d, z + Math.sin(a) * d, 0) > 100) n++; }
      return n > 2;
    }
    montrerBatiments(oui) { this.sansBat = !oui; if (this.mBat) this.mBat.visible = oui; }
    estBati(x, z) { return !this.sansBat && this.lireMasque(x, z, 0) > 100; }
    estRoute(x, z) { return this.lireMasque(x, z, 1) > 100; }
    libre(x, z, r) {
      for (let a = 0; a < 6.28; a += 0.785) if (this.estBati(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
      return !this.estBati(x, z);
    }

    construireBatiments(bat) {
      const pos = [], nor = [], mur = [], gra = [], idx = [];
      const sommet = (x, y, z, nx, ny, nz, u, v, l, h, g) => {
        pos.push(x, y, z); nor.push(nx, ny, nz); mur.push(u, v, l, h); gra.push(g);
        return pos.length / 3 - 1;
      };
      const dense = bat.length > 1800;
      this.nbBatiments = 0;
      for (const b of bat) {
 let ext = b.ext;
 const A = aire(ext), S = Math.abs(A);
        if (ext.length < 3 || S < 8) continue;
        if (A < 0) ext = ext.slice().reverse();
 const g = hash2(Math.round(ext[0].x * 10), Math.round(ext[0].z * 10));
 let hmin = Infinity, hmoy = 0;
 for (const p of ext) { const h = this.terrain.hauteur(p.x, p.z); hmin = Math.min(hmin, h); hmoy += h / ext.length; }
        let H = nombre(b.t.height) || nombre(b.t['building:levels']) * 3.1 + (b.t['building:levels'] ? 1 : 0);
        if (!H) {
          if (/^(garage|garages|shed|hut|kiosk|roof|carport)$/.test(b.t.building)) H = 2.8;
   else if (/church|cathedral/.test(b.t.building)) H = 17;
   else if (/house|detached|terrace/.test(b.t.building)) H = 5.5 + g * 2;
   else if (S < 45) H = 3.2;
   else H = dense ? (3 + Math.floor(g * 3.2)) * 3.1 + 1 : S > 500 ? 9 : 5.5 + g * 2.5;
 }
        H = clamp(H, 2.4, 420);
        const sol = hmoy, top = sol + H, bas = hmin - 1.2;
        const leve = nombre(b.t.min_height) ? sol + nombre(b.t.min_height) : bas;
        this.nbBatiments++;

 const trous = b.trous.filter((t) => t.length > 2).map((t) => (aire(t) > 0 ? t.slice().reverse() : t));
 for (const a of [ext, ...trous]) for (let i = 0; i < a.length; i++) {
   const p = a[i], q = a[(i + 1) % a.length];
   const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
   if (L < 0.05) continue;
   const nx = dz / L, nz = -dx / L;
   const s0 = sommet(p.x, leve, p.z, nx, 0, nz, 0, leve - sol, L, H, g);
          sommet(q.x, leve, q.z, nx, 0, nz, L, leve - sol, L, H, g);
   sommet(q.x, top, q.z, nx, 0, nz, L, H, L, H, g);
   sommet(p.x, top, p.z, nx, 0, nz, 0, H, L, H, g);
   idx.push(s0, s0 + 1, s0 + 2, s0, s0 + 2, s0 + 3);
        }

 const pente = ext.length === 4 && S > 28 && S < 320 && H < 19 && b.t['roof:shape'] !== 'flat' && !trous.length;
        const quad = (pts, nx, ny, nz, type, uv) => { const s = pos.length / 3; pts.forEach((p, i) => sommet(p[0], p[1], p[2], nx, ny, nz, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0, type, H, g)); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); };
 // corniche en saillie sous le toit
        if (S > 40 && H > 4.5 && H < 40) for (let i = 0; i < ext.length; i++) {
   const p = ext[i], k = ext[(i + 1) % ext.length], L = Math.hypot(k.x - p.x, k.z - p.z);
   if (L < 1.2) continue;
   const ux = (k.x - p.x) / L, uz = (k.z - p.z) / L, nx = uz, nz = -ux, d = pente ? 0.12 : 0.28, h0 = top - (pente ? 0.22 : 0.34), h1 = top + (pente ? 0 : 0.1);
   const A0 = [p.x - ux * d, p.z - uz * d], B0 = [k.x + ux * d, k.z + uz * d], A1 = [A0[0] + nx * d, A0[1] + nz * d], B1 = [B0[0] + nx * d, B0[1] + nz * d];
          quad([[A1[0], h0, A1[1]], [B1[0], h0, B1[1]], [B1[0], h1, B1[1]], [A1[0], h1, A1[1]]], nx, 0, nz, 0.2);
   quad([[A0[0], h0, A0[1]], [B0[0], h0, B0[1]], [B1[0], h0, B1[1]], [A1[0], h0, A1[1]]], 0, -1, 0, 0.2);
          quad([[A0[0], h1, A0[1]], [B0[0], h1, B0[1]], [B1[0], h1, B1[1]], [A1[0], h1, A1[1]]], 0, 1, 0, 0.2);
        }
 // maisons simples : toit à deux pans ; sinon toit plat
        if (ext.length === 4 && S > 28 && S < 320 && H < 19 && b.t['roof:shape'] !== 'flat' && !trous.length) {
   const l = (i) => Math.hypot(ext[i].x - ext[(i + 1) % 4].x, ext[i].z - ext[(i + 1) % 4].z);
   const k = l(0) + l(2) < l(1) + l(3) ? 0 : 1;
   const P = (i) => ext[(k + i) % 4];
   const larg = Math.min(l(k), l((k + 2) % 4)), f = top + larg * 0.26;
   const m1 = { x: (P(0).x + P(1).x) / 2, z: (P(0).z + P(1).z) / 2 };
   const m2 = { x: (P(2).x + P(3).x) / 2, z: (P(2).z + P(3).z) / 2 };
   const pan = (a, b2, c, d) => {
     const u = new T.Vector3(b2.x - a.x, 0, b2.z - a.z), w = new T.Vector3(c.x - b2.x, f - top, c.z - b2.z);
     const n = u.cross(w).normalize(); if (n.y < 0) n.negate();
     // le toit déborde de la façade et des pignons
      const lu = Math.hypot(b2.x - a.x, b2.z - a.z) || 1, ex = (b2.x - a.x) / lu * 0.2, ez = (b2.z - a.z) / lu * 0.2;
      const lp = Math.hypot(a.x - d.x, a.z - d.z, f - top) || 1, px = (a.x - d.x) / lp * 0.45, pz = (a.z - d.z) / lp * 0.45, py = (top - f) / lp * 0.45;
      const s = sommet(a.x + px - ex, top + py + 0.05, a.z + pz - ez, n.x, n.y, n.z, 0, 0, -1, H, g);
      sommet(b2.x + px + ex, top + py + 0.05, b2.z + pz + ez, n.x, n.y, n.z, lu, 0, -1, H, g);
      sommet(c.x + ex, f + 0.05, c.z + ez, n.x, n.y, n.z, lu, lp, -1, H, g);
      sommet(d.x - ex, f + 0.05, d.z - ez, n.x, n.y, n.z, 0, lp, -1, H, g);
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
   };
   pan(P(1), P(2), m2, m1);
   pan(P(3), P(0), m1, m2);
           if (S > 45) {
      const t = 0.22 + 0.5 * g, cx = lerpN(m1.x, m2.x, t), cz = lerpN(m1.z, m2.z, t), lg = Math.hypot(m2.x - m1.x, m2.z - m1.z) || 1, ax = (m2.x - m1.x) / lg, az = (m2.z - m1.z) / lg, e = 0.42, w = 0.28;
      const C = [[-e, -w], [e, -w], [e, w], [-e, w]].map(([u, v]) => [cx + ax * u - az * v, cz + az * u + ax * v]);
      C.forEach((p, i) => { const k = C[(i + 1) % 4], L = Math.hypot(k[0] - p[0], k[1] - p[1]); quad([[p[0], f - 0.9, p[1]], [k[0], f - 0.9, k[1]], [k[0], f + 0.85, k[1]], [p[0], f + 0.85, p[1]]], (k[1] - p[1]) / L, 0, -(k[0] - p[0]) / L, 0.3, [[0, 0], [L, 0], [L, 1.75], [0, 1.75]]); });
      quad(C.map((p) => [p[0], f + 0.85, p[1]]), 0, 1, 0, 0.2);
    }
   for (const [a, c, m] of [[P(0), P(1), m1], [P(2), P(3), m2]]) {
     const L = Math.hypot(c.x - a.x, c.z - a.z) || 1, nx = (c.z - a.z) / L, nz = -(c.x - a.x) / L;
     const s = sommet(a.x, top, a.z, nx, 0, nz, 0, H, 0.1, H, g);
     sommet(c.x, top, c.z, nx, 0, nz, L, H, 0.1, H, g);
     sommet(m.x, f, m.z, nx, 0, nz, L / 2, f - sol, 0.1, H, g);
     idx.push(s, s + 1, s + 2);
   }
        } else {
   const V = (a) => a.map((p) => new T.Vector2(p.x, p.z));
   const faces = T.ShapeUtils.triangulateShape(V(ext), trous.map(V));
   const s = pos.length / 3;
   for (const a of [ext, ...trous]) for (const p of a) sommet(p.x, top, p.z, 0, 1, 0, 0, 0, -1, H, g);
   for (const q of faces) idx.push(s + q[0], s + q[1], s + q[2]);
 }
      }
      if (!idx.length) return;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('aMur', new T.Float32BufferAttribute(mur, 4));
      geo.setAttribute('aGraine', new T.Float32BufferAttribute(gra, 1));
      geo.setIndex(idx);
      const m = new T.Mesh(geo, O.rendu.materiau({
        side: T.DoubleSide,
        uniforms: {
   tPres: { value: this.terrain.texPres }, uPres: { value: this.terrain.zonePres },
   tCr: this.tx.plastered_wall_04.d, tCrN: this.tx.plastered_wall_04.n, tBr: this.tx.brick_wall_10.d, tBrN: this.tx.brick_wall_10.n, uBr: this.tx.brick_wall_10.ok,
   tTu: this.tx.clay_roof_tiles_02.d, tTuN: this.tx.clay_roof_tiles_02.n
        },
        vertexShader: /* glsl */`
   attribute vec4 aMur; attribute float aGraine; varying vec3 vP,vN; varying vec4 vM; varying float vG;
   void main(){ vP=position; vN=normal; vM=aMur; vG=aGraine; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
 fragmentShader: O.obj.GLSL + /* glsl */`
   uniform sampler2D tPres,tCr,tCrN,tBr,tBrN,tTu,tTuN; uniform vec3 uPres; uniform float uBr;
          varying vec3 vP,vN; varying vec4 vM; varying float vG;
   // pièce vue à travers la vitre : fond, côtés, plafond, éclairés par une lampe
   vec3 piece(vec2 p,vec3 d,vec2 b,vec3 tl,float r){
     vec3 t=vec3((sign(d.x)*b.x-p.x)/(abs(d.x)<1e-4?1e-4:d.x),(sign(d.y)*b.y-p.y)/(abs(d.y)<1e-4?1e-4:d.y),(2.6+2.*r)/max(d.z,.05));
     float m=min(t.x,min(t.y,t.z)); vec3 h=vec3(p,0.)+d*m; vec3 c=mix(vec3(.62,.55,.45),vec3(.5,.57,.55),step(.6,r));
     if(m==t.y) c=h.y>0.?vec3(.75):vec3(.2,.12,.07);
     else if(m==t.z){ vec2 q=abs(h.xy-vec2((r-.5)*b.x,.25)); if(max(q.x-.42,q.y-.3)<0.) c*=vec3(.35,.42,.5)*(.6+.8*h21(floor(h.xy*6.)+r)); if(h.y<-b.y*.35&&abs(h.x+(r-.5)*2.)<.8) c=vec3(.14,.08,.06); }
     vec3 l=vec3(0.,b.y-.5,1.5)-h; return c*tl*(.16+1.1/(.55+dot(l,l)));
   }
   void main(){
            vec3 N=normalize(vN); vec3 a; float refl; vec3 em=vec3(0.);
     vec3 D=vP-cameraPosition; float dist=length(D); D/=dist; float pres=smoothstep(70.,25.,dist);
     vec3 Tg=vec3(-N.z,0.,N.x);
     if(vM.z<0.){
       a=uPres.z<1e8?versLin(texture2D(tPres,(vP.xz-uPres.xy)/uPres.z).rgb):mix(vec3(.25,.1,.06),vec3(.17),step(.5,vG));
       float pan=step(N.y,.985);
       if(pan>.5&&dist<110.){ vec2 u=vec2(vM.x,-vM.y)/1.9; float k=smoothstep(110.,55.,dist); a*=mix(vec3(1.),detail(tTu,u),k*.85); N=bosse(N,vP,u,texture2D(tTuN,u).xyz*2.-1.,k); }
       a*=.85+.3*b2(vP.xz*6.); a*=1.-.35*uMouille; refl=uMouille*mix(.25,.6,1.-pan);
       a=mix(a,vec3(.78,.81,.86),uNeigeSol*smoothstep(.3,.7,N.y));
     } else {
       float h1=h21(vec2(vG*91.,3.)),h2=h21(vec2(vG*57.,8.));
       float brique=max(step(.84,h2),step(.25,vM.z)*step(vM.z,.35))*(1.-step(.15,vM.z)*step(vM.z,.25)); float nu=step(.15,vM.z)*step(vM.z,.25);
       vec3 m=mix(vec3(.46,.38,.28),vec3(.52,.49,.44),h1); m=mix(m,vec3(.3,.31,.32),step(h2,.13));
       vec2 uc=vec2(vM.x,-vM.y)/2.6+vG*7.,ub=vec2(vM.x,-vM.y)/2.1;
       vec3 cr=m*mix(vec3(1.),detail(tCr,uc),.85),br=uBr>.5?versLin(texture2D(tBr,ub).rgb)*(.75+.4*h1):vec3(.42,.28,.19);
float sale=fbm2(vec2(vM.x*.6+vG*50.,vM.y*.22)); a=mix(cr,br,brique)*(.72+.4*sale);
a=mix(a,m*1.12*(.75+.3*fbm2(vP.xz*2.+vP.y)),nu);
       if(dist<60.&&nu<.5){ vec3 t=mix(texture2D(tCrN,uc).xyz,texture2D(tBrN,ub).xyz,brique)*2.-1.; N=normalize(N+(Tg*t.x+vec3(0.,1.,0.)*t.y)*.9*smoothstep(60.,20.,dist)); }
       // coulures sombres sous la pluie
       float coul=smoothstep(.35,.75,b2(vec2(vM.x*2.3+vG*9.,vM.y*.12))); a*=1.-uMouille*(.16+.26*coul);
       refl=.12*uMouille;
float et=3.1; float nbE=floor((vM.w-.3)/et);
       float nbB=floor(vM.z/2.7);
       if(nbB>.5&&nbE>.5&&vM.y>0.&&vM.y<nbE*et){
  float lb=vM.z/nbB; vec2 s=vec2(lb,et); vec2 c=vM.xy/s; vec2 id=floor(c); vec2 f=fract(c);
  float rdc=step(id.y,.5); float r=h21(id+vG*371.+vN.xz*7.);
  float porte=rdc*step(1.5,nbB)*step(abs(id.x-floor(h2*nbB*.999)),.1)*step(.7,abs(vN.x)+abs(vN.z));
         // rectangle de l'ouverture : centre et demi-taille, en mètres
  float vitrine=rdc*step(.45,h1)*step(900.,vM.w*100.);
  vec2 hd=mix(vec2(lb*.21,et*.27),vec2(lb*.34,et*.36),vitrine); vec2 ct=vec2(lb*.5,et*mix(.5,.41,vitrine));
         hd=mix(hd,vec2(.52,1.12),porte); ct=mix(ct,vec2(lb*.5,1.12),porte);
         vec2 p=f*s-ct; vec2 fw=vec2(fwidth(vM.x),fwidth(vM.y))+.002;
         float tn=max(-dot(D,normalize(vN)),.12); vec3 dv=vec3(dot(D,Tg),D.y,tn);
         float prof=mix(.2,.3,porte); vec2 pf=p+dv.xy/tn*prof*pres;
         vec2 q0=abs(p)-hd,q1=abs(pf)-hd;
         float ouv=(1.-smoothstep(-fw.x,fw.x,q0.x))*(1.-smoothstep(-fw.y,fw.y,q0.y));
  float fond=ouv*(1.-smoothstep(-fw.x,fw.x,q1.x))*(1.-smoothstep(-fw.y,fw.y,q1.y));
  float net=smoothstep(1.,.25,max(fw.x/hd.x,fw.y/hd.y));
         // encadrement, appui et linteau clairs
         float cad=(1.-smoothstep(-fw.x,fw.x,q0.x-.13))*(1.-smoothstep(-fw.y,fw.y,q0.y-.13))*(1.-ouv);
         float appui=(1.-porte)*step(abs(p.x),hd.x+.2)*smoothstep(fw.y+.05,.05,abs(p.y+hd.y+.05));
         vec3 cc=mix(m*1.35,vec3(.55,.53,.49),.5)*(.8+.25*sale);
  a=mix(a,cc*(1.-.3*uMouille),max(cad*.8,appui)*net);
  a*=1.-.5*net*smoothstep(.3,0.,-(p.y+hd.y)-.1)*step(p.y,-hd.y-.1)*step(abs(p.x),hd.x+.2)*(1.-porte);
         // volets battants rabattus contre le mur
  vec3 vo=mix(vec3(.09,.15,.14),vec3(.2,.13,.08),h1); vo=mix(vo,vec3(.33,.34,.33),step(.7,h2)); float lames=.68+.32*smoothstep(.15,.5,abs(fract(vM.y*13.)-.5)*mix(1.,2.,pres));
         float vb=step(.35,h1)*(1.-vitrine)*(1.-porte)*step(hd.x+.03,abs(p.x))*step(abs(p.x),min(hd.x*1.95,lb*.49))*step(abs(p.y),hd.y+.02); a=mix(a,vo*lames,vb*net);
         // tableau de la fenêtre, dans l'ombre
         a=mix(a,m*(.35+.3*step(p.y,0.)),ouv*(1.-fond)*net);
         float volet=step(.84,r)*(1.-rdc);
         float men=max(smoothstep(.028+fw.x,.028,abs(pf.x)),smoothstep(-.075-fw.x,-.06,max(q1.x,q1.y)))*mix(1.,.7,vitrine);
         men=max(men,smoothstep(.02+fw.y,.02,abs(pf.y-hd.y*.35))*(1.-vitrine));
  vec3 vit=vec3(.018,.022,.027); float pli=.75+.25*sin(pf.x*55.+sin(pf.y*3.)*.8);
  float rid=step(.35,fract(r*7.3))*smoothstep(-.02,.02,abs(pf.x)-hd.x*(.25+.6*fract(r*13.)))*(1.-vitrine);
         vec3 dedans=mix(vit,vec3(.16,.155,.14)*pli,rid*.75);
         vec3 f0=mix(dedans,mix(vec3(.42),vo*1.4,step(.6,h1)),men); f0=mix(f0,vo*lames,volet);
  float panneau=smoothstep(.02,.0,abs(max(abs(pf.x)-.33,abs(abs(pf.y)-.45)-.32)))+smoothstep(.012,.004,abs(pf.x));
         vec3 pt=vo*(1.05-.5*min(panneau,1.)); pt=mix(pt,vec3(.35,.28,.12),smoothstep(.045,.03,length(pf-vec2(.38,-.1)))); f0=mix(f0,pt,porte);
         a=mix(a,f0,fond*net);
  a=mix(a,mix(a,vit,.34),1.-net);
  float glace=fond*net*(1.-volet)*(1.-men)*(1.-porte); refl=mix(refl,.95,glace); if(glace>.5) N=normalize(vN+vec3(0.,(r-.5)*.02,0.));
  float alum=step(.8,h21(id*1.7+vG*133.+vN.zx*3.))*(1.-volet)*(1.-porte);
  vec3 tl=mix(vec3(1.,.55,.24),vec3(1.,.8,.55),h21(id+2.+vG*19.));
         if(alum*uVille>.01){ vec3 pc=mix(piece(pf,dv,vec2(lb*.5,et*.5),tl,r),tl*.3*pli,rid*.8); em=alum*uVille*mix(tl*.10,pc*fond*(1.-men)*.95,net); }
       }
       // bandeau au-dessus du rez-de-chaussée, ombre du toit, pied de mur sali
       float bd=step(1.5,nbE)*step(.5,nbB)*smoothstep(.13,.11,abs(vM.y-et-.02)); a=mix(a,m*1.25,bd*.6); a*=1.-.4*step(1.5,nbE)*step(.5,nbB)*smoothstep(.3,.0,et-.11-vM.y)*step(vM.y,et-.11);
       a*=1.-.5*smoothstep(.9,.25,vM.w-vM.y)*step(vM.y,vM.w)*(1.-nu)*step(1.,vM.z);
       a=mix(a,a*.55,smoothstep(.7,.05,vM.y)*.75*(1.-nu)*step(1.,vM.z));
       a=mix(a,vec3(.76,.79,.84),uNeigeSol*smoothstep(.5,.9,vN.y));
em+=a*vec3(1.,.6,.3)*uVille*.018*exp(-max(vM.y,0.)/7.);
            }
     gl_FragColor=vec4(brume(eclairer(a,N,vP,refl)+em,vP),1.);
          }`
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
      this.mBat = m;
      m.visible = !this.sansBat;
    }

    construireRues(routes) {
      const ruban = (liste, elargir, lever, mat) => {
        const pos = [], uv = [], idx = [];
 for (const r of liste) {
   const l = r.l / 2 + elargir;
   const pts = [];
   for (let i = 0; i < r.p.length - 1; i++) {
     const a = r.p[i], b = r.p[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 4));
     for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
   }
   pts.push(r.p[r.p.length - 1]);
          let s = 0, prec = -1, total = 0;
   for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
   for (let i = 0; i < pts.length; i++) {
     const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
     if (i) s += Math.hypot(p.x - a.x, p.z - a.z);
     if (Math.abs(p.x) > 1000 || Math.abs(p.z) > 1000) { prec = -1; continue; }
     const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
     const q = pos.length / 3;
     for (let c = -1; c <= 1; c++) {
       const x = p.x + nx * l * c, z = p.z + nz * l * c;
pos.push(x, this.terrain.hauteur(x, z) + lever, z);
       uv.push(c * l, s, Math.min(s, total - s), r.l);
     }
     if (prec >= 0) idx.push(prec, prec + 1, q, prec + 1, q + 1, q, prec + 1, prec + 2, q + 1, prec + 2, q + 2, q + 1);
     prec = q;
   }
 }
        if (!idx.length) return;
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('aRue', new T.Float32BufferAttribute(uv, 4));
        g.setIndex(idx);
        const m = new T.Mesh(g, mat);
        m.frustumCulled = false;
        this.groupe.add(m);
      };
      const sol = (chaussee, decal) => O.rendu.materiau({
        uniforms: chaussee ? { tS: this.tx.asphalt_02.d, tSN: this.tx.asphalt_02.n, tCar: this.uCar } : { tS: this.tx.concrete_pavement.d, tSN: this.tx.concrete_pavement.n, uSOk: this.tx.concrete_pavement.ok },
        side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: decal, polygonOffsetUnits: decal * 4,
        vertexShader: /* glsl */`attribute vec4 aRue; varying vec3 vP; varying vec4 vR;
   void main(){ vP=position; vR=aRue; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: O.obj.GLSL + /* glsl */`uniform sampler2D tS,tSN,tCar; uniform float uSOk;
   varying vec3 vP; varying vec4 vR;
   void main(){
     float dist=length(vP-cameraPosition); vec3 N=vec3(0.,1.,0.);
     float pr=smoothstep(60.,3.,dist); float g=b2(vP.xz*42.)*.6+b2(vP.xz*95.)*.4; float gr=fbm2(vP.xz*.5);
     vec3 a; float refl;
     ${chaussee ? `
     a=vec3(.062,.063,.067)*(.75+.5*gr)*mix(1.,.55+.9*g,pr);
     float f=fbm2(vP.xz*.33+9.); a*=1.-.5*smoothstep(.02,.0,abs(f-.5))*pr;
     float large=step(5.9,vR.w)*smoothstep(7.,9.,vR.z);
     float tiret=step(fract(vR.y/6.),.5)*smoothstep(.09,.06,abs(vR.x));
     a=mix(a,vec3(.5)*(.6+.5*g),tiret*large*.75*step(7.,vR.w));
     float ca=smoothstep(.3,0.,vR.w*.5-abs(vR.x)); a*=1.-.35*ca;
     // deux échelles mêlées : la répétition de la texture ne se voit pas
    vec2 u1=vP.xz/2.6,u2=mat2(.8,.6,-.6,.8)*vP.xz/3.9; float mx=smoothstep(.4,.6,fbm2(vP.xz*.35+20.)); float kt=smoothstep(70.,25.,dist);
           a*=mix(vec3(1.),mix(detail(tS,u1),detail(tS,u2),mx),kt*.9);
    vec3 tn=mix(texture2D(tSN,u1).xyz,texture2D(tSN,u2).xyz,mx)*2.-1.; N.xz+=vec2(tn.x,-tn.y)*.9*smoothstep(28.,6.,dist);
           // bordure de granit et caniveau, interrompus aux carrefours
    float bt=vR.w*.5-abs(vR.x); float cr=texture2D(tCar,(vP.xz+700.)/1400.).r*255.; float hb=step(4.5,vR.w)*smoothstep(125.,105.,cr)*smoothstep(90.,50.,dist);
    float pier=smoothstep(.17,.16,bt)*hb; a*=1.-.55*hb*smoothstep(.34,.17,bt)*(1.-pier);
           a=mix(a,vec3(.27,.265,.255)*(.7+.5*g)*(1.-.6*smoothstep(.012,.006,abs(fract(vR.y)-.5))),pier);
    float fl=smoothstep(.54,.63,fbm2(vP.xz*.27)+ca*.16)*uMouille*(1.-pier);
     refl=uMouille*mix(.62,1.,fl);` : `
     vec2 d=abs(fract(vP.xz/.6)-.5); float j=smoothstep(.47,.495,max(d.x,d.y))*pr;
     a=vec3(.2,.19,.175)*(.75+.45*gr)*mix(1.,.7+.6*g,pr)*(1.-.45*j);
     vec2 u1=vP.xz/2.4; float kt=smoothstep(60.,20.,dist)*uSOk; a=mix(a,vec3(.2,.19,.175)*(.75+.45*gr)*detail(tS,u1),kt);
           vec3 tn=texture2D(tSN,u1).xyz*2.-1.; N.xz+=vec2(tn.x,-tn.y)*.9*smoothstep(28.,6.,dist);
    float fl=smoothstep(.6,.68,fbm2(vP.xz*.4))*uMouille; refl=uMouille*mix(.38,.95,fl);`}
     a*=1.-.5*uMouille;
     N.xz+=(vec2(b2(vP.xz*30.),b2(vP.xz*30.+50.))-.5)*.09*(1.-fl)*pr;
     if(dist<40.) N.xz+=rides(vP.xz,.2*min(uPluie,1.))*(.25+.75*fl)*smoothstep(40.,12.,dist);
     float nb=uNeigeSol*${chaussee ? '.55' : '.95'}; a=mix(a,vec3(.72,.75,.8),nb*smoothstep(.2,.6,gr+uNeigeSol*.3)); refl*=1.-nb;
     a=greler(a,vP.xz,dist,uGreleSol); vec3 c=eclairer(a,normalize(N),vP,refl);
     gl_FragColor=vec4(brume(c,vP),1.);
   }`
      });
      const carros = routes.filter((r) => r.l > 3 && r.type !== 'pedestrian' && r.type !== 'track');
      const pietons = routes.filter((r) => r.l <= 3 || r.type === 'pedestrian');
      ruban(carros.filter((r) => r.type !== 'service'), 1.8, 0.07, sol(false, -1));
      ruban(pietons, 0, 0.07, sol(false, -1));
      ruban(carros, 0, 0.1, sol(true, -3));
      this.rues = routes.filter((r) => RUES.test(r.type));
    }

    construireLampes(routes) {
      this.lampes = [];
      const occ = new Set();
      // les vrais lampadaires quand OpenStreetMap les connaît, sinon une estimation dans les rues habitées
      const vrais = this.reverberes.length > 12;
      if (vrais) for (const p of this.reverberes) {
 let dx = 1, dz = 0;
 for (let a = 0; a < 6.28; a += 0.52) if (this.estRoute(p.x + Math.cos(a) * 3.5, p.z + Math.sin(a) * 3.5)) { dx = Math.cos(a); dz = Math.sin(a); break; }
        this.lampes.push({ x: p.x, z: p.z, y: this.terrain.hauteur(p.x, p.z), dx, dz });
      }
      for (const r of routes) {
        if (vrais || !RUES.test(r.type) || r.invente || r.lit === 'no') continue;
 let reste = 9, cote = 1;
        for (let i = 0; i < r.p.length - 1; i++) {
          const a = r.p[i], b = r.p[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
   while (reste < d) {
     const o = (r.l / 2 + 0.7) * cote, x = a.x + ux * reste - uz * o, z = a.z + uz * reste + ux * o;
     reste += 27;
     if (Math.hypot(x, z) > RAYON + 60 || this.estBati(x, z) || this.estEau(x, z) || (r.lit !== 'yes' && !this.habite(x, z))) continue;
     const c = Math.round(x / 14) + ',' + Math.round(z / 14);
     if (occ.has(c)) continue;
     occ.add(c);
     // la tête du lampadaire avance au-dessus de la chaussée
     this.lampes.push({ x, z, y: this.terrain.hauteur(x, z), dx: uz * cote, dz: -ux * cote, etroit: r.l <= 6 });
     cote = -cote;
   }
   reste -= d;
 }
      }
      if (!this.lampes.length) return;
      // vieux centres et rues étroites : lanternes ; ailleurs : mâts à crosse
      const vieux = this.nbBatiments > 900;
      for (const l of this.lampes) l.ancien = vieux && (l.etroit || !this.libre(l.x, l.z, 2.6));
      const H = 7, geos = { mat: [], lan: [] };
      const fut = new T.LatheGeometry([[0.13, 0], [0.13, 0.9], [0.085, 1], [0.075, 3], [0.05, 6.2]].map(([a, b]) => new T.Vector2(a, b)), 12);
      const crosse = new T.TubeGeometry(new T.CatmullRomCurve3([[0, 6.15, 0], [0.05, 6.7, 0], [0.4, 7.02, 0], [1, 7.1, 0]].map((p) => new T.Vector3(...p))), 16, 0.035, 8);
      const tete = new T.SphereGeometry(1, 18, 10), pt = tete.attributes.position;
      for (let i = 0; i < pt.count; i++) pt.setXYZ(i, 1.28 + pt.getX(i) * 0.36, 7.08 + Math.max(pt.getY(i), -0.25) * 0.09, pt.getZ(i) * 0.14);
      tete.computeVertexNormals();
      geos.mat.push(fut, crosse, tete);
      // silhouette de la lanterne au loin ; le modèle détaillé l'enveloppe de près
      const pied = new T.CylinderGeometry(0.03, 0.035, 3.2, 6); pied.translate(0, 1.6, 0);
      const verre = new T.CylinderGeometry(0.1, 0.06, 0.3, 6); verre.translate(0, 3.33, 0);
      geos.lan.push(pied, verre);
      const mat = O.rendu.materiau({
        vertexShader: `varying vec3 vP,vN; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(instanceMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `varying vec3 vP,vN; void main(){ gl_FragColor=vec4(brume(eclairer(vec3(.045,.05,.052),normalize(vN),vP,.25+.3*uMouille),vP),1.); }`
      });
      const M = new T.Matrix4(), halo = [];
      const meshes = [];
      for (const [k, liste] of [['mat', this.lampes.filter((l) => !l.ancien)], ['lan', this.lampes.filter((l) => l.ancien)]]) {
 if (!liste.length) continue;
        const ms = geos[k].map((g) => new T.InstancedMesh(g, mat, liste.length));
        meshes.push(...ms);
        liste.forEach((l, i) => {
          M.makeRotationY(Math.atan2(-l.dz, l.dx)).setPosition(l.x, l.y, l.z);
   ms.forEach((m) => m.setMatrixAt(i, M));
          const e = l.ancien ? 0 : 1.3;
   l.tx = l.x + l.dx * e; l.tz = l.z + l.dz * e; l.ty = l.y + (l.ancien ? 3.3 : H - 0.02);
          halo.push(l.tx, l.ty, l.tz);
 });
      }
      meshes.forEach((m) => { m.frustumCulled = false; this.groupe.add(m); });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(halo, 3));
      const p = new T.Points(g, O.rendu.materiau({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { uEcran: (this.uEcran = { value: 900 }) },
        vertexShader: `uniform float uEcran; varying vec3 vP; void main(){ vP=position; vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v;
          gl_PointSize=clamp(uEcran*1.5/max(-v.z,.5),2.,260.); }`,
 fragmentShader: `varying vec3 vP; void main(){ float r=length(gl_PointCoord-.5)*2.; float d=length(vP-cameraPosition);
          float k=exp(-r*r*90.)*2.2+pow(max(1.-r,0.),3.)*(.05+.35*min(uDensite*260.,1.)); gl_FragColor=vec4(C_LAMPE*k*uVille*exp(-d*uDensite),1.); }`
      }));
      p.frustumCulled = false;
      p.renderOrder = 5;
      this.groupe.add(p);
    }

    planter(troncs, proj) {
      const r = hasard(Math.round((proj.lat + 90) * 1000) * 7 + Math.round((proj.lon + 180) * 1000));
      this.arbres = [];
      const froid = Math.abs(proj.lat) > 52;
      const ajouter = (x, z, t) => {
        const con = t && t.leaf_type ? t.leaf_type === 'needleleaved' : r() < (froid ? 0.45 : 0.18);
 const h = clamp(nombre(t && t.height) || (con ? 9 : 7) + r() * 6, 3, 30);
        const tropical = Math.abs(proj.lat) < 27;
 const pers = con || tropical || (t && t.leaf_cycle === 'evergreen') || r() < (Math.abs(proj.lat) < 44 ? 0.3 : 0.06);
 this.arbres.push({ x, z, y: this.terrain.hauteur(x, z) - 0.05, h, m: con ? 2 : r() < 0.5 ? 0 : 1, a: r() * 6.283, g: r(), p: pers ? 1 : 0, c: r() });
      };
      for (const p of troncs) if (!this.estBati(p.x, p.z) && !this.estEau(p.x, p.z)) ajouter(p.x, p.z, p.tags);
      // complète les zones vertes vues du ciel, là où OSM n'a pas d'arbres
      const voulu = Math.max(0, 1500 - this.arbres.length);
      for (let i = 0, n = 0; i < 9000 && n < voulu; i++) {
 const a = r() * 6.283, d = Math.pow(r(), 0.6) * 850, x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (this.estRoute(x, z) || !this.libre(x, z, 2) || this.estEau(x, z)) continue;
        const c = this.terrain.couleur(x, z);
        const vert = c ? c[1] > c[2] + 0.025 && c[1] > c[0] - 0.01 && c[0] + c[1] + c[2] < 1.25 : !this.terrain.pixels && r() < 0.15;
        if (vert) { ajouter(x, z); n++; }
      }
      this.maillesArbres = this.modeles.map((m) => ['pres', 'loin'].map((k) => {
        const g = m[k].clone(), max = k === 'pres' ? 130 : 1500;
 const inst = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
 g.setAttribute('aInst', inst);
        const im = new T.InstancedMesh(g, m.mat, max);
        im.frustumCulled = false;
        im.count = 0;
 this.groupe.add(im);
        return { im, inst };
      }));
      this.posLOD.set(1e9, 0, 0);
    }

    // Arbres détaillés près de l'observateur, simplifiés au loin
    majDetails(pos, force) {
      if (!this.maillesArbres || (!force && pos.distanceTo(this.posLOD) < 18)) return;
      this.posLOD.copy(pos);
      const t = this.arbres.map((a) => ({ a, d: Math.hypot(a.x - pos.x, a.z - pos.z, a.y - pos.y) })).sort((u, v) => u.d - v.d).slice(0, this.maxArbres);
      const nb = this.maillesArbres.map(() => [0, 0]);
      const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
      t.forEach(({ a, d }, i) => {
 if (d < 1.8) return;
        const k = i < 110 && d < 130 ? 0 : 1, c = this.maillesArbres[a.m][k], n = nb[a.m][k]++, e = a.h / 10;
 M.compose(new T.Vector3(a.x, a.y, a.z), Q.setFromAxisAngle(Y, a.a), new T.Vector3(e * (0.9 + 0.3 * a.c), e, e * (0.9 + 0.3 * a.c)));
        c.im.setMatrixAt(n, M);
 c.inst.setXYZ(n, a.g, a.p, a.c);
      });
      this.maillesArbres.forEach((m, i) => m.forEach((c, k) => {
 c.im.count = nb[i][k];
        c.im.instanceMatrix.needsUpdate = true;
        c.inst.needsUpdate = true;
      }));
    }

    saison(date, lat) {
      const j = (date.getMonth() * 30.4 + date.getDate() + (lat < 0 ? 182 : 0)) % 365;
      const s = O.util.smooth(85, 125, j) * (1 - O.util.smooth(290, 335, j));
      this.uFeuillage.value = Math.abs(lat) < 27 ? 1 : 0.03 + 0.97 * s;
    }

    lampesProches(pos) {
      const u = O.rendu.U.uLampes.value;
      const t = this.lampes.map((l) => ({ l, d: (l.tx - pos.x) ** 2 + (l.tz - pos.z) ** 2 })).sort((a, b) => a.d - b.d);
      const nuit = O.rendu.U.uVille.value;
      for (let i = 0; i < u.length; i++) {
        if (!t[i] || nuit < 0.01) { u[i].set(0, -9999, 0, 0); continue; }
        // la plus lointaine s'efface pour éviter un saut visible quand on marche
 const lim = t[u.length] ? t[u.length].d : 1e9, k = O.util.smooth(1, 0.7, t[i].d / lim);
 u[i].set(t[i].l.tx, t[i].l.ty, t[i].l.tz, nuit * 0.9 * k);
      }
    }

    // Endroit où se tenir : trottoir ('rue') ou chaussée ('voiture')
    placeRue(voiture) {
      let mieux = null;
      for (const r of this.rues) {
        if (voiture && r.type === 'pedestrian') continue;
 for (let i = 0; i < r.p.length - 1; i++) {
   const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
   if (L < 10) continue;
   const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
   const o = voiture ? r.l / 4 : r.l / 2 + 0.9;
   const px = x - uz * o, pz = z + ux * o;
   if (!this.libre(px, pz, voiture ? 1.2 : 0.5)) continue;
   const s = Math.hypot(x, z) - Math.min(L, 90) * 0.9 - r.l * 4;
   if (!mieux || s < mieux.s) mieux = { s, x: px, z: pz, dx: ux, dz: uz, nom: r.nom };
        }
      }
      return mieux || { x: 0, z: 0, dx: 1, dz: 0, nom: '' };
    }

    // Coin d'herbe dégagé pour planter la tente
    placeTente() {
      let mieux = null;
      const r = hasard(77);
      for (let i = 0; i < 3500; i++) {
 const a = r() * 6.283, d = 15 + r() * 560, x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (this.estRoute(x, z) || !this.libre(x, z, 4) || this.estEau(x, z) || this.estEau(x + 4, z) || this.estEau(x, z + 4)) continue;
        const c = this.terrain.couleur(x, z);
 const vert = c ? c[1] - Math.max(c[0], c[2]) : 0;
        const h = this.terrain.hauteur(x, z), pente = Math.abs(this.terrain.hauteur(x + 4, z) - h) + Math.abs(this.terrain.hauteur(x, z + 4) - h);
        const pres = this.arbres.length ? this.arbres.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z)), 99) : 20;
        const s = clamp(vert, -0.05, 0.06) * 2500 - pente * 30 - d * 0.1 - (pres < 3.5 ? 200 : 0) + (pres < 25 ? 25 : 0);
 if (!mieux || s > mieux.s) mieux = { s, x, z };
      }
      return mieux || { x: 12, z: -12 };
    }

    detruire() {
      if (!this.groupe) return;
      this.scene.remove(this.groupe);
      const gardes = new Set(this.modeles.map((m) => m.mat));
      this.groupe.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
 if (o.material && !gardes.has(o.material)) o.material.dispose();
      });
      this.groupe = this.mBat = null;
      this.maillesArbres = null;
    }
  }

  O.Quartier = Quartier;
})();
