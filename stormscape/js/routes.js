// Rues, carrefours, ponts et tunnels. Complète la classe Quartier.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, smooth } = O.util;
  const DEMI = 1000, HAUT = 5.4; // demi-côté couvert (m), gabarit d'un tunnel (m)
  const cleN = (p) => Math.round(p.x * 5) + ',' + Math.round(p.z * 5);
  const TERRE = /^(unpaved|dirt|earth|ground|gravel|fine_gravel|grass|mud|sand|compacted|pebblestone|woodchips)$/, PAVE = /^(sett|cobblestone|unhewn_cobblestone|paving_stones|bricks?)$/;

  // Découpe un tracé tous les 4 m
  function decouper(r) {
    const pts = [];
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 4));
      for (let k = 0; k < n; k++) pts.push({ x: lerp(a.x, b.x, k / n), z: lerp(a.z, b.z, k / n) });
    }
    const f = r.p[r.p.length - 1];
    pts.push({ x: f.x, z: f.z });
    let s = 0;
    pts.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.s = s; p.nx = -(b.z - a.z) / L; p.nz = (b.x - a.x) / L;
    });
    r.long = s;
    return (r.pts = pts);
  }

  Object.assign(O.Quartier.prototype, {
    // À faire avant les masques : altitude des ponts et des tunnels
    preparerRoutes(routes) {
      const h = (p) => this.terrain.hauteur(p.x, p.z), noeuds = new Map(), ouv = routes.filter((r) => r.pont || r.tunnel);
      for (const r of routes) {
        decouper(r);
        r.sol = TERRE.test(r.surface) || (!r.surface && /^(track|path|bridleway)$/.test(r.type)) ? 2 : PAVE.test(r.surface) ? 1 : 0;
      }
      // un ouvrage est souvent coupé en plusieurs tronçons : seules les extrémités libres touchent le sol
      const genre = (r) => (r.tunnel ? 'T' : 'P');
      const autres = new Set();
      for (const r of routes) if (!r.pont && !r.tunnel) r.p.forEach((p) => autres.add(cleN(p)));
      for (const r of ouv) for (const p of [r.p[0], r.p[r.p.length - 1]]) {
        const k = genre(r) + cleN(p), n = noeuds.get(k) || { y: h(p) + 0.1, v: [], fixe: false };
 n.v.push(r); if (autres.has(cleN(p))) n.fixe = true;
        noeuds.set(k, n);
      }
      for (const n of noeuds.values()) if (n.v.length === 1) n.fixe = true;
      const bouts = (r) => [noeuds.get(genre(r) + cleN(r.p[0])), noeuds.get(genre(r) + cleN(r.p[r.p.length - 1]))];
      for (let t = 0; t < 120; t++) for (const n of noeuds.values()) {
 if (n.fixe) continue;
        let s = 0, w = 0;
        for (const r of n.v) { const [a, b] = bouts(r), m = a === n ? b : a, q = 1 / Math.max(r.long, 1); s += m.y * q; w += q; }
 n.y = s / w;
      }
      // distance jusqu'à la sortie la plus proche, à travers les tronçons voisins
      for (const n of noeuds.values()) n.d = n.fixe ? 0 : 1e6;
      for (let t = 0; t < 20; t++) for (const r of ouv) { const [a, b] = bouts(r); a.d = Math.min(a.d, b.d + r.long); b.d = Math.min(b.d, a.d + r.long); }

      this.dalles = new Map();
      for (const r of ouv) {
 const [a, b] = bouts(r), total = r.long + Math.min(a.d, 1e5) + Math.min(b.d, 1e5);
 for (const p of r.pts) {
   const t = p.s / r.long, libre = Math.min(a.d + p.s, b.d + r.long - p.s), sol = h(p), droite = lerp(a.y, b.y, t);
   p.sortie = libre;
   if (r.tunnel) {
     // pas assez de terre au-dessus : la route plonge, en gardant une pente praticable
     const manque = Math.max(0, HAUT + 1.6 - (sol - droite));
     p.y = droite - Math.min(manque, Math.min(HAUT + 2.4, total * 0.045) * smooth(0, Math.min(95, total * 0.45), libre));
     p.ouvert = sol - p.y < HAUT + 0.5;
   } else {
     const vise = (r.couche || 1) > 0 && r.croise ? Math.min(5.6, total * 0.05) * smooth(0, Math.min(70, total * 0.45), libre) : 0;
     p.y = Math.max(droite + vise, libre < 6 ? sol + 0.1 : sol + 0.16);
   }
 }
        r.demi = r.l / 2;
        for (let i = 0; i < r.pts.length; i++) {
          const p = r.pts[i], k = Math.floor(p.x / 12) + ',' + Math.floor(p.z / 12);
   if (!this.dalles.has(k)) this.dalles.set(k, []);
          this.dalles.get(k).push({ r, i });
 }
      }
    },

    // Chaussée d'un pont ou d'un tunnel sous ce point, si elle est bien à cette altitude
    ouvrage(x, z, y) {
      if (!this.dalles || !this.dalles.size) return null;
      const ci = Math.floor(x / 12), cj = Math.floor(z / 12);
      let m = null;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of this.dalles.get(ci + i + ',' + (cj + j)) || []) {
 const p = q.r.pts[q.i], dx = x - p.x, dz = z - p.z, lat = Math.abs(dx * p.nx + dz * p.nz), lon = Math.abs(dx * p.nz - dz * p.nx);
 if (lat > q.r.demi + 0.3 || lon > 2.6) continue;
        const e = lon + Math.abs(p.y - y) * 2 + Math.max(0, lat - q.r.demi + 1) * 3;
 if (Math.abs(p.y - y) < 2.6 && (!m || e < m.e)) {
          // interpolation entre deux coupes voisines
          const s = dx * p.nz - dz * p.nx, v = q.r.pts[clamp(q.i + (s > 0 ? 1 : -1), 0, q.r.pts.length - 1)], L = Math.hypot(v.x - p.x, v.z - p.z) || 1;
          m = { e, h: lerp(p.y, v.y, clamp(lon / L, 0, 1)), tunnel: !!q.r.tunnel && !p.ouvert, sortie: p.sortie, lat: dx * p.nx + dz * p.nz, nx: p.nx, nz: p.nz, demi: q.r.demi };
 }
      }
      return m;
    },

    // R : chaussée (deux fois plus forte aux croisements), G : trémies à ouvrir dans le terrain
    async dessinerCarrefours(routes, doux) {
      const n = (this.nCar = matchMedia('(pointer: coarse)').matches ? 2048 : 3072), c = document.createElement('canvas'), k = n / (DEMI * 2);
      c.width = c.height = n;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
      x.setTransform(k, 0, 0, k, n / 2, n / 2);
      x.globalCompositeOperation = 'lighter';
      const trace = (pts) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p.x, p.z) : x.moveTo(p.x, p.z))); x.stroke(); };
      for (const r of routes) {
 if (r.l <= 3 || r.type === 'pedestrian' || r.type === 'track') continue;
        if (!r.pont && !r.tunnel) { x.strokeStyle = 'rgb(80,0,0)'; x.lineWidth = r.l + 0.5; trace(r.p); } else if (r.tunnel) {
   x.strokeStyle = 'rgb(0,200,0)'; x.lineWidth = r.l + 2.2;
   let suite = [];
          for (const p of r.pts) { if (p.ouvert) suite.push(p); else { if (suite.length > 1) trace(suite); suite = []; } }
          if (suite.length > 1) trace(suite);
 }
      }
            this.car = new Uint8Array(n * n * 2);
      for (let y = 0; y < n; y += 256) {
        if (doux) await O.util.pause();
        const d = x.getImageData(0, y, n, 256).data, o = y * n * 2;
        for (let i = 0; i < n * 256; i++) { this.car[o + i * 2] = d[i * 4]; this.car[o + i * 2 + 1] = d[i * 4 + 1]; }
      }
      const t = new T.DataTexture(this.car, n, n, T.RGFormat);
      t.minFilter = t.magFilter = T.LinearFilter;
      t.needsUpdate = true;
      this.uCar.value.dispose();
      this.uCar.value = t;
      this.terrain.uCar.value = t;
    },

    carrefour(x, z, r) {
      const n = this.nCar, k = n / (DEMI * 2);
      for (let a = 0; a < 6.3; a += 0.785) {
        const i = Math.floor((x + Math.cos(a) * r + DEMI) * k), j = Math.floor((z + Math.sin(a) * r + DEMI) * k);
 if (i >= 0 && j >= 0 && i < n && j < n && (this.car[(j * n + i) * 2] > 120 || this.car[(j * n + i) * 2 + 1] > 100)) return true;
      }
      return false;
    },

    async construireRues(routes, doux) {
      const souffle = () => (doux ? O.util.pause() : null);
      const haut = (x, z) => this.terrain.hauteur(x, z), hors = (p) => Math.abs(p.x) > DEMI - 4 || Math.abs(p.z) > DEMI - 4;
      const ruban = (liste, elargir, lever, mat, joints) => {
 const pos = [], uv = [], sol = [], idx = [];
 const C = [-1, -0.5, 0, 0.5, 1];
        for (const r of liste) {
          const l = r.l / 2 + elargir;
          let prec = -1;
   r.pts.forEach((p) => {
     if (hors(p)) { prec = -1; return; }
     const q = pos.length / 3;
     for (const c of C) { const x = p.x + p.nx * l * c, z = p.z + p.nz * l * c; pos.push(x, haut(x, z) + lever, z); uv.push(c * l, p.s, Math.min(p.s, r.long - p.s), r.l); sol.push(r.sol); }
     if (prec >= 0) for (let c = 0; c < 4; c++) idx.push(prec + c, prec + c + 1, q + c, prec + c + 1, q + c + 1, q + c);
     prec = q;
          });
          // disque aux extrémités et dans les virages serrés : plus de coin manquant entre deux tronçons
   if (joints) r.p.forEach((p, i) => {
     if (hors(p)) return;
     if (i && i < r.p.length - 1) { const a = r.p[i - 1], b = r.p[i + 1], u = Math.atan2(p.z - a.z, p.x - a.x), v = Math.atan2(b.z - p.z, b.x - p.x); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) < 0.3) return; }
     const q = pos.length / 3, N = 14;
     pos.push(p.x, haut(p.x, p.z) + lever - 0.012, p.z); uv.push(0, 3, 3, r.l); sol.push(r.sol);
     for (let k = 0; k <= N; k++) { const a = (k / N) * 6.28318, x = p.x + Math.cos(a) * l, z = p.z + Math.sin(a) * l; pos.push(x, haut(x, z) + lever - 0.012, z); uv.push(l * 0.5, 3, 3, r.l); sol.push(r.sol); if (k) idx.push(q, q + k, q + k + 1); }
          });
        }
 if (!idx.length) return;
        const g = new T.BufferGeometry();
 g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('aRue', new T.Float32BufferAttribute(uv, 4));
        g.setAttribute('aSol', new T.Float32BufferAttribute(sol, 1));
        g.setIndex(idx);
        const m = new T.Mesh(g, mat);
 m.frustumCulled = false;
 this.groupe.add(m);
      };
      const A = this.tx.asphalt_02, B = this.tx.concrete_pavement, F = O.obj.texture('forrest_ground_01');
      const matSol = (chaussee, decal) => O.rendu.materiau({
        uniforms: { tS: chaussee ? A.d : B.d, tSN: chaussee ? A.n : B.n, uSOk: B.ok, tT: F.d, tTN: F.n, tCar: this.uCar },
        side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: decal, polygonOffsetUnits: decal * 4,
 vertexShader: /* glsl */`attribute vec4 aRue; attribute float aSol; varying vec3 vP; varying vec4 vR; varying float vS;
   void main(){ vP=position; vR=aRue; vS=aSol; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: O.obj.GLSL + /* glsl */`
   uniform sampler2D tS,tSN,tCar,tT,tTN; uniform float uSOk;
          varying vec3 vP; varying vec4 vR; varying float vS;
          // pavés : rangs décalés, joints creux
   vec4 paves(vec2 p){ p*=vec2(6.2,8.3); p.x+=.5*mod(floor(p.y),2.); vec2 i=floor(p),f=fract(p)-.5; float d=max(abs(f.x),abs(f.y)); float j=smoothstep(.49,.38,d); return vec4((f*smoothstep(.25,.5,d)*-.9),j,h21(i)); }
   void main(){
     float dist=length(vP-cameraPosition); vec3 N=vec3(0.,1.,0.);
     vec4 car=texture2D(tCar,(vP.xz+${DEMI}.)/${DEMI * 2}.); float cr=car.r*255.;
     // une trémie traverse ici : la rue s'arrête à son bord
     if(car.g>.45) discard;
     float pr=smoothstep(60.,3.,dist); float g=b2(vP.xz*42.)*.6+b2(vP.xz*95.)*.4; float gr=fbm2(vP.xz*.5);
     vec3 a; float refl,fl;
     vec2 u1=vP.xz/2.6,u2=mat2(.8,.6,-.6,.8)*vP.xz/3.9; float mx=smoothstep(.4,.6,fbm2(vP.xz*.35+20.)); float kt=smoothstep(70.,25.,dist);
     vec3 tn;
     if(vS>1.5){
       // chemin de terre : ornières et herbe au milieu
       a=vec3(.155,.115,.075)*(.7+.6*gr); a*=mix(vec3(1.),mix(detail(tT,u1),detail(tT,u2),mx),kt); tn=mix(texture2D(tTN,u1).xyz,texture2D(tTN,u2).xyz,mx)*2.-1.;
float mil=smoothstep(.55,.2,abs(vR.x)+.3*gr)*step(2.5,vR.w); a=mix(a,vec3(.05,.075,.02)*(.6+.8*g),mil*.8);
       float orn=smoothstep(.35,.1,abs(abs(vR.x)-.75)); fl=smoothstep(.5,.62,fbm2(vP.xz*.4)+orn*.14)*uMouille; refl=uMouille*mix(.2,.95,fl);
     } else {
       ${chaussee ? `
       a=vec3(.062,.063,.067)*(.75+.5*gr)*mix(1.,.55+.9*g,pr);
       float f=fbm2(vP.xz*.33+9.); a*=1.-.5*smoothstep(.02,.0,abs(f-.5))*pr;
       // réparations plus sombres et trace des roues
       float rep=step(.86,h21(floor(vec2(vR.x/2.6,vR.y/7.)+h21(floor(vP.xz/90.))*9.))); a*=1.-.22*rep*pr;
       a*=1.+.12*smoothstep(.5,.1,abs(abs(vR.x)-.8-step(6.9,vR.w)*vR.w*.25+.2)-.1);
       float loin=smoothstep(125.,95.,cr)*smoothstep(5.,8.,vR.z);
       float large=step(6.9,vR.w)*loin; float usure=.55+.45*smoothstep(.35,.6,fbm2(vP.xz*2.7));
       float axe=step(fract(vR.y/(vR.w>9.9?13.:6.)),.5)*smoothstep(.09,.06,abs(vR.x));
       float rive=smoothstep(.07,.04,abs(vR.w*.5-abs(vR.x)-.42))*step(8.4,vR.w);
       a=mix(a,vec3(.52)*(.6+.5*g),max(axe,rive)*large*.8*usure);
float ca=smoothstep(.3,0.,vR.w*.5-abs(vR.x)); a*=1.-.35*ca*loin;
       a*=mix(vec3(1.),mix(detail(tS,u1),detail(tS,u2),mx),kt*.9);
       tn=mix(texture2D(tSN,u1).xyz,texture2D(tSN,u2).xyz,mx)*2.-1.;
       float bt=vR.w*.5-abs(vR.x); float hb=step(4.5,vR.w)*smoothstep(125.,105.,cr)*smoothstep(90.,50.,dist);
float pier=smoothstep(.17,.16,bt)*hb; a*=1.-.55*hb*smoothstep(.34,.17,bt)*(1.-pier);
       a=mix(a,vec3(.27,.265,.255)*(.7+.5*g)*(1.-.6*smoothstep(.012,.006,abs(fract(vR.y)-.5))),pier);
fl=smoothstep(.54,.63,fbm2(vP.xz*.27)+ca*.16*loin)*uMouille*(1.-pier); refl=uMouille*mix(.62,1.,fl);` : `
       vec2 d=abs(fract(vP.xz/.6)-.5); float j=smoothstep(.47,.495,max(d.x,d.y))*pr;
       a=vec3(.2,.19,.175)*(.75+.45*gr)*mix(1.,.7+.6*g,pr)*(1.-.45*j);
       vec2 uq=vP.xz/2.4; a=mix(a,vec3(.2,.19,.175)*(.75+.45*gr)*detail(tS,uq),kt*uSOk); tn=texture2D(tSN,uq).xyz*2.-1.;
       fl=smoothstep(.6,.68,fbm2(vP.xz*.4))*uMouille; refl=uMouille*mix(.38,.95,fl);`}
       if(vS>.5){ vec2 q=vR.xy; vec4 v=paves(q); float kp=smoothstep(55.,18.,dist); a=mix(a,mix(vec3(.05),mix(vec3(.15,.14,.13),vec3(.25,.235,.21),v.w),v.z)*(.8+.4*g),mix(.6,1.,kp)); tn=mix(tn,vec3(v.xy,1.),kp); fl*=.7; }
     }
     a*=1.-.5*uMouille;
     N.xz+=vec2(tn.x,-tn.y)*.9*smoothstep(28.,6.,dist)*(1.-fl);
     if(dist<40.) N.xz+=rides(vP.xz,.2*min(uPluie,1.))*(.25+.75*fl)*smoothstep(40.,12.,dist);
     // neige : tassée et grise dans le passage des roues
     float roues=${chaussee ? 'smoothstep(.55,.2,abs(abs(vR.x)-.8-step(6.9,vR.w)*vR.w*.25+.2))' : '0.'}; float nb=uNeigeSol*${chaussee ? '(.8-.45*roues)' : '.95'}; a=mix(a,mix(vec3(.72,.75,.8),vec3(.42,.42,.43),roues*.6),nb*smoothstep(.2,.6,gr+uNeigeSol*.3)); refl*=1.-nb;
     a=greler(a,vP.xz,dist,uGreleSol); vec3 c=eclairer(a,normalize(N),vP,refl);
     gl_FragColor=vec4(brume(c,vP),1.);
          }`
      });
      const sols = routes.filter((r) => !r.pont && !r.tunnel);
      const carros = sols.filter((r) => r.l > 3 && r.type !== 'pedestrian' && r.type !== 'track'), pietons = sols.filter((r) => r.l <= 3 || r.type === 'pedestrian' || r.type === 'track');
      ruban(carros.filter((r) => r.type !== 'service' && !r.sol), 1.8, 0.07, matSol(false, -1), true);
      await souffle();
      ruban(pietons, 0, 0.07, matSol(false, -1), true);
      await souffle();
      ruban(carros, 0, 0.1, matSol(true, -3), true);
      await souffle();
      this.construirePonts(routes.filter((r) => r.pont && !r.tunnel));
      this.construireTunnels(routes.filter((r) => r.tunnel));
      await souffle();
      this.construirePassages(routes);
      this.rues = carros.concat(pietons).filter((r) => /^(primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$/.test(r.type));
      if (!this.rues.length) this.rues = carros.length ? carros : pietons;
      this.routes = routes;
    },

    // Passages piétons connus d'OpenStreetMap
    construirePassages(routes) {
      const pos = [], uv = [], idx = [];
      // index spatial : seuls les points de route voisins sont comparés
      const cases = new Map(), cle = (a, b) => Math.floor(a / 5) * 4096 + Math.floor(b / 5);
      for (const r of routes) { if (r.pont || r.tunnel || r.l < 5) continue; for (const q of r.pts) { const k = cle(q.x, q.z); if (!cases.has(k)) cases.set(k, []); cases.get(k).push({ q, r }); } }
      for (const p of this.passages || []) {
        let m = null;
        for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const { q, r } of cases.get(cle(p.x + i * 5, p.z + j * 5)) || []) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < 4 && (!m || d < m.d)) m = { d, q, r }; }
        if (!m) continue;
        const { q, r } = m, l = r.l / 2 - 0.35, b = pos.length / 3;
 for (let k = 0; k < 5; k++) for (const e of [-1.5, 1.5]) { const c = -l + (k / 2) * l, x = p.x + q.nx * c + q.nz * e, z = p.z + q.nz * c - q.nx * e; pos.push(x, this.terrain.hauteur(x, z) + 0.112, z); uv.push(c, e); }
        for (let k = 0; k < 4; k++) { const a = b + k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      if (!idx.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aQ', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new T.Mesh(g, O.rendu.materiau({
        side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20,
        vertexShader: 'attribute vec2 aQ; varying vec3 vP; varying vec2 vQ; void main(){ vP=position; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vP; varying vec2 vQ; void main(){ float d=length(vP-cameraPosition); float e=fwidth(vQ.x); float b=smoothstep(.25+e,.25-e,abs(fract(vQ.x+.5)-.5)); if(b<.5||uNeigeSol>.6||fbm2(vP.xz*6.)>.68) discard;
          vec3 N=vec3(0.,1.,0.); if(d<40.) N.xz+=rides(vP.xz,.15*min(uPluie,1.)); gl_FragColor=vec4(brume(eclairer(vec3(.5)*(.7+.4*b2(vP.xz*40.))*(1.-.3*uMouille),normalize(N),vP,.6*uMouille),vP),1.); }`
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
    },

    construirePonts(ponts) {
      if (!ponts.length) return;
      const pos = [], nor = [], q = [], idx = [];
      // pièce : 0 chaussée, 1 béton, 2 garde-corps
      const som = (x, y, z, nx, ny, nz, u, v, piece, l) => { pos.push(x, y, z); nor.push(nx, ny, nz); q.push(u, v, piece, l); return pos.length / 3 - 1; };
      for (const r of ponts) {
 const l = r.l / 2, e = l + (r.l > 3 ? 0.9 : 0.25), ep = 0.9;
 const bandes = [[-l, 0.0, l, 0.0, 0, 0, 1], [l, 0.14, e, 0.14, 1, 0, 1], [-e, 0.14, -l, 0.14, 1, 0, 1], [e, 0.14, e, -ep, 1, 1, 0], [-e, -ep, -e, 0.14, 1, -1, 0], [-e, -ep, e, -ep, 1, 0, -1], [e - 0.05, 0.14, e - 0.05, 1.15, 2, 1, 0], [-e + 0.05, 1.15, -e + 0.05, 0.14, 2, -1, 0]];
 for (const [x0, y0, x1, y1, piece, na, ny] of bandes) {
   let prec = -1;
   for (const p of r.pts) {
     if (hors(p)) { prec = -1; continue; }
     const s = som(p.x + p.nx * x0, p.y + y0, p.z + p.nz * x0, p.nx * na, ny, p.nz * na, piece === 0 ? x0 : y0, p.s, piece, r.l);
     som(p.x + p.nx * x1, p.y + y1, p.z + p.nz * x1, p.nx * na, ny, p.nz * na, piece === 0 ? x1 : y1, p.s, piece, r.l);
     if (prec >= 0) idx.push(prec, prec + 1, s, prec + 1, s + 1, s);
     prec = s;
   }
 }
 // piles, là où le vide est assez haut
        for (let d = 12; d < r.long - 8; d += 24) {
          const p = r.pts.find((k) => k.s >= d);
          if (!p || hors(p)) continue;
   const bas = this.terrain.hauteur(p.x, p.z) - 1, H = p.y - ep;
   if (H - bas < 3.5 || (this.lireMasque(p.x, p.z, 1) > 100 && this.croiseSol(p, r))) continue;
   const w = Math.min(e * 0.7, 3.2), t = 0.55, C = [[-w, -t], [w, -t], [w, t], [-w, t]].map(([a, b]) => [p.x + p.nx * a + p.nz * b, p.z + p.nz * a - p.nx * b]);
   C.forEach((a, i) => { const b = C[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, s = som(a[0], bas, a[1], nx, 0, nz, 0, 0, 1, 1); som(b[0], bas, b[1], nx, 0, nz, 0, L, 1, 1); som(b[0], H, b[1], nx, 0, nz, H - bas, L, 1, 1); som(a[0], H, a[1], nx, 0, nz, H - bas, 0, 1, 1); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); });
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aQ', new T.Float32BufferAttribute(q, 4)); g.setIndex(idx);
      const A = this.tx.asphalt_02, B = O.obj.texture('concrete_wall_008'); B.charger();
      const m = new T.Mesh(g, O.rendu.materiau({
        side: T.DoubleSide, uniforms: { tA: A.d, tAN: A.n, tB: B.d, tBN: B.n },
 vertexShader: 'attribute vec4 aQ; varying vec3 vP,vN; varying vec4 vQ; void main(){ vP=position; vN=normal; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: O.obj.GLSL + /* glsl */`uniform sampler2D tA,tAN,tB,tBN; varying vec3 vP,vN; varying vec4 vQ;
   void main(){
     vec3 N=normalize(vN); float d=length(vP-cameraPosition); vec3 a; float r=.1*uMouille;
     if(vQ.z>1.5){ // barreaux et lisse
float e=fwidth(vQ.y); float b=step(1.06,vQ.x)+step(vQ.x,.24); float ba=mix(step(abs(fract(vQ.y*7.)-.5),.11),.22,smoothstep(.06,.2,e)); if(max(b,ba)<h21(gl_FragCoord.xy)*.999) discard; a=vec3(.1,.11,.11); r=.3+.3*uMouille;
     } else if(vQ.z>.5){ vec2 u=abs(N.y)>.5?vP.xz/3.:vec2(vQ.y,-vQ.x)/3.; a=vec3(.33,.32,.3)*detail(tB,u); N=bosse(N,vP,u,texture2D(tBN,u).xyz*2.-1.,.8); a*=1.-.35*smoothstep(.45,.8,b2(vec2(vQ.y*1.3,vP.y*.2)))*(.5+.5*uMouille); a*=N.y<-.5?.55:1.; }
     else { vec2 u=vP.xz/2.6; float gr=fbm2(vP.xz*.5); a=vec3(.062,.063,.067)*(.75+.5*gr)*mix(vec3(1.),detail(tA,u),smoothstep(70.,25.,d)*.9); vec3 t=texture2D(tAN,u).xyz*2.-1.; N.xz+=vec2(t.x,-t.y)*.8*smoothstep(28.,6.,d);
       float ax=step(fract(vQ.y/6.),.5)*smoothstep(.09,.06,abs(vQ.x))*step(6.9,vQ.w); a=mix(a,vec3(.5),ax*.7); float fl=smoothstep(.56,.65,fbm2(vP.xz*.27))*uMouille; r=uMouille*mix(.62,1.,fl); if(d<40.) N.xz+=rides(vP.xz,.2*min(uPluie,1.))*(.25+.75*fl); }
     a*=1.-.4*uMouille*step(vQ.z,1.5); float nb=uNeigeSol*smoothstep(.5,.9,N.y)*.8; a=mix(a,vec3(.72,.75,.8),nb);
     gl_FragColor=vec4(brume(eclairer(a,normalize(N),vP,r*(1.-nb)),vP),1.);
   }`
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
    },
    croiseSol(p, r) { return (this.routesSol || []).some((k) => k !== r && k.p.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < k.l)); },

    construireTunnels(tunnels) {
      if (!tunnels.length) return;
      const pos = [], nor = [], q = [], idx = [];
      const som = (x, y, z, nx, ny, nz, u, s, piece, sortie) => { pos.push(x, y, z); nor.push(nx, ny, nz); q.push(u, s, piece, sortie); return pos.length / 3 - 1; };
      for (const r of tunnels) {
 if (r.l <= 3 && r.long < 12) continue;
 const l = r.l / 2, w = l + 0.85, H = r.l <= 3 ? 2.9 : HAUT;
        // profil : chaussée, trottoirs de service, murs puis voûte
        const arc = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * i / 10; return [Math.cos(a) * w, H * 0.66 + Math.sin(a) * H * 0.34, -Math.cos(a), -Math.sin(a)]; });
        const prof = [[-l, 0, 0, 1, 0], [l, 0, 0, 1, 0], [l, 0.16, 0, 1, 1], [w, 0.16, 0, 1, 1], [w, 0.16, -1, 0, 2], ...arc.map((a) => [...a, 3]), [-w, 0.16, 1, 0, 2], [-w, 0.16, 0, 1, 1], [-l, 0.16, 0, 1, 1]];
 const coupe = (p, c, sol) => {
   const o = pos.length / 3;
   prof.forEach(([x, y, nx, ny, piece], j) => {
     let yy = p.y + y;
     // à ciel ouvert : les murs de soutènement montent jusqu'au terrain
     if (c && piece >= 2 && j > 4 && j < prof.length - 3) { x = (x > 0.01 || j < 10 ? 1 : -1) * w; yy = Math.max(p.y + 0.2, this.terrain.hauteur(p.x + p.nx * x, p.z + p.nz * x) + 0.5); nx = -Math.sign(x); ny = 0; }
     som(p.x + p.nx * x, yy, p.z + p.nz * x, p.nx * nx, ny, p.nz * nx, piece === 3 || piece === 2 ? yy - p.y : x, p.s, piece + (c ? 10 : 0), p.sortie);
   });
   return o;
        };
        for (let i = 1; i < r.pts.length; i++) {
   const a = r.pts[i - 1], b = r.pts[i];
   if (hors(a) || hors(b)) continue;
   const c = a.ouvert && b.ouvert, A = coupe(a, c), B = coupe(b, c), N = prof.length;
          for (let j = 0; j < N; j++) {
     const k = (j + 1) % N;
     if (j === 1 || j === 3 || j === N - 3 || j === N - 1) { if (j === 3 || j === N - 3) continue; }
     // pas de plafond au-dessus d'une trémie
     if (c && j === 9) continue;
     idx.push(A + j, B + j, A + k, A + k, B + j, B + k);
   }
   // fronton à l'entrée de la partie couverte
   if (a.ouvert !== b.ouvert || (i === 1 && !a.ouvert && a.sortie < 1) || (i === r.pts.length - 1 && !b.ouvert && b.sortie < 1)) {
     const p = a.ouvert !== b.ouvert ? (a.ouvert ? a : b) : i === 1 ? a : b, s = p === a ? -1 : 1, dx = p.nz * s, dz = -p.nx * s;
     const top = Math.max(H + 0.9, this.terrain.hauteur(p.x, p.z) - p.y + 0.9), W = w + 1.6;
     for (let j = 0; j < 10; j++) { const [x0, y0] = arc[j], [x1, y1] = arc[j + 1]; const o = som(p.x + p.nx * x0, p.y + y0, p.z + p.nz * x0, dx, 0, dz, y0, x0, 14, 0); som(p.x + p.nx * x1, p.y + y1, p.z + p.nz * x1, dx, 0, dz, y1, x1, 14, 0); som(p.x + p.nx * x1, p.y + top, p.z + p.nz * x1, dx, 0, dz, top, x1, 14, 0); som(p.x + p.nx * x0, p.y + top, p.z + p.nz * x0, dx, 0, dz, top, x0, 14, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
     for (const c2 of [-1, 1]) { const o = som(p.x + p.nx * w * c2, p.y - 1, p.z + p.nz * w * c2, dx, 0, dz, 0, w * c2, 14, 0); som(p.x + p.nx * W * c2, p.y - 1, p.z + p.nz * W * c2, dx, 0, dz, 0, W * c2, 14, 0); som(p.x + p.nx * W * c2, p.y + top, p.z + p.nz * W * c2, dx, 0, dz, top, W * c2, 14, 0); som(p.x + p.nx * w * c2, p.y + top, p.z + p.nz * w * c2, dx, 0, dz, top, w * c2, 14, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
   }
        }
      }
      if (!idx.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aQ', new T.Float32BufferAttribute(q, 4)); g.setIndex(idx);
      const A = this.tx.asphalt_02, B = O.obj.texture('concrete_wall_008'); B.charger();
      const m = new T.Mesh(g, O.rendu.materiau({
 side: T.DoubleSide, uniforms: { tA: A.d, tAN: A.n, tB: B.d, tBN: B.n },
        vertexShader: 'attribute vec4 aQ; varying vec3 vP,vN; varying vec4 vQ; void main(){ vP=position; vN=normal; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: O.obj.GLSL + /* glsl */`uniform sampler2D tA,tAN,tB,tBN; varying vec3 vP,vN; varying vec4 vQ;
          void main(){
     bool ciel=vQ.z>9.; float piece=ciel?vQ.z-10.:vQ.z; vec3 N=normalize(vN); if(dot(N,cameraPosition-vP)<0.) N=-N; float d=length(vP-cameraPosition); vec3 a; float r; float mou=ciel?uMouille:0.;
     if(piece<.5){ vec2 u=vP.xz/2.6; a=vec3(.055)*(.75+.5*fbm2(vP.xz*.5))*detail(tA,u); vec3 t=texture2D(tAN,u).xyz*2.-1.; N.xz+=vec2(t.x,-t.y)*.7*smoothstep(28.,6.,d); a=mix(a,vec3(.5),step(fract(vQ.y/6.),.5)*smoothstep(.09,.06,abs(vQ.x))*.8); r=.12+.7*mou; }
     else { vec2 u=abs(N.y)>.8?vP.xz/3.:vec2(vQ.y,-vQ.x)/3.; a=vec3(.36,.35,.33)*detail(tB,u); N=bosse(N,vP,u,texture2D(tBN,u).xyz*2.-1.,.7); r=.1;
       // carrelage clair à hauteur d'homme, suie au plafond, bandes réfléchissantes
if(!ciel&&piece>1.5){ float ca=smoothstep(3.02,2.98,vQ.x); vec2 q=vec2(vQ.y*2.,vQ.x*2.); vec2 f=abs(fract(q)-.5); a=mix(a*.6,vec3(.5,.51,.48)*(1.-.35*smoothstep(.47,.49,max(f.x,f.y))),ca); r=mix(r,.5,ca); float s=smoothstep(.05,.04,abs(vQ.x-1.)); a=mix(a,mix(vec3(.55,.05,.03),vec3(.6),step(.5,fract(vQ.y))),s); } }
     a*=1.-.4*mou;
     vec3 dehors=eclairer(a,normalize(N),vP,r); vec3 c=dehors;
     if(!ciel){
       // luminaires tous les 10 m au sommet de la voûte
float jour=exp(-vQ.w/14.); float ph=(fract(vQ.y/10.)-.5)*10.; float h=piece<1.5?5.:max(5.1-vQ.x,.3); vec3 L=normalize(vec3(0.,1.,0.)); vec3 T0=vec3(1.,.74,.42);
       float e=14./(h*h+ph*ph+1.)+5./(h*h+(10.-abs(ph))*(10.-abs(ph))+1.); vec3 lum=T0*(e*(.35+.65*max(dot(N,L),.25))*.62+.05);
       c=dehors*(jour*(1.-uNuit*.0))*.9+a*lum; vec3 V=normalize(cameraPosition-vP); c+=T0*r*.25*pow(max(dot(reflect(-V,N),L),0.),24.)*e;
       float lampe=step(4.95,vQ.x)*step(1.5,piece)*step(abs(ph),.65); c=mix(c,T0*3.2,lampe);
       gl_FragColor=vec4(mix(vec3(.12,.1,.07),c,exp(-d*.006)),1.); return;
     }
     gl_FragColor=vec4(brume(c,vP),1.);
   }`
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
    },

    // Murs, haies et clôtures
    construireClotures(liste) {
      const pos = [], nor = [], q = [], idx = [];
      const D = { wall: [1.9, 0.14, 0], retaining_wall: [1.6, 0.2, 0], hedge: [1.7, 0.45, 1], fence: [1.5, 0.02, 2], guard_rail: [0.75, 0.05, 3] };
      for (const b of liste) {
        const [h0, e, type] = D[b.type] || D.fence, H = clamp(b.h || h0, 0.4, 5);
 const r = decouper({ p: b.p, l: 1 });
        for (const [x0, y0, x1, y1, na, ny] of [[e, -0.4, e, H, 1, 0], [e, H, -e, H, 0, 1], [-e, H, -e, -0.4, -1, 0]]) {
   if (type > 1 && ny) continue;
   let prec = -1;
          for (const p of r) {
     if (hors(p) || this.estRoute(p.x, p.z) || this.estBati(p.x, p.z)) { prec = -1; continue; }
     const y = this.terrain.hauteur(p.x, p.z), g = type === 1 ? 0.14 * Math.sin(p.s * 2.1) * Math.sin(p.s * 0.7) : 0, s = pos.length / 3;
     for (const [x, yy] of [[x0, y0], [x1, y1]]) { pos.push(p.x + p.nx * (x + g), y + yy + (yy > 0 ? g : 0), p.z + p.nz * (x + g)); nor.push(p.nx * na, ny, p.nz * na); q.push(yy, p.s, type, H); }
     if (prec >= 0) idx.push(prec, prec + 1, s, prec + 1, s + 1, s);
     prec = s;
   }
        }
      }
      if (!idx.length) return;
      const g = new T.BufferGeometry(), S = O.obj.texture('rustic_stone_wall_02'); S.charger();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aQ', new T.Float32BufferAttribute(q, 4)); g.setIndex(idx);
      const m = new T.Mesh(g, O.rendu.materiau({
        side: T.DoubleSide, uniforms: { tA: S.d, tAN: S.n },
        vertexShader: 'attribute vec4 aQ; varying vec3 vP,vN; varying vec4 vQ; void main(){ vP=position; vN=normal; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
 fragmentShader: O.obj.GLSL + /* glsl */`uniform sampler2D tA,tAN; varying vec3 vP,vN; varying vec4 vQ;
   void main(){ vec3 N=normalize(vN),a; if(!gl_FrontFacing&&vQ.z>1.5) N=-N; float r=.1*uMouille; float e=fwidth(vQ.y);
     if(vQ.z<.5){ vec2 u=abs(N.y)>.5?vP.xz/2.:vec2(vQ.y,-vQ.x)/2.; a=vec3(.28,.25,.21)*detail(tA,u); N=bosse(N,vP,u,texture2D(tAN,u).xyz*2.-1.,1.); }
     else if(vQ.z<1.5){ vec2 u=abs(N.y)>.5?vP.xz*9.:vec2(vQ.y,vQ.x)*9.; float f=b2(u)*.5+b2(u*2.7)*.5; if(f<.2&&vQ.x>vQ.w-.12) discard; a=mix(vec3(.012,.03,.008),vec3(.06,.1,.025),f*f*1.4); N=normalize(N+(vec3(b2(u*1.7),b2(u*1.7+9.),b2(u*1.7+19.))-.5)*1.3); a*=.5+.5*smoothstep(0.,vQ.w,vQ.x); }
     else if(vQ.z<2.5){ float po=step(abs(fract(vQ.y/2.4)-.5),.018); vec2 m=abs(fract(vec2(vQ.y+vQ.x,vQ.y-vQ.x)*9.)-.5); float gr=mix(step(.43,max(m.x,m.y)),.2,smoothstep(.02,.08,e)); float li=step(vQ.w-.04,vQ.x); if(vQ.x<0.||max(max(po,li),gr)<h21(gl_FragCoord.xy)*.999) discard; a=vec3(.12,.14,.13); r=.3; }
     else { float po=step(abs(fract(vQ.y/3.)-.5),.02); float ra=step(.42,vQ.x); if(max(po,ra)<.5) discard; a=vec3(.36,.37,.38); N.y+=sin(vQ.x*24.)*.5*ra; r=.5; }
     a*=1.-.35*uMouille; float nb=uNeigeSol*smoothstep(.4,.9,N.y); a=mix(a,vec3(.75,.78,.83),nb); gl_FragColor=vec4(brume(eclairer(a,normalize(N),vP,r*(1.-nb)),vP),1.); }`
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
    }
  });

  function hors(p) { return Math.abs(p.x) > DEMI - 4 || Math.abs(p.z) > DEMI - 4; }
  O.DEMI_CARTE = DEMI;
})();
