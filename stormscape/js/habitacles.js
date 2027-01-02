// Intérieurs (voiture, tente, fenêtre) dessinés par-dessus le monde, avec vitres ruisselantes.
// Repère : l'œil est à l'origine, l'avant est -z, en mètres.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { lerp } = O.util;
  const V = (x, y, z) => new T.Vector3(x, y, z);

  const GOUTTES = /* glsl */`
    // renvoie le décalage de réfraction (xy) et la part d'eau (z)
    vec3 fixes(vec2 p,float ech,float q){
      vec2 u=p*ech,i=floor(u),f=fract(u); float h=h21(i),h2=h21(i+17.3);
      vec2 d=f-vec2(.3+.4*h,.3+.4*h2); d.y*=.85; float r=.1+.24*h2*h2;
      float vie=fract(uTemps*(.02+.05*h)+h2); float m=smoothstep(r,r*.72,length(d))*step(1.-q,h21(i+4.1))*smoothstep(1.,.8,vie)*smoothstep(0.,.03,vie);
      return vec3(d/r*m,m);
    }
    vec3 coulantes(vec2 p,float ech,float q){
      vec2 u=p*vec2(ech,ech*.16); float col=floor(u.x); float hc=h21(vec2(col,3.));
      u.y+=uCoule*(.35+.9*hc)+hc*9.; vec2 i=vec2(col,floor(u.y)); float h=h21(i+2.7); if(h>q) return vec3(0.);
      vec2 f=vec2(fract(u.x),fract(u.y)); float s=.5+.26*sin(p.y*ech*1.1+h*6.)*.6+.1*sin(p.y*ech*2.9+h*20.);
      float y0=.2+.12*sin(uTemps*(.6+h)+h*30.);
      vec2 d=vec2(f.x-s,(f.y-y0)*5.); float m=smoothstep(.21,.13,length(d*vec2(1.,.8)));
      float tr=smoothstep(.085,.02,abs(f.x-s))*step(y0,f.y)*smoothstep(.98,.3,f.y);
      float perle=smoothstep(.55,.8,b2(vec2(col,p.y*ech*2.6)));
      return vec3(d/.2*m+vec2((f.x-s)/.08*tr*.5,0.)*perle,max(m,tr*mix(.25,.9,perle)));
    }`;

  class Habitacles {
    constructor(sceneMonde, tMonde, tFlou) {
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(62, 1, 0.02, 20);
      this.sceneMonde = sceneMonde;
      this.mode = null;
      this.uTaille = { value: new T.Vector2(1, 1) };
      this.uTex = { tMonde: { value: tMonde }, tFlou: { value: tFlou } };
      this.uInt = { uLampe: { value: V(0, 0, 0) }, uCLampe: { value: new T.Color(0, 0, 0) }, uOuvre: { value: V(0, 0, -1) }, uFen: { value: new T.Vector4(0, 0, -1, 0) }, uCap: { value: new T.Matrix3() } };
      this.uVitre = { uCoule: { value: 0 }, uBuee: { value: 0.1 }, uBalai: { value: -1 }, uCycle: { value: 1.4 }, uEau: { value: 0 } };
      this.phase = 0;
      this.essuie = true;
      this.surEssuie = null;
      const fond = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        uniforms: { ...this.uTex }, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: 'uniform sampler2D tMonde; varying vec2 u; void main(){ gl_FragColor=texture2D(tMonde,u); }'
      }));
      fond.frustumCulled = false;
      fond.renderOrder = -10;
      this.scene.add(fond);
      // chaque intérieur est construit à sa première visite
      this.groupes = { voiture: null, tente: null, fenetre: null };
      this.capot = this.creerCapot();
    }

    vitre(a, b, c, d, balais) {
      // a bas gauche, b bas droite, c haut droite, d haut gauche ; uv en mètres
      const g = new T.BufferGeometry(), l = a.distanceTo(b), h = a.distanceTo(d), l2 = d.distanceTo(c);
      g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, d].flatMap((p) => [p.x, p.y, p.z]), 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, l, 0, (l + l2) / 2, h, (l - l2) / 2, h], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return new T.Mesh(g, O.rendu.materiau({
        side: T.DoubleSide,
 uniforms: Object.assign({ uTaille: this.uTaille, uBalais: { value: balais ? 1 : 0 }, uLV: { value: l } }, this.uTex, this.uVitre, { uCLampe: this.uInt.uCLampe }),
        vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: /* glsl */`
          uniform sampler2D tMonde,tFlou; uniform vec2 uTaille; uniform float uCoule,uBuee,uBalai,uCycle,uEau,uBalais,uLV; uniform vec3 uCLampe;
          varying vec2 vU; varying vec3 vP; ${GOUTTES}
          // temps écoulé depuis le passage du balai (s), 99 hors de sa zone
          float depuis(vec2 p,vec2 piv,float L){
     vec2 d=p-piv; float r=length(d); if(r<.06||r>L||d.y<0.) return 99.;
            float a=atan(d.y,-d.x)/1.95; if(a>1.||a<0.) return 99.;
     float q=acos(1.-2.*a)/6.2832; return min(fract(uBalai-q),fract(uBalai-1.+q))*uCycle;
   }
   void main(){
     vec2 s=gl_FragCoord.xy/uTaille; float q=clamp(uEau,0.,1.); float net=1.;
     if(uBalais>.5&&uBalai>=0.){ float t=min(depuis(vU,vec2(uLV*.33,-.02),.56),depuis(vU,vec2(uLV*.75,-.02),.5)); net=smoothstep(0.,1.6,t*(.5+uEau)); }
     vec3 g=vec3(0.);
     if(q>.005){
       g+=fixes(vU,75.,q*.75*net)+fixes(vU+3.3,140.,q*.6*net)*.7;
       g+=fixes(vU+1.7,38.,q*.3*net*net);
if(net>.3) g+=(coulantes(vU,19.,q*.75)+coulantes(vU+5.1,31.,q*.6))*smoothstep(.3,1.,net);
     }
            float eau=clamp(g.z,0.,1.);
     vec2 uv=clamp(s-g.xy*.034,.002,.998);
     vec3 c=texture2D(tMonde,uv).rgb;
     float bord=min(vU.y,min(vU.x,uLV-vU.x)); float bu=clamp(uBuee*(.35+.9*smoothstep(.22,0.,bord)+.3*fbm2(vU*9.)),0.,.9)*(1.-eau);
     c=mix(c,texture2D(tFlou,s).rgb*.97+uAmbHaut*.03,bu);
     c*=1.-.3*eau*smoothstep(.5,1.1,length(g.xy));
     vec2 nn=g.xy; c+=(uAmbHaut*.5+C_FLASH*uFlash.w*.7)*eau*pow(max(dot(normalize(vec3(nn,.8)),normalize(vec3(-.4,.75,.5))),0.),22.)*.6;
     c+=uCLampe*.006; gl_FragColor=vec4(c,1.);
          }`
      }));
    }

    barre(a, b, larg, ep, mat) {
      const m = new T.Mesh(new T.BoxGeometry(larg, ep, a.distanceTo(b)), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.lookAt(b);
      return m;
    }

    plaque(pts, mat, div) {
      const n = div || 1, g = new T.PlaneGeometry(1, 1, n, n), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
        const b = pts[0].clone().lerp(pts[1], u), h = pts[3].clone().lerp(pts[2], u), q = b.lerp(h, v);
        p.setXYZ(i, q.x, q.y, q.z);
      }
      g.computeVertexNormals();
      return new T.Mesh(g, mat);
    }

    // Le capot fait partie du monde : il reçoit pluie, lampadaires et éclairs
    creerCapot() {
      const n = 24, geo = new T.PlaneGeometry(1, 1, n, n), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
        const l = lerp(0.74, 0.66, v * v), y = -0.25 - 0.075 * v - 0.2 * Math.pow(v, 5) - 0.05 * u * u - 0.1 * Math.pow(Math.abs(u), 7) + 0.012 * Math.exp(-Math.pow((Math.abs(u) - 0.62) / 0.08, 2));
        p.setXYZ(i, 0.37 + u * l, y, -1.03 - v * 1.12);
      }
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, O.rendu.materiau({
 side: T.DoubleSide,
        vertexShader: 'varying vec3 vP,vN; varying vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vU=position.xz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: /* glsl */`varying vec3 vP,vN; varying vec2 vU; void main(){ vec3 N=normalize(vN); if(N.y<0.) N=-N;
   vec2 q=vU*85.; vec2 i=floor(q),d=fract(q)-.5; float g=smoothstep(.36,.2,length(d))*step(.45,h21(i))*uMouille;
   N=normalize(N+vec3(d.x,0.,d.y)*g*1.3); N.xz+=rides(vU*3.,.1*min(uPluie,1.));
          gl_FragColor=vec4(eclairer(mix(vec3(.022,.035,.06),vec3(.7,.73,.78),uNeigeSol*.8),normalize(N),vP,.85*(1.-uNeigeSol*.8)),1.); }`
      }));
      m.frustumCulled = false;
      m.visible = false;
      this.sceneMonde.add(m);
      return m;
    }

    choisir(mode, place) {
      this.mode = mode in this.groupes ? mode : null;
      if (this.mode && !this.groupes[mode]) { this.groupes[mode] = this[mode](); this.scene.add(this.groupes[mode]); }
      for (const k in this.groupes) if (this.groupes[k]) this.groupes[k].visible = k === this.mode;
      this.capot.visible = mode === 'voiture';
      if (!this.mode) return;
      const cap = Math.atan2(-place.dx, -place.dz);
      this.groupes[mode].rotation.y = cap;
      this.uInt.uOuvre.value.set(place.dx, 0.25, place.dz).normalize();
      this.capot.position.set(place.x, place.y, place.z);
      this.capot.rotation.y = cap;
      const l = { voiture: V(0.37, -0.3, -0.45), tente: V(0, 0.32, -0.72), fenetre: V(0.9, 0.72, 1.15) }[mode];
      const o = { voiture: [0, 0, -1, 0], tente: [0, -0.25, -1.3, 0.5], fenetre: [0, 0.1, -1.1, 2.6] }[mode], f = V(o[0], o[1], o[2]).applyAxisAngle(V(0, 1, 0), cap);
      this.uInt.uFen.value.set(f.x, f.y, f.z, o[3]);
      this.uInt.uLampe.value.copy(l.applyAxisAngle(V(0, 1, 0), cap));
    }

    // La voiture en mouvement : l'habitacle suit l'assiette de la caisse
    orienter(rot, p) {
      const g = this.groupes.voiture; if (!g) return;
      g.quaternion.copy(rot);
      this.capot.position.set(p.x, p.y, p.z); this.capot.quaternion.copy(rot);
      this.uInt.uOuvre.value.set(0, 0.25, -1).applyQuaternion(rot).normalize();
      this.uInt.uLampe.value.set(0.37, -0.3, -0.45).applyQuaternion(rot);
    }

    taille(l, h) { this.uTaille.value.set(l, h); this.camera.aspect = l / h; this.camera.updateProjectionMatrix(); }

    maj(dt, e, camera, lampe) {
      if (!this.mode) return;
      if (!this.vr) this.camera.quaternion.copy(camera.quaternion);
      if (!this.vr) { this.camera.fov = camera.fov; this.camera.updateProjectionMatrix(); }
      const n = O.rendu.U.uNuit.value, eau = Math.min(1, Math.pow(e.pluie / 22, 0.45) * (e.pluie > 0.05 ? 1 : 0));
      const u = this.uVitre;
      u.uEau.value = lerp(u.uEau.value, eau, 1 - Math.exp(-dt / (eau > u.uEau.value ? 3 : 14)));
      u.uCoule.value += dt * (0.25 + 0.9 * eau);
      u.uBuee.value = this.mode === 'fenetre' ? 0.16 : 0.1 + 0.25 * O.util.smooth(70, 98, e.humidite) * O.util.smooth(24, 4, e.temp);
      const C = { voiture: [0.1, 0.16, 0.24, 0.05], tente: [1, 0.6, 0.27, 0.11], fenetre: [1, 0.6, 0.31, 0.34] }[this.mode];
      const k = C[3] * n * (lampe ? 1 : 0);
      this.uInt.uCLampe.value.setRGB(C[0] * k, C[1] * k, C[2] * k);
      if (this.mode === 'tente') {
        const v = O.rendu.U.uVent.value.length(), t = O.rendu.U.uTemps.value;
        this.lanterne.rotation.set(Math.sin(t * 2.1) * Math.min(v * 0.007, 0.2), 0, Math.sin(t * 1.7 + 1) * Math.min(v * 0.009, 0.25));
        this.lanterne.children[0].visible = lampe;
      }
      if (this.mode !== 'voiture') return;
      const cycle = e.pluie > 15 ? 1.05 : e.pluie > 4 ? 1.5 : 4.2, course = Math.min(1.5, cycle);
      if (this.essuie && e.pluie > 0.15) {
        const avant = this.phase;
        this.phase += dt / cycle;
        if (this.phase >= 1) this.phase -= 1;
        if (this.surEssuie && (avant > this.phase || (avant < 0.5 * course / cycle && this.phase >= 0.5 * course / cycle))) this.surEssuie(course / 2, avant > this.phase);
      } else if (this.phase > 0) this.phase = Math.min(1, this.phase + dt / cycle) % 1;
      // le balai reste posé entre deux passages quand la pluie est faible
      const p = Math.min(1, this.phase * cycle / course), a = 1.95 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2));
      this.balais.forEach((b) => { b.rotation.z = -a; });
      const pause = this.phase * cycle > course;
      u.uCycle.value = pause ? cycle : course;
      u.uBalai.value = this.essuie && e.pluie > 0.15 ? (pause ? this.phase : p) : -1;
    }
  }

  Object.assign(Habitacles.prototype, O.interieurs);
  O.Habitacles = Habitacles;
})();
