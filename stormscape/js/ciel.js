// Ciel : lumière du jour et de la nuit, nuages volumiques, étoiles, soleil et lune.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, smooth, hasard } = O.util;

  // Passe plein écran réutilisable
  class Passe {
    constructor(fragment, uniforms, options) {
      this.mat = new T.ShaderMaterial(Object.assign({
        uniforms, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: fragment
      }, options || {}));
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      this.maille = new T.Mesh(g, this.mat);
      this.maille.frustumCulled = false;
      this.scene = new T.Scene();
      this.scene.add(this.maille);
      this.camera = new T.Camera();
    }
    rendre(r, cible) {
      r.setRenderTarget(cible || null);
      r.render(this.scene, this.camera);
    }
  }
  O.Passe = Passe;

  // Bruit 3D qui se répète sans couture
  function texture3D(n) {
    const r = hasard(1234), val = new Float32Array(n * n * n);
    let a = 0.5, somme = 0;
    for (let f = 4; f <= 32; f *= 2) {
      const g = new Float32Array(f * f * f).map(() => r());
      const axe = Array.from({ length: n }, (_, i) => {
 const u = (i / n) * f, e = Math.floor(u), t = u - e;
 return [e, (e + 1) % f, t * t * (3 - 2 * t)];
      });
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const [x0, x1, u] = axe[x], [y0, y1, v] = axe[y], [z0, z1, w] = axe[z];
        const c = (i, j, k) => g[(k * f + j) * f + i];
        val[(z * n + y) * n + x] += a * lerp(
   lerp(lerp(c(x0, y0, z0), c(x1, y0, z0), u), lerp(c(x0, y1, z0), c(x1, y1, z0), u), v),
   lerp(lerp(c(x0, y0, z1), c(x1, y0, z1), u), lerp(c(x0, y1, z1), c(x1, y1, z1), u), v), w);
      }
      somme += a;
      a *= 0.5;
    }
    // seconde voie : boules serrées (bruit cellulaire), pour les contours en chou-fleur
    const cel = new Float32Array(n * n * n);
    for (const [f, a] of [[7, 0.55], [14, 0.3], [25, 0.15]]) {
      const P = Array.from({ length: f * f * f }, () => [r(), r(), r()]), k = f / n;
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
 const X = x * k, Y = y * k, Z = z * k, i = Math.floor(X), j = Math.floor(Y), l = Math.floor(Z);
 let m = 9;
        for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let q = -1; q <= 1; q++) {
          const p = P[(((l + c + f) % f) * f + ((j + b + f) % f)) * f + ((i + q + f) % f)], dx = i + q + p[0] - X, dy = j + b + p[1] - Y, dz = l + c + p[2] - Z, e = dx * dx + dy * dy + dz * dz;
   if (e < m) m = e;
        }
        cel[(z * n + y) * n + x] += a * (1 - Math.min(1, Math.sqrt(m)));
      }
    }
    const D = new Uint8Array(n * n * n * 2);
    for (let i = 0; i < val.length; i++) { D[i * 2] = clamp((val[i] / somme - 0.2) / 0.6, 0, 1) * 255; D[i * 2 + 1] = clamp((cel[i] - 0.5) * 1.55 + 0.5, 0, 1) * 255; }
    const t = new T.Data3DTexture(D, n, n, n);
    t.format = T.RGFormat;
    t.type = T.UnsignedByteType;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }

  class Ciel {
    constructor(scene) {
      const U = O.rendu.U;
      this.cible = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
      this.u = {
 tBruit: { value: texture3D(64) },
 uInvVP: { value: new T.Matrix4() },
        uCam: { value: new T.Vector3() },
        uCouv: { value: 0.5 },
        uSombre: { value: 0 },
        uZenith: { value: new T.Color() },
 uHorizon: { value: new T.Color() },
        uCrepuscule: { value: new T.Color() },
        uNuageHaut: { value: new T.Color() },
 uNuageBas: { value: new T.Color() },
        uVraiSoleil: { value: new T.Vector3(0, 1, 0) },
        uLune: { value: new T.Vector3(0, 1, 0) },
 uEclatSoleil: { value: new T.Color() },
 uEtoiles: { value: 0 },
        uDefile: { value: new T.Vector2() },
        uPas: { value: 36 },
        uOeil: { value: 0 }, uMur: { value: new T.Vector4(0, 0, 0, 0) }, uArc: { value: 0 }, uCirrus: { value: 0 }, uRideau: { value: 0 },
        tCiel: { value: this.cible.texture },
        uTaille: { value: new T.Vector2(1, 1) },
        uBrume: U.uBrume, uSoleil: U.uSoleil, uCouleurSoleil: U.uCouleurSoleil, uFlash: U.uFlash, uCFlash: U.uCFlash, uDensite: U.uDensite
      };
      this.nuages = new Passe(O.glslNuages, this.u);

      const fond = new Passe(/* glsl */`
 uniform sampler2D tCiel; uniform vec2 uTaille; uniform mat4 uInvVP;
 uniform vec3 uCam,uZenith,uHorizon,uCrepuscule,uVraiSoleil,uLune,uEclatSoleil,uBrume;
        uniform float uEtoiles,uDensite,uArc; uniform vec3 uCFlash; uniform vec4 uFlash; varying vec2 vUv;
 vec3 spectre(float t){ vec3 d=(vec3(t)-vec3(.86,.53,.2))/vec3(.2,.19,.18); return exp(-d*d)+vec3(.3,0.,.15)*exp(-pow((t-.02)/.13,2.)); }
        float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        void main(){
   vec4 w=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam);
          float y=max(rd.y,0.);
   vec3 c=mix(uHorizon,uZenith,pow(y,.42));
          float ms=max(dot(rd,uVraiSoleil),0.);
          c+=uCrepuscule*exp(-y*5.)*(.25+.75*pow(ms,3.));
   c+=uEclatSoleil*(pow(ms,9000.)*60.+pow(ms,350.)*.5+pow(ms,12.)*.09);
   if(uEtoiles>.01){
     vec3 q=rd*190.; vec3 i=floor(q); float h=h3(i);
     float e=step(.9955,h)*smoothstep(.42,.05,length(fract(q)-.5))*pow(h3(i+7.),4.);
     c+=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h3(i+3.))*e*.22*uEtoiles*smoothstep(0.,.25,y);
   }
   vec3 L=uLune; float ml=dot(rd,L);
   if(ml>.9){
     vec3 a=normalize(cross(L,vec3(0.,1.,.001))),b=cross(a,L); vec2 m=vec2(dot(rd,a),dot(rd,b))/.0062; float r=length(m);
     if(r<1.){ vec3 n=a*m.x+b*m.y-L*sqrt(1.-r*r); float e=smoothstep(-.05,.2,dot(n,uVraiSoleil));
       c+=vec3(1.,.95,.86)*.2*(.02+e)*(.72+.28*h3(floor(vec3(m*4.,1.))))*smoothstep(1.,.93,r)*(.25+uEtoiles); }
     c+=vec3(.6,.7,1.)*.004*pow(max(ml,0.),500.)*uEtoiles;
   }
   vec4 n=texture2D(tCiel,gl_FragCoord.xy/uTaille);
   c=c*n.a+n.rgb;
          float bas=exp(-max(rd.y,0.)*mix(9.,1.1,smoothstep(.0002,.006,uDensite)));
   c=mix(c,uBrume+uCFlash*uFlash.w*.16,clamp(bas*1.02,0.,1.)*mix(.6,1.,smoothstep(.06,0.,rd.y)));
   if(uArc>.002){
     // arc-en-ciel : 42° autour du point opposé au soleil, second arc inversé à 52°, bande sombre entre les deux
     float a=degrees(acos(clamp(dot(rd,-uVraiSoleil),-1.,1.)));
     vec3 i=spectre((a-40.3)/2.3)+.32*spectre((53.9-a)/3.6)+.1*smoothstep(40.6,39.,a);
     c*=1.-.1*uArc*smoothstep(42.4,43.4,a)*smoothstep(50.4,49.4,a);
     c+=i*uEclatSoleil*uArc*.3*smoothstep(-.02,.04,rd.y);
   }
   gl_FragColor=vec4(c,1.);
 }`, this.u);
      const dome = fond.maille;
      dome.material.vertexShader = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,.99999,1.); }';
      dome.material.depthTest = true;
      dome.renderOrder = -10;
      scene.add(dome);
      this.expo = 1;
    }

    taille(l, h, echelle) {
      this.cible.setSize(Math.max(2, Math.round(l * echelle)), Math.max(2, Math.round(h * echelle)));
      this.u.uTaille.value.set(l, h);
    }

    // Calcule toutes les couleurs de lumière à partir du soleil, de la lune et de la météo
    regler(e, astres, dt, urbain) {
      const U = O.rendu.U, u = this.u, s = astres.soleil.y;
      const couv = clamp(e.nuages / 100, 0, 1);
      const sombre = clamp(e.orage * 0.75 + Math.min(e.pluie, 40) / 75, 0, 1) * smooth(0.5, 1, couv);
      const jour = smooth(-0.14, 0.16, s), plein = smooth(0, 0.35, s), nuit = 1 - smooth(-0.16, 0.02, s);
      const crep = Math.exp(-Math.pow((s + 0.02) / 0.11, 2));
      const C = (r, g, b) => new T.Color(r, g, b);
      const zen = C(0.0016, 0.0024, 0.0055).lerp(C(0.1, 0.235, 0.56), jour * (0.35 + 0.65 * plein));
      const hor = C(0.004, 0.0052, 0.009).lerp(C(0.5, 0.63, 0.8), jour * (0.35 + 0.65 * plein));
      const gris = C(0.0042, 0.0046, 0.006).lerp(C(0.47, 0.5, 0.54), jour * (0.25 + 0.75 * plein)).multiplyScalar(1 - 0.68 * sombre);
      // les lumières de la ville éclairent les nuages bas
      const lueur = nuit * urbain * (0.3 + 0.7 * couv);
      gris.add(C(0.017, 0.0105, 0.0055).multiplyScalar(lueur));
      hor.add(C(0.012, 0.0075, 0.004).multiplyScalar(lueur));
      // grêle de jour : la lumière traverse une masse d'eau et de glace énorme, le ciel verdit
      const vert = smooth(0.05, 0.45, Math.max(e.grele, (e.tornade || 0) * 0.6)) * smooth(0.55, 0.9, couv) * jour;
      gris.r *= 1 - 0.42 * vert; gris.g *= 1 + 0.05 * vert; gris.b *= 1 - 0.34 * vert;
      u.uArc.value = smooth(0.05, 0.9, e.pluie) * smooth(0.97, 0.5, couv) * smooth(0, 0.06, s) * smooth(0.67, 0.52, s) * smooth(1500, 6000, e.visibilite);
      const voile = smooth(0.35, 0.95, couv);

      u.uZenith.value.copy(zen);
      u.uHorizon.value.copy(hor);
      u.uCrepuscule.value.setRGB(0.75, 0.27, 0.07).multiplyScalar(crep * (1 - 0.75 * voile));
      U.uBrume.value.copy(hor).lerp(gris, Math.max(voile, smooth(6000, 700, e.visibilite)));
      U.uBrume.value.add(C(0.3, 0.12, 0.04).multiplyScalar(crep * (1 - voile) * 0.4));
      U.uAmbHaut.value.copy(zen).lerp(hor, 0.55).lerp(gris, voile).multiplyScalar(1.15);
      U.uAmbBas.value.copy(U.uAmbHaut.value).multiplyScalar(0.36);
      u.uNuageHaut.value.copy(gris).multiplyScalar(1.5);
      u.uNuageBas.value.copy(gris).multiplyScalar(lerp(0.82, 0.5, sombre));

      const soleil = C(1, lerp(0.42, 0.95, plein), lerp(0.13, 0.86, plein));
      u.uVraiSoleil.value.set(astres.soleil.x, astres.soleil.y, astres.soleil.z);
      u.uLune.value.set(astres.lune.x, astres.lune.y, astres.lune.z);
      const passe = Math.pow(1 - couv, 1.3);
      u.uEclatSoleil.value.copy(soleil).multiplyScalar(smooth(-0.03, 0.03, s));
      if (s > -0.05) {
        U.uSoleil.value.copy(u.uVraiSoleil.value).normalize();
        U.uCouleurSoleil.value.copy(soleil).multiplyScalar(2.3 * smooth(-0.05, 0.16, s) * (0.02 + passe));
      } else {
        U.uSoleil.value.copy(u.uLune.value).normalize();
        U.uCouleurSoleil.value.setRGB(0.5, 0.62, 1).multiplyScalar(0.02 * astres.phase * smooth(0, 0.2, astres.lune.y) * passe * smooth(-0.05, -0.12, s));
      }
      U.uNuit.value = clamp(1 - smooth(-0.08, 0.1, s) + 0.45 * sombre * (1 - plein), 0, 1);
      U.uDensite.value = 3 / Math.max(60, e.visibilite);
      u.uEtoiles.value = nuit * (1 - 0.6 * urbain);
      u.uCouv.value = couv;
      u.uSombre.value = sombre;
      const haut = e.nuagesHauts == null ? 0.55 * smooth(0.1, 0.6, couv) + 0.15 : e.nuagesHauts / 100;
      u.uCirrus.value = lerp(u.uCirrus.value, haut, 1 - Math.exp(-dt / 3));
      u.uRideau.value = lerp(u.uRideau.value, clamp(Math.pow(Math.max(e.pluie, e.neige * 3, e.orage * 9) / 22, 0.5), 0, 1.3) * smooth(0.3, 0.7, couv), 1 - Math.exp(-dt / 3));
      // les sommets qui dépassent la base des nuages disparaissent dedans
      U.uPlafond.value = smooth(0.55, 0.95, couv);
      const a = (e.dir + 180) * O.util.RAD, v = (e.vent / 3.6) * 1.7 + 2;
      u.uDefile.value.x += Math.sin(a) * v * dt;
      u.uDefile.value.y -= Math.cos(a) * v * dt;
      // l'œil s'adapte : exposition forte la nuit, faible le jour
      const lum = U.uAmbHaut.value.g + 0.35 * U.uCouleurSoleil.value.g * Math.max(0, U.uSoleil.value.y) + 0.0035;
      // la nuit doit rester sombre : sinon les lampadaires éclairent comme en plein jour
      const vise = clamp(0.62 * Math.pow(0.55 / lum, 0.62), 0.5, 9) * (1 - nuit * lerp(0.15, 0.58, smooth(0.05, 0.5, urbain)));
      this.expo = lerp(this.expo, vise, 1 - Math.exp(-dt / 0.8));
      return { jour, nuit, sombre };
    }

    rendre(r, camera) {
      this.u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
      this.u.uInvVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      this.nuages.rendre(r, this.cible);
    }
  }

  O.Ciel = Ciel;
})();
