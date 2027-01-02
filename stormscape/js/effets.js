// Précipitations, éclaboussures, herbe et éclairs (simulés ou détectés par satellite).
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, hasard, smooth } = O.util;

  const LUMIERE = /* glsl */`
    uniform vec3 uAmbHaut,uCFlash; uniform vec4 uFlash; uniform vec4 uLampes[${O.rendu.NB_LAMPES}];
    uniform vec4 uPhare; uniform vec3 uPhareDir;
    vec3 lumiere(vec3 p){
      vec3 l=uAmbHaut*1.15; vec3 dp=p-uPhare.xyz; float ap=dot(dp,uPhareDir); if(uPhare.w>.01&&ap>.5){ float la=length(dp-uPhareDir*ap); l+=vec3(1.,.95,.86)*uPhare.w*9.*exp(-pow(la/(ap*.34+.5),2.))/(3.+ap*ap*.1); }
      for(int i=0;i<${O.rendu.NB_LAMPES};i++){ vec3 d=uLampes[i].xyz-p; l+=vec3(1.,.62,.28)*uLampes[i].w*5./(5.+dot(d,d)); }
      float df=length(uFlash.xyz-p); return l+uCFlash*uFlash.w*2./(1.+pow(df/2600.,2.));
    }`;

  class Precipitations {
    constructor(scene, terrain, quartier) {
      this.scene = scene;
      this.terrain = terrain;
      this.quartier = quartier;
      this.qualite = 1;
      this.couches = [
        this.couchePluie(7000, 16, 0.0016, 0.55),
        this.couchePluie(12000, 60, 0.004, 0.3)
      ];
      this.neige = this.coucheFlocons(14000, 34, 0.02, 1);
      // la grêle est gérée à part, dans grele.js
      this.creerEclats();
      this.herbe = null;
    }

    couchePluie(max, boite, largeur, alpha) {
      const g = new T.InstancedBufferGeometry(), r = hasard(boite);
      g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aG', new T.InstancedBufferAttribute(new Float32Array(max * 4).map(() => r()), 4));
      const u = {
        uBoite: { value: boite }, uChute: { value: new T.Vector3() }, uVit: { value: new T.Vector3(0, -8, 0) },
        uLarg: { value: largeur }, uAlpha: { value: alpha }, uMini: { value: 0.4 }, uPixel: { value: 0.001 }
      };
      const m = new T.Mesh(g, O.rendu.materiau({
        uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: LUMIERE + /* glsl */`
   attribute vec4 aG; uniform float uBoite,uLarg,uMini,uPixel; uniform vec3 uChute,uVit;
          varying vec2 vQ; varying vec3 vL,vP; varying float vA;
   void main(){
     vec3 r=mod(aG.xyz*uBoite+uChute-cameraPosition+uBoite*.5,uBoite)-uBoite*.5;
     vec3 p=cameraPosition+r; float d=length(r); vec3 dir=normalize(uVit);
     float l=length(uVit)*.017*(.6+.8*aG.w);
     float larg=uLarg*(.6+.8*aG.w); float w=max(larg,d*uPixel*.6);
            vec3 c=normalize(cross(dir,r/max(d,.01)));
            vec3 q=p+c*position.x*w-dir*position.y*l;
     vQ=vec2(position.x,position.y); vL=lumiere(p); vP=q;
     vA=larg/w*smoothstep(uMini,uMini+.5,d)*smoothstep(uBoite*.5,uBoite*.36,d);
     gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
          }`,
        fragmentShader: /* glsl */`
   uniform float uAlpha; varying vec2 vQ; varying vec3 vL,vP; varying float vA;
          void main(){ float a=(1.-vQ.x*vQ.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.5,vQ.y)*vA*uAlpha;
     gl_FragColor=vec4(brume(vL*1.25,vP),a); }`
      }));
      m.frustumCulled = false;
      m.renderOrder = 8;
      this.scene.add(m);
      return { m, g, u, max, boite };
    }

    coucheFlocons(max, boite, taille, flotte) {
      const g = new T.BufferGeometry(), r = hasard(boite + 5);
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 3).map(() => r()), 3));
      const u = {
        uBoite: { value: boite }, uChute: { value: new T.Vector3() }, uGros: { value: taille },
        uFlotte: { value: flotte }, uMini: { value: 0.4 }, uEcran: { value: 900 }
      };
      const m = new T.Points(g, O.rendu.materiau({
 uniforms: u, transparent: true, depthWrite: false,
        vertexShader: LUMIERE + /* glsl */`
   uniform float uBoite,uGros,uFlotte,uMini,uEcran,uTemps; uniform vec3 uChute; varying vec3 vL,vP; varying float vA;
   void main(){
     vec3 s=position*uBoite+uChute;
     s.xz+=uFlotte*vec2(sin(uTemps*1.3+position.y*40.),cos(uTemps*1.1+position.x*40.))*.35;
     vec3 r=mod(s-cameraPosition+uBoite*.5,uBoite)-uBoite*.5; float d=length(r);
     vP=cameraPosition+r; vL=lumiere(vP); vec4 v=viewMatrix*vec4(vP,1.);
     float t=uEcran*uGros*(.5+position.z)/max(-v.z,.1); gl_PointSize=clamp(t,1.5,40.);
     vA=min(1.,t/1.5)*smoothstep(uMini,uMini+.6,d)*smoothstep(uBoite*.5,uBoite*.35,d);
     gl_Position=projectionMatrix*v;
   }`,
 fragmentShader: `varying vec3 vL,vP; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.;
          gl_FragColor=vec4(brume(vL*.95,vP),smoothstep(1.,.25,r)*vA*.9); }`
      }));
      m.frustumCulled = false;
      m.renderOrder = 8;
      this.scene.add(m);
      return { m, g, u, max, boite };
    }

    creerEclats() {
      const n = (this.nbEclats = 700);
      const g = new T.BufferGeometry();
      this.ePos = new T.BufferAttribute(new Float32Array(n * 3), 3);
      this.eVie = new T.BufferAttribute(new Float32Array(n).fill(9), 1);
      g.setAttribute('position', this.ePos);
      g.setAttribute('aVie', this.eVie);
      this.uEclat = { uEcran: { value: 900 } };
      this.eclats = new T.Points(g, O.rendu.materiau({
        uniforms: this.uEclat, transparent: true, depthWrite: false,
        vertexShader: LUMIERE + /* glsl */`
          attribute float aVie; uniform float uEcran; varying vec3 vL,vP; varying float vT;
          void main(){ vT=aVie; vP=position; vL=lumiere(vP); vec4 v=viewMatrix*vec4(vP+vec3(0.,.03,0.),1.);
     gl_PointSize=aVie>1.?0.:clamp(uEcran*.085/max(-v.z,.3),1.,60.); gl_Position=aVie>1.?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
 fragmentShader: /* glsl */`
          varying vec3 vL,vP; varying float vT;
          void main(){ vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float a=0.;
     for(int i=0;i<5;i++){ float k=float(i)-2.; vec2 c=vec2(k*.34*vT,-.55+(1.5-abs(k)*.3)*vT-1.5*vT*vT);
       a+=smoothstep(.16,.04,length(p-c)); }
     a+=smoothstep(.1,.02,abs(length(p*vec2(1.,3.)+vec2(0.,1.7))-vT*.8))*.5;
     gl_FragColor=vec4(brume(vL*1.2,vP),min(a,1.)*(1.-vT)*.55); }`
      }));
      this.eclats.frustumCulled = false;
      this.eclats.renderOrder = 7;
      this.scene.add(this.eclats);
    }

    ecran(h, fov) {
      const px = (2 * Math.tan(fov * O.util.RAD / 2)) / h;
      for (const c of this.couches) c.u.uPixel.value = px;
      for (const c of [this.neige]) c.u.uEcran.value = 1 / px;
      this.uEclat.uEcran.value = 1 / px;
    }

    maj(dt, e, cam, mini) {
      const V = O.rendu.U.uVent.value, q = this.qualite;
      const tomber = (c, vy, part, n) => {
 const k = c.u.uChute.value, b = c.boite;
 k.x = (k.x + V.x * part * dt) % b;
        k.z = (k.z + V.y * part * dt) % b;
        k.y = (k.y - vy * dt) % b;
        c.u.uMini.value = mini;
        c.m.visible = n > 0;
        return Math.min(c.max, Math.round(n));
      };
      const f = e.pluie < 0.03 ? 0 : clamp(Math.pow(e.pluie / 45, 0.6), 0.02, 1.15);
      const vy = 5.5 + 3.5 * Math.min(1, e.pluie / 20);
      this.couches.forEach((c, i) => {
        c.g.instanceCount = tomber(c, vy * (i ? 1.08 : 1), 0.8, c.max * f * q);
        c.u.uVit.value.set(V.x * 0.8, -vy, V.y * 0.8);
      });
      this.neige.g.setDrawRange(0, tomber(this.neige, 1.15, 0.75, e.neige < 0.02 ? 0 : this.neige.max * q * clamp(Math.pow(e.neige / 3.5, 0.6), 0.03, 1)));
      

      // éclaboussures sur le sol proche
      const p = this.ePos.array, v = this.eVie.array, actif = this.nbEclats * Math.min(1, f * 1.3) * q;
      const sol = cam.y - this.terrain.hauteur(cam.x, cam.z) < 14;
      this.eclats.visible = actif > 1 && sol;
      if (!this.eclats.visible) return;
      for (let i = 0; i < this.nbEclats; i++) {
        v[i] += dt / 0.2;
 if (v[i] < 1 || i > actif) continue;
        const a = Math.random() * 6.283, d = mini + Math.pow(Math.random(), 0.75) * 15;
        const x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
        if (this.quartier.estBati(x, z)) { v[i] = 9; continue; }
        p[i * 3] = x; p[i * 3 + 1] = this.terrain.hauteur(x, z) + 0.1; p[i * 3 + 2] = z;
 v[i] = Math.random() * 0.3;
      }
      this.ePos.needsUpdate = this.eVie.needsUpdate = true;
    }
  }

  // ---------- Éclairs ----------
  const MAX_SEG = 1500;

  class Foudre {
    constructor(scene, terrain) {
      this.terrain = terrain;
      this.actifs = [];
      const g = new T.BufferGeometry();
      const att = (n, k) => { const a = new T.BufferAttribute(new Float32Array(MAX_SEG * 4 * k), k); g.setAttribute(n, a); return a; };
      this.a = att('position', 3);
      this.b = att('aB', 3);
      this.c = att('aC', 3); // côté, force, rang
      const idx = [];
      for (let i = 0; i < MAX_SEG; i++) { const q = i * 4; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      g.setIndex(idx);
      this.u = { uEclat: { value: 0 }, uFront: { value: 1 }, uPixel: { value: 0.001 } };
      this.maille = new T.Mesh(g, O.rendu.materiau({
 uniforms: this.u, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        vertexShader: /* glsl */`
          attribute vec3 aB,aC; uniform float uPixel; varying float vS,vF,vR; varying vec3 vP;
          void main(){ vec3 v=position-cameraPosition; float d=length(v); vec3 c=normalize(cross(aB,v));
     float w=max(1.1*aC.y,d*uPixel*(.7+1.3*aC.y)); vP=position+c*aC.x*w; vS=aC.x; vF=aC.y; vR=aC.z;
     gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
        fragmentShader: /* glsl */`
   uniform float uEclat,uFront; varying float vS,vF,vR; varying vec3 vP;
   void main(){ if(vR>uFront) discard; float k=1.-vS*vS; float d=length(vP-cameraPosition);
     float nuage=smoothstep(1250.,850.,vP.y);
     gl_FragColor=vec4(mix(C_FLASH*C_FLASH,mix(C_FLASH,vec3(1.),.55),k*vF)*k*vF*uEclat*exp(-d*uDensite*.75)*nuage,1.); }`
      }));
      this.maille.frustumCulled = false;
      this.maille.visible = false;
      this.maille.renderOrder = 6;
      scene.add(this.maille);
    }

    // Canal fractal : le tracé est subdivisé puis des branches s'en détachent
    tracer(a, b, sol) {
      const segs = [];
      const ligne = (p, q, n, ecart) => {
 let pts = [p, q];
        for (let i = 0; i < n; i++) {
          const s = [pts[0]];
   for (let k = 1; k < pts.length; k++) {
     const m = pts[k - 1].clone().add(pts[k]).multiplyScalar(0.5);
     m.x += (Math.random() - 0.5) * ecart; m.y += (Math.random() - 0.5) * ecart * 0.45; m.z += (Math.random() - 0.5) * ecart;
     s.push(m, pts[k]);
          }
          pts = s;
   ecart *= 0.55;
        }
        return pts;
      };
      const poser = (pts, force, r0, r1, niveau) => {
        for (let i = 1; i < pts.length && segs.length < MAX_SEG; i++) {
   const t = i / pts.length, f = niveau ? force * (1 - t * 0.8) : force;
   segs.push({ a: pts[i - 1], b: pts[i], f, r: lerp(r0, r1, t) });
          if (niveau < 3 && t > 0.08 && t < 0.9 && Math.random() < (niveau ? 0.05 : 0.085)) {
     const L = a.distanceTo(b) * (0.1 + 0.28 * Math.random()) * (niveau ? 0.45 : 1);
            const d = pts[i].clone().sub(pts[i - 1]).normalize().multiplyScalar(0.5);
     d.x += (Math.random() - 0.5) * 1.5; d.z += (Math.random() - 0.5) * 1.5; d.y -= sol ? 0.45 : 0;
     const fin = pts[i].clone().addScaledVector(d.normalize(), L);
     poser(ligne(pts[i], fin, niveau ? 3 : 5, L * 0.24), f * 0.42, lerp(r0, r1, t), Math.min(1, lerp(r0, r1, t) + 0.3), niveau + 1);
   }
        }
      };
      poser(ligne(a, b, 7, a.distanceTo(b) * 0.2), 1, 0, 1, 0);
      return segs;
    }

    // x, z : position réelle ; au-delà de 6 km, l'éclair est rapproché à taille apparente égale
    frapper(x, z, cam, options) {
      const o = options || {};
      const vrai = Math.hypot(x - cam.x, z - cam.z), k = vrai > 6000 ? 6000 / vrai : 1;
      const px = cam.x + (x - cam.x) * k, pz = cam.z + (z - cam.z) * k;
      // la plupart des éclairs restent dans les nuages
      const ti = Math.random(), type = o.type || (o.sol || ti < 0.3 ? 'sol' : ti < 0.56 ? 'nuage' : ti < 0.7 ? 'araignee' : 'interne');
      const sol = type === 'sol', large = type === 'araignee' ? 9500 : 3800;
      const base = this.terrain.hauteur(px, pz);
      const haut = new T.Vector3(px + (Math.random() - 0.5) * 900 * k, base + (type === 'araignee' ? 800 : 1250) * Math.max(k, 0.25), pz + (Math.random() - 0.5) * 900 * k);
      const bas = sol ? new T.Vector3(px, base, pz)
        : new T.Vector3(px + (Math.random() - 0.5) * large * k, base + (620 + 220 * Math.random()) * Math.max(k, 0.25), pz + (Math.random() - 0.5) * large * k);
      const segs = this.tracer(haut, bas, sol);
      const nb = 1 + Math.floor(Math.random() * 4), coups = [];
      let t = sol ? 0.05 + Math.random() * 0.05 : 0.01;
      for (let i = 0; i < nb; i++) { coups.push({ t, f: i ? 0.45 + 0.5 * Math.random() : 1 }); t += 0.045 + Math.random() * 0.11; }
      const e = {
        segs, coups, t: 0, fin: t + 0.35, sol, distance: vrai, k,
 type, couleur: o.couleur || [0.72, 0.8, 1], force: (o.force || 0.7 + 0.5 * Math.random()) / (1 + Math.pow(vrai / 16000, 2)),
        centre: haut.clone().lerp(bas, 0.35), reel: !!o.reel
      };
      this.actifs.push(e);
      if (type !== 'interne') this.charger(e);
      return e;
    }

    charger(e) {
      const A = this.a.array, B = this.b.array, C = this.c.array;
      e.segs.forEach((s, i) => {
        const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, dz = s.b.z - s.a.z;
 for (let q = 0; q < 4; q++) {
          const p = q < 2 ? s.a : s.b, n = (i * 4 + q) * 3;
          A[n] = p.x; A[n + 1] = p.y; A[n + 2] = p.z;
   B[n] = dx; B[n + 1] = dy; B[n + 2] = dz;
          C[n] = q % 2 ? 1 : -1; C[n + 1] = s.f; C[n + 2] = s.r;
 }
      });
      this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
      this.maille.geometry.setDrawRange(0, e.segs.length * 6);
      this.affiche = e;
    }

    maj(dt, nuit, douceur) {
      const F = O.rendu.U.uFlash.value;
      let total = 0, fort = 0, visible = 0, front = 1;
      for (const e of this.actifs) {
        e.t += dt;
        let l = 0;
        for (const c of e.coups) {
          const d = e.t - c.t;
   if (d >= 0) l += c.f * (Math.exp(-d / 0.035) + 0.22 * Math.exp(-d / 0.16));
        }
 const attente = e.t < e.coups[0].t;
        if (attente) l = 0.03;
 l *= e.force;
        total += l;
        if (l > fort) { fort = l; O.rendu.U.uCFlash.value.setRGB(...e.couleur); F.x = e.centre.x; F.y = e.centre.y; F.z = e.centre.z; }
        if (e === this.affiche) { visible = l; front = attente ? e.t / e.coups[0].t : 1; }
      }
      this.actifs = this.actifs.filter((e) => e.t < e.fin);
      // mode doux : éclat plafonné et lissé, pour les personnes photosensibles
      const vise = douceur ? Math.min(total, 1) * 0.12 : Math.min(total, 1.6);
      this.lisse = douceur ? lerp(this.lisse || 0, vise, 1 - Math.exp(-dt / 0.22)) : vise;
      F.w = this.lisse * lerp(1.5, 0.3, nuit);
      this.u.uEclat.value = (douceur ? this.lisse * 2.5 : visible) * lerp(26, 7, nuit);
      this.u.uFront.value = front;
      this.maille.visible = visible > 0.001;
    }
  }

  // ---------- Foudre détectée par le satellite MTG (EUMETSAT) ----------
  const DEMI_LAT = 1.8;

  class FoudreReelle {
    constructor() { this.oublier(); }
    // répartit les éclairs sur les cellules orageuses vues par le radar
    parRadar(radar, orage, cape) {
      if (this.etat === 'active') return;
      const r = radar.eclairs(orage, cape);
      if (!r.nombre && orage > 0) return;
      this.file = r.file; this.nombre = r.nombre; this.proche = r.proche; this.etat = 'radar';
    }
    oublier() {
      this.etat = 'inactive';
      this.file = [];
      this.nombre = 0;
      this.proche = null;
      this.demande = (this.demande || 0) + 1;
    }

    static couvert(lat, lon) { return Math.abs(lat) < 62 && Math.abs(lon) < 60; }

    async actualiser(proj) {
      const n = ++this.demande;
      if (!FoudreReelle.couvert(proj.lat, proj.lon)) { this.etat = 'hors zone'; this.file = []; return; }
      const dl = DEMI_LAT / Math.cos(proj.lat * O.util.RAD), N = 256;
      const url = 'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=mtg_fd:li_afa&styles=&crs=EPSG:4326' +
        `&format=image/png&transparent=true&width=${N}&height=${N}&bbox=${proj.lat - DEMI_LAT},${proj.lon - dl},${proj.lat + DEMI_LAT},${proj.lon + dl}&_=${Math.floor(Date.now() / 60000)}`;
      try {
        const im = await O.util.chargerImage(url, 25000);
 if (n !== this.demande) return;
 const c = document.createElement('canvas');
        c.width = c.height = N;
        const x = c.getContext('2d', { willReadFrequently: true });
 x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, N, N).data, pts = [];
        this.proche = null;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const k = (j * N + i) * 4;
   if (d[k + 3] < 120) continue;
          const p = proj.versLocal(proj.lat + DEMI_LAT - ((j + 0.5) / N) * 2 * DEMI_LAT, proj.lon - dl + ((i + 0.5) / N) * 2 * dl);
          const dist = Math.hypot(p.x, p.z);
   this.proche = this.proche === null ? dist : Math.min(this.proche, dist);
   // jaune pâle = peu d'activité, orangé à rouge = beaucoup
   if (dist < 90000) pts.push({ x: p.x, z: p.z, poids: 1 + (255 - d[k + 1]) / 45 });
        }
        this.nombre = pts.length;
        this.etat = 'active';
        const total = pts.reduce((s, p) => s + p.poids, 0), voulu = Math.min(150, Math.round(total * 0.35 + (pts.length ? 1 : 0)));
        const t0 = performance.now() / 1000;
        this.file = [];
        for (let i = 0; i < voulu; i++) {
          let r = Math.random() * total, q = 0;
          while (q < pts.length - 1 && (r -= pts[q].poids) > 0) q++;
          this.file.push({ t: t0 + Math.random() * 295, x: pts[q].x + (Math.random() - 0.5) * 1800, z: pts[q].z + (Math.random() - 0.5) * 1800 });
        }
        this.file.sort((a, b) => a.t - b.t);
      } catch (e) {
        if (n === this.demande) { this.etat = 'indisponible'; this.file = []; }
      }
    }

    suivant() {
      const t = performance.now() / 1000;
      let r = null;
      while (this.file.length && this.file[0].t < t) r = this.file.shift();
      return r;
    }
  }

  O.Precipitations = Precipitations;
  O.Foudre = Foudre;
  O.NOM_ECLAIR = { sol: 'Éclair au sol', nuage: 'Éclair entre nuages', araignee: 'Éclair rampant sous les nuages', interne: 'Éclair dans le nuage' };
  O.FoudreReelle = FoudreReelle;
  O.smooth = smooth;
})();
