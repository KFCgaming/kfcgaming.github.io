// Détails au sol autour de l'observateur : herbe, fleurs, cailloux, feuilles mortes.
// Le sol est découpé en cases reproductibles : on peut marcher, tout reste à sa place.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, smooth, hasard, hash2, bruit2, fbm } = O.util;
  const CASE = 8;
  const PORTEE = 14; // distance (m) à laquelle la densité d'herbe est divisée par deux

  const REGLAGES = {
    legere: { brins: 12, rayon: 18, fleurs: 0.5, pierres: 0.5, max: 30000 },
    normale: { brins: 45, rayon: 30, fleurs: 1, pierres: 1, max: 110000 },
    haute: { brins: 80, rayon: 38, fleurs: 1.4, pierres: 1.4, max: 190000 },
    ultra: { brins: 130, rayon: 48, fleurs: 1.8, pierres: 1.8, max: 300000 }
  };

  // couleur des pétales, couleur du cœur sombre ou jaune, ouverture, largeur des pétales
  const FLEURS = [
    { c: [0.85, 0.85, 0.82], coeur: 1, coupe: 0.12, large: 0.17, taille: 0.016, h: 0.13 }, // pâquerette
    { c: [0.9, 0.62, 0.03], coeur: 1, coupe: 0.3, large: 0.2, taille: 0.018, h: 0.15 },    // pissenlit
    { c: [0.72, 0.035, 0.015], coeur: 0, coupe: 0.75, large: 0.5, taille: 0.034, h: 0.36 }, // coquelicot
    { c: [0.1, 0.16, 0.75], coeur: 0, coupe: 0.5, large: 0.2, taille: 0.02, h: 0.32 },     // bleuet
    { c: [0.5, 0.16, 0.6], coeur: 1, coupe: 0.6, large: 0.28, taille: 0.018, h: 0.25 }     // mauve
  ];

  class Lot {
    constructor(scene, geo, mat, max, attributs) {
      this.max = max;
      this.n = 0;
      const g = new T.InstancedBufferGeometry();
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      if (geo.index) g.setIndex(geo.index);
      this.a = attributs.map((nom) => {
        const b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);
        b.setUsage(T.DynamicDrawUsage);
 g.setAttribute(nom, b);
        return b;
      });
      g.instanceCount = 0;
      this.m = new T.Mesh(g, mat);
      this.m.frustumCulled = false;
      this.scene = scene;
      scene.add(this.m);
    }
    debut() { this.n = 0; }
    // données entrelacées : 4 valeurs par attribut
    ajouter(d, nb) {
      const k = this.a.length, pas = k * 4, n = Math.min(nb, this.max - this.n);
      for (let q = 0; q < k; q++) {
 const t = this.a[q].array;
 let o = this.n * 4;
        for (let i = 0, s = q * 4; i < n; i++, s += pas) { t[o++] = d[s]; t[o++] = d[s + 1]; t[o++] = d[s + 2]; t[o++] = d[s + 3]; }
      }
      this.n += n;
    }
    fin() {
      this.m.geometry.instanceCount = this.n;
      this.m.visible = this.n > 0;
      for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, Math.max(4, this.n * 4)); b.needsUpdate = true; }
    }
    detruire() { this.scene.remove(this.m); this.m.geometry.dispose(); }
  }

  function geoBrin() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -0.85, 0.35, 0, 0.85, 0.35, 0, -0.55, 0.7, 0, 0.55, 0.7, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
    return g;
  }

  // position = (côté, rayon ou hauteur, partie) ; aDir = direction du pétale
  function geoFleur() {
    const p = [], d = [], idx = [];
    const s = (x, y, partie, c, n) => { p.push(x, y, partie); d.push(c, n); return p.length / 3 - 1; };
    for (const [c, n] of [[1, 0], [0, 1]]) {
      const a = s(-1, 0, 0, c, n); s(1, 0, 0, c, n); s(1, 1, 0, c, n); s(-1, 1, 0, c, n);
      idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    for (const f of [0, 1]) { // deux feuilles à la base
      const c = Math.cos(f * 2.6), n = Math.sin(f * 2.6), a = s(0, 0, 3, c, n);
      s(-1, 0.5, 3, c, n); s(1, 0.5, 3, c, n); s(0, 1, 3, c, n);
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * 6.2832, c = Math.cos(t), n = Math.sin(t), a = s(-0.35, 0.12, 1, c, n);
      s(0.35, 0.12, 1, c, n); s(-1, 0.68, 1, c, n); s(1, 0.68, 1, c, n); s(0, 1, 1, c, n);
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a + 2, a + 3, a + 4);
    }
    const centre = s(0, 0, 2, 1, 0);
    for (let i = 0; i <= 8; i++) { const t = (i / 8) * 6.2832; s(0, 1, 2, Math.cos(t), Math.sin(t)); if (i) idx.push(centre, centre + i, centre + i + 1); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('aDir', new T.Float32BufferAttribute(d, 2));
    g.setIndex(idx);
    return g;
  }

  function geoPierre(graine, detail) {
    const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, n = new Float32Array(p.count * 3), v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const k = 0.72 + 0.42 * bruit2(v.x * 1.7 + v.z * 0.9 + graine, v.y * 1.7 - v.z * 1.1 + graine) + 0.16 * bruit2(v.x * 4 + graine * 3, v.y * 4 + v.z * 3);
      p.setXYZ(i, v.x * k, Math.max(v.y * k * 0.66, -0.3), v.z * k);
    }
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    // entre facettes et galet lisse
    for (let i = 0; i < p.count; i++) {
      const f = new T.Vector3().fromBufferAttribute(g.attributes.normal, i);
      v.fromBufferAttribute(p, i).normalize().multiplyScalar(0.9).add(f).normalize();
      n[i * 3] = v.x; n[i * 3 + 1] = v.y; n[i * 3 + 2] = v.z;
    }
    g.setAttribute('normal', new T.BufferAttribute(n, 3));
    return g;
  }

  function geoFeuille() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, 0.18, -1, 1, 0.18, -1, -1, 0, 0, 1, 0, 0, -1, 0.25, 1, 1, 0.25, 1], 3));
    g.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
    return g;
  }

  class Decor {
    constructor(scene, terrain, quartier) {
      this.scene = scene;
      this.terrain = terrain;
      this.quartier = quartier;
      this.cases = new Map();
      this.actif = false;
      this.centre = new T.Vector3(1e9, 0, 0);
      this.u = { uRayon: { value: 30 }, uFleurs: { value: 0 }, uMortes: { value: 0 }, uSec: { value: 0 }, uVol: { value: new T.Vector3() }, uForceVol: { value: 0 } };
      this.materiaux();
      this.geo = { brin: geoBrin(), fleur: geoFleur(), galet: geoPierre(3.1, 1), roche: geoPierre(8.7, 3), feuille: geoFeuille() };
      this.regler('normale');
      this.creerVol();
    }

    materiaux() {
      const u = this.u, cote = { side: T.DoubleSide, uniforms: u };
      this.mBrin = O.rendu.materiau({
 ...cote,
        vertexShader: O.rendu.VENT + /* glsl */`
   attribute vec4 aG,aH; uniform float uRayon; varying vec3 vP,vN; varying float vY; varying vec4 vH;
          void main(){
     float d=distance(aG.xz,cameraPosition.xz);
     // moins de brins au loin, mais plus larges : la couverture reste constante
     float lod=1./(1.+pow(d/${PORTEE}.,2.)); float vis=smoothstep(0.,.12*lod+.001,lod-aH.z)*smoothstep(uRayon,uRayon*.72,d);
     float a=aG.w*400.; vec2 c=vec2(cos(a),sin(a)),f=vec2(-c.y,c.x); float h=aH.x*vis;
     vec3 p=aG.xyz; float y=position.y;
     p.xz+=c*position.x*(.0022+.006*aH.x)*min(inversesqrt(lod),3.2)*step(.001,vis);
     p.y+=y*h;
     vec2 b=balancement(aG.xz,1.,aG.w)*h*1.7+f*h*(.25+.45*fract(aG.w*53.));
     p.xz+=b*y*y; p.y-=dot(b,b)/max(h,.001)*.42*y*y;
     vP=p; vN=normalize(vec3(f.x*.55+c.x*position.x*.5,1.,f.y*.55+c.y*position.x*.5)); vY=y; vH=aH;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
 fragmentShader: /* glsl */`
          uniform float uSec; varying vec3 vP,vN; varying float vY; varying vec4 vH;
          void main(){
     float sec=clamp(vH.y+uSec*.45,0.,1.);
            vec3 a=mix(vec3(.022,.058,.01),vec3(.085,.15,.028),vH.w);
     a=mix(a,mix(vec3(.15,.115,.045),vec3(.24,.19,.085),vH.w),sec*(.55+.45*vY));
     a*=.28+1.05*vY; a*=1.-.22*uMouille;
     a=mix(a,vec3(.72,.75,.8),uNeigeSol*smoothstep(.3,1.,vY)*.85);
     vec3 N=normalize(vN),V=normalize(vP-cameraPosition);
            vec3 c=eclairer(a,N,vP,(.12+.4*uMouille)*vY);
     // lumière qui traverse le brin à contre-jour
     c+=a*vec3(1.1,1.3,.5)*uCouleurSoleil*pow(max(dot(V,uSoleil),0.),4.)*.9*vY;
     gl_FragColor=vec4(brume(c,vP),1.);
          }`
      });
      this.mFleur = O.rendu.materiau({
        ...cote,
        vertexShader: O.rendu.VENT + /* glsl */`
          attribute vec2 aDir; attribute vec4 aG,aC,aF; uniform float uRayon,uFleurs; varying vec3 vP,vN; varying vec3 vC; varying float vPart,vR,vCoeur;
   void main(){
     float d=distance(aG.xz,cameraPosition.xz);
     float vis=step(aG.w,uFleurs)*smoothstep(uRayon*.9,uRayon*.6,d);
     float H=aF.x*vis,S=aF.y*vis*(1.+d*.035); float part=position.z; float tour=aF.w*6.2832; mat2 R=mat2(cos(tour),sin(tour),-sin(tour),cos(tour));
     vec2 D=R*aDir; vec3 p=aG.xyz; vec3 n=vec3(0.,1.,0.);
     vec2 b=balancement(aG.xz,1.,aF.w)*H*1.2; float y=part<.5?position.y:part>2.5?position.y*.25:1.;
     if(part<.5){ p.xz+=D*position.x*.0016*(1.+d*.1)*vis; p.y+=H*y; }
     else if(part>2.5){ p.xz+=D*position.y*H*.42+vec2(-D.y,D.x)*position.x*.007*vis; p.y+=H*(.04+.22*position.y*(1.3-position.y)); }
     else {
       float co=cos(aC.w),si=sin(aC.w);
       if(part<1.5){ p.xz+=(D*position.y*co+vec2(-D.y,D.x)*position.x*aF.z)*S; p.y+=H+position.y*si*S; n=normalize(vec3(-D.x*si,co,-D.y*si)); }
else { p.xz+=D*position.y*S*.27; p.y+=H+S*(.16-.08*position.y); n=normalize(vec3(D.x*position.y,1.,D.y*position.y)); }
            }
     p.xz+=b*y*y; p.y-=dot(b,b)/max(H,.001)*.4*y*y;
     vP=p; vN=n; vPart=part; vR=position.y; vC=abs(aC.rgb); vCoeur=step(0.,aC.r);
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
        fragmentShader: /* glsl */`
          varying vec3 vP,vN; varying vec3 vC; varying float vPart,vR,vCoeur;
   void main(){
            vec3 a=vec3(.05,.1,.02);
     if(vPart>.5&&vPart<1.5) a=vC*mix(.5,1.,smoothstep(.1,.6,vR));
     else if(vPart>1.5&&vPart<2.5) a=mix(vec3(.02,.015,.02),vec3(.8,.45,.02),vCoeur);
     a*=1.-.2*uMouille; a=mix(a,vec3(.72,.75,.8),uNeigeSol*.6);
     vec3 N=normalize(vN),V=normalize(vP-cameraPosition); vec3 c=eclairer(a,N,vP,.06+.25*uMouille);
     c+=a*uCouleurSoleil*pow(max(dot(V,uSoleil),0.),3.)*.6;
            gl_FragColor=vec4(brume(c,vP),1.);
   }`
      });
      this.mPierre = O.rendu.materiau({
        uniforms: u,
        vertexShader: /* glsl */`
   attribute vec4 aG,aC; uniform float uRayon; varying vec3 vP,vN,vO,vC; varying float vT;
   void main(){
            float d=distance(aG.xz,cameraPosition.xz); float s=aG.w*smoothstep(uRayon*.98,uRayon*.7,d);
            float a=aC.w*6.2832; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); vec3 p=position,n=normal;
     p.x*=.8+.5*fract(aC.w*7.3); p.xz=R*p.xz; n.xz=R*n.xz;
     vO=position+aC.w*9.; vC=aC.rgb; vT=aG.w; vP=aG.xyz+p*s; vN=n; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
   }`,
 fragmentShader: /* glsl */`
          varying vec3 vP,vN,vO,vC; varying float vT;
   void main(){
     vec3 N=normalize(vN); float g=fbm2(vO.xz*3.+vO.y*2.),f=b2(vO.xy*21.+vO.z*17.);
     N=normalize(N+(vec3(b2(vO.yz*9.),b2(vO.xz*9.+4.),b2(vO.xy*9.+8.))-.5)*.5);
            vec3 a=vC*(.62+.55*g)*(.8+.35*f); a=mix(a,a*1.9+.02,smoothstep(.035,.0,abs(g-.52))*.35);
     a=mix(a,vec3(.035,.06,.015)*(.6+f),smoothstep(.35,.9,N.y)*smoothstep(.45,.62,b2(vO.xz*2.3+3.))*smoothstep(.07,.18,vT)*.85);
     a*=1.-.45*uMouille; a*=.55+.45*smoothstep(-.3,.35,N.y);
            float nb=uNeigeSol*smoothstep(.3,.7,N.y); a=mix(a,vec3(.75,.78,.83),nb);
     gl_FragColor=vec4(brume(eclairer(a,N,vP,(.06+.6*uMouille)*(1.-nb)),vP),1.);
          }`
      });
      const couleurFeuille = /* glsl */`
   varying vec3 vP,vN; varying vec2 vU; varying float vG;
          void main(){
     vec2 p=vU; float l=.62*(1.-p.y*p.y)*(1.+.22*sin(p.y*17.+vG*9.)); if(abs(p.x)>l) discard;
            vec3 a=mix(vec3(.2,.075,.018),vec3(.3,.18,.03),fract(vG*13.)); a=mix(a,vec3(.1,.055,.025),step(.55,fract(vG*29.)));
     a*=.75+.5*smoothstep(.0,.07,abs(p.x))-.25*smoothstep(.03,.0,abs(fract(p.y*4.+abs(p.x)*1.4)-.5)); a*=1.-.35*uMouille;
            a=mix(a,vec3(.72,.75,.8),uNeigeSol*.8);
     vec3 N=normalize(vN); gl_FragColor=vec4(brume(eclairer(a,N,vP,.05+.5*uMouille),vP),1.);
          }`;
      this.mFeuille = O.rendu.materiau({
        ...cote,
 vertexShader: /* glsl */`
   attribute vec4 aG,aC; uniform float uRayon,uMortes,uTemps,uPhase; uniform vec2 uVent; varying vec3 vP,vN; varying vec2 vU; varying float vG;
   void main(){
     float d=distance(aG.xz,cameraPosition.xz); float s=aC.x*step(aC.z,uMortes)*smoothstep(uRayon*.95,uRayon*.65,d);
     float a=aG.w*6.2832; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); vec3 p=position; p.x*=.75; p.y*=.4+1.6*aC.y;
     // frémit puis se soulève quand la rafale passe
     float v=length(uVent); float fr=smoothstep(5.,20.,v)*(.5+.5*sin(uPhase*3.+aG.x*.6+aG.w*20.)); p.y+=fr*(.5+.5*sin(uTemps*17.+aG.w*60.))*(p.z+1.)*.5;
     p.xz=R*p.xz; vP=aG.xyz+p*s; vU=position.xz; vG=aG.w; vN=normalize(vec3(R*vec2(0.,-position.z*.3*aC.y),1.).xzy);
     gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
          }`,
        fragmentShader: couleurFeuille
      });
      // feuilles emportées par les rafales
      this.mVol = O.rendu.materiau({
        ...cote,
        vertexShader: /* glsl */`
          attribute vec4 aG; uniform vec3 uVol; uniform float uForceVol,uTemps; varying vec3 vP,vN; varying vec2 vU; varying float vG;
   void main(){
     const vec3 B=vec3(26.,7.,26.); vec3 o=aG.xyz*B+uVol*(.7+.6*aG.w);
     o+=vec3(sin(uTemps*1.9+aG.w*40.),sin(uTemps*2.7+aG.x*50.)*.8,cos(uTemps*1.6+aG.z*40.))*.7;
            vec3 r=mod(o-cameraPosition+B*.5,B)-B*.5; float t=uTemps*(4.+7.*aG.w)+aG.w*50.;
     vec3 p=position*.032*(.7+.6*aG.w)*step(aG.w,uForceVol)*smoothstep(.5,1.2,length(r))*smoothstep(13.,10.,length(r.xz)); vec3 n=vec3(0.,1.,0.);
     mat2 X=mat2(cos(t),sin(t),-sin(t),cos(t)),Y=mat2(cos(t*.7),sin(t*.7),-sin(t*.7),cos(t*.7));
     p.yz=X*p.yz; n.yz=X*n.yz; p.xz=Y*p.xz; n.xz=Y*n.xz;
     vP=cameraPosition+r+p; vU=position.xz; vG=aG.w; vN=n; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
   }`,
 fragmentShader: couleurFeuille
      });
    }

    creerVol() {
      const r = hasard(404), n = 160;
      this.vol = new Lot(this.scene, this.geo.feuille, this.mVol, n, ['aG']);
      this.vol.ajouter(new Float32Array(n * 4).map(() => r()), n);
      this.vol.fin();
      this.vol.m.visible = false;
    }

    regler(q) {
      this.r = REGLAGES[q] || REGLAGES.normale;
      this.u.uRayon.value = this.r.rayon;
      if (this.lots) Object.values(this.lots).forEach((l) => l.detruire());
      const g = this.geo, s = this.scene;
      this.lots = {
 brins: new Lot(s, g.brin, this.mBrin, this.r.max, ['aG', 'aH']),
        fleurs: new Lot(s, g.fleur, this.mFleur, 9000, ['aG', 'aC', 'aF']),
        galets: new Lot(s, g.galet, this.mPierre, 16000, ['aG', 'aC']),
 roches: new Lot(s, g.roche, this.mPierre, 900, ['aG', 'aC']),
        feuilles: new Lot(s, g.feuille, this.mFeuille, 16000, ['aG', 'aC'])
      };
      this.cases.clear();
      this.assembler(null);
      this.centre.set(1e9, 0, 0);
    }

    vider() {
      this.actif = false;
      this.cases.clear();
      this.assembler(null);
      this.vol.m.visible = false;
    }

    // exclure(x, z) : zone à laisser nue, par exemple l'intérieur de la tente
    placer(exclure) {
      this.cases.clear();
      this.exclure = exclure || null;
      this.parCase = new Map();
      for (const a of this.quartier.arbres) {
        if (a.m > 1) continue;
        const k = Math.floor(a.x / CASE) + ',' + Math.floor(a.z / CASE);
 if (!this.parCase.has(k)) this.parCase.set(k, []);
        this.parCase.get(k).push(a);
      }
      this.centre.set(1e9, 0, 0);
      this.actif = true;
    }

    decaler(dx, dy, dz) {
      const di = Math.round(dx / CASE), dj = Math.round(dz / CASE), neuf = new Map(), ex = this.exclure;
      for (const [k, c] of this.cases) {
        const [i, j] = k.split(',').map(Number);
        for (const [t, pas] of [[c.brins, 8], [c.fleurs, 12], [c.galets, 8], [c.roches, 8], [c.feuilles, 8]]) for (let n = 0; n < t.length; n += pas) { t[n] -= dx; t[n + 1] -= dy; t[n + 2] -= dz; }
 c.vieux = true; neuf.set(i - di + ',' + (j - dj), c);
      }
      this.placer(ex);
      this.cases = neuf;
    }
    get pas() { return CASE; }

    // 0 = minéral, 1 = végétal ; sec = herbe jaunie ou terre
    sol(x, z) {
      const c = this.terrain.couleur(x, z);
      if (!c) return this.terrain.pixels ? null : { v: 0.8, sec: 0.25, c: [0.3, 0.3, 0.25] };
      const vert = smooth(-0.005, 0.03, c[1] - Math.max(c[0], c[2])), terre = smooth(0.05, 0.11, c[0] - c[2]) * smooth(0.75, 0.55, c[0]);
      return { v: Math.max(vert, terre * 0.55), sec: clamp(0.15 + terre * 0.6 - vert * 0.25, 0, 0.9), c };
    }

    creerCase(i, j) {
      const r = hasard(Math.floor(hash2(i, j) * 4294967295)), R = this.r, x0 = i * CASE, z0 = j * CASE, S = CASE * CASE;
      const q = this.quartier, haut = (x, z) => this.terrain.hauteur(x, z);
      const pris = (x, z) => q.estBati(x, z) || q.estEau(x, z) || (this.exclure && this.exclure(x, z));
      // grille de 1 m : évite de relire le sol pour chaque brin
      const n = CASE, sol = new Array(n * n);
      let vegetal = 0;
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const x = x0 + a + 0.5, z = z0 + b + 0.5, s = this.sol(x, z), route = q.estRoute(x, z) || q.estEau(x, z), bati = q.estBati(x, z);
        const mur = !route && !bati && !q.libre(x, z, 1.1);
        sol[b * n + a] = { route, bati, mur, v: s && !route && !bati ? s.v : 0, sec: s ? s.sec : 0.3, c: s ? s.c : [0.35, 0.34, 0.32] };
 vegetal += sol[b * n + a].v;
      }
      const lire = (x, z) => sol[clamp(Math.floor(z - z0), 0, n - 1) * n + clamp(Math.floor(x - x0), 0, n - 1)];

      const nb = Math.round(R.brins * S), brins = new Float32Array(nb * 8);
      let k = 0;
      for (let t = 0; t < nb; t++) {
        const x = x0 + r() * CASE, z = z0 + r() * CASE, s = lire(x, z), g = r(), h = r(), te = r();
        // herbes folles au pied des murs, même en ville
 const chance = s.v > 0.15 ? s.v : s.mur ? 0.05 * smooth(0.5, 0.75, bruit2(x * 0.8, z * 0.8)) * 4 : 0;
        if (g > chance || (this.exclure && this.exclure(x, z))) continue;
        const touffe = bruit2(x * 0.42 + 50, z * 0.42), grand = smooth(0.6, 0.85, fbm(x * 0.09, z * 0.09 + 30, 2));
        const o = k * 8;
 brins[o] = x; brins[o + 1] = haut(x, z) - 0.012; brins[o + 2] = z; brins[o + 3] = h;
        brins[o + 4] = (0.045 + 0.1 * touffe + 0.24 * grand * te) * (0.65 + 0.7 * h); brins[o + 5] = clamp(s.sec + (te > 0.88 ? 0.5 : 0) + (bruit2(x * 0.15, z * 0.15 + 9) - 0.5) * 0.5, 0, 1);
 brins[o + 6] = t / nb; brins[o + 7] = clamp(0.5 * te + 0.6 * touffe, 0, 1);
 k++;
      }

      const fleurs = [];
      for (let t = 0, m = Math.round(S * 1.6 * R.fleurs); t < m && vegetal > 3; t++) {
 const x = x0 + r() * CASE, z = z0 + r() * CASE, s = lire(x, z), g = r(), e = r(), l = r();
        // les fleurs poussent en taches d'une même espèce
        const tache = bruit2(x * 0.23 + 80, z * 0.23 + 12);
        if (s.v < 0.3 || g > smooth(0.42, 0.8, tache) || pris(x, z)) continue;
 const f = FLEURS[Math.floor(clamp(bruit2(x * 0.06 + 5, z * 0.06) * 1.5 - 0.25 + (l - 0.5) * 0.25, 0, 0.999) * FLEURS.length)];
        const v = 0.8 + 0.35 * e, signe = f.coeur ? 1 : -1;
 fleurs.push(x, haut(x, z) - 0.01, z, r(), f.c[0] * v * signe, f.c[1] * v, f.c[2] * v, f.coupe + 0.25 * e, f.h * (0.7 + 0.6 * e), f.taille * (0.8 + 0.4 * l), f.large, e);
      }

      const galets = [], roches = [];
      const pierre = (t, x, z, taille, c) => {
        const gris = 0.16 + 0.2 * r(), m = 0.45, chaud = r() * 0.05;
        t.push(x, haut(x, z) + taille * 0.08, z, taille, gris + chaud + (c[0] * c[0] - gris) * m, gris + chaud * 0.6 + (c[1] * c[1] - gris) * m, gris + (c[2] * c[2] - gris) * m, r());
      };
      for (let t = 0, m = Math.round(S * 1.9 * R.pierres); t < m; t++) {
 const x = x0 + r() * CASE, z = z0 + r() * CASE, s = lire(x, z), g = r(), b = r();
 const chance = s.route ? 0 : s.v > 0.2 ? 0.25 + 0.75 * smooth(0.5, 0.75, bruit2(x * 0.5, z * 0.5 + 70)) : 0.14;
        if (g > chance || pris(x, z)) continue;
        pierre(galets, x, z, 0.008 + 0.035 * b * b * (s.v > 0.2 ? 1 : 0.5), s.c);
      }
      for (let t = 0; t < 3; t++) {
        const x = x0 + r() * CASE, z = z0 + r() * CASE, s = lire(x, z), b = r();
        if (s.v < 0.25 || r() > 0.4 || pris(x, z) || !q.libre(x, z, 0.8)) continue;
        pierre(roches, x, z, 0.07 + 0.3 * b * b * b, s.c);
        for (let e = 0; e < 5; e++) pierre(galets, x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9, 0.015 + 0.035 * r(), s.c);
      }

      const feuilles = [];
      for (const a of this.parCase.get(i + ',' + j) || []) {
        for (let t = 0, m = a.p ? 14 : 90; t < m; t++) {
   const an = r() * 6.283, d = Math.pow(r(), 0.7) * a.h * 0.55, x = a.x + Math.cos(an) * d, z = a.z + Math.sin(an) * d;
   if (pris(x, z)) { r(); continue; }
   feuilles.push(x, haut(x, z) + (q.estRoute(x, z) ? 0.108 : 0.02), z, r(), 0.022 + 0.022 * r(), r(), r(), 0);
        }
      }
      return { brins, k, fleurs, galets, roches, feuilles };
    }

    assembler(liste) {
      const L = this.lots;
      for (const l of Object.values(L)) l.debut();
      for (const { c, d } of liste || []) {
 const lod = 1 / (1 + Math.pow(d / PORTEE, 2)), pas = this.r.brins * CASE * CASE;
        // les brins sont rangés par rang : inutile d'envoyer ceux que la distance efface
        let a = 0, b = c.k;
 while (a < b) { const m = (a + b) >> 1; if (c.brins[m * 8 + 6] < lod + 1 / pas) a = m + 1; else b = m; }
        L.brins.ajouter(c.brins, a);
        L.fleurs.ajouter(c.fleurs, c.fleurs.length / 12);
 L.galets.ajouter(c.galets, c.galets.length / 8);
        L.roches.ajouter(c.roches, c.roches.length / 8);
        L.feuilles.ajouter(c.feuilles, c.feuilles.length / 8);
      }
      for (const l of Object.values(L)) l.fin();
    }

    saison(date, lat) {
      const j = (date.getMonth() * 30.4 + date.getDate() + (lat < 0 ? 182 : 0)) % 365, L = Math.abs(lat);
      const ete = smooth(70, 120, j) * (1 - smooth(255, 320, j));
      this.u.uFleurs.value = L < 27 ? 0.8 : Math.max(ete, L < 47 ? 0.12 : 0.03);
      this.u.uMortes.value = L < 27 ? 0.12 : clamp(smooth(265, 310, j) + (1 - smooth(20, 110, j)) * 0.65, 0.05, 1);
      this.u.uSec.value = L < 27 ? 0.1 : smooth(165, 215, j) * (1 - smooth(255, 290, j)) * smooth(52, 40, L) + 0.3 * (1 - smooth(45, 100, j)) * smooth(38, 50, L);
    }

    maj(dt, cam, vent) {
      if (!this.actif) return;
      const V = O.rendu.U.uVent.value, f = smooth(28, 85, vent) * this.u.uMortes.value;
      const W = this.u.uVol.value;
      // période commune aux deux vitesses extrêmes : un saut tous les 2 600 m reste invisible
      W.x = (W.x + V.x * 0.75 * dt) % 2600; W.z = (W.z + V.y * 0.75 * dt) % 2600; W.y = (W.y - 0.5 * dt) % 700;
      this.u.uForceVol.value = f;
      const R = this.r.rayon, loin = cam.y - this.terrain.hauteur(cam.x, cam.z) > 30;
      this.vol.m.visible = f > 0.01 && !loin;
      if (loin) { if (this.lots.brins.n || this.lots.galets.n) { this.assembler(null); this.centre.set(1e9, 0, 0); } return; }

      const ci = Math.floor(cam.x / CASE), cj = Math.floor(cam.z / CASE), n = Math.ceil(R / CASE) + 1, liste = [], manque = [];
      const bouge = Math.hypot(cam.x - this.centre.x, cam.z - this.centre.z) > 2;
      if (!bouge && !this.incomplet) return;
      for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
 const dx = Math.max(i * CASE - cam.x, 0, cam.x - (i + 1) * CASE), dz = Math.max(j * CASE - cam.z, 0, cam.z - (j + 1) * CASE), d = Math.hypot(dx, dz);
        if (d > R) continue;
 const cle = i + ',' + j, c = this.cases.get(cle);
        // marge de 2 m : la case est encore complète au prochain assemblage
        if (c) liste.push({ c, d: Math.max(0, d - 2) });
        if (!c || c.vieux) manque.push({ i, j, d: c ? d + 1000 : d, cle, ancien: c });
      }
      manque.sort((a, b) => a.d - b.d);
      const t0 = performance.now();
      let faits = 0;
      for (const m of manque) {
        if (faits && performance.now() - t0 > 5) break;
        const c = this.creerCase(m.i, m.j);
 this.cases.set(m.cle, c);
 const vu = m.ancien && liste.find((x) => x.c === m.ancien);
        if (vu) vu.c = c; else liste.push({ c, d: Math.max(0, m.d - 2) });
        faits++;
      }
      this.incomplet = faits < manque.length;
      if (this.cases.size > 400) for (const k of this.cases.keys()) { const [a, b] = k.split(',').map(Number); if (Math.hypot(a - ci, b - cj) > n + 3) this.cases.delete(k); }
      liste.sort((a, b) => a.d - b.d);
      this.assembler(liste);
      this.centre.set(cam.x, 0, cam.z);
    }
  }

  O.Decor = Decor;
})();
