// Modèles et textures Poly Haven (CC0), chargés à la demande depuis modeles/.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  O.modeles = O.modeles || {};

  const GLSL = /* glsl */`
    // relief d'une texture de normales sans tangentes : repère déduit des dérivées
    vec3 bosse(vec3 N,vec3 P,vec2 uv,vec3 t,float k){
      vec3 a=dFdx(P),b=dFdy(P); vec2 c=dFdx(uv),d=dFdy(uv);
      vec3 x=cross(b,N),y=cross(N,a); vec3 Tg=x*c.x+y*d.x,B=x*c.y+y*d.y;
      float m=inversesqrt(max(max(dot(Tg,Tg),dot(B,B)),1e-20));
      return normalize(N*max(t.z,.2)+(Tg*t.x-B*t.y)*m*k);
    }
    // variation de la texture autour de sa teinte moyenne (1 = neutre)
    vec3 detail(sampler2D t,vec2 uv){
      vec3 m=versLin(textureLod(t,uv,14.).rgb)+.004;
      return min((versLin(texture2D(t,uv).rgb)+.004)/m,vec3(3.));
    }
  `;

  let anisotropie = 4;
  const gris = (v) => { const t = new T.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; };
  const BLANC = gris([255, 255, 255, 255]), PLAT = gris([128, 128, 255, 255]);

  function image(src) {
    return new Promise((ok, non) => {
      const im = new Image();
      im.onload = () => {
 const t = new T.Texture(im);
        t.flipY = false;
        t.wrapS = t.wrapT = T.RepeatWrapping;
 t.anisotropy = anisotropie;
        t.minFilter = T.LinearMipmapLinearFilter;
        t.needsUpdate = true;
 ok(t);
      };
      im.onerror = () => non(new Error('image illisible'));
      im.src = src;
    });
  }

  const lus = new Map();
  // Chaque fichier est un script : il fonctionne aussi en ouvrant la page par double-clic
  function lire(id) {
    if (!lus.has(id)) lus.set(id, new Promise((ok, non) => {
      const s = document.createElement('script');
      s.src = `modeles/${id}.js`;
      s.onload = () => { const d = O.modeles[id]; delete O.modeles[id]; s.remove(); d ? ok(d) : non(new Error(id + ' vide')); };
      s.onerror = () => { s.remove(); non(new Error(id + ' absent')); };
      document.head.append(s);
    }));
    return lus.get(id);
  }

  const octets = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };

  const prets = new Map();
  function modele(id) {
    if (!prets.has(id)) prets.set(id, lire(id).then(async (d) => {
      const mats = await Promise.all(d.mats.map(async (m) => {
        const [diff, nor, alpha] = await Promise.all([m.diff ? image(m.diff) : BLANC, m.nor ? image(m.nor) : PLAT, m.alpha ? image(m.alpha) : BLANC]);
        return { nom: m.nom, mode: m.mode, rug: m.rug == null ? 1 : m.rug, metal: m.metal || 0, emis: m.emis, coul: m.coul || [1, 1, 1, 1], diff, nor, alpha };
      }));
      const parts = d.parts.map((p) => {
 const g = new T.BufferGeometry(), pos = new Float32Array(octets(p.pos)), nor = new Int8Array(octets(p.nor));
        g.setAttribute('position', new T.BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.BufferAttribute(nor, nor.length / (pos.length / 3), true));
        g.setAttribute('uv', new T.BufferAttribute(new Float32Array(octets(p.uv)), 2));
        const i = octets(p.idx);
        g.setIndex(new T.BufferAttribute(p.court ? new Uint16Array(i) : new Uint32Array(i), 1));
        return { noeud: p.noeud, mat: mats[p.mat], geo: g, min: p.min, max: p.max };
      });
      return { mats, parts };
    }));
    return prets.get(id);
  }

  // Garde les morceaux voulus et les recentre ensemble, pieds au sol
  async function extraire(id, garder) {
    const m = await modele(id), l = m.parts.filter((p) => !garder || garder(p.noeud));
    if (!l.length) throw new Error(id + ' : morceau introuvable');
    const b = (k, f) => f(...l.map((p) => (f === Math.min ? p.min : p.max)[k]));
    const x = (b(0, Math.min) + b(0, Math.max)) / 2, z = (b(2, Math.min) + b(2, Math.max)) / 2;
    return l.map((p) => ({ geo: p.geo.clone().translate(-x, 0, -z), mat: p.mat, noeud: p.noeud }));
  }

  // Texture répétable : neutre tant qu'elle n'est pas arrivée, le dessin procédural reste seul visible
  const textures = new Map();
  function texture(id) {
    if (!textures.has(id)) {
      const t = { d: { value: BLANC }, n: { value: PLAT }, ok: { value: 0 } };
      let p = null;
      t.charger = () => (p = p || lire('tex_' + id).then(async (m) => {
        const [d, n] = await Promise.all([image(m.diff), image(m.nor)]);
 t.d.value = d; t.n.value = n; t.ok.value = 1;
      }).catch((e) => console.warn('Texture ignorée :', e.message)));
      textures.set(id, t);
    }
    return textures.get(id);
  }

  // Tableau de textures : un seul maillage peut changer de matière d'un mur à l'autre
  let tableau = null;
  function couches(ids) {
    if (tableau) return tableau;
    const n = matchMedia('(pointer: coarse)').matches ? 512 : 1024, neutre = (v) => { const t = new T.DataArrayTexture(new Uint8Array(v), 1, 1, 1); t.needsUpdate = true; return t; };
    tableau = { d: { value: neutre([140, 140, 140, 255]) }, n: { value: neutre([128, 128, 255, 255]) }, ok: { value: 0 } };
    (async () => {
      const D = new Uint8Array(n * n * 4 * ids.length).fill(140), N = new Uint8Array(n * n * 4 * ids.length);
      for (let i = 0; i < N.length; i += 4) { N[i] = N[i + 1] = 128; N[i + 2] = N[i + 3] = 255; }
      const c = document.createElement('canvas'); c.width = c.height = n;
      const x = c.getContext('2d', { willReadFrequently: true });
      const peindre = async (src, dest, k) => { const im = new Image(); im.src = src; await im.decode(); x.drawImage(im, 0, 0, n, n); dest.set(x.getImageData(0, 0, n, n).data, n * n * 4 * k); await new Promise((r) => setTimeout(r, 0)); };
      for (let k = 0; k < ids.length; k++) try { const m = await lire('tex_' + ids[k], true); await peindre(m.diff, D, k); await peindre(m.nor, N, k); } catch (e) { console.warn('Texture ignorée :', e.message); }
      for (const [cle, d] of [['d', D], ['n', N]]) { const t = new T.DataArrayTexture(d, n, n, ids.length); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropie; t.needsUpdate = true; tableau[cle].value = t; }
      tableau.ok.value = 1;
    })();
    return tableau;
  }

  // Matière d'un modèle posé dans le monde, en exemplaires multiples
  function matMonde(m, o) {
    o = o || {};
    return O.rendu.materiau({
      side: m.mode === 'MASK' ? T.DoubleSide : T.FrontSide,
      transparent: m.mode === 'BLEND', depthWrite: m.mode !== 'BLEND',
      uniforms: {
        tD: { value: m.diff }, tN: { value: m.nor }, tA: { value: m.alpha }, uCoul: { value: new T.Color(m.coul[0], m.coul[1], m.coul[2]) },
        uRug: { value: m.rug }, uSouple: { value: o.souple || 0 }
      },
      vertexShader: O.rendu.VENT + /* glsl */`
        uniform float uSouple; varying vec3 vP,vN; varying vec2 vU; varying float vH;
 void main(){ vec4 w=instanceMatrix*vec4(position,1.); vec3 b=instanceMatrix[3].xyz; vH=max(w.y-b.y,0.);
   if(uSouple>0.){ vec2 d=balancement(b.xz,vH*uSouple,fract(b.x*3.7+b.z*1.3)); w.xz+=d; w.y-=dot(d,d)*.5/max(vH,.05); }
          vP=w.xyz; vN=mat3(instanceMatrix)*normal; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: GLSL + /* glsl */`
        uniform sampler2D tD,tN,tA; uniform vec3 uCoul; uniform float uRug,uSouple;
        varying vec3 vP,vN; varying vec2 vU; varying float vH;
 void main(){
   ${m.mode === 'MASK' ? 'if(texture2D(tA,vU).r<.42) discard;' : ''}
   vec3 g=normalize(vN); if(!gl_FrontFacing) g=-g;
          ${m.mode === 'BLEND' ? `
   // verre : presque invisible de jour, il diffuse la lampe la nuit
   float fr=pow(1.-abs(dot(g,normalize(cameraPosition-vP))),3.);
   vec3 c=eclairer(vec3(.05),g,vP,.9)+C_LAMPE*uVille*1.5; gl_FragColor=vec4(brume(c,vP),clamp(.14+.5*fr+.5*uVille,0.,1.));` : `
          vec3 N=bosse(g,vP,vU,texture2D(tN,vU).xyz*2.-1.,1.);
   vec3 a=versLin(texture2D(tD,vU).rgb)*uCoul*(1.-.38*uMouille);
   a*=.5+.5*smoothstep(0.,.22,vH); // ombre de contact
   float nb=uNeigeSol*smoothstep(.35,.8,g.y); a=mix(a,vec3(.76,.79,.84),nb*.92);
   float r=(.06+.34*pow(1.-uRug,2.)+.5*uMouille*(.35+.65*smoothstep(.2,.9,g.y)))*(1.-nb); if(uSouple>0.) r*=.35;
   vec3 c=eclairer(a,N,vP,r);
          if(uSouple>0.) c+=a*uCouleurSoleil*max(dot(-g,uSoleil),0.)*.45;
          gl_FragColor=vec4(brume(c,vP),1.);`}
 }`
    });
  }

  O.obj = { GLSL, couches, modele, extraire, texture, matMonde, BLANC, PLAT, regler: (a) => { anisotropie = Math.min(a, 8); } };
})();
