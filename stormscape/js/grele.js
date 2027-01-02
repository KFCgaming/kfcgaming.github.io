// Grêlons : billes de glace simulées une par une. Elles tombent, rebondissent, roulent puis restent au sol.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { hasard, clamp, lerp } = O.util;
  const MAX = 7000;
  const PORTEE = 24;
  const CHUTE = 1, REPOS = 2;

  class Grele {
    constructor(scene, terrain, quartier) {
      this.terrain = terrain;
      this.quartier = quartier;
      this.qualite = 1;
      this.surImpact = null; // (x, y, z, taille, vitesse, matière)
      this.etat = new Uint8Array(MAX);
      this.solY = new Float32Array(MAX);
      this.mat = new Uint8Array(MAX);
      this.rebonds = new Uint8Array(MAX);
      this.suivant = 0;
      this.du = 0;
      this.cumul = 0;
      this.actifs = 0;

      const g = new T.InstancedBufferGeometry(), s = new T.IcosahedronGeometry(1, 2), r = hasard(51);
      g.setAttribute('position', s.attributes.position);
      g.setAttribute('normal', s.attributes.position.clone());
      this.a = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // position, rayon
      this.v = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // vitesse, graine
      this.a.setUsage(T.DynamicDrawUsage);
      this.v.setUsage(T.DynamicDrawUsage);
      for (let i = 0; i < MAX; i++) this.v.array[i * 4 + 3] = r();
      g.setAttribute('aG', this.a);
      g.setAttribute('aV', this.v);
      g.instanceCount = 0;
      this.uPixel = { value: 0.001 };
      this.m = new T.Mesh(g, O.rendu.materiau({
        uniforms: { uPixel: this.uPixel },
 vertexShader: O.rendu.BRUIT + /* glsl */`
          attribute vec4 aG,aV; uniform float uPixel; varying vec3 vP,vN,vO; varying float vG;
   void main(){
     float d=distance(aG.xyz,cameraPosition);
            // un grêlon lointain garde au moins un pixel et demi : sinon il disparaît
     float s=aG.w>0.?max(aG.w,d*uPixel*1.5):0.;
     vec3 n=normal; vec3 p=position*(.82+.3*b2(position.xy*2.3+position.z+aV.w*40.));
            p*=vec3(1.,.8+.2*fract(aV.w*7.),1.);
     vec3 q=aG.xyz+p*s;
     // flou de mouvement : la bille s'étire le long de sa trajectoire
            float v=length(aV.xyz); if(v>2.) q+=aV.xyz*.0065*dot(n,aV.xyz/v);
     vP=q; vN=n; vO=position; vG=aV.w; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
   }`,
        fragmentShader: /* glsl */`
   varying vec3 vP,vN,vO; varying float vG;
          void main(){
     vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
     float lait=b2(vO.xy*3.+vO.z*2.+vG*30.);
     vec3 a=mix(vec3(.5,.58,.66),vec3(.9,.93,.96),lait);
            vec3 c=eclairer(a,N,vP,.75);
            // la glace diffuse la lumière dans sa masse : l'ombre reste claire
     c+=a*(uAmbHaut*.45+C_FLASH*uFlash.w*.3);
     c+=uAmbHaut*pow(clamp(1.-dot(N,V),0.,1.),3.)*.5;
     gl_FragColor=vec4(brume(c,vP),1.);
          }`
      }));
      this.m.frustumCulled = false;
      this.m.visible = false;
      scene.add(this.m);
    }

    vider() {
      this.etat.fill(0);
      for (let i = 0; i < MAX; i++) this.a.array[i * 4 + 3] = 0;
      this.a.needsUpdate = true;
      this.actifs = 0;
      this.cumul = 0;
      O.rendu.U.uGreleSol.value = 0;
      this.m.visible = false;
    }

    // Hauteur et matière de la surface touchée ; null si l'endroit est abrité ou masqué
    surface(x, z, cam, vue, place) {
      if (place && (vue === 'voiture' || vue === 'tente')) {
 const a = x - place.x, b = z - place.z, av = a * place.dx + b * place.dz, co = -a * place.dz + b * place.dx;
 if (vue === 'voiture' && Math.abs(co - 0.37) < 0.8 && av < 2.15 && av > -2) {
          if (av < 1.06) return null;
   const t = (av - 1.03) / 1.12;
   return { y: place.y - 0.25 - 0.075 * t - 0.2 * Math.pow(t, 5) - 0.05 * Math.pow((co - 0.37) / 0.7, 2), m: 1 };
        }
        if (vue === 'tente' && Math.abs(co) < 1.3 && av < 1.35 && av > -1.3) return null;
      }
      if (this.quartier.estBati(x, z)) return null;
      const route = this.quartier.estRoute(x, z);
      return { y: this.terrain.hauteur(x, z) + (route ? 0.105 : 0.01), m: route ? 2 : 3 };
    }

    lancer(cam, vue, place, force) {
      // dans la voiture, une partie des grêlons vise le capot, bien visible
      let x, z;
      if (vue === 'voiture' && place && Math.random() < 0.06) {
        const av = 1.1 + Math.random(), co = 0.37 + (Math.random() - 0.5) * 1.4;
        x = place.x + place.dx * av - place.dz * co;
 z = place.z + place.dz * av + place.dx * co;
      } else {
 const an = Math.random() * 6.283, d = (vue === 'fenetre' ? 1.3 : 0.5) + Math.pow(Math.random(), 0.72) * PORTEE;
        x = cam.x + Math.cos(an) * d;
 z = cam.z + Math.sin(an) * d;
      }
      const s = this.surface(x, z, cam, vue, place);
      if (!s) return;
      const i = this.suivant;
      this.suivant = (i + 1) % MAX;
      this.actifs = Math.max(this.actifs, i + 1);
      // beaucoup de petits, quelques gros quand l'averse est violente
      const ray = 0.0035 + 0.0045 * Math.random() + Math.pow(Math.random(), 5) * 0.014 * (0.3 + force);
      const W = O.rendu.U.uVent.value, vy = 9 + Math.sqrt(ray) * 75, vx = W.x * 0.45, vz = W.y * 0.45;
      const h = Math.max(7, cam.y - s.y + 5) + Math.random() * 5, t = h / vy, A = this.a.array, V = this.v.array, k = i * 4;
      A[k] = x - vx * t; A[k + 1] = s.y + h; A[k + 2] = z - vz * t; A[k + 3] = ray;
      V[k] = vx; V[k + 1] = -vy; V[k + 2] = vz;
      this.solY[i] = s.y + ray * 0.75;
      this.mat[i] = s.m;
      this.rebonds[i] = 0;
      this.etat[i] = CHUTE;
    }

    maj(dt, e, cam, vue, place) {
      const f = e.grele < 0.01 ? 0 : clamp(e.grele, 0, 1);
      const U = O.rendu.U;
      // la couche au sol monte pendant l'averse, puis fond
      this.cumul = f > 0 ? Math.min(1, this.cumul + dt * f / 45) : Math.max(0, this.cumul - dt / lerp(160, 40, clamp(e.temp / 25, 0, 1)));
      U.uGreleSol.value = this.cumul;
      if (!f && !this.actifs) { this.m.visible = false; return; }
      const haut = cam.y - this.terrain.hauteur(cam.x, cam.z) > 45;
      if (f && !haut) {
        this.du = Math.min(40, this.du + dt * (35 + 620 * f) * this.qualite);
 for (; this.du >= 1; this.du--) this.lancer(cam, vue, place, f);
      }
      const A = this.a.array, V = this.v.array, fonte = f ? 0 : dt * 0.00022;
      let reste = false;
      for (let i = 0; i < this.actifs; i++) {
        const et = this.etat[i], k = i * 4;
 if (!et) continue;
 reste = true;
        if (et === REPOS) {
          if (fonte) { A[k + 3] -= fonte; if (A[k + 3] <= 0.001) { A[k + 3] = 0; this.etat[i] = 0; } }
          continue;
        }
 if (this.rebonds[i]) V[k + 1] -= 9.81 * dt;
        A[k] += V[k] * dt; A[k + 1] += V[k + 1] * dt; A[k + 2] += V[k + 2] * dt;
        if (A[k + 1] > this.solY[i] || V[k + 1] > 0) continue;
        A[k + 1] = this.solY[i];
        const choc = -V[k + 1], m = this.mat[i], n = ++this.rebonds[i];
        if (n <= 2 && this.surImpact) this.surImpact(A[k], A[k + 1], A[k + 2], A[k + 3], choc, m);
 // la glace rebondit bien sur la tôle et le bitume, peu dans l'herbe
 const res = (m === 3 ? 0.13 : m === 1 ? 0.3 : 0.27) * (0.6 + 0.8 * Math.random());
        V[k + 1] = Math.min(4.2, choc * res);
 if (V[k + 1] < 0.35 || n > 6) {
   V[k] = V[k + 1] = V[k + 2] = 0;
   this.etat[i] = REPOS;
   continue;
        }
        const an = Math.random() * 6.283, l = V[k + 1] * (0.15 + 0.4 * Math.random());
        V[k] = V[k] * 0.3 + Math.cos(an) * l;
        V[k + 2] = V[k + 2] * 0.3 + Math.sin(an) * l;
        // le rebond change d'endroit : on relit le sol au point de chute prévu
 const t = (2 * V[k + 1]) / 9.81, s = this.surface(A[k] + V[k] * t, A[k + 2] + V[k + 2] * t, cam, vue, place);
 if (s) { this.solY[i] = s.y + A[k + 3] * 0.75; this.mat[i] = s.m; } else { V[k] = -V[k]; V[k + 2] = -V[k + 2]; }
      }
      if (!reste) this.actifs = this.suivant = 0;
      this.m.geometry.instanceCount = this.actifs;
      this.m.visible = this.actifs > 0;
      this.a.needsUpdate = this.v.needsUpdate = true;
    }
  }

  O.Grele = Grele;
})();
