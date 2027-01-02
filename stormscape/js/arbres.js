// Arbres : charpente ramifiée, rameaux feuillus dessinés et écorce photographiée.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { hasard } = O.util;
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // Modèle haut de 10 m, mis à l'échelle à la pose
  function geoArbre(graine, detail, conifere) {
    const r = hasard(graine);
    const pos = [], nor = [], uv = [], feu = [], omb = [], idx = [];
    const Y = V(0, 1, 0), centre = V(0, conifere ? 4.5 : 6, 0);
    const ombre = (p) => {
      if (conifere) return Math.min(1, Math.hypot(p.x, p.z) / (0.35 + 2.4 * Math.max(0.05, 1 - p.y / 10)));
      return Math.min(1, Math.hypot(p.x / 3.5, (p.y - 6) / 4, p.z / 3.5));
    };
    const repere = (d) => {
      const u = V(0, 0, 0).crossVectors(d, Math.abs(d.y) > 0.9 ? V(1, 0, 0) : Y).normalize();
      return [u, V(0, 0, 0).crossVectors(d, u)];
    };

    // tube le long d'une suite de points, rayons interpolés
    function tube(pts, r0, r1, cotes, pied) {
      const n = pts.length, tours = Math.max(1, Math.round(r0 * 12));
      let base = pos.length / 3, s = 0;
      for (let k = 0; k < n; k++) {
        const d = pts[Math.min(n - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize(), [u, w] = repere(d);
 if (k) s += pts[k].distanceTo(pts[k - 1]);
        const e = r0 + (r1 - r0) * (k / (n - 1)) + (pied ? 0.17 * Math.exp(-pts[k].y * 3.2) : 0);
        for (let i = 0; i <= cotes; i++) {
   const t = (i / cotes) * 6.28318, no = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
   // l'empattement du tronc suit quelques grosses racines
          const q = pts[k].clone().addScaledVector(no, e * (pied ? 1 + 0.35 * Math.exp(-pts[k].y * 2.6) * Math.sin(t * 5) : 1));
   pos.push(q.x, q.y, q.z); nor.push(no.x, no.y, no.z); uv.push((i / cotes) * tours, s * 0.8); feu.push(0); omb.push(Math.min(1, 0.45 + ombre(q) * 0.6));
        }
        if (k) for (let i = 0; i < cotes; i++) {
   const a = base + (k - 1) * (cotes + 1) + i, b = a + cotes + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }

    // rameau : un rectangle qui part de la branche, dans le sens de la pousse
    function rameau(p, d, l, larg, tour) {
      const [u, w] = repere(d), cote = u.multiplyScalar(Math.cos(tour)).addScaledVector(w, Math.sin(tour));
      const base = pos.length / 3, g = 0.05 + 0.95 * r(), bout = p.clone().addScaledVector(d, l);
      if (conifere) bout.y -= l * 0.16;
      for (const [q, c, v] of [[p, -1, 0], [p, 1, 0], [bout, 1, 1], [bout, -1, 1]]) {
        const k = q.clone().addScaledVector(cote, c * larg), o = k.clone().sub(centre);
        if (conifere) o.y = Math.hypot(o.x, o.z) * 0.8;
        o.normalize().lerp(Y, 0.25).normalize();
        pos.push(k.x, k.y, k.z); nor.push(o.x, o.y, o.z); uv.push((c + 1) / 2, v); feu.push(g); omb.push(ombre(k));
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    // branche légèrement courbe
    function courbe(a, d, l, n, monte, jeu) {
      const pts = [a.clone()], dir = d.clone();
      for (let i = 0; i < n; i++) {
        dir.add(V((r() - 0.5) * jeu, (r() - 0.5) * jeu + monte, (r() - 0.5) * jeu)).normalize();
        pts.push(pts[i].clone().addScaledVector(dir, l / n));
      }
      return { pts, dir };
    }
    const sur = (pts, t) => { const x = Math.min(0.9999, t) * (pts.length - 1), i = Math.floor(x); return pts[i].clone().lerp(pts[i + 1], x - i); };
    const sens = (pts, t) => { const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))); return pts[i + 1].clone().sub(pts[i]).normalize(); };
    const ecarter = (d, ouvre, tour) => { const [u, w] = repere(d); return d.clone().addScaledVector(u, Math.cos(tour) * ouvre).addScaledVector(w, Math.sin(tour) * ouvre).normalize(); };

    if (conifere) {
      tube([V(0, 0, 0), V(0, 0.4, 0), V(0, 1.2, 0), V(0.03, 5, 0.02), V(0, 9.8, 0)], 0.2, 0.02, detail ? 9 : 5, true);
      const etages = detail ? 27 : 13, nb = detail ? 8 : 5;
      for (let e = 0; e < etages; e++) {
        const t = e / (etages - 1), y = 1.1 + 8.5 * Math.pow(t, 0.92), L = 2.5 * Math.pow(1 - t, 0.85) + 0.22;
        for (let i = 0; i < nb; i++) {
          const a = (i / nb) * 6.283 + e * 1.27 + r() * 0.5, l = L * (0.72 + 0.42 * r());
          const d = V(Math.cos(a), 0.42 - 0.62 * (1 - t), Math.sin(a)).normalize(), p = V(0, y + (r() - 0.5) * 0.25, 0);
   if (detail && l > 0.7) tube([p, p.clone().addScaledVector(d, l * 0.55), p.clone().addScaledVector(d, l * 0.92).add(V(0, -l * 0.07, 0))], 0.03 + l * 0.008, 0.006, 3);
   const q = p.clone().addScaledVector(d, l * 0.08);
   rameau(q, d, l, l * (detail ? 0.3 : 0.42), 0.1 + (r() - 0.5) * 0.5);
          if (detail) { rameau(q.clone().addScaledVector(d, l * 0.12), d, l * 0.82, l * 0.24, 1.1 + r() * 0.5); rameau(q, ecarter(d, 0.45, r() * 6.28), l * 0.66, l * 0.2, r() * 3); }
        }
      }
    } else {
      const fut = courbe(V(0, 0, 0), V((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1).normalize(), 8.7, 9, 0.05, 0.16);
      fut.pts.splice(1, 0, sur(fut.pts, 0.03), sur(fut.pts, 0.07));
      tube(fut.pts, 0.21, 0.03, detail ? 11 : 6, true);
      const feuilles = (pts, n, t0, taille) => {
 for (let i = 0; i < n; i++) {
          const t = t0 + (1 - t0) * (i + 0.6) / n, p = sur(pts, t), d = ecarter(sens(pts, t), i === n - 1 ? 0.15 : 0.8, r() * 6.283), l = taille * (0.75 + 0.5 * r()), a = r() * 3.14;
   rameau(p, d, l, l * 0.5, a);
          if (detail) rameau(p, ecarter(d, 0.35, r() * 6.283), l * 0.95, l * 0.48, a + 1.57);
 }
      };
      const nb = detail ? 15 : 9;
      let tour = r() * 6.283;
      for (let i = 0; i < nb; i++) {
 const t = 0.27 + 0.7 * (i / (nb - 1)), a = sur(fut.pts, t);
        tour += 2.4 + (r() - 0.5) * 0.5;
        const k = (a.y - 5.3) / 4.9, l = (3.3 * Math.sqrt(Math.max(0.05, 1 - k * k)) + 0.2) * (0.82 + 0.34 * r()), pente = 0.35 + 0.85 * t * t;
        const b = courbe(a, V(Math.cos(tour), pente, Math.sin(tour)).normalize(), l, detail ? 4 : 2, 0.05, 0.28);
 tube(b.pts, 0.035 + l * 0.02, 0.016, detail ? 6 : 3);
 const fils = detail ? 7 : 4;
        for (let j = 0; j < fils; j++) {
          const u = 0.3 + 0.7 * ((j + 0.5) / fils), c = courbe(sur(b.pts, u), ecarter(sens(b.pts, u), 0.95, tour + j * 2.4), l * (0.52 - 0.2 * u) + 0.35, detail ? 3 : 1, 0.06, 0.4);
          tube(c.pts, 0.022, 0.006, 3);
          if (!detail) { feuilles(c.pts, 2, 0.2, 1.5); continue; }
   feuilles(c.pts, 3, 0.25, 0.85);
          for (let m = 0; m < 2; m++) { const v = 0.35 + 0.4 * m, e = courbe(sur(c.pts, v), ecarter(sens(c.pts, v), 0.9, r() * 6.283), 0.65, 2, 0.05, 0.3); tube(e.pts, 0.01, 0.004, 3); feuilles(e.pts, 2, 0.35, 0.72); }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFeuille', new T.Float32BufferAttribute(feu, 1));
    g.setAttribute('aOmbre', new T.Float32BufferAttribute(omb, 1));
    g.setIndex(idx);
    return g;
  }

  // Un rameau complet : tige, ramilles, feuilles attachées avec leur nervure
  function textureFeuilles(aiguilles, graine) {
    const n = 512, c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }), r = hasard(graine || 5);
    const trait = (a, b, e, v) => { x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = e; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
    x.lineCap = 'round';
    if (aiguilles) {
      const tige = (px, py, ang, l, e) => {
        for (let s = 0; s < l; s += 2.6) {
          const q = [px + Math.cos(ang) * s, py + Math.sin(ang) * s], f = Math.min(1, (l - s) / 26 + 0.35);
   for (const k of [-1, 1]) { const a = ang + k * (0.75 + r() * 0.35), v = 110 + r() * 145; trait(q, [q[0] + Math.cos(a) * 20 * f, q[1] + Math.sin(a) * 20 * f], 2, v); }
        }
 trait([px, py], [px + Math.cos(ang) * l, py + Math.sin(ang) * l], e, 62);
      };
      for (let i = 0; i < 13; i++) { const y = 500 - i * 35, l = 215 * Math.sin(Math.min(1, (i + 2.5) / 6) * 1.57) * (1 - i / 15); for (const k of [-1, 1]) tige(256, y, -Math.PI / 2 + k * (1.02 + r() * 0.16), l * (0.85 + 0.25 * r()), 3); }
      tige(256, 511, -Math.PI / 2, 490, 5);
    } else {
      const feuille = (px, py, ang, l) => {
        const v = 125 + r() * 120, k = 0.33 + r() * 0.1;
 x.save(); x.translate(px, py); x.rotate(ang);
        for (const s of [-1, 1]) {
   x.fillStyle = `rgb(${v + s * 14},${v + s * 14},${v + s * 14})`;
   x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * 0.2, s * l * k, l * 0.7, s * l * k * 0.95, l, 0); x.fill();
 }
        trait([0, 0], [l * 0.92, 0], 1.3, v * 0.7);
        for (let i = 1; i < 5; i++) for (const s of [-1, 1]) trait([l * i * 0.17, 0], [l * (i * 0.17 + 0.13), s * l * 0.2], 0.7, v * 0.82);
        x.restore();
      };
      const pousse = (px, py, ang, l, e, n2) => {
        let a = ang, qx = px, qy = py;
 const pas = 15;
        for (let s = 0; s < l; s += pas) {
   const nx = qx + Math.cos(a) * pas, ny = qy + Math.sin(a) * pas;
          trait([qx, qy], [nx, ny], e * (1 - s / l * 0.7), 58);
   if (n2 && s > l * 0.12 && s < l * 0.9 && Math.round(s / pas) % 3 === 0) for (const k of [-1, 1]) pousse(nx, ny, a + k * (0.7 + r() * 0.35), l * (0.43 - 0.22 * s / l) * (0.8 + r() * 0.4), 2, 0);
   if (!n2 || s > l * 0.25) { const k = Math.round(s / pas) % 2 ? 1 : -1; feuille(nx, ny, a + k * (0.65 + r() * 0.5), 34 + r() * 16); if (r() < 0.55) feuille(nx, ny, a - k * (0.9 + r() * 0.5), 30 + r() * 14); }
          qx = nx; qy = ny; a += (r() - 0.5) * 0.14;
 }
        feuille(qx, qy, a, 44);
      };
      pousse(256, 510, -Math.PI / 2, 425, 5, 1);
    }
    // les pixels transparents gardent une teinte moyenne : pas de liseré noir au loin
    const src = x.getImageData(0, 0, n, n).data, d = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = (j * n + i) * 4, b = ((n - 1 - j) * n + i) * 4, al = src[a + 3];
      for (let k = 0; k < 3; k++) d[b + k] = al > 20 ? src[a + k] : 165;
      d[b + 3] = al;
    }
    const t = new T.DataTexture(d, n, n);
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }

  function matArbre(tex, uFeuillage, ecorce) {
    const E = O.obj.texture(ecorce);
    return O.rendu.materiau({
      side: T.DoubleSide,
      uniforms: { tFeuille: { value: tex }, uFeuillage, tEc: E.d, tEcN: E.n, uEc: E.ok },
      vertexShader: O.rendu.VENT + /* glsl */`
        attribute float aFeuille,aOmbre; attribute vec3 aInst;
        varying vec3 vP,vN,vI; varying vec2 vU; varying float vF,vO;
        void main(){
   vec4 w=instanceMatrix*vec4(position,1.); vec3 b=instanceMatrix[3].xyz;
          float H=length(instanceMatrix[1].xyz)*10.; float h=max(w.y-b.y,0.);
   vec2 d=balancement(b.xz,h*h/H*.55,aInst.x);
   // branches et feuilles ont leur propre mouvement, plus rapide
          float v=length(uVent); float loin=length(position.xz);
   d+=vec2(sin(uTemps*2.6+position.y*1.9+aInst.x*30.),cos(uTemps*2.3+position.x*2.1+aInst.x*50.))*loin*min(v*.0042,.09);
   float fr=step(.01,aFeuille)*min(v*.0035,.07)*(.3+uv.y);
   d+=vec2(sin(uTemps*11.+aFeuille*90.+position.x*3.),cos(uTemps*9.+aFeuille*70.+position.z*3.))*fr;
          w.xz+=d; w.y-=dot(d,d)/max(h*2.,1.);
   vP=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vU=uv; vF=aFeuille; vI=aInst; vO=aOmbre;
   gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: O.obj.GLSL + /* glsl */`
        uniform sampler2D tFeuille,tEc,tEcN; uniform float uFeuillage,uEc;
        varying vec3 vP,vN,vI; varying vec2 vU; varying float vF,vO;
        void main(){
          vec3 N=normalize(vN); vec3 a; float refl=.08*uMouille; vec3 trans=vec3(0.);
   if(vF>.01){
            if(vF>max(uFeuillage,vI.y)) discard;
     vec2 px=vU*512.; float mip=max(0.,.5*log2(max(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px))),1e-6)));
     vec4 t=texture2D(tFeuille,vU); if(t.a*(1.+mip*.28)<.45) discard;
     float l=(t.r-.5)*1.3;
     vec3 v=mix(vec3(.034,.07,.017),vec3(.078,.11,.028),vI.z)*(1.+.25*sin(vF*40.));
     v=mix(v,vec3(.17,.085,.02),step(uFeuillage,.6)*step(vI.y,.5)*.8);
     a=v*(1.+l)*mix(1.,.72,uMouille); if(t.r<.3) a=vec3(.05,.035,.022);
     // le coeur du feuillage reste dans l'ombre, le bord laisse passer la lumière
     a*=mix(.3,1.15,smoothstep(.25,1.,vO));
     N=normalize(N+(vec3(h21(floor(vU*60.)+vF*99.),h21(floor(vU*60.)+vF*57.),h21(floor(vU*60.)+vF*31.))-.5)*.5);
     trans=a*vec3(1.2,1.35,.5)*uCouleurSoleil*pow(max(dot(normalize(vP-cameraPosition),uSoleil),0.),3.)*.9;
     refl=.1+.25*uMouille; refl*=smoothstep(.5,1.,vO);
   } else {
     if(!gl_FrontFacing) N=-N;
     a=vec3(.105,.085,.066);
     float d=length(vP-cameraPosition);
            if(uEc>.5&&d<90.){ a=mix(a,versLin(texture2D(tEc,vU).rgb)*.9,smoothstep(90.,50.,d)); N=bosse(N,vP,vU,texture2D(tEcN,vU).xyz*2.-1.,1.2*smoothstep(40.,10.,d)); }
     else a*=.6+.7*b2(vec2(vU.x*9.,vP.y*5.));
     a*=vO*(1.-.45*uMouille); refl=.28*uMouille;
   }
   float nb=smoothstep(.25,.8,N.y)*uNeigeSol*.9; a=mix(a,vec3(.75,.78,.83),nb);
          gl_FragColor=vec4(brume(eclairer(a,N,vP,refl*(1.-nb))+trans*(1.-nb),vP),1.);
        }`
    });
  }

  O.arbres = { geoArbre, textureFeuilles, matArbre };
})();
