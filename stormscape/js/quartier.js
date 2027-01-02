// Quartier en 3D depuis OpenStreetMap : bâtiments, rues, lampadaires et arbres.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { hasard, hash2, clamp, chargerJSON } = O.util;
  const RAYON = 900;
  const DEMI_MASQUE = 1000;
  const SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  const LARGEURS = {
    motorway: 14, trunk: 12, primary: 10, secondary: 8.5, tertiary: 7.5, residential: 6, unclassified: 6,
    living_street: 5.5, pedestrian: 6, service: 3.6, motorway_link: 6, trunk_link: 6, primary_link: 6,
    secondary_link: 6, tertiary_link: 6, footway: 2, path: 1.6, cycleway: 2, steps: 2, track: 3, bridleway: 2, road: 6, busway: 6.5, raceway: 9
  };
  const RUES = /^(primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$/;
  const cache = new Map();

  async function telecharger(lat, lon) {
    const cle = lat.toFixed(4) + ',' + lon.toFixed(4);
    if (cache.has(cle)) return cache.get(cle);
    const a = `(around:${RAYON},${lat.toFixed(5)},${lon.toFixed(5)})`;
    const e = `(around:1250,${lat.toFixed(5)},${lon.toFixed(5)})`;
    const q = `[out:json][timeout:40];(way["highway"]${a};);out geom 5000;(way["natural"="water"]${e};relation["natural"="water"]${e};way["natural"="wood"]${e};way["landuse"="forest"]${e};relation["natural"="wood"]${e};relation["landuse"="forest"]${e};node["highway"~"^(street_lamp|crossing)$"]${a};);out geom 4000;(way["building"]${a};relation["building"]${a};);out geom 9000;(way["barrier"~"^(wall|hedge|fence|guard_rail|retaining_wall)$"]${a};);out geom 1800;node["natural"="tree"]${a};out 4000;`;
    let derniere;
    for (const s of SERVEURS) {
      try {
 const j = await chargerJSON(s, {
   method: 'POST',
   headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
   body: 'data=' + encodeURIComponent(q)
        }, 50000);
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

    async charger(proj, annule, doux) {
      let el = null;
      this.proj = proj;
      try { el = await O.quartierDonnees(proj); } catch (e) { el = null; }
      if (annule()) return false;
      const souffle = () => (doux ? O.util.pause() : null);
      this.detruire();
      this.source = el ? 'OpenStreetMap' : 'indisponible';
      this.groupe = new T.Group();
      this.scene.add(this.groupe);
      const bat = [], routes = [], troncs = [], eaux = [], reverberes = [], bois = [], clotures = [];
      this.passages = [];
      const loc = (g) => g.filter(Boolean).map((p) => proj.versLocal(p.lat, p.lon));
      for (const e of el || []) {
        const t = e.tags || {};
 if (e.type === 'node') { const p = proj.versLocal(e.lat, e.lon); p.tags = t; p.lat = e.lat; p.lon = e.lon; (t.highway === 'street_lamp' ? reverberes : t.highway === 'crossing' ? this.passages : troncs).push(p); }
  else if (t.natural === 'wood' || t.landuse === 'forest') { for (const g of e.geometry ? [e.geometry] : (e.members || []).filter((m) => m.geometry && m.role !== 'inner').map((m) => m.geometry)) bois.push(loc(g)); }
  else if (t.barrier && e.geometry) clotures.push({ p: nettoyer(loc(e.geometry)), type: t.barrier, h: nombre(t.height) });
 else if (t.natural === 'water') {
          const m = e.geometry ? null : (e.members || []).filter((k) => k.geometry);
   const cherche = (role) => anneaux(m.filter((k) => (k.role || 'outer') === role).map((k) => loc(k.geometry)));
          eaux.push(m ? [...cherche('outer'), ...cherche('inner')] : [loc(e.geometry)]);
        }
 else if (t.building && t.building !== 'no') {
          if (e.type === 'way' && e.geometry) bat.push({ ext: nettoyer(loc(e.geometry)), trous: [], t, id: e.id });
          else if (e.members) {
     const pris = (role) => anneaux(e.members.filter((m) => m.geometry && (m.role || 'outer') === role).map((m) => loc(m.geometry))).map(nettoyer);
     const ext = pris('outer'), trous = pris('inner');
     ext.forEach((x) => bat.push({ ext: x, trous: ext.length === 1 ? trous : [], t, id: e.id }));
   }
 } else if (t.highway && e.geometry && e.geometry.length > 1 && t.area !== 'yes' && LARGEURS[t.highway]) {
    // la largeur dite par OpenStreetMap passe avant l'estimation
    const voies = nombre(t.lanes), l = nombre(t.width) || (voies > 1 && LARGEURS[t.highway] > 5 ? voies * 3.2 + (voies > 2 ? 1 : 0) : LARGEURS[t.highway]);
    const couche = nombre(t.layer), r = { id: e.id, p: nettoyer(loc(e.geometry)), type: t.highway, l: clamp(l, 1.4, 26), nom: t.name || t.ref || '', lit: t.lit, surface: t.surface || '', tunnel: !!t.tunnel && t.tunnel !== 'no', pont: !!t.bridge && t.bridge !== 'no', couche };
    if (r.p.length > 1) routes.push(r);
  }
      }
      if (!routes.some((r) => RUES.test(r.type))) {
 routes.push({ p: [{ x: -420, z: 6 }, { x: 420, z: 6 }], type: 'residential', l: 6, nom: '', surface: '', invente: true });
      }
      this.eaux = eaux;
      this.reverberes = reverberes;
      this.plan = null;
      this.contours = bat.map((b) => b.ext);
      this.routesSol = routes.filter((r) => !r.pont && !r.tunnel && r.l > 3);
      // un pont enjambe-t-il une autre rue ?
      for (const r of routes) if (r.pont) r.croise = this.routesSol.some((k) => k.p.some((a, i) => i && r.p.some((b, j) => j && O.util.croise(k.p[i - 1], a, r.p[j - 1], b))));
      await souffle();
      this.preparerRoutes(routes);
      await souffle();
      this.dessinerBois(bois);
      this.dessinerMasque(bat, routes);
      await souffle();
      await this.dessinerCarrefours(routes, doux);
      await souffle();
      await this.construireBatiments(bat, doux);
      await souffle();
      await this.construireRues(routes, doux);
      await souffle();
      this.construireClotures(clotures);
      this.construireLampes(routes.filter((r) => !r.pont && !r.tunnel));
      await souffle();
      this.planter(troncs, proj);
      await souffle();
      if (this.surRues) this.surRues(routes.filter((r) => !r.pont && !r.tunnel));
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
  if (r.tunnel && !r.pts.some((p) => p.ouvert)) continue;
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

    dessinerBois(l) {
      const n = 500, c = document.createElement('canvas'); c.width = c.height = n;
      const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(n / 2000, 0, 0, n / 2000, n / 2, n / 2); x.fillStyle = '#f00';
      for (const p of l) { x.beginPath(); p.forEach((a, i) => (i ? x.lineTo(a.x, a.z) : x.moveTo(a.x, a.z))); x.fill(); }
      const d = x.getImageData(0, 0, n, n).data; this.bois = new Uint8Array(n * n); for (let i = 0; i < this.bois.length; i++) this.bois[i] = d[i * 4] > 99 ? 1 : 0;
    }
    estBois(x, z) { const i = Math.floor(x / 4 + 250), j = Math.floor(z / 4 + 250); return i >= 0 && j >= 0 && i < 500 && j < 500 && this.bois[j * 500 + i] === 1; }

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
      this.arbres = [];
      const froid = Math.abs(proj.lat) > 52, tropical = Math.abs(proj.lat) < 27;
      const ajouter = (x, z, t, r, foret) => {
        const con = t && t.leaf_type ? t.leaf_type === 'needleleaved' : r() < (froid ? 0.5 : this.terrain.altitude > 900 ? 0.6 : 0.18);
 const h = clamp(nombre(t && t.height) || (con ? 9 : 7) + r() * 6 + (foret ? 3 : 0), 3, 34);
 const pers = con || tropical || (t && t.leaf_cycle === 'evergreen') || r() < (Math.abs(proj.lat) < 44 ? 0.3 : 0.06);
 this.arbres.push({ x, z, y: this.terrain.hauteur(x, z) - 0.05, h, m: con ? 2 : r() < 0.5 ? 0 : 1, a: r() * 6.283, g: r(), p: pers ? 1 : 0, c: r() });
      };
      for (const p of troncs) if (!this.estBati(p.x, p.z) && !this.estEau(p.x, p.z)) ajouter(p.x, p.z, p.tags, hasard(Math.round((p.lat + 90) * 1e6) ^ Math.round((p.lon + 180) * 1e6)));
      // grille fixée au globe : un arbre reste au même endroit quand la carte se recharge en roulant
      const pas = 1 / 4194304, E = proj.echelle, i0 = Math.ceil((proj.cx - 930 / E) / pas), i1 = Math.floor((proj.cx + 930 / E) / pas), j0 = Math.ceil((proj.cy - 930 / E) / pas), j1 = Math.floor((proj.cy + 930 / E) / pas);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
 const r = hasard(Math.floor(hash2(i, j) * 4294967295)), x = ((i + r()) * pas - proj.cx) * E, z = ((j + r()) * pas - proj.cy) * E, sort = r(), foret = this.estBois(x, z);
        if (sort > (foret ? 0.62 : 0.17)) continue;
        const c = this.terrain.couleur(x, z), vert = c ? c[1] > c[2] + 0.025 && c[1] > c[0] - 0.01 && c[0] + c[1] + c[2] < 1.25 : !this.terrain.pixels && sort < 0.03;
        if (!foret && !vert) continue;
 if (this.estRoute(x, z) || !this.libre(x, z, 2) || this.estEau(x, z)) continue;
        ajouter(x, z, null, r, foret);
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
        if (this.carrefour(x, z, 2)) continue;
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
 if (o.material && !gardes.has(o.material)) O.util.jeter(o.material);
      });
      this.groupe = this.mBat = null;
      this.maillesArbres = null;
    }
  }

  const enCours = new Map();
  // Une seule demande par lieu, même si deux parties du programme l'attendent
  O.quartierDonnees = (proj) => { const k = proj.lat.toFixed(4) + ',' + proj.lon.toFixed(4); if (!enCours.has(k)) { const p = telecharger(proj.lat, proj.lon); enCours.set(k, p); p.catch(() => {}).then(() => setTimeout(() => enCours.delete(k), 3000)); } return enCours.get(k); };
  O.Quartier = Quartier;
})();
