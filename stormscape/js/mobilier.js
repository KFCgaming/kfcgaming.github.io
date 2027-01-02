// Objets posés dans le décor : voitures garées, mobilier urbain, sous-bois, campement.
// Seuls les exemplaires proches de l'observateur sont dessinés.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { hasard, lerp } = O.util;
  const fini = (s) => (n) => n.endsWith(s);

  // rayon de visibilité (m), nombre maximal affiché, souplesse au vent
  const TYPES = {
    lampe: { id: 'street_lamp_01', R: 130, max: 22 },
    bachee: { id: 'covered_car', R: 150, max: 6 },
    banc: { id: 'painted_wooden_bench', R: 90, max: 24 },
    poubelle: { id: 'metal_trash_can', garder: (n) => !n.includes('rust'), R: 70, max: 10 },
    poubelle2: { id: 'metal_trash_can', garder: (n) => n.includes('rust'), R: 70, max: 10 },
    sac: { id: 'trashbag', R: 60, max: 14 },
    bac: { id: 'planter_box_01', R: 60, max: 16 },
    souche: { id: 'tree_stump_01', R: 55, max: 4 },
    roche: { id: 'rock_07', R: 55, max: 8 },
    foyer: { id: 'stone_fire_pit', R: 60, max: 1 },
    table: { id: 'wooden_picnic_table', R: 90, max: 4 }
  };
  for (const k of 'abc') TYPES['branche_' + k] = { id: 'dry_branches_medium_01', garder: fini('_' + k), R: 40, max: 8 };
  for (const k of 'abcd') {
    TYPES['fougere_' + k] = { id: 'fern_02', garder: fini('_' + k), R: 45, max: 40, souple: 0.7 };
    TYPES['buisson_' + k] = { id: 'shrub_03', garder: fini('_' + k), R: 45, max: 50, souple: 0.6 };
  }
  for (const k of 'abcde') TYPES['herbe_' + k] = { id: 'weed_plant_02', garder: fini(`_${k}_LOD0`), R: 22, max: 24, souple: 0.3 };

  // ---------- Voiture garée, modelée par sections ----------
  function geoVoiture() {
    const pos = [], part = [], idx = [];
    const entre = (t, z) => { for (let i = 1; i < t.length; i++) if (z <= t[i][0]) { const [a, b] = [t[i - 1], t[i]], k = (z - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], k * k * (3 - 2 * k) * 0.5 + k * 0.5); } return t[t.length - 1][1]; };
    const CEINTURE = [[-2.12, 0.6], [-2.02, 0.72], [-1.8, 0.8], [-1.1, 0.93], [-0.8, 0.95], [1.6, 1.0], [1.95, 0.98], [2.06, 0.86], [2.1, 0.62]];
    const LARG = [[-2.12, 0.6], [-2.03, 0.76], [-1.85, 0.84], [-1.3, 0.885], [0, 0.9], [1.4, 0.885], [1.9, 0.83], [2.05, 0.77], [2.1, 0.68]];
    const BAS = [[-2.12, 0.36], [-2, 0.24], [-1.6, 0.2], [1.7, 0.2], [2, 0.28], [2.1, 0.4]];
    const TOIT = [[-0.98, 0.94], [-0.75, 1.1], [-0.3, 1.37], [0.1, 1.45], [0.8, 1.46], [1.35, 1.39], [1.7, 1.2], [1.96, 0.97]];
    const nappe = (zs, section, p) => {
      const base = pos.length / 3;
      let m = 0;
      for (const z of zs) { const s = section(z); m = s.length; for (const [x, y, dz] of s) { pos.push(x, y, z + (dz || 0)); part.push(p); } }
      for (let i = 1; i < zs.length; i++) for (let j = 1; j < m; j++) { const a = base + (i - 1) * m + j - 1, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      return [base, m, zs.length];
    };
    const miroir = (d) => [...d, ...d.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])];
    const suite = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    const corps = (z) => { const w = entre(LARG, z), h = entre(CEINTURE, z), b = entre(BAS, z); return miroir([[w * 0.88, b], [w * 0.96, b + 0.05], [w, lerp(b, h, 0.35)], [w * 1.005, lerp(b, h, 0.6)], [w * 0.985, h - 0.1], [w * 0.95, h - 0.035], [w * 0.88, h], [w * 0.5, h + 0.022], [0, h + 0.032]]); };
    const zs = [-2.12, -2.08, -2.02, -1.94, ...suite(-1.85, 1.85, 30), 1.93, 2.0, 2.06, 2.1];
    const [b0, m, n] = nappe(zs, corps, 0);
    // avant et arrière fermés
    for (const [k, sens] of [[0, 1], [n - 1, -1]]) {
      const c = pos.length / 3, q = b0 + k * m;
      pos.push(0, 0.48, zs[k]); part.push(0);
      for (let j = 1; j < m; j++) sens > 0 ? idx.push(c, q + j, q + j - 1) : idx.push(c, q + j - 1, q + j);
    }
    nappe([-0.98, -0.86, ...suite(-0.7, 1.7, 22), 1.84, 1.96], (z) => {
      const t = entre(TOIT, z), b = entre(CEINTURE, z) - 0.03, k = Math.max(0, (t - b) / 0.5), wb = entre(LARG, z) * 0.9, wt = wb - 0.19 * k;
      return miroir([[wb, b], [lerp(wb, wt, 0.5) + 0.012, lerp(b, t, 0.45)], [wt + 0.012, lerp(b, t, 0.84)], [wt - 0.035, lerp(b, t, 0.95)], [wt - 0.12, t], [wt * 0.45, t + 0.018 * k], [0, t + 0.024 * k]]);
    }, 1);
    // rétroviseurs
    for (const s of [-1, 1]) { const g = new T.SphereGeometry(1, 10, 8), q = g.attributes.position, b = pos.length / 3; for (let i = 0; i < q.count; i++) { pos.push(s * 0.97 + q.getX(i) * 0.1, 1.0 + q.getY(i) * 0.07, -0.62 + q.getZ(i) * 0.055); part.push(3); } idx.push(...[...g.index.array].map((i) => i + b)); }
    // roues : pneu arrondi et jante
    for (const s of [-1, 1]) for (const z of [-1.32, 1.3]) {
      const prof = [[0, -0.03], [0.07, -0.025], [0.2, 0.005], [0.215, -0.02], [0.225, 0.01], [0.28, 0.025], [0.31, 0], [0.315, -0.06], [0.31, -0.17], [0.1, -0.19]], N = 28, b = pos.length / 3;
      for (const [r, x] of prof) for (let i = 0; i <= N; i++) { const a = (i / N) * 6.28318; pos.push(s * (0.865 + x), 0.315 + Math.cos(a) * r, z + Math.sin(a) * r); part.push(2); }
      for (let k = 1; k < prof.length; k++) for (let i = 0; i < N; i++) { const a = b + (k - 1) * (N + 1) + i, c = a + N + 1; s > 0 ? idx.push(a, a + 1, c, c, a + 1, c + 1) : idx.push(a, c, a + 1, a + 1, c, c + 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('aPart', new T.Float32BufferAttribute(part, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function matVoiture() {
    return O.rendu.materiau({
      side: T.DoubleSide,
      vertexShader: /* glsl */`attribute float aPart; attribute vec3 aCoul; varying vec3 vP,vN,vO,vC,vNo; varying float vT;
        void main(){ vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vO=position; vNo=normal; vN=mat3(instanceMatrix)*normal; vC=aCoul; vT=aPart; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`
        varying vec3 vP,vN,vO,vC,vNo; varying float vT;
        float boite(vec2 p,vec2 c,vec2 d,float e){ vec2 q=abs(p-c)-d; return smoothstep(e,-e,max(q.x,q.y)); }
        void main(){
          vec3 N=normalize(vN); if(dot(N,cameraPosition-vP)<0.) N=-N; vec3 n=normalize(vNo);
   vec3 a=vC; float r=.62; float e=max(fwidth(vO.z)+fwidth(vO.y)+fwidth(vO.x),.002)*.6; vec3 em=vec3(0.);
          float cote=smoothstep(.45,.7,abs(n.x));
          float dr=min(length(vO.yz-vec2(.315,-1.32)),length(vO.yz-vec2(.315,1.3)));
   vec3 verre=vec3(.012,.015,.017);
   if(vT<.5){
            if(dr<.365&&abs(vO.x)>.5&&cote>.1) { if(vO.y<.69) discard; }
     float arche=smoothstep(.41+e,.41-e,dr)*cote; a=mix(a,vec3(.02),arche); r=mix(r,.1,arche);
     // joints de portes et de capot
     float j=0.; for(int i=0;i<3;i++){ float z=i==0?-.72:i==1?.28:1.12; j=max(j,smoothstep(.006+e,.002,abs(vO.z-z-(i==2?.12*sin(vO.y*4.):0.)))*step(.3,vO.y)); }
     j=max(j,smoothstep(.006+e,.002,abs(vO.y-.3))*step(abs(vO.z),.95)); a*=1.-.8*j*cote;
     float cap=smoothstep(.006+e,.002,abs(abs(vO.x)-.7+.06*(vO.z+1.)))*step(vO.z,-1.)*smoothstep(.5,.8,n.y); a*=1.-.7*cap;
     // bas de caisse, calandre, plaque, poignées
     a=mix(a,vec3(.022),smoothstep(.31+e,.31-e,vO.y));
     float av=step(vO.z,-1.8),ar=step(1.8,vO.z);
     float gr=boite(vec2(abs(vO.x),vO.y),vec2(0.,.47),vec2(.42,.075),e)*av; a=mix(a,vec3(.015)*(1.+2.*step(.5,fract(vO.y*34.))),gr); r=mix(r,.3,gr);
     float pl=boite(vO.xy,vec2(0.,mix(.45,.62,ar)),vec2(.26,.055),e)*max(av,ar); vec3 cp=mix(vec3(.62),vec3(.03,.07,.4),step(.225,abs(vO.x))); cp=mix(cp,vec3(.03),step(.5,h21(vec2(floor(vO.x*26.),vC.x*99.)))*step(abs(vO.x),.19)*boite(vO.xy,vec2(0.,mix(.45,.62,ar)),vec2(.2,.032),e)*step(.25,fract(vO.x*26.))); a=mix(a,cp,pl);
            float ph=boite(vec2(abs(vO.x),vO.y),vec2(.68,.655),vec2(.17,.06),e)*av; a=mix(a,mix(vec3(.05),vec3(.5),smoothstep(.055,.02,length(vec2(abs(vO.x)-.66,vO.y-.655)))),ph); r=mix(r,1.,ph);
     float fe=boite(vec2(abs(vO.x),vO.y),vec2(.68,.8),vec2(.13,.1),e)*ar; a=mix(a,vec3(.2,.008,.006)*(1.+.5*step(.5,fract(vO.y*22.))),fe); r=mix(r,.9,fe);
     float po=boite(vO.zy,vec2(.1,.8),vec2(.09,.016),e)+boite(vO.zy,vec2(.95,.8),vec2(.08,.016),e); a=mix(a,a*.45+.02,min(po,1.)*cote);
            a*=.45+.55*smoothstep(.18,.55,vO.y);
          } else if(vT<1.5){
     // vitres et montants
     float lat=step(.5,abs(n.x));
     float haut=mix(1.39,1.36,smoothstep(.9,1.4,vO.z)); float vi=smoothstep(.985-e,.985+e,vO.y)*smoothstep(haut+e,haut-e,vO.y);
     float mont=smoothstep(.035+e,.035,abs(vO.z-.28))+smoothstep(.05+e,.05,abs(vO.z-1.2-.3*(1.2-vO.y)));
            float bord=smoothstep(-.66-e,-.66+e,vO.z-(vO.y-.98)*1.12)*smoothstep(1.62+e,1.62-e,vO.z+(vO.y-.98)*.75);
     float lt=vi*bord*(1.-min(mont,1.));
     float larg=mix(.77,.56,clamp((vO.y-.95)/.45,0.,1.));
     float pb=smoothstep(larg+e,larg-e,abs(vO.x))*step(.965,vO.y)*max(step(vO.z,-.22-.0)*step(vO.y,1.395),step(1.4,vO.z)*step(vO.y,1.355));
     float v=mix(pb,lt,lat); a=mix(a,verre,v); r=mix(r,1.,v);
     a=mix(a,vec3(.015),min(mont,1.)*vi*bord*lat);
   } else if(vT<2.5){
     float d=min(length(vO.yz-vec2(.315,-1.32)),length(vO.yz-vec2(.315,1.3))); vec2 q=vO.yz-vec2(.315,vO.z<0.?-1.32:1.3); float an=atan(q.y,q.x);
     float rayon=smoothstep(.12,.3,abs(sin(an*2.5))*smoothstep(.02,.15,d)); float ja=smoothstep(.212+e,.212-e,d);
     a=mix(vec3(.02),mix(vec3(.3,.31,.32),vec3(.012),rayon*smoothstep(.06,.075,d)*smoothstep(.195,.18,d)),ja); r=mix(.08,.55,ja);
          }
          // gouttes et salissures
          vec2 gq=(abs(n.y)>.6?vO.xz:abs(n.x)>.5?vO.zy:vO.xy)*70.; vec2 i=floor(gq),d=fract(gq)-.5; float di=length(vP-cameraPosition);
   float g=smoothstep(.36,.2,length(d))*step(.5,h21(i))*uMouille*smoothstep(9.,2.,di); N=normalize(N+vec3(d.x,0.,d.y)*g*1.2);
          a*=1.-.12*fbm2(vO.zy*3.+vC.xy*40.);
   float nb=uNeigeSol*smoothstep(.45,.85,n.y); a=mix(a,vec3(.76,.79,.84),nb); r*=1.-nb*.95;
          gl_FragColor=vec4(brume(eclairer(a,N,vP,r),vP),1.);
        }`
    });
  }
  const PEINTURES = [[0.34, 0.35, 0.36], [0.5, 0.5, 0.49], [0.5, 0.5, 0.49], [0.016, 0.017, 0.02], [0.016, 0.017, 0.02], [0.07, 0.075, 0.08], [0.07, 0.075, 0.08], [0.02, 0.045, 0.12], [0.18, 0.012, 0.012], [0.12, 0.1, 0.075], [0.03, 0.07, 0.055]];

  class Mobilier {
    constructor(scene, terrain, quartier) {
      this.scene = scene; this.terrain = terrain; this.quartier = quartier;
      this.objets = []; this.camp = [];
      this.groupe = new T.Group();
      scene.add(this.groupe);
      this.lots = {};
      this.portee = 1;
      this.pos = new T.Vector3(1e9, 0, 0);
      const g = geoVoiture(), m = new T.InstancedMesh(g, matVoiture(), 90);
      this.teintes = new T.InstancedBufferAttribute(new Float32Array(270), 3);
      g.setAttribute('aCoul', this.teintes);
      m.frustumCulled = false; m.count = 0;
      this.groupe.add(m);
      this.lots.voiture = { R: 260, max: 90, m: [m] };
    }

    regler(q) { this.portee = { legere: 0.45, normale: 0.8, haute: 1, ultra: 1.25 }[q] || 1; this.pos.set(1e9, 0, 0); }

    // Les modèles ne sont lus que si le lieu en a besoin
    async demander(t) {
      const D = TYPES[t], lot = (this.lots[t] = { R: D.R, max: D.max, m: [] });
      try {
 for (const p of await O.obj.extraire(D.id, D.garder)) {
          p.mat.monde = p.mat.monde || O.obj.matMonde(p.mat, { souple: D.souple });
          const m = new T.InstancedMesh(p.geo, p.mat.monde, D.max);
          m.frustumCulled = false; m.count = 0;
          if (p.mat.mode === 'BLEND') m.renderOrder = 4;
   this.groupe.add(m); lot.m.push(m);
        }
        this.pos.set(1e9, 0, 0);
      } catch (e) { console.warn('Modèle ignoré :', e.message); }
    }

    // ---------- Répartition ----------
    garnir(routes) {
      let r = hasard(4242);
      const q = this.quartier, l = (this.objets = []), h = (x, z) => this.terrain.hauteur(x, z);
      const poser = (t, x, z, a, e, dy) => l.push({ t, x, z, y: h(x, z) + (dy || 0), a, e: e || 1, c: PEINTURES[Math.floor(r() * PEINTURES.length)] });
      const places = [q.placeRue(false), q.placeRue(true)];
      const loin = (x, z, d) => places.every((p) => Math.hypot(p.x - x, p.z - z) > d);
      for (const k of q.lampes) if (k.ancien) poser('lampe', k.x, k.z, Math.atan2(-k.dz, k.dx));
      const occ = new Set(), libre = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (occ.has(Math.round(x / d) + i + ',' + (Math.round(z / d) + j) + ':' + d)) return false; return true; };
      for (const c of routes) {
        if (!/^(secondary|tertiary|residential|unclassified|living_street|pedestrian)$/.test(c.type) || c.invente) continue;
        const pieton = c.type === 'pedestrian';
        r = hasard((c.id || 7) % 4294967291);
        for (let i = 0; i < c.p.length - 1; i++) {
   const a = c.p[i], b = c.p[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
          for (const cote of [-1, 1]) for (let s = 7; s < L - 7; s += 5.6) {
     const pt = (o) => [a.x + ux * s - uz * o * cote, a.z + uz * s + ux * o * cote];
     const [vx, vz] = pt(c.l / 2 + 0.12);
     if (Math.hypot(vx, vz) > 560 || !q.habite(vx, vz)) continue;
     const t = r(), sens = Math.atan2(ux, uz);
            // voitures à cheval sur le trottoir, hors carrefours et hors du point de vue
            if (!pieton && t < 0.5 && loin(vx, vz, 7.5) && q.libre(vx, vz, 1.25) && !q.carrefour(vx, vz, 4) && libre(vx, vz, 3)) {
occ.add(Math.round(vx / 3) + ',' + Math.round(vz / 3) + ':3');
       poser(r() < 0.05 ? 'bachee' : 'voiture', vx, vz, sens + (r() < 0.8 === cote > 0 ? Math.PI : 0) + (r() - 0.5) * 0.05, 0.96 + 0.08 * r(), 0.07);
       continue;
     }
     const [x, z] = pt(pieton ? c.l / 2 - 0.4 : c.l / 2 + 1.35);
     if (t < 0.5 || t > 0.68 || !loin(x, z, 2.6) || !q.libre(x, z, 0.35) || q.carrefour(x, z, 1)) continue;
     const face = Math.atan2(uz * cote, -ux * cote), k = r();
     if (k < 0.3) poser('banc', x, z, face, 1, 0.08);
     else if (k < 0.5) poser(r() < 0.5 ? 'poubelle' : 'poubelle2', x, z, face + (r() - 0.5), 0.95, 0.08);
     else if (k < 0.66) for (let n = 0; n < 1 + r() * 3; n++) poser('sac', x + (r() - 0.5) * 1.1, z + (r() - 0.5) * 1.1, r() * 6.28, 0.8 + 0.4 * r(), 0.07);
            else {
poser('bac', x, z, face, 1.05, 0.08);
       for (let n = 0; n < 5; n++) { const d = (n - 2) * 0.17; poser('buisson_' + 'abcd'[n % 4], x + Math.cos(face) * d, z - Math.sin(face) * d, r() * 6.28, 1.1 + 0.5 * r(), 0.4); }
     }
   }
        }
      }
      // sous-bois : autour des arbres hors des rues
      for (const a of q.arbres) {
        r = hasard(Math.floor(a.g * 4294967295));
        const pres = (d0, d1) => { const t = r() * 6.28, d = d0 + (d1 - d0) * r(); return [a.x + Math.cos(t) * d, a.z + Math.sin(t) * d]; };
        const ok = (x, z) => !q.estRoute(x, z) && !q.estEau(x, z) && !q.estBati(x, z);
        const mettre = (p, n, d0, d1, t, e0, e1, dy) => { for (let i = 0; i < n; i++) if (r() < p) { const [x, z] = pres(d0, d1); if (ok(x, z)) poser(t(), x, z, r() * 6.28, lerp(e0, e1, r()), dy); } };
        const foret = a.m === 2 ? 1.3 : 1;
        mettre(0.3 * foret, 4, 0.7, 4, () => 'fougere_' + 'abcd'[Math.floor(r() * 4)], 0.7, 1.5);
        mettre(0.35, 4, 0.6, 5, () => 'buisson_' + 'abcd'[Math.floor(r() * 4)], 1.1, 2.6);
        mettre(0.25, 4, 0.4, 5, () => 'herbe_' + 'abcde'[Math.floor(r() * 5)], 1, 1.8);
        mettre(0.16, 2, 0.8, 3.5, () => 'branche_' + 'abc'[Math.floor(r() * 3)], 0.8, 1.6);
        mettre(0.05, 1, 2, 5, () => 'roche', 2.5, 7, -0.05);
        mettre(0.03, 1, 2.5, 5, () => 'souche', 0.6, 0.95);
      }
      this.grille = new Map();
      for (const o of l) if (o.t === 'voiture' || o.t === 'bachee') for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = Math.floor(o.x / 6) + i + ',' + (Math.floor(o.z / 6) + j); if (!this.grille.has(k)) this.grille.set(k, []); this.grille.get(k).push(o); }
      this.pos.set(1e9, 0, 0);
    }

    degager(x, z, r) {
      const reste = this.objets.filter((o) => (o.t !== 'voiture' && o.t !== 'bachee') || Math.hypot(o.x - x, o.z - z) > r);
      if (reste.length === this.objets.length) return;
      const otes = new Set(this.objets); reste.forEach((o) => otes.delete(o));
      this.objets = reste;
      if (this.grille) for (const [k, l] of this.grille) this.grille.set(k, l.filter((o) => !otes.has(o)));
      this.pos.set(1e9, 0, 0);
    }

    bloque(x, z) {
      for (const o of this.grille ? this.grille.get(Math.floor(x / 6) + ',' + Math.floor(z / 6)) || [] : []) { const dx = x - o.x, dz = z - o.z, s = Math.sin(o.a), c = Math.cos(o.a); if (Math.abs(dx * c - dz * s) < 0.9 && Math.abs(dx * s + dz * c) < 2.1) return true; }
      return false;
    }

    // Foyer et table devant la tente ; renvoie les zones à garder sans herbe
    camper(p) {
      this.camp = [];
      if (!p) return [];
      const en = (av, co) => [p.x + p.dx * av - p.dz * co, p.z + p.dz * av + p.dx * co], cap = Math.atan2(p.dx, p.dz), nus = [];
      for (const [t, av, co, a, rayon] of [['foyer', 4.1, -0.5, 0.4, 0.95], ['table', 7.2, 2.6, 1.15, 0], ['sac', 2.4, 1.9, 1, 0]]) {
 const [x, z] = en(av, co);
        if (this.quartier.estEau(x, z) || !this.quartier.libre(x, z, 1)) continue;
        this.camp.push({ t, x, z, y: this.terrain.hauteur(x, z) - (t === 'table' ? 0.03 : 0), a: cap + a, e: t === 'sac' ? 0.8 : 1, c: PEINTURES[0] });
 if (rayon) nus.push([x, z, rayon]);
      }
      this.pos.set(1e9, 0, 0);
      return nus;
    }

    vider() { this.objets = []; this.camp = []; for (const l of Object.values(this.lots)) for (const m of l.m) m.count = 0; }

    maj(pos) {
      if (pos.distanceTo(this.pos) < 5) return;
      this.pos.copy(pos);
      const par = {};
      for (const o of [...this.objets, ...this.camp]) {
        const R = (o.t === 'voiture' ? 260 : TYPES[o.t].R) * this.portee, d = Math.hypot(o.x - pos.x, o.y - pos.y, o.z - pos.z);
 // rien d'encombrant dans la tente ou la voiture de l'observateur
        if (d < R) (par[o.t] = par[o.t] || []).push([d, o]);
      }
      const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), P = new T.Vector3(), E = new T.Vector3();
      for (const t in par) if (!this.lots[t]) this.demander(t);
      for (const [t, lot] of Object.entries(this.lots)) {
        const l = (par[t] || []).sort((a, b) => a[0] - b[0]).slice(0, lot.max);
        l.forEach(([, o], i) => {
          M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(Y, o.a), E.setScalar(o.e));
          for (const m of lot.m) m.setMatrixAt(i, M);
   if (t === 'voiture') this.teintes.setXYZ(i, ...o.c);
        });
 for (const m of lot.m) { m.count = l.length; m.instanceMatrix.needsUpdate = true; }
        if (t === 'voiture') this.teintes.needsUpdate = true;
      }
    }
  }

  O.Mobilier = Mobilier;
})();
