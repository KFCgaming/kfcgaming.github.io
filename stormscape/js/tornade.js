// Tornade : entonnoir volumique qui descend du nuage, nuage de débris et objets emportés.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, smooth, hasard } = O.util;
  const H = 940;

  class Tornade {
    constructor(scene, terrain, ciel) {
      this.terrain = terrain;
      this.force = 0;
      this.souffle = 0;
      this.proche = 0;
      this.distance = 0;
      this.pos = new T.Vector3();
      this.but = null;
      this.u = { uPos: { value: this.pos }, uForce: { value: 0 }, uT: { value: 0 }, tBruit: ciel.u.tBruit };
      const g = new T.PlaneGeometry(1, 1);
      this.m = new T.Mesh(g, O.rendu.materiau({
        uniforms: this.u, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: /* glsl */`
          uniform vec3 uPos; varying vec3 vP;
   void main(){ vec2 v=uPos.xz-cameraPosition.xz; v/=max(length(v),1.); vec2 c=vec2(-v.y,v.x);
     vP=vec3(uPos.x+c.x*position.x*1500.,uPos.y-25.+(position.y+.5)*${H + 60}.,uPos.z+c.y*position.x*1500.);
     gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
        fragmentShader: /* glsl */`
   precision highp sampler3D; uniform sampler3D tBruit;
   uniform vec3 uPos; uniform float uForce,uT; varying vec3 vP;
   float rayon(float h){ float r0=8.+75.*uForce*uForce; return mix(r0,r0*1.7+210.,pow(h,2.1)); }
   vec2 axe(float h){ return (vec2(sin(h*3.1+uT*.31),cos(h*2.4+uT*.23)-1.)*110.+vec2(sin(h*9.+uT*.9),cos(h*8.+uT*.7))*14.*uForce)*h*(1.2-h); }
   // x : eau condensée, y : poussière et débris
   vec2 dens(vec3 p,bool fin){
     float h=clamp(p.y/${H}.,0.,1.); vec2 q=p.xz-axe(h); float r=length(q),R=rayon(h); if(r>R*3.4+60.) return vec2(0.); vec2 u=q/max(r,.5);
     // l'air monte en spirale : les stries s'enroulent autour de l'axe
     float w=-uT*2.1-h*10.; vec2 s=vec2(u.x*cos(w)-u.y*sin(w),u.x*sin(w)+u.y*cos(w)); float k=r/R;
     vec3 c=vec3(s*(.16+.2*k),h*1.1-uT*.045);
     float n=texture(tBruit,c).r*.6+texture(tBruit,c*vec3(2.3,2.3,1.3)+.3).g*.4; if(fin) n=n*.78+.22*texture(tBruit,c*vec3(5.3,5.3,3.1)+.7).g;
     // plusieurs tourbillons secondaires dans les tornades violentes
     float mult=smoothstep(.6,.9,uForce)*(.5+.5*cos(3.*(atan(u.y,u.x)+uT*2.6+h*3.)))*.35*(1.-h);
     float e=smoothstep(0.,.34,1.02-k+(n-.5)*.95-mult*smoothstep(.3,.9,k));
     // coeur plus clair : le tube est creux
     e*=.45+.55*smoothstep(.15,.75,k);
     e*=smoothstep(.55-uForce*2.4,.62-uForce*2.2,h+.02+(n-.5)*.05);
     float R0=rayon(0.)*3.+28.; vec3 cd=vec3(s*(.3*r/R0+.1)*1.7,p.y/260.-uT*.09); float nd=texture(tBruit,cd).r*.5+texture(tBruit,cd*2.6).g*.5;
     float deb=smoothstep(1.,.15,r/R0*(1.-.35*min(p.y/120.,1.))+(nd-.5)*1.1)*exp(-max(p.y,0.)/(26.+80.*uForce))*smoothstep(.15,.4,uForce);
     return vec2(e*smoothstep(1.,.93,h),deb*1.3);
   }
   void main(){
     vec3 ro=cameraPosition-uPos,rd=normalize(vP-cameraPosition);
     float Rb=rayon(1.)+170.; float A=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-Rb*Rb,D=b*b-A*c;
     if(D<0.||uForce<.01) discard;
     D=sqrt(D); float t0=max((-b-D)/A,0.),t1=(-b+D)/A; if(t1<t0) discard;
     // borne aussi en hauteur : aucun pas gaspillé au-dessus ou sous la colonne
     float ya=(-25.-ro.y)/(abs(rd.y)<1e-4?1e-4:rd.y),yb=(${H}.-ro.y)/(abs(rd.y)<1e-4?1e-4:rd.y); t0=max(t0,min(ya,yb)); t1=min(t1,max(ya,yb)); if(t1<=t0) discard;
     float pas=(t1-t0)/60.,t=t0+pas*h21(gl_FragCoord.xy),tr=1.; vec3 col=vec3(0.);
     for(int i=0;i<60;i++){
vec3 p=ro+rd*t; t+=pas;
       vec2 d=dens(p,true); float s=d.x+d.y; if(s<.01) continue;
vec3 P=p+uPos;
       // ombre portée à travers la colonne, vers le soleil et vers le ciel
       float o=dot(dens(p+uSoleil*45.,false),vec2(1.))*45.+dot(dens(p+uSoleil*130.,false),vec2(1.))*90.; vec2 v=p.xz-axe(clamp(p.y/${H}.,0.,1.)); vec2 cot=normalize(v+.01); float a2=dot(dens(p+vec3(cot.x*50.,12.,cot.y*50.),false),vec2(1.));
       float mu=max(dot(rd,uSoleil),0.); vec3 l=uAmbHaut*(.22+.55*exp(-a2*1.5)+.18*p.y/${H}.)+uCouleurSoleil*(exp(-o*.03)*(.35+1.4*pow(mu,8.))+.12*exp(-o*.006));
       l+=C_FLASH*uFlash.w*2.4/(1.+pow(length(uFlash.xyz-P)/1800.,2.));
       l*=mix(vec3(.66,.67,.7),vec3(.36,.28,.2),d.y/s);
       float a=1.-exp(-s*pas*.042); col+=l*a*tr; tr*=1.-a; if(tr<.02) break;
     }
     float al=1.-tr; if(al<.004) discard;
     gl_FragColor=vec4(brume(col/al,uPos+vec3(0.,vP.y*.2,0.)),al);
          }`
      }));
      const r = hasard(66), n = 900, d = new T.BufferGeometry();
      d.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).map(() => r()), 3));
      this.debris = new T.Points(d, O.rendu.materiau({
 uniforms: this.u, transparent: true, depthWrite: false,
        vertexShader: /* glsl */`
          uniform vec3 uPos; uniform float uForce,uT; varying vec3 vP;
          void main(){ float R=12.+75.*uForce*uForce; float h=fract(position.y+uT*.03*(.5+position.x)); float r=R*(.9+2.6*position.x+h*1.5);
     float a=position.z*6.283-uT*(38.+50.*uForce)/r; vP=uPos+vec3(cos(a)*r,h*h*(90.+260.*uForce),sin(a)*r);
     vec4 v=viewMatrix*vec4(vP,1.); gl_PointSize=clamp((.3+2.2*pow(position.x*position.z,3.))*900./max(-v.z,1.),1.,14.)*step(position.y,uForce*1.4); gl_Position=projectionMatrix*v; }`,
 fragmentShader: 'varying vec3 vP; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vec4(brume(vec3(.07,.055,.04)*(uAmbHaut+C_FLASH*uFlash.w*.4),vP),.9); }'
      }));
      for (const o of [this.m, this.debris]) { o.frustumCulled = false; o.visible = false; scene.add(o); }
      this.m.renderOrder = 4;
      this.debris.renderOrder = 4;
    }

    vider() { this.but = null; }

    maj(dt, e, cam, lacet, ciel) {
      const f = (this.force = clamp(e.tornade || 0, 0, 1));
      const actif = f > 0.01;
      this.m.visible = this.debris.visible = actif;
      ciel.u.uMur.value.set(this.pos.x, 0, this.pos.z, smooth(0, 0.3, f));
      ciel.u.uOeil.value = e.oeil || 0;
      if (!actif) { this.but = null; this.souffle = this.proche = 0; return; }
      if (!this.but) {
        // elle naît devant l'observateur, à bonne distance
        const a = lacet + (Math.random() - 0.5) * 0.5, d = 1300;
        this.pos.set(cam.x - Math.sin(a) * d, 0, cam.z - Math.cos(a) * d);
        this.but = this.pos.clone();
      }
      const dx = this.but.x - this.pos.x, dz = this.but.z - this.pos.z, l = Math.hypot(dx, dz);
      if (l < 30 || Math.hypot(this.but.x - cam.x, this.but.z - cam.z) > 2500) {
 // prochain passage : entre 300 m et 1,6 km, dans le champ de vision le plus souvent
        const a = lacet + (Math.random() - 0.5) * 1.5, d = 300 + Math.random() * 1300;
 this.but.set(cam.x - Math.sin(a) * d, 0, cam.z - Math.cos(a) * d);
      } else { this.pos.x += (dx / l) * 13 * dt; this.pos.z += (dz / l) * 13 * dt; }
      this.pos.y = this.terrain.hauteur(this.pos.x, this.pos.z);
      this.u.uForce.value = f;
      this.u.uT.value += dt;
      const d = (this.distance = Math.hypot(this.pos.x - cam.x, this.pos.z - cam.z));
      this.souffle = f * 170 * Math.exp(-d / 420);
      this.proche = f * clamp(1.3 / (1 + Math.pow(d / 650, 1.5)), 0, 1);
    }
  }

  O.Tornade = Tornade;
})();
