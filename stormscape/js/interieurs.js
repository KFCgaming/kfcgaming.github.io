// Les trois intérieurs : habitacle de voiture, tente, salon derrière la fenêtre.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { lerp, clamp } = O.util;
  const V = (x, y, z) => new T.Vector3(x, y, z);

  const COMMUN = /* glsl */`
    uniform vec3 uLampe,uCLampe,uOuvre; uniform vec4 uFen;
    vec3 interieur(vec3 alb,vec3 N,vec3 P,float brille,float rug){
      vec3 W=normalize(-P); vec3 ext=uAmbHaut+C_FLASH*uFlash.w*1.3+uCouleurSoleil*.12;
      float vue=pow(max(dot(N,uOuvre)*.5+.5,0.),1.6);
      vec3 c=alb*ext*(.05+.42*vue)*mix(1.,.3,step(.01,uFen.w));
      // jour qui entre par l'ouverture
      vec3 D=uFen.xyz-P; float d2=dot(D,D); D*=inversesqrt(d2+1e-4);
      float f=uFen.w*(.18+.82*max(dot(N,D),0.))*clamp(dot(D,uOuvre)*1.5+.15,0.,1.)/(.5+d2); c+=alb*ext*f;
      c+=ext*f*brille*pow(max(dot(reflect(-W,N),D),0.),mix(40.,6.,rug))*.5;
      D=uLampe-P; d2=dot(D,D); D*=inversesqrt(d2+1e-4);
      c+=alb*uCLampe*(.14+max(dot(N,D),0.))/(.18+d2*2.2);
      c+=uCLampe*pow(max(dot(N,normalize(D+W)),0.),mix(90.,10.,rug))*brille*.5/(.2+d2);
      c+=ext*brille*pow(clamp(1.-dot(N,W),0.,1.),3.)*.3*vue;
      return c;
    }`;
  const SOMMET = /* glsl */`
    uniform float uFlotte,uTemps,uPhase; uniform vec2 uVent; varying vec3 vP,vN,vO,vNo; varying vec2 vU;
    void main(){ vec4 w=modelMatrix*vec4(position,1.); vec3 n=normalize(mat3(modelMatrix)*normal);
      float v=length(uVent); float b=uFlotte*min(v*v*.00022+v*.0009,.1);
      w.xyz+=n*b*(sin(position.z*3.1+position.y*4.+uPhase*2.6)+.5*sin(position.z*9.-uTemps*(6.+v*.5))+.35*sin(position.y*13.+uTemps*13.));
      vO=position; vNo=normal; vU=uv; vP=w.xyz; vN=n; gl_Position=projectionMatrix*viewMatrix*w; }`;

  const A = {};

  // Matière d'une forme construite ici. tex : texture photo plaquée sur les trois axes ; image : dessin lumineux
  A.matiere = function (couleur, o) {
    const p = Object.assign({ tissu: 0, brillant: 0.1, emission: 0, flotte: 0, rug: 0.5, ech: 1, relief: 1, teinte: 0, tex: null, image: null, emLampe: 0, boite: null }, o || {});
    const t = p.tex ? O.obj.texture(p.tex) : null;
    if (t) t.charger();
    return O.rendu.materiau({
      side: T.DoubleSide,
      uniforms: Object.assign({
        uCoul: { value: new T.Color(...couleur) }, uTissu: { value: p.tissu }, uBrille: { value: p.brillant }, uRug: { value: p.rug },
        uEmis: { value: p.emission }, uFlotte: { value: p.flotte }, uEch: { value: p.ech }, uRelief: { value: p.relief }, uTeinte: { value: p.teinte }, uEmLampe: { value: p.emLampe },
        tD: t ? t.d : { value: O.obj.BLANC }, tN: t ? t.n : { value: O.obj.PLAT }, tImage: { value: p.image || O.obj.BLANC },
        uBoite: { value: new T.Vector4(...(p.boite || [0, 0, 0, 0])) }, uBoiteZ: { value: p.boite ? p.boite[4] : 0 }
      }, this.uInt),
      vertexShader: SOMMET,
      fragmentShader: O.obj.GLSL + COMMUN + /* glsl */`
 uniform vec3 uCoul; uniform float uTissu,uBrille,uRug,uEmis,uEch,uRelief,uTeinte,uEmLampe,uBoiteZ; uniform vec4 uBoite; uniform sampler2D tD,tN,tImage; varying vec3 vP,vN,vO,vNo; varying vec2 vU;
        void main(){
   vec3 N=normalize(vN); if(dot(N,-vP)<0.) N=-N; vec3 a=uCoul;
   ${p.tex ? `
   vec3 w=pow(abs(normalize(vNo)),vec3(6.)); w/=w.x+w.y+w.z; vec3 q=vO*uEch;
   vec3 dt=detail(tD,q.zy)*w.x+detail(tD,q.xz)*w.y+detail(tD,q.xy)*w.z;
   vec3 br=versLin(texture2D(tD,q.zy).rgb)*w.x+versLin(texture2D(tD,q.xz).rgb)*w.y+versLin(texture2D(tD,q.xy).rgb)*w.z;
   a=mix(uCoul*dt,br,uTeinte);
   vec2 u=w.x>.5?q.zy:w.y>.5?q.xz:q.xy; N=bosse(N,vP,u,texture2D(tN,u).xyz*2.-1.,uRelief);` : `
   a*=.9+.14*b2(vO.xy*140.+vO.z*190.)+.06*b2(vO.zy*23.+vO.x*31.);`}
   float ao=1.; if(uBoite.w>0.){ float e=min(min(uBoite.x-abs(vO.x),min(vO.y-uBoite.y,uBoite.z-vO.y)+step(.9,abs(vNo.y))*9.),9.);
     vec3 b=vec3(uBoite.x-abs(vO.x),min(vO.y-uBoite.y,uBoite.z-vO.y),min(vO.z+uBoite.w,uBoiteZ-vO.z)); vec3 k=1.-abs(vNo); ao=1.; for(int i=0;i<3;i++) if(k[i]>.5) ao*=.5+.5*smoothstep(0.,.55,b[i]); }
          if(uTissu>.5){ float pl=fbm2(vO.zy*3.1+vO.x); N=normalize(N+(vec3(b2(vO.zy*4.3),b2(vO.zy*5.1+7.),b2(vO.zy*3.7+13.))-.5)*.5*pl); }
   vec3 c=interieur(a*ao,N,vP,uBrille*ao,uRug);
   if(uTissu>.5){
     // toile : la lumière extérieure traverse, l'eau ruisselle dessus
     vec3 ext=uAmbHaut+C_FLASH*uFlash.w*1.3+uCouleurSoleil*.12; vec3 t=uCoul*(ext*.55+uCouleurSoleil*.3);
     float eau=smoothstep(.5,.8,b2(vec2(vO.z*13.,vO.y*2.5+uTemps*.9)))*uMouille;
     float pt=step(.93,h21(floor(vO.zy*70.)+floor(uTemps*9.)))*min(uPluie,1.);
     t*=1.-.3*eau-.25*pt; float tr=smoothstep(.0015,.0004,fwidth(vO.y)); t*=1.-.1*tr+.1*tr*sin(vO.y*900.)*sin(vO.z*900.); t*=.8+.4*fbm2(vO.zy*2.3);
     // coutures doublées
     float cz=abs(fract(vO.z/.87+.5)-.5)*.87; float cout=smoothstep(.014,.011,cz); c+=t*(1.-.55*cout); c*=1.-.35*smoothstep(.0025,.0005,abs(cz-.011));
   }
   ${p.image ? 'vec3 im=versLin(texture2D(tImage,vU).rgb); c=interieur(im*.25+.004,N,vP,uBrille,.1)+im*uEmis*max(uNuit,.3);' : 'c+=uCoul*uEmis*max(uNuit,.12);'}
   c+=uCoul*uEmLampe*uCLampe;
   gl_FragColor=vec4(c,1.);
        }`
    });
  };

  // Matière d'un modèle Poly Haven vu en intérieur
  A.matModele = function (m, o) {
    o = o || {};
    return O.rendu.materiau({
      side: T.DoubleSide, transparent: m.mode === 'BLEND' && !o.emLampe, depthWrite: m.mode !== 'BLEND',
      uniforms: Object.assign({ tD: { value: m.diff }, tN: { value: m.nor }, tA: { value: m.alpha }, uCoul: { value: new T.Color(m.coul[0], m.coul[1], m.coul[2]) }, uRug: { value: m.rug }, uMetal: { value: m.metal }, uEmLampe: { value: o.emLampe || 0 }, uFlotte: { value: 0 } }, this.uInt),
      vertexShader: SOMMET,
      fragmentShader: O.obj.GLSL + COMMUN + /* glsl */`
        uniform sampler2D tD,tN,tA; uniform vec3 uCoul; uniform float uRug,uMetal,uEmLampe; varying vec3 vP,vN,vO; varying vec2 vU;
        void main(){
          ${m.mode === 'MASK' ? 'if(texture2D(tA,vU).r<.42) discard;' : ''}
          vec3 g=normalize(vN); if(dot(g,-vP)<0.) g=-g;
   ${m.mode === 'BLEND' && !o.emLampe ? 'float fr=pow(1.-abs(dot(g,normalize(vP))),3.); gl_FragColor=vec4(interieur(vec3(.06),g,vP,1.,.1)+uCLampe*.35,clamp(.1+.5*fr,0.,1.));' : `
   vec3 N=bosse(g,vP,vU,texture2D(tN,vU).xyz*2.-1.,1.);
          vec3 a=versLin(texture2D(tD,vU).rgb)*uCoul;
   vec3 c=interieur(a,N,vP,mix(.5,.08,uRug)+.35*uMetal,uRug);
   c+=uEmLampe*uCLampe*vec3(1.,.9,.78); gl_FragColor=vec4(c,1.);`}
 }`
    });
  };

  // ---------- Formes ----------
  A.rond = function (l, h, p, r, mat, x, y, z) {
    const n = 8, g = new T.BoxGeometry(l, h, p, n, n, n), q = g.attributes.position, no = g.attributes.normal;
    r = Math.min(r, l / 2, h / 2, p / 2);
    const d = V(0, 0, 0), serre = (v, L) => { const t = v / L + 0.5, k = Math.round(t * n), s = k < n / 2 ? k : n - k, m = Math.min(1, s / 3); const c = s >= 4 ? 0 : -L / 2 + r * m; return k < n / 2 ? c : -c; };
    for (let i = 0; i < q.count; i++) {
      const a = [serre(q.getX(i), l), serre(q.getY(i), h), serre(q.getZ(i), p)], b = [l, h, p].map((L, k) => clamp(a[k], -(L / 2 - r), L / 2 - r));
      d.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).normalize();
      q.setXYZ(i, b[0] + d.x * r, b[1] + d.y * r, b[2] + d.z * r);
      no.setXYZ(i, d.x, d.y, d.z);
    }
    const m = new T.Mesh(g, mat);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  };
  A.nappe = function (fn, nu, nv, mat) {
    const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const q = fn(p.getX(i) + 0.5, p.getY(i) + 0.5); p.setXYZ(i, q[0], q[1], q[2]); }
    g.computeVertexNormals();
    return new T.Mesh(g, mat);
  };
  A.tube = function (pts, r, mat, n) { return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n || 32, r, 10), mat); };
  A.cyl = function (r0, r1, h, mat, x, y, z) { const m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, 32), mat); m.position.set(x, y, z); return m; };
  A.toile = function (l, h, dessin) {
    const c = document.createElement('canvas'); c.width = l; c.height = h;
    dessin(c.getContext('2d'), l, h);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  };
  // ombre douce sous un meuble
  A.ombre = function (g, x, y, z, l, p) {
    const m = new T.Mesh(new T.PlaneGeometry(l, p), (this.matOmbre = this.matOmbre || new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ vec2 q=abs(u); float d=length(max(q-.45,0.))/.55; gl_FragColor=vec4(0.,0.,0.,.62*smoothstep(1.,0.,d)); }' })));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.006, z); g.add(m);
  };
  A.poser = async function (g, id, o) {
    try {
      const sous = new T.Group();
      for (const p of await O.obj.extraire(id, o.garder)) sous.add(new T.Mesh(p.geo, this.matModele(p.mat, o.lumineux && p.mat.nom.includes(o.lumineux) ? { emLampe: o.emLampe } : null)));
      sous.position.set(...o.pos); sous.rotation.y = o.a || 0; sous.scale.setScalar(o.e || 1);
      g.add(sous);
      if (o.puis) o.puis(sous);
    } catch (e) { console.warn('Modèle ignoré :', e.message); }
  };

  // ---------- Voiture ----------
  A.voiture = function () {
    const g = new T.Group(), c = 0.37, ajout = (...l) => { l.forEach((m) => g.add(m)); return l[0]; };
    const CUIR = { tex: 'fabric_leather_01', ech: 2.2 };
    const noir = this.matiere([0.034, 0.035, 0.038], { ...CUIR, ech: 3.5, brillant: 0.16, rug: 0.75, relief: 0.8 });
    const cuir = this.matiere([0.05, 0.046, 0.043], { ...CUIR, brillant: 0.34, rug: 0.5 }), sellerie = this.matiere([0.085, 0.07, 0.058], { ...CUIR, brillant: 0.3, rug: 0.55 });
    const gris = this.matiere([0.1, 0.1, 0.105], { brillant: 0.12, rug: 0.8 }), toit = this.matiere([0.27, 0.26, 0.245], { tex: 'denim_fabric', ech: 5, relief: 0.35, brillant: 0.02, rug: 1 });
    const chrome = this.matiere([0.34, 0.34, 0.35], { brillant: 1, rug: 0.15 }), laque = this.matiere([0.008, 0.008, 0.01], { brillant: 1, rug: 0.05 }), fil = this.matiere([0.28, 0.2, 0.14]);
    const B = 0.72, H = 0.57, yb = -0.2, yh = 0.3, zb = -1.02, zh = -0.36, z1 = 1.7;
    const montant = (a, b, l, e, m) => { const q = this.rond(l, e, a.distanceTo(b) + 0.03, Math.min(l, e) * 0.45, m); q.position.copy(a).add(b).multiplyScalar(0.5); q.lookAt(b); g.add(q); };
    ajout(this.vitre(V(c - B, yb, zb), V(c + B, yb, zb), V(c + H, yh, zh), V(c - H, yh, zh), true));
    for (const s of [-1, 1]) {
      const b = c + s * B, h = c + s * H;
      for (const [a0, a1, a2, a3] of [[zb + 0.08, 0.3, zh + 0.03, 0.27], [0.4, 1.12, 0.36, 0.95]]) ajout(this.vitre(V(b, yb, a0), V(b, yb, a1), V(h, yh, a3), V(h, yh, a2), false));
      montant(V(b, yb - 0.02, zb), V(h, yh, zh), 0.085, 0.06, toit);
      montant(V(b, yb, 0.35), V(h, yh, 0.315), 0.055, 0.13, toit);
      montant(V(b, yb, 1.16), V(h, yh, 1.0), 0.065, 0.16, toit);
      montant(V(h, yh + 0.02, zh), V(h, yh + 0.02, 1.1), 0.09, 0.07, toit);
      // ceinture de sécurité
      ajout(this.plaque([V(b - s * 0.05, -0.9, 0.3), V(b - s * 0.05, -0.9, 0.345), V(h - s * 0.035, 0.1, 0.325), V(h - s * 0.035, 0.1, 0.28)], noir));
      // panneau de porte galbé
      const por = (u, v) => { const y = lerp(-0.95, yb + 0.015, v), k = Math.exp(-Math.pow((y + 0.24) / 0.05, 2)) * 0.035 + Math.exp(-Math.pow((y + 0.43) / 0.055, 2)) * 0.05 * (1 - Math.pow(Math.abs(u - 0.33) * 2.2, 4)) + 0.02 * (1 - v); return [b - s * Math.max(k, 0), y, lerp(zb, z1, u)]; };
      ajout(this.nappe(por, 50, 40, noir));
      ajout(this.rond(0.085, 0.045, 0.52, 0.022, sellerie, b - s * 0.062, -0.385, -0.06));
      ajout(this.rond(0.02, 0.1, 0.46, 0.01, sellerie, b - s * 0.02, -0.315, -0.06));
      for (let i = 0; i < 2; i++) ajout(this.rond(0.022, 0.012, 0.034, 0.005, laque, b - s * 0.066, -0.359, -0.2 + i * 0.05));
      ajout(this.tube([V(b - s * 0.02, -0.285, -0.44), V(b - s * 0.06, -0.283, -0.41), V(b - s * 0.06, -0.283, -0.33), V(b - s * 0.02, -0.285, -0.3)], 0.008, chrome, 20));
      const hp = this.cyl(0.075, 0.08, 0.016, gris, b - s * 0.03, -0.68, -0.42); hp.rotation.z = Math.PI / 2; ajout(hp);
      // pare-soleil et poignée de maintien
      const x = c + s * 0.33, ps = this.rond(0.38, 0.014, 0.15, 0.007, toit, x, yh - 0.006, zh + 0.11); ps.rotation.x = 0.06; ajout(ps);
      ajout(this.tube([V(h - s * 0.03, yh - 0.01, 0.0), V(h - s * 0.05, yh - 0.045, 0.02), V(h - s * 0.05, yh - 0.045, 0.16), V(h - s * 0.03, yh - 0.01, 0.18)], 0.009, gris, 20));
    }
    ajout(this.vitre(V(c + B, yb, 1.66), V(c - B, yb, 1.66), V(c - H, yh, 1.1), V(c + H, yh, 1.1), false));
    ajout(this.nappe((u, v) => [c + (u - 0.5) * 2 * (H + 0.03), yh + 0.018 + 0.05 * (1 - Math.pow(2 * u - 1, 2)) * Math.min(1, 6 * v) * Math.min(1, 6 * (1 - v)), lerp(zh, 1.12, v)], 30, 30, toit));
    montant(V(c - H, yh + 0.012, zh), V(c + H, yh + 0.012, zh), 0.06, 0.05, toit);
    ajout(this.rond(0.15, 0.022, 0.1, 0.01, gris, c, yh + 0.035, zh + 0.16)); ajout(this.rond(0.05, 0.01, 0.06, 0.004, this.matiere([0.8, 0.8, 0.75], { brillant: 0.5 }), c, yh + 0.022, zh + 0.16));
    ajout(this.nappe((u, v) => [c + (u - 0.5) * 2 * B, -0.95, lerp(zb, z1, v)], 2, 2, noir));

    // planche de bord : profil lissé, bombé vers les passagers
    const courbe = new T.CatmullRomCurve3([[-0.222, -1.08], [-0.2, -0.95], [-0.196, -0.8], [-0.212, -0.68], [-0.245, -0.615], [-0.3, -0.59], [-0.37, -0.605], [-0.47, -0.65], [-0.7, -0.74], [-0.95, -0.8]].map(([y, z]) => V(0, y, z)));
    ajout(this.nappe((u, v) => { const p = courbe.getPoint(1 - v), x = 2 * u - 1, k = Math.pow(Math.abs(x), 3); return [c + x * B, p.y - 0.018 * k, p.z - 0.07 * k * (1 - v)]; }, 60, 60, noir));
    ajout(this.tube([-1, -0.5, 0, 0.5, 1].map((x) => V(c + x * 0.7, -0.262 - 0.016 * Math.pow(Math.abs(x), 3), -0.603 - 0.055 * Math.pow(Math.abs(x), 3))), 0.0016, fil, 60));
    ajout(this.tube([0.2, 0.5, 0.8, 1].map((x) => V(c + x * 0.69, -0.318 - 0.016 * Math.pow(x, 3), -0.585 - 0.045 * Math.pow(x, 3))), 0.005, chrome, 40));
    // casquette et compteurs
    ajout(this.nappe((u, v) => { const a = Math.PI * u; return [0.178 * Math.cos(a), -0.262 + 0.085 * Math.pow(Math.sin(a), 0.7), lerp(-0.84, -0.575 - 0.02 * Math.abs(Math.cos(a)), v)]; }, 40, 8, noir));
    const cadrans = this.toile(1024, 448, (x, l, h) => {
      x.fillStyle = '#020304'; x.fillRect(0, 0, l, h);
      for (const [cx, max, pas, t] of [[250, 220, 20, 'km/h'], [774, 7, 1, 'tr/min ×1000']]) {
 x.strokeStyle = '#1c2a36'; x.lineWidth = 8; x.beginPath(); x.arc(cx, 232, 188, 2.3, 7.13); x.stroke();
 x.fillStyle = '#dfe9f2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '500 27px sans-serif';
 const N = max / pas;
 for (let i = 0; i <= N * 2; i++) {
          const a = 2.3 + 4.83 * i / (N * 2), gros = i % 2 === 0;
   x.strokeStyle = gros ? '#e8f0f6' : '#6b7f90'; x.lineWidth = gros ? 4 : 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * 182, 232 + Math.sin(a) * 182); x.lineTo(cx + Math.cos(a) * (gros ? 160 : 170), 232 + Math.sin(a) * (gros ? 160 : 170)); x.stroke();
   if (gros) x.fillText(i / 2 * pas, cx + Math.cos(a) * 134, 232 + Math.sin(a) * 134);
        }
        x.fillStyle = '#7f93a5'; x.font = '20px sans-serif'; x.fillText(t, cx, 318);
        const a = t === 'km/h' ? 2.3 : 2.3 + 4.83 * 0.8 / 7;
        x.strokeStyle = '#ff4a26'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, 232); x.lineTo(cx + Math.cos(a) * 158, 232 + Math.sin(a) * 158); x.stroke();
 x.fillStyle = '#15181b'; x.beginPath(); x.arc(cx, 232, 28, 0, 7); x.fill();
      }
      x.fillStyle = '#9fd0ff'; x.font = '500 34px sans-serif'; x.fillText('P', 512, 190); x.fillStyle = '#8796a3'; x.font = '24px sans-serif'; x.fillText('48 213 km', 512, 270);
    });
    const cd = new T.Mesh(new T.PlaneGeometry(0.315, 0.138), this.matiere([1, 1, 1], { image: cadrans, emission: 0.16, brillant: 0.5 })); cd.position.set(0, -0.247, -0.66); cd.rotation.x = -0.2; ajout(cd);
    // écran central : carte routière
    const carte = this.toile(1024, 560, (x, l, h) => {
      x.fillStyle = '#101820'; x.fillRect(0, 0, l, h);
      const r = O.util.hasard(12);
      for (let i = 0; i < 40; i++) { x.fillStyle = i % 5 ? '#16212b' : '#14302a'; x.fillRect(r() * l, r() * h, 60 + r() * 130, 40 + r() * 110); }
      for (let i = 0; i < 16; i++) { x.strokeStyle = i < 3 ? '#8b7a4a' : '#3b4a58'; x.lineWidth = i < 3 ? 13 : 6; x.beginPath(); let a = r() * l, b = r() * h; x.moveTo(a, b); for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 500; b += (r() - 0.5) * 340; x.lineTo(a, b); } x.stroke(); }
      x.strokeStyle = '#3f9bff'; x.lineWidth = 15; x.lineJoin = 'round'; x.beginPath(); x.moveTo(512, 560); x.lineTo(512, 330); x.lineTo(660, 210); x.lineTo(690, 0); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(512, 296); x.lineTo(536, 356); x.lineTo(512, 342); x.lineTo(488, 356); x.fill();
      x.fillStyle = 'rgba(6,10,14,.85)'; x.fillRect(0, 0, l, 64); x.fillStyle = '#dfe8ef'; x.font = '500 32px sans-serif'; x.textBaseline = 'middle'; x.fillText('Navigation', 28, 33);
    });
    const ecran = this.rond(0.262, 0.152, 0.018, 0.009, laque, c, -0.2, -0.628), im = new T.Mesh(new T.PlaneGeometry(0.242, 0.132), this.matiere([1, 1, 1], { image: carte, emission: 0.13, brillant: 0.7 })); im.position.z = 0.0095; ecran.add(im); ecran.rotation.x = -0.14; ajout(ecran);
    // aérateurs à lamelles
    for (const [x, l] of [[c - 0.085, 0.13], [c + 0.085, 0.13], [c - 0.6, 0.12], [c + 0.6, 0.12]]) {
      const a = new T.Group(); a.position.set(x, -0.33, -0.583 - 0.05 * Math.pow(Math.abs((x - c) / B), 3)); a.rotation.x = 0.2;
      a.add(this.rond(l + 0.014, 0.062, 0.012, 0.006, chrome, 0, 0, -0.004), this.rond(l, 0.05, 0.016, 0.005, laque));
      for (let i = 0; i < 4; i++) { const k = this.rond(l - 0.012, 0.0035, 0.014, 0.0015, gris, 0, -0.017 + i * 0.0113, 0.006); k.rotation.x = 0.35; a.add(k); }
      a.add(this.rond(0.012, 0.014, 0.012, 0.004, gris, 0, 0, 0.012)); g.add(a);
    }
    // commandes de climatisation
    const clim = this.rond(0.27, 0.05, 0.02, 0.008, laque, c, -0.405, -0.592); clim.rotation.x = 0.32; ajout(clim);
    for (const x of [-0.1, 0, 0.1]) { const m = this.cyl(0.019, 0.021, 0.024, gris, x, 0, 0.016); m.rotation.x = Math.PI / 2; clim.add(m); const an = new T.Mesh(new T.TorusGeometry(0.0205, 0.0018, 8, 32), chrome); an.position.set(x, 0, 0.022); clim.add(an); }
    // console, levier, porte-gobelets, accoudoir
    ajout(this.nappe((u, v) => { const a = Math.PI * u; return [c + 0.13 * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.25), -0.95 + 0.4 * Math.pow(Math.sin(a), 0.25) + 0.06 * (1 - v), lerp(-0.68, 0.42, v)]; }, 40, 12, noir));
    ajout(this.rond(0.16, 0.02, 0.24, 0.009, laque, c, -0.512, -0.31));
    const levier = this.cyl(0.009, 0.012, 0.11, chrome, c, -0.465, -0.34), souf = this.cyl(0.018, 0.05, 0.05, cuir, c, -0.5, -0.34); levier.rotation.x = 0.15;
    const pom = new T.Mesh(new T.SphereGeometry(0.027, 24, 18), cuir); pom.scale.set(1, 1.25, 1.05); pom.position.set(c, -0.4, -0.35); ajout(levier, souf, pom);
    for (const z of [-0.16, -0.06]) { const a = new T.Mesh(new T.TorusGeometry(0.038, 0.004, 8, 36), chrome); a.rotation.x = Math.PI / 2; a.position.set(c, -0.529, z); ajout(a, this.cyl(0.037, 0.03, 0.02, laque, c, -0.538, z)); }
    ajout(this.rond(0.17, 0.09, 0.36, 0.035, sellerie, c, -0.52, 0.2));
    // volant
    const vol = new T.Group();
    vol.add(new T.Mesh(new T.TorusGeometry(0.18, 0.0165, 18, 80), cuir));
    vol.add(this.rond(0.135, 0.1, 0.045, 0.022, noir, 0, -0.008, 0.004), this.cyl(0.05, 0.06, 0.16, noir, 0, -0.01, -0.1));
    vol.children[2].rotation.x = Math.PI / 2;
    const em = new T.Mesh(new T.TorusGeometry(0.017, 0.0022, 8, 32), chrome); em.position.set(0, 0, 0.028); vol.add(em);
    for (const s of [-1, 1]) {
      vol.add(this.tube([V(s * 0.05, 0.012, 0.006), V(s * 0.11, 0.018, 0), V(s * 0.172, 0.012, 0)], 0.017, noir, 16));
      const bt = this.rond(0.045, 0.024, 0.008, 0.004, laque, s * 0.092, 0.017, 0.016); vol.add(bt);
      const co = this.rond(0.12, 0.014, 0.016, 0.007, gris, s * 0.13, 0.03, -0.075); co.rotation.z = s * 0.15; vol.add(co);
    }
    vol.add(this.tube([V(0, -0.045, 0.004), V(0, -0.11, 0), V(0, -0.172, 0)], 0.019, noir, 16));
    vol.position.set(0, -0.345, -0.43); vol.rotation.x = -0.42; ajout(vol);
    // rétroviseur
    const ret = this.rond(0.25, 0.07, 0.03, 0.015, laque, c, 0.2, -0.42), gl = this.rond(0.232, 0.054, 0.006, 0.003, chrome, 0, 0, 0.0145); ret.add(gl); ret.rotation.y = -0.22; ajout(ret, this.cyl(0.006, 0.01, 0.09, laque, c, 0.27, -0.425));
    // sièges : assise, dossier, maintiens latéraux, appuie-tête
    for (const [x, z, ar] of [[2 * c, 0.34, 0], [0, 0.4, 0], [2 * c, 1.18, 1], [0, 1.18, 1]]) {
      const d = new T.Group(); d.position.set(x, -0.74, z); d.rotation.x = 0.17; g.add(d);
      d.add(this.rond(0.34, 0.6, 0.12, 0.05, sellerie, 0, 0.3, 0));
      for (let i = 0; i < 4; i++) d.add(this.rond(0.3, 0.115, 0.05, 0.024, sellerie, 0, 0.1 + i * 0.128, -0.045));
      for (const s of [-1, 1]) { d.add(this.rond(0.1, 0.56, 0.17, 0.045, cuir, s * 0.205, 0.29, -0.03)); if (!ar) d.add(this.cyl(0.006, 0.006, 0.12, chrome, s * 0.06, 0.63, 0.01)); }
      d.add(this.rond(0.26, 0.15, 0.1, 0.045, sellerie, 0, 0.72, 0));
      const as = new T.Group(); as.position.set(x, -0.79, z - 0.28); as.rotation.x = -0.09; g.add(as);
      as.add(this.rond(0.38, 0.13, 0.5, 0.05, sellerie)); for (const s of [-1, 1]) as.add(this.rond(0.1, 0.15, 0.48, 0.045, cuir, s * 0.21, 0.025, 0));
    }
    // balais d'essuie-glace, dans le plan du pare-brise
    const base = new T.Group(), haut = V(0, yh - yb, zh - zb).normalize();
    base.matrixAutoUpdate = false;
    base.matrix.makeBasis(V(1, 0, 0), haut, V(1, 0, 0).cross(haut)).setPosition(c - B, yb, zb - 0.015);
    this.balais = [[0.33, 0.56], [0.75, 0.5]].map(([f, L]) => {
      const p = new T.Group(); p.position.set(2 * B * f, -0.02, 0);
      const lame = new T.Mesh(new T.BoxGeometry(L - 0.06, 0.011, 0.014), noir); lame.position.x = -(L + 0.06) / 2; p.add(lame);
      const bras = this.rond(L * 0.6, 0.016, 0.01, 0.005, noir, -L * 0.3, 0.008, -0.01); p.add(bras);
      base.add(p); return p;
    });
    g.add(base);
    return g;
  };

  // ---------- Tente ----------
  A.tente = function () {
    const g = new T.Group(), L = 1.2, S = -0.82, F = 0.56, zA = -1.25, zR = 1.15;
    const toile = this.matiere([0.42, 0.25, 0.1], { tissu: 1, flotte: 1, brillant: 0 });
    const sol = this.matiere([0.045, 0.06, 0.055], { tex: 'denim_fabric', ech: 3, relief: 0.5, brillant: 0.12 }), alu = this.matiere([0.34, 0.34, 0.35], { brillant: 0.9, rug: 0.2 });
    const duvet = this.matiere([0.045, 0.085, 0.16], { tex: 'denim_fabric', ech: 4, relief: 0.35, brillant: 0.22, rug: 0.5 }), doublure = this.matiere([0.24, 0.12, 0.05], { tex: 'denim_fabric', ech: 4, relief: 0.5, brillant: 0.03 });
    const sac = this.matiere([0.12, 0.05, 0.035], { tex: 'denim_fabric', ech: 3.2, relief: 1, brillant: 0.06 }), noir = this.matiere([0.025, 0.026, 0.028], { brillant: 0.2 }), mousse = this.matiere([0.09, 0.11, 0.1], { brillant: 0.04 });
    // la toile se creuse un peu entre les arceaux
    for (const s of [-1, 1]) g.add(this.nappe((u, v) => { const k = Math.sin(v * Math.PI) * (0.045 + 0.02 * Math.cos(u * Math.PI * 4)); return [s * (L * (1 - v) - k * 0.75), lerp(S, F, v) - k * 0.65, lerp(zA, zR, u)]; }, 44, 30, toile));
    g.add(this.plaque([V(-L, S, zR), V(L, S, zR), V(0.01, F, zR), V(-0.01, F, zR)], toile, 18));
    for (const s of [-1, 1]) {
      g.add(this.plaque([V(s * L, S, zA), V(s * 0.8, S, zA - 0.02), V(s * 0.015, F - 0.13, zA), V(0, F, zA)], toile, 10));
      // pan de porte roulé et attaché
      const roule = new T.CatmullRomCurve3([V(s * 0.8, S, zA), V(s * 0.66, -0.52, zA + 0.03), V(s * 0.4, -0.12, zA + 0.02), V(s * 0.02, F - 0.12, zA)]);
      g.add(new T.Mesh(new T.TubeGeometry(roule, 40, 0.034, 12), toile));
      for (const t of [0.28, 0.58]) { const a = new T.Mesh(new T.TorusGeometry(0.036, 0.005, 8, 20), noir), p = roule.getPoint(t); a.position.copy(p); a.lookAt(p.clone().add(roule.getTangent(t))); g.add(a); }
      g.add(this.tube([V(s * (L - 0.03), S, zA + 0.04), V(s * 0.6, -0.14, zA + 0.05), V(s * 0.02, F - 0.02, zA + 0.04)], 0.0075, alu));
      g.add(this.tube([V(s * (L - 0.03), S, zR - 0.04), V(s * 0.6, -0.14, zR - 0.05), V(s * 0.02, F - 0.02, zR - 0.04)], 0.0075, alu));
    }
    g.add(this.tube([V(0, F - 0.012, zA), V(0, F - 0.018, 0), V(0, F - 0.012, zR)], 0.008, alu));
    // tapis de sol légèrement froissé, bords remontants
    g.add(this.nappe((u, v) => { const x = lerp(-L, L, u), z = lerp(zR, zA, v), b = Math.pow(Math.abs(2 * u - 1), 24); return [x * (1 - 0.06 * b), S + 0.012 + 0.006 * Math.sin(x * 9 + z * 4) * Math.sin(z * 7 - x * 3) + 0.08 * b, z]; }, 60, 60, sol));
    g.add(this.rond(0.62, 0.05, 1.85, 0.024, mousse, 0.5, S + 0.045, 0.16));
    for (let i = 0; i < 17; i++) g.add(this.rond(0.58, 0.012, 0.07, 0.006, mousse, 0.5, S + 0.07, -0.68 + i * 0.105));
    // duvet matelassé, rabat ouvert
    g.add(this.nappe((u, v) => { const a = Math.PI * u, l = lerp(0.3, 0.2, v * v), m = 0.75 + 0.25 * Math.pow(Math.abs(Math.sin(v * Math.PI * 9)), 0.55), f = Math.pow(Math.sin(Math.PI * clamp(v * 0.94 + 0.05, 0, 1)), 0.3); return [0.5 + l * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7), S + 0.07 + 0.17 * Math.pow(Math.sin(a), 0.8) * m * f + 0.01 * Math.sin(u * 23 + v * 17), lerp(-0.42, 1.02, v)]; }, 40, 110, duvet));
    g.add(this.nappe((u, v) => { const a = Math.PI * u; return [0.5 + 0.315 * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7), S + 0.08 + 0.16 * Math.pow(Math.sin(a), 0.8) + 0.012 * Math.sin(u * 19), -0.44 + 0.2 * v + 0.03 * Math.sin(u * 8)]; }, 40, 10, doublure));
    const or = this.rond(0.4, 0.13, 0.26, 0.064, doublure, 0.5, S + 0.13, -0.62); or.rotation.y = 0.12; g.add(or);
    // sac à dos
    const sd = new T.Group(); sd.position.set(-0.74, S + 0.02, -0.72); sd.rotation.set(0.12, 0.7, 0.05); g.add(sd);
    sd.add(this.rond(0.32, 0.5, 0.22, 0.09, sac, 0, 0.25, 0), this.rond(0.34, 0.12, 0.25, 0.055, sac, 0, 0.51, 0), this.rond(0.24, 0.2, 0.09, 0.04, sac, 0, 0.17, 0.13));
    for (const s of [-1, 1]) { sd.add(this.tube([V(s * 0.08, 0.57, 0.12), V(s * 0.08, 0.42, 0.135), V(s * 0.08, 0.1, 0.17)], 0.008, noir, 24)); sd.add(this.rond(0.03, 0.025, 0.012, 0.005, noir, s * 0.08, 0.4, 0.137)); sd.add(this.rond(0.07, 0.22, 0.12, 0.03, sac, s * 0.19, 0.14, 0)); }
    // thermos et gobelet près de la porte
    g.add(this.cyl(0.036, 0.036, 0.2, this.matiere([0.03, 0.08, 0.06], { brillant: 0.5, rug: 0.3 }), -0.36, S + 0.13, -0.95), this.cyl(0.03, 0.034, 0.05, alu, -0.36, S + 0.255, -0.95));
    const bol = new T.Mesh(new T.LatheGeometry([[0.001, 0], [0.032, 0.002], [0.04, 0.075], [0.037, 0.075], [0.03, 0.008], [0.001, 0.008]].map(([a, b]) => new T.Vector2(a, b)), 32), alu); bol.position.set(-0.24, S + 0.022, -0.92); g.add(bol);
    // lanterne suspendue au faîtage : la flamme reste le premier enfant
    this.lanterne = new T.Group();
    const flamme = new T.Mesh(new T.SphereGeometry(0.011, 16, 12), this.matiere([1, 0.66, 0.3], { emLampe: 45 })); flamme.scale.y = 1.9; flamme.position.y = -0.215;
    this.lanterne.add(flamme, this.cyl(0.0015, 0.0015, 0.06, noir, 0, -0.03, 0));
    this.lanterne.position.set(0, F, -0.72); g.add(this.lanterne);
    this.poser(this.lanterne, 'wooden_lantern_01', { pos: [0, -0.3, 0], e: 0.46, a: 0.5 });
    return g;
  };

  // ---------- Salon ----------
  A.fenetre = function () {
    const g = new T.Group(), z = -0.95, l = 0.78, b = -0.52, h = 0.72, W = 2.4, B = -1.25, H = 1.35, zz = 2.4, boite = [W, B, H, -z, zz];
    const mur = this.matiere([0.42, 0.37, 0.3], { tex: 'white_plaster_02', ech: 0.6, relief: 0.6, brillant: 0.04, boite }), plafond = this.matiere([0.55, 0.53, 0.5], { brillant: 0.02, boite });
    const bois = this.matiere([0.55, 0.53, 0.49], { brillant: 0.35, rug: 0.35 }), plancher = this.matiere([0.2, 0.12, 0.07], { tex: 'wood_floor_worn', ech: 0.5, teinte: 1, brillant: 0.35, rug: 0.35, boite });
    const lin = this.matiere([0.3, 0.27, 0.24], { tex: 'denim_fabric', ech: 3, relief: 0.6, brillant: 0.02 }), fonte = this.matiere([0.5, 0.49, 0.46], { brillant: 0.35, rug: 0.4 }), laiton = this.matiere([0.34, 0.22, 0.08], { brillant: 1, rug: 0.25 });
    const p = (x0, y0, x1, y1, m, q) => g.add(this.plaque([V(x0, y0, q), V(x1, y0, q), V(x1, y1, q), V(x0, y1, q)], m, 1));
    p(-W, B, -l, H, mur, z); p(l, B, W, H, mur, z); p(-l, B, l, b, mur, z); p(-l, h, l, H, mur, z); p(-W, B, W, H, mur, zz);
    for (const s of [-1, 1]) g.add(this.plaque([V(s * W, B, z), V(s * W, B, zz), V(s * W, H, zz), V(s * W, H, z)], mur));
    g.add(this.plaque([V(-W, H, z), V(W, H, z), V(W, H, zz), V(-W, H, zz)], plafond), this.plaque([V(-W, B, z), V(W, B, z), V(W, B, zz), V(-W, B, zz)], plancher));
    // fenêtre : tableau, châssis, deux battants et crémone
    g.add(this.vitre(V(-l, b, z - 0.12), V(l, b, z - 0.12), V(l, h, z - 0.12), V(-l, h, z - 0.12), false));
    for (const s of [-1, 1]) g.add(this.plaque([V(s * l, b, z - 0.13), V(s * l, b, z), V(s * l, h, z), V(s * l, h, z - 0.13)], mur));
    g.add(this.plaque([V(-l, h, z - 0.13), V(l, h, z - 0.13), V(l, h, z), V(-l, h, z)], mur));
    const cadre = (x0, y0, x1, y1, e, q, pr) => { const lx = x1 - x0, ly = y1 - y0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2; g.add(this.rond(e, ly, pr, 0.009, bois, x0 + e / 2, my, q), this.rond(e, ly, pr, 0.009, bois, x1 - e / 2, my, q), this.rond(lx, e, pr, 0.009, bois, mx, y0 + e / 2, q), this.rond(lx, e, pr, 0.009, bois, mx, y1 - e / 2, q)); };
    cadre(-l, b, l, h, 0.05, z - 0.09, 0.08); cadre(-l + 0.04, b + 0.04, 0.005, h - 0.04, 0.055, z - 0.07, 0.05); cadre(-0.005, b + 0.04, l - 0.04, h - 0.04, 0.055, z - 0.07, 0.05);
    g.add(this.rond(0.03, 0.12, 0.015, 0.006, laiton, 0, 0.02, z - 0.038), this.rond(0.016, 0.1, 0.016, 0.007, laiton, 0, -0.03, z - 0.02));
    for (const s of [-1, 1]) for (const y of [-0.3, 0.5]) g.add(this.cyl(0.008, 0.008, 0.07, laiton, s * (l - 0.045), y, z - 0.045));
    cadre(-l - 0.09, b - 0.02, l + 0.09, h + 0.09, 0.09, z + 0.01, 0.028);
    g.add(this.rond(2 * l + 0.28, 0.036, 0.27, 0.014, bois, 0, b - 0.02, z + 0.03));
    // plinthes et corniche
    const plinthe = (x, q, L, tourne) => { for (const [y, hh, e] of [[B + 0.06, 0.12, 0.022], [H - 0.035, 0.07, 0.05]]) { const m = this.rond(L, hh, e, 0.008, bois, x, y, q); if (tourne) m.rotation.y = Math.PI / 2; g.add(m); } };
    plinthe(0, z + 0.01, 2 * W); plinthe(0, zz - 0.01, 2 * W); plinthe(-W + 0.01, (z + zz) / 2, zz - z, true); plinthe(W - 0.01, (z + zz) / 2, zz - z, true);
    // radiateur en fonte sous la fenêtre
    for (let i = 0; i < 13; i++) g.add(this.rond(0.056, 0.5, 0.11, 0.026, fonte, -0.42 + i * 0.07, B + 0.36, z + 0.1));
    for (const y of [0.17, 0.55]) { const m = this.cyl(0.018, 0.018, 0.98, fonte, 0, B + y, z + 0.1); m.rotation.z = Math.PI / 2; g.add(m); }
    g.add(this.cyl(0.011, 0.011, 0.18, fonte, 0.5, B + 0.09, z + 0.1));
    // rideaux : plis irréguliers, plus larges vers le bas
    for (const s of [-1, 1]) g.add(this.nappe((u, v) => { const x = lerp(l + 0.02, l + 0.46, u), t = 1 - v, k = Math.sin(u * 44 + Math.sin(u * 9) * 2); return [s * (x - 0.05 * t * (1 - u)), lerp(B + 0.03, 1.05, v), z + 0.13 + k * (0.018 + 0.022 * t) + 0.012 * Math.sin(u * 13 + v * 3)]; }, 130, 30, lin));
    const tr = this.cyl(0.013, 0.013, 2.75, laiton, 0, 1.075, z + 0.13); tr.rotation.z = Math.PI / 2; g.add(tr);
    for (const s of [-1, 1]) { const q = new T.Mesh(new T.SphereGeometry(0.026, 20, 14), laiton); q.position.set(s * 1.39, 1.075, z + 0.13); g.add(q); for (let i = 0; i < 8; i++) { const a = new T.Mesh(new T.TorusGeometry(0.018, 0.0022, 6, 20), laiton); a.rotation.y = Math.PI / 2; a.position.set(s * (l + 0.05 + i * 0.058), 1.072, z + 0.13); g.add(a); } }
    // tapis, tableau
    const tapis = this.toile(512, 340, (x, L, Hh) => { x.fillStyle = '#6a2f28'; x.fillRect(0, 0, L, Hh); for (const [m, c] of [[14, '#c9a77a'], [22, '#2d3a4a'], [50, '#b9895c'], [56, '#6f342c']]) { x.fillStyle = c; x.fillRect(m, m, L - 2 * m, Hh - 2 * m); } for (let i = 0; i < 11; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#c39a6b' : '#31425a'; x.save(); x.translate(86 + i * 34, 86 + j * 34); x.rotate(0.785); x.fillRect(-9, -9, 18, 18); x.fillStyle = '#82402f'; x.fillRect(-4, -4, 8, 8); x.restore(); } const d = x.getImageData(0, 0, L, Hh); for (let i = 0; i < d.data.length; i += 4) { const k = 0.82 + 0.3 * Math.random(); d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; } x.putImageData(d, 0, 0); });
    const ta = this.matiereImage(tapis, 0.03); const mt = new T.Mesh(new T.PlaneGeometry(2.3, 1.55), ta); mt.rotation.x = -Math.PI / 2; mt.position.set(0.2, B + 0.008, 0.75); g.add(mt);
    const toile = this.toile(512, 384, (x, L, Hh) => { const d = x.createLinearGradient(0, 0, 0, Hh); d.addColorStop(0, '#5f7486'); d.addColorStop(0.5, '#d8b890'); d.addColorStop(0.56, '#47606a'); d.addColorStop(1, '#22333a'); x.fillStyle = d; x.fillRect(0, 0, L, Hh); const r = O.util.hasard(3); for (let i = 0; i < 900; i++) { const y = r() * Hh; x.fillStyle = y < Hh * 0.55 ? `rgba(${200 + r() * 50},${170 + r() * 60},${150 + r() * 60},.12)` : `rgba(${60 + r() * 120},${90 + r() * 90},${100 + r() * 80},.16)`; x.fillRect(r() * L, y, 20 + r() * 70, 2 + r() * 5); } x.fillStyle = '#e9ddc8'; x.beginPath(); x.moveTo(300, 150); x.lineTo(300, 226); x.lineTo(262, 226); x.fill(); x.fillStyle = '#2a2320'; x.fillRect(262, 228, 60, 9); });
    const tb = new T.Mesh(new T.PlaneGeometry(0.8, 0.6), this.matiereImage(toile, 0.15)); tb.position.set(-W + 0.035, 0.28, 0.7); tb.rotation.y = Math.PI / 2; g.add(tb);
    for (const [dy, dz, L, e] of [[0.32, 0, 0.9, 0], [-0.32, 0, 0.9, 0], [0, 0.42, 0.68, 1], [0, -0.42, 0.68, 1]]) { const m = this.rond(L, 0.05, 0.035, 0.01, laiton, -W + 0.03, 0.28 + dy, 0.7 + dz); m.rotation.y = Math.PI / 2; if (e) m.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'YXZ'); if (e) m.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ'); g.add(m); }
    // tasse avec son anse
    const email = this.matiere([0.34, 0.1, 0.055], { brillant: 0.8, rug: 0.2 }), tasse = new T.Group();
    tasse.add(new T.Mesh(new T.LatheGeometry([[0.001, 0], [0.03, 0.001], [0.036, 0.012], [0.039, 0.085], [0.041, 0.088], [0.036, 0.086], [0.033, 0.02], [0.001, 0.014]].map(([x, y]) => new T.Vector2(x, y)), 40), email), this.cyl(0.0345, 0.0345, 0.002, this.matiere([0.03, 0.014, 0.007], { brillant: 0.9, rug: 0.05 }), 0, 0.07, 0));
    const anse = new T.Mesh(new T.TorusGeometry(0.023, 0.0052, 10, 28, 3.6), email); anse.position.set(0.041, 0.046, 0); anse.rotation.z = -1.8; tasse.add(anse); tasse.position.set(0.44, b - 0.002, z + 0.07); tasse.rotation.y = -0.6; g.add(tasse);
    // mobilier
    this.ombre(g, 1.45, B, 0.35, 1.15, 1.05); this.ombre(g, 1.5, B, -0.42, 0.75, 0.65); this.ombre(g, W - 0.35, B, 1.65, 0.9, 1.7);
    this.poser(g, 'ArmChair_01', { pos: [1.45, B, 0.35], a: -2.15 });
    this.poser(g, 'side_table_01', { pos: [1.5, B, -0.42], a: 0.1 });
    this.poser(g, 'potted_plant_04', { pos: [1.62, B + 0.55, -0.45], e: 1.25, a: 1 });
    this.poser(g, 'vintage_oil_lamp', { pos: [1.36, B + 0.55, -0.4], e: 0.5 });
    this.poser(g, 'potted_plant_04', { pos: [-0.5, b, z + 0.06], e: 1.1, a: 2.4 });
    this.poser(g, 'planter_pot_clay', { pos: [-0.22, b, z + 0.07], e: 0.6 });
    this.poser(g, 'wooden_bookshelf_worn', { pos: [W - 0.32, B, 1.65], a: -Math.PI / 2 });
    this.poser(g, 'modern_ceiling_lamp_01', { pos: [0.9, H - 1.17 * 0.72, 1.15], e: 0.72, lumineux: 'glass', emLampe: 7 });
    this.livres(g, W - 0.34, B, 1.65);
    return g;
  };
  // Dessin non lumineux, éclairé par la pièce
  A.matiereImage = function (image, brillant) {
    image.flipY = true;
    return this.matModele({ mode: 'OPAQUE', diff: image, nor: O.obj.PLAT, alpha: O.obj.BLANC, coul: [1, 1, 1], rug: 1 - brillant, metal: 0 });
  };
  // Livres posés sur les étagères
  A.livres = function (g, x, y, z) {
    const r = O.util.hasard(64), T0 = [[0.2, 0.03, 0.025], [0.03, 0.07, 0.11], [0.05, 0.09, 0.045], [0.35, 0.28, 0.18], [0.04, 0.035, 0.035], [0.24, 0.13, 0.04]].map((c) => this.matiere(c, { brillant: 0.12 }));
    for (const e of this.etageres || [0.1, 0.5, 0.9, 1.3, 1.7]) {
      let d = -0.58;
      while (d < 0.5) {
 const l = 0.018 + r() * 0.032, h = 0.17 + r() * 0.1, p = 0.13 + r() * 0.05;
 if (r() < 0.86) { const m = this.rond(p, h, l, 0.004, T0[Math.floor(r() * 6)], x - 0.02, y + e + h / 2, z + d + l / 2); if (r() < 0.08) m.rotation.x = 0.14; g.add(m); } else d += r() * 0.14;
        d += l + 0.002;
      }
    }
  };

  O.interieurs = A;
})();
