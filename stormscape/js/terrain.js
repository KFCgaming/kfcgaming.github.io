// Terrain : vrai relief (tuiles Terrarium) et images satellite (Esri World Imagery).
// Sans réseau, un relief inventé mais stable pour le lieu prend le relais.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, fbm, chargerImage } = O.util;
  const N = 300;   // cellules par côté
  const P = 2.0;   // resserre le maillage vers le centre

  class Terrain {
    constructor(scene, anisotropie) {
      this.scene = scene;
      this.anisotropie = anisotropie;
      this.maille = null;
      this.source = 'inventé';
      this.noir = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      this.noir.needsUpdate = true;
      this.uVilles = { value: this.noir };
      this.uMasque = { value: this.noir };
      this.uMasqueOk = { value: 0 };
      this.uCar = { value: this.noir };
      this.uVilC = { value: new T.Vector2() };
      this.pixels = null;
    }

    async charger(proj, annule) {
      const d = await this.preparer(proj);
      if (annule()) return false;
      await this.installer(d);
      return true;
    }

    // Téléchargements seuls : rien ne change à l'écran tant qu'installer n'est pas appelé
    async preparer(proj) {
      const rel = proj.grille(13, 4), loin = proj.grille(14, 8), pres = proj.grille(17, 8);
      const demi = Math.min(-rel.minX, -rel.minZ, rel.minX + rel.cote, rel.minZ + rel.cote) * 0.995;
      const [alt, cLoin, cPres] = await Promise.all([this.lireRelief(rel, proj), this.lireSatellite(loin), this.lireSatellite(pres)]);
      return { rel, loin, pres, demi, alt, cLoin, cPres };
    }

    async installer({ rel, loin, pres, demi, alt, cLoin, cPres }, garderVilles, doux) {
      this.detruire(garderVilles);
      this.demi = demi;
      this.source = alt.reel ? 'réel' : 'inventé';
      this.satellite = cPres.ok > 0 || cLoin.ok > 0;
      this.pres = pres;
      try { this.pixels = cPres.ok > 20 ? cPres.ctx.getImageData(0, 0, 2048, 2048).data : null; } catch (e) { this.pixels = null; }
      if (doux) await O.util.pause();
      await this.construire(alt, rel, loin, pres, cLoin, cPres, doux);
    }

    async lireRelief(g, proj) {
      const w = g.n * 256;
      const h = new Float32Array(w * w);
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      let ok = 0;
      const taches = [];
      for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) {
        const x = (((g.x0 + i) % g.total) + g.total) % g.total, y = g.y0 + j;
 taches.push(chargerImage(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${g.zoom}/${x}/${y}.png`)
   .then((im) => {
     ctx.drawImage(im, 0, 0);
     const d = ctx.getImageData(0, 0, 256, 256).data;
     for (let v = 0; v < 256; v++) for (let u = 0; u < 256; u++) {
       const k = (v * 256 + u) * 4;
       h[(j * 256 + v) * w + i * 256 + u] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768;
            }
     ok++;
   }).catch(() => {}));
      }
      await Promise.all(taches);
      const reel = ok === g.n * g.n;
      if (!reel) {
 const gx = proj.lon * 13, gz = proj.lat * 13;
 for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) {
          const r = Math.hypot(u - w / 2, v - w / 2) / (w / 2);
   h[v * w + u] = 40 + 520 * Math.pow(fbm(u / 170 + gx, v / 170 + gz, 5), 2) * clamp(r * 1.6, 0.06, 1);
        }
      }
      return { h, w, reel };
    }

    async lireSatellite(g) {
      const c = document.createElement('canvas');
      c.width = c.height = g.n * 256;
      const ctx = c.getContext('2d', { willReadFrequently: g.zoom > 15 });
      ctx.fillStyle = '#56604a';
      ctx.fillRect(0, 0, c.width, c.height);
      let ok = 0;
      const taches = [];
      for (let j = 0; j < g.n; j++) for (let i = 0; i < g.n; i++) {
 const x = (((g.x0 + i) % g.total) + g.total) % g.total, y = g.y0 + j;
        taches.push(chargerImage(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${g.zoom}/${y}/${x}`)
   .then((im) => { ctx.drawImage(im, i * 256, j * 256); ok++; }).catch(() => {}));
      }
      await Promise.all(taches);
      return { c, ctx, ok };
    }

    async construire(alt, rel, loin, pres, cLoin, cPres, doux) {
      const lire = (x, z) => {
 const u = clamp((x - rel.minX) / rel.cote * alt.w - 0.5, 0, alt.w - 1.001);
        const v = clamp((z - rel.minZ) / rel.cote * alt.w - 0.5, 0, alt.w - 1.001);
        const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * alt.w + i;
        return lerp(lerp(alt.h[k], alt.h[k + 1], a), lerp(alt.h[k + alt.w], alt.h[k + alt.w + 1], a), b);
      };
      const M = N + 1;
      const axe = new Float32Array(M);
      for (let i = 0; i < M; i++) {
 const t = (i / N) * 2 - 1;
 // mélange linéaire + puissance : pas de cellules minuscules au centre
        axe[i] = this.demi * (0.12 * t + 0.88 * Math.sign(t) * Math.pow(Math.abs(t), P));
      }
      this.axe = axe;
      this.altitude = Math.max(0, lire(0, 0));
      const pos = new Float32Array(M * M * 3);
      const brut = new Float32Array(M * M);
      this.haut = new Float32Array(M * M);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
        const k = j * M + i, h = lire(axe[i], axe[j]);
        brut[k] = h;
 this.haut[k] = (h < 0 && h > -12000 ? Math.max(h, -1.5) : h) - this.altitude;
        pos[k * 3] = axe[i];
        pos[k * 3 + 1] = this.haut[k];
        pos[k * 3 + 2] = axe[j];
      }
      if (doux) await O.util.pause();
      const idx = new Uint32Array(N * N * 6);
      let q = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
 const a = j * M + i;
        idx[q++] = a; idx[q++] = a + M; idx[q++] = a + 1;
        idx[q++] = a + 1; idx[q++] = a + M; idx[q++] = a + M + 1;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('aBrut', new T.BufferAttribute(brut, 1));
      geo.setIndex(new T.BufferAttribute(idx, 1));
      geo.computeVertexNormals();
      if (doux) await O.util.pause();

      const texture = (c) => {
        const t = new T.CanvasTexture(c);
        t.flipY = false;
 t.anisotropy = this.anisotropie;
 t.generateMipmaps = true;
 t.minFilter = T.LinearMipmapLinearFilter;
        return t;
      };
      this.texLoin = texture(cLoin.c);
      this.texPres = texture(cPres.c);
      this.zonePres = new T.Vector3(pres.minX, pres.minZ, cPres.ok > 20 ? pres.cote : 1e9);
      O.obj.texture('leafy_grass').charger(); O.obj.texture('forrest_ground_01').charger();
      const mat = O.rendu.materiau({
        uniforms: {
   tLoin: { value: this.texLoin }, tPres: { value: this.texPres },
          uLoin: { value: new T.Vector3(loin.minX, loin.minZ, loin.cote) },
          uPres: { value: this.zonePres },
   uPresOk: { value: cPres.ok > 20 ? 1 : 0 },
          tCar: this.uCar, uVilC: this.uVilC, tHe: O.obj.texture('leafy_grass').d, tHeN: O.obj.texture('leafy_grass').n, tFo: O.obj.texture('forrest_ground_01').d, tFoN: O.obj.texture('forrest_ground_01').n,
           uDemi: { value: this.demi }, tVilles: this.uVilles, tMasque: this.uMasque, uMasqueOk: this.uMasqueOk
 },
        vertexShader: /* glsl */`
   attribute float aBrut; varying vec3 vP; varying vec3 vN; varying float vB;
   void main(){ vP=position; vN=normal; vB=aBrut; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: O.obj.GLSL + /* glsl */`uniform sampler2D tHe,tHeN,tFo,tFoN,tCar; uniform vec2 uVilC;
          uniform sampler2D tLoin,tPres; uniform vec3 uLoin,uPres; uniform float uPresOk,uDemi,uMasqueOk; uniform sampler2D tVilles,tMasque;
          varying vec3 vP; varying vec3 vN; varying float vB;
          void main(){
     float dist=length(vP-cameraPosition);
      // la chaussée et les trémies remplacent le terrain : le relief ne peut plus recouper une route
      vec2 uk=(vP.xz+1000.)/2000.; if(max(abs(uk.x-.5),abs(uk.y-.5))<.497){ vec2 k2=texture2D(tCar,uk).rg*255.; if(k2.y>110.||(k2.x>72.&&dist<420.)) discard; }
     vec3 s=texture2D(tLoin,(vP.xz-uLoin.xy)/uLoin.z).rgb;
     vec2 up=(vP.xz-uPres.xy)/uPres.z; vec2 e=min(up,1.-up);
     float k=smoothstep(0.,.06,min(e.x,e.y))*uPresOk;
     if(k>0.) s=mix(s,texture2D(tPres,up).rgb,k);
     vec3 N=normalize(vN);
     float bleu=smoothstep(-.01,.05,s.b-s.r);
     float eau=smoothstep(1.2,.2,vB)*max(bleu,smoothstep(-.3,-1.5,vB)*smoothstep(-.05,0.,s.b-s.r));
     float lac=0.; vec2 um=(vP.xz+1000.)/2000.;
     if(uMasqueOk>.5&&max(abs(um.x-.5),abs(um.y-.5))<.499) lac=texture2D(tMasque,um).b;
     eau=max(eau,lac);
            vec3 a=versLin(s);
     float vert=smoothstep(.0,.05,s.g-max(s.r,s.b)+.01);
     // grain fin : évite l'aspect flou du satellite à hauteur d'homme
     float pr=smoothstep(140.,4.,dist);
            float g=b2(vP.xz*11.)*.5+b2(vP.xz*37.)*.5, g2=fbm2(vP.xz*1.7);
     a*=mix(1.,mix(.72,.38,vert)+mix(.56,1.15,vert)*g*(.55+.9*g2),pr*.7);
      vec3 ts=vec3(0.,0.,1.); float kg=smoothstep(45.,12.,dist)*(1.-eau);
      if(kg>0.){ vec2 u1=vP.xz/1.9,u2=mat2(.8,.6,-.6,.8)*vP.xz/2.7; float mx=smoothstep(.42,.58,g2); vec3 he=mix(detail(tHe,u1),detail(tHe,u2),mx),fo=mix(detail(tFo,u1),detail(tFo,u2),mx);
 a*=mix(vec3(1.),mix(fo,he,vert),kg*.85); ts=mix(mix(texture2D(tFoN,u1).xyz,texture2D(tFoN,u2).xyz,mx),mix(texture2D(tHeN,u1).xyz,texture2D(tHeN,u2).xyz,mx),vert)*2.-1.; }
     float reflet=uMouille*mix(.5,.16,vert);
     float flaque=(1.-eau)*smoothstep(.56,.66,fbm2(vP.xz*.21+4.))*uMouille*smoothstep(.985,.999,N.y)*(1.-vert*.7)*smoothstep(220.,60.,dist);
     a*=1.-.38*uMouille*(1.-eau);
     reflet=mix(reflet,.95,flaque);
            vec3 Nn=N; Nn.xz+=vec2(ts.x,-ts.y)*kg*.9*(1.-flaque);
     // petites bosses du sol, visibles de près
     if(dist<40.) Nn.xz+=(vec2(b2(vP.xz*9.),b2(vP.xz*9.+40.))-.5)*.5*smoothstep(40.,8.,dist)*(1.-flaque)*(1.-eau);
     if(dist<45.) Nn.xz+=rides(vP.xz,.16*min(uPluie,1.))*(flaque*.8+uMouille*.15)*smoothstep(45.,15.,dist);
            if(eau>.01){
       float v=length(uVent); float am=clamp(.016+v*.0062,.016,.17)*mix(1.,.3,lac); vec2 q=vP.xz,pente=vec2(0.); float crete=0.,poids=0.;
       // houle : vagues de longueurs décroissantes, chacune s'efface avant de devenir plus fine qu'un pixel
       for(int i=0;i<8;i++){
         float fi=float(i),L=mix(62.,9.,lac)*pow(.55,fi),k=6.2832/L; float an=(h21(vec2(fi,3.7))-.5)*2.1; vec2 D=vec2(uHoule.x*cos(an)-uHoule.y*sin(an),uHoule.x*sin(an)+uHoule.y*cos(an));
         float vis=smoothstep(L*150.,L*30.,dist); if(vis<=0.) continue;
         float ph=dot(q,D)*k-sqrt(9.81*k)*uTemps+b2(q/L*.33+fi*7.)*6.; float a2=pow(.86,fi);
  pente+=D*cos(ph)*a2*vis; crete+=sin(ph)*a2*vis; poids+=a2;
       }
       float fin=smoothstep(70.,6.,dist);
       pente=pente*am*.62+(vec2(b2(q*2.3-uDerive*2.),b2(q*2.3+9.-uDerive*2.))-.5)*am*1.1*fin;
vec2 vh=normalize(cameraPosition.xz-q+.01);
       // au loin on voit surtout les faces des vagues tournées vers soi : la mer reste sombre
       pente-=vh*am*1.5*smoothstep(60.,1500.,dist);
       Nn=normalize(mix(Nn,vec3(-pente.x,1.,-pente.y),eau));
       float mousse=fbm2(q*.9-uDerive*.8)*.6+fbm2(q*3.7)*.4;
       float ecume=smoothstep(.34,.75,crete/max(poids,.1))*smoothstep(.48,.72,mousse)*smoothstep(8.,24.,v)*smoothstep(700.,120.,dist)*(1.-lac);
       a=mix(a,mix(vec3(.006,.019,.026)+a*.16,vec3(.5,.53,.55),ecume*.75),eau);
       reflet=mix(reflet,mix(.95,.1,ecume),eau);
     }
     float nb=uNeigeSol*(1.-eau)*smoothstep(.45,.75,N.y+.25*(g2-.5))*smoothstep(0.,.3,uNeigeSol*1.25-.25*g2);
     a=mix(a,vec3(.78,.81,.86)*(.93+.07*g),clamp(nb,0.,1.)); reflet*=1.-nb*.9;
     a=greler(a,vP.xz,dist,uGreleSol*(1.-eau)); vec3 c=eclairer(a,normalize(Nn),vP,reflet);
     // lumières estimées des quartiers éloignés, la nuit
     float sat=max(s.r,max(s.g,s.b))-min(s.r,min(s.g,s.b));
     vec2 uv9=(vP.xz-uVilC+9000.)/18000.; float urb=max(abs(uv9.x-.5),abs(uv9.y-.5))<.499?texture2D(tVilles,uv9).r*(1.-eau):0.;
            vec2 cl=vP.xz/34.; vec2 ci=floor(cl); float hh=h21(ci);
     float pt=smoothstep(.13,.0,length(fract(cl)-.25-.5*vec2(h21(ci+5.),h21(ci+9.))));
     float lg=smoothstep(600.,1200.,length(vP.xz));
            vec3 tl=mix(vec3(1.,.55,.22),vec3(1.,.85,.65),h21(ci+2.));
     float moy=smoothstep(2500.,6000.,dist);
     c+=tl*urb*uVille*lg*step(.62,hh)*mix(pt*.8,.018,moy);
     float bord=smoothstep(.86,1.,max(abs(vP.x),abs(vP.z))/uDemi);
     c=brume(c,vP); c=mix(c,uBrume,bord);
     gl_FragColor=vec4(c,1.);
   }`
      });
      this.maille = new T.Mesh(geo, mat);
      this.maille.frustumCulled = false;
      this.scene.add(this.maille);
    }

    indice(v) {
      let a = 0, b = N;
      while (b - a > 1) { const m = (a + b) >> 1; if (this.axe[m] <= v) a = m; else b = m; }
      return a;
    }

    // Hauteur exacte du maillage affiché, pour poser les objets sans qu'ils flottent
    hauteur(x, z) {
      if (!this.axe) return 0;
      x = clamp(x, -this.demi, this.demi - 0.01);
      z = clamp(z, -this.demi, this.demi - 0.01);
      const i = this.indice(x), j = this.indice(z), M = N + 1, k = j * M + i, h = this.haut;
      const u = (x - this.axe[i]) / (this.axe[i + 1] - this.axe[i]);
      const v = (z - this.axe[j]) / (this.axe[j + 1] - this.axe[j]);
      if (u + v <= 1) return h[k] + u * (h[k + 1] - h[k]) + v * (h[k + M] - h[k]);
      return h[k + M + 1] + (1 - u) * (h[k + M] - h[k + M + 1]) + (1 - v) * (h[k + 1] - h[k + M + 1]);
    }

    // Couleur satellite (0 à 1) à un endroit, ou null hors de la zone détaillée
    couleur(x, z) {
      if (!this.pixels) return null;
      const u = Math.floor((x - this.pres.minX) / this.pres.cote * 2048);
      const v = Math.floor((z - this.pres.minZ) / this.pres.cote * 2048);
      if (u < 0 || v < 0 || u > 2047 || v > 2047) return null;
      const k = (v * 2048 + u) * 4, p = this.pixels;
      return [p[k] / 255, p[k + 1] / 255, p[k + 2] / 255];
    }

    poserTexture(u, c) {
      if (u.value !== this.noir) u.value.dispose();
      if (!c) { u.value = this.noir; return; }
      const t = new T.CanvasTexture(c);
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = T.LinearFilter;
      u.value = t;
    }
    poserVilles(c) { this.poserTexture(this.uVilles, c); this.uVilC.value.set(0, 0); }
    poserMasque(c) { this.poserTexture(this.uMasque, c); this.uMasqueOk.value = c ? 1 : 0; }

    // Mer : altitude nulle ou négative et teinte plus bleue que rouge vue du ciel
    estEau(x, z) {
      if (this.source !== 'réel') return false;
      const h = this.hauteur(x, z) + this.altitude;
      if (h > 1) return false;
      const c = this.couleur(x, z);
      return c ? c[2] > c[0] + (h < -1 ? -0.03 : 0.01) : h < -0.5;
    }

    detruire(garderVilles) {
      if (!garderVilles) this.poserVilles(null);
      this.uCar.value = this.noir;
      this.poserMasque(null);
      if (!this.maille) return;
      this.scene.remove(this.maille);
      this.maille.geometry.dispose();
      O.util.jeter(this.maille.material);
      this.texLoin.dispose();
      this.texPres.dispose();
      this.maille = null;
    }
  }

  O.Terrain = Terrain;
})();
