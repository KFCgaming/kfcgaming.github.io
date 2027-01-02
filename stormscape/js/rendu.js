// Uniformes et fonctions d'éclairage partagés par tous les matériaux du monde.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const NB_LAMPES = 8;

  const U = {
    uTemps: { value: 0 },
    uSoleil: { value: new T.Vector3(0, 1, 0) },
    uCouleurSoleil: { value: new T.Color(1, 1, 1) },
    uAmbHaut: { value: new T.Color(0.4, 0.45, 0.5) },
    uAmbBas: { value: new T.Color(0.15, 0.14, 0.13) },
    uBrume: { value: new T.Color(0.5, 0.5, 0.5) },
    uDensite: { value: 0.0002 },
    uFlash: { value: new T.Vector4(0, 1500, 0, 0) },
    uMouille: { value: 0 },
    uNeigeSol: { value: 0 },
    uVille: { value: 0 }, // lumières artificielles
    uCFlash: { value: new T.Color(0.72, 0.8, 1) },
    uHoule: { value: new T.Vector2(1, 0) },
    uGreleSol: { value: 0 }, uPlafond: { value: 0 },
    uPluie: { value: 0 },
    uNuit: { value: 0 },
    uVent: { value: new T.Vector2(1, 0) },
    // cumuls calculés en JS : évitent les sauts quand le vent change
    uPhase: { value: 0 },
    // phares : position et allumage, direction
    uPhare: { value: new T.Vector4(0, -999, 0, 0) }, uPhareDir: { value: new T.Vector3(0, 0, -1) },
    uDerive: { value: new T.Vector2(0, 0) },
    uLampes: { value: Array.from({ length: NB_LAMPES }, () => new T.Vector4(0, -9999, 0, 0)) }
  };

  const BRUIT = /* glsl */`
    float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float b2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm2(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*b2(p); p=p*2.03+7.3; a*=.5; } return s/.9375; }
  `;

  const COMMUN = /* glsl */`
    uniform float uTemps,uDensite,uMouille,uNeigeSol,uPluie,uNuit;
    uniform vec3 uSoleil,uCouleurSoleil,uAmbHaut,uAmbBas,uBrume;
    uniform vec4 uFlash; uniform vec2 uVent,uDerive,uHoule; uniform vec3 uCFlash; uniform float uVille;
    uniform vec4 uLampes[${NB_LAMPES}]; uniform vec4 uPhare; uniform vec3 uPhareDir; uniform float uPlafond;
${BRUIT}
    
#define C_FLASH uCFlash

    const vec3 C_LAMPE=vec3(1.,.62,.28);
    vec3 versLin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
    // feux de croisement : deux faisceaux larges, coupés net vers le haut
    vec3 phares(vec3 P,out vec3 l){
      l=vec3(0.); if(uPhare.w<.01) return l; vec3 D=P-uPhare.xyz; float av=dot(D,uPhareDir); if(av<.2) return vec3(0.);
      vec3 dr=normalize(cross(uPhareDir,vec3(0.,1.,0.))),ha=cross(dr,uPhareDir); float h=dot(D,dr),v=dot(D,ha)/av; float d2=dot(D,D); l=-D*inversesqrt(d2);
      float a=exp(-pow((h-.66)/av*2.3,2.))+exp(-pow((h+.66)/av*2.3,2.)); float coupe=smoothstep(.052,.03,v)*.985+.015; float large=exp(-v*v*9.);
      return vec3(1.,.95,.86)*uPhare.w*a*coupe*large*190./(18.+d2)*smoothstep(130.,70.,av);
    }
    vec3 eclairer(vec3 alb,vec3 N,vec3 P,float reflet){
      vec3 V=normalize(cameraPosition-P);
      vec3 L=mix(uAmbBas,uAmbHaut,N.y*.5+.5);
      L+=uCouleurSoleil*max(dot(N,uSoleil),0.);
      vec3 F=uFlash.xyz-P; float df=length(F); F/=max(df,1.);
      float att=uFlash.w*2.6/(1.+pow(df/2600.,2.));
      L+=C_FLASH*att*(.25+.75*max(dot(N,F),0.));
      vec3 spec=vec3(0.);
      float rug=mix(40.,260.,reflet);
      for(int i=0;i<${NB_LAMPES};i++){
        vec3 D=uLampes[i].xyz-P; float d2=dot(D,D); vec3 l=D*inversesqrt(d2);
        float a=uLampes[i].w*16./(6.+d2)*smoothstep(1600.,200.,d2);
        L+=C_LAMPE*a*max(dot(N,l),0.);
 // le reflet sur sol mouillé s'étire vers l'observateur
        vec3 Hv=normalize(l+V+1e-4); spec+=C_LAMPE*a*pow(max(dot(N,Hv),0.),rug)*9.*reflet;
      }
      vec3 lp; vec3 ph=phares(P,lp); if(ph.r>.0001){ float nl=max(dot(N,lp),0.); L+=ph*(nl*.9+.05); spec+=ph*pow(max(dot(N,normalize(lp+V+1e-4)),0.),rug)*reflet*1.5; }
      vec3 R=reflect(-V,N); float fr=.03+.97*pow(clamp(1.-dot(N,V),0.,1.),5.);
      vec3 ciel=mix(uBrume,uAmbHaut,clamp(R.y*1.4,0.,1.))+C_FLASH*att*.5;
      spec+=ciel*fr*reflet;
      spec+=uCouleurSoleil*pow(max(dot(R,uSoleil),0.),rug)*3.*reflet;
      return alb*L*(1.-fr*reflet)+spec;
    }
    vec3 brume(vec3 c,vec3 P){
      float d=length(P-cameraPosition);
      float f=exp(-d*uDensite); if(uPlafond>.01&&P.y>600.) f*=1.-uPlafond*smoothstep(640.,1050.,P.y+260.*(fbm2(P.xz*.0016-uDerive*.0016)-.5))*smoothstep(250.,1500.,d);
      vec3 m=(P+cameraPosition)*.5;
      float df=length(uFlash.xyz-m);
      vec3 b=uBrume+C_FLASH*uFlash.w*.55/(1.+pow(df/3200.,2.));
      return mix(b,c,f);
    }
    uniform float uGreleSol;
    // tapis de grêlons : billes distinctes de près, voile blanc irrégulier au loin
    vec3 greler(vec3 a,vec2 p,float dist,float k){
      if(k<.005) return a;
      k*=.45+.9*fbm2(p*.7);
      vec2 q=p*42.,i=floor(q); float h=h21(i);
      float r=length(fract(q)-.5-.3*(vec2(h21(i+3.),h21(i+8.))-.5));
      float g=smoothstep(.36,.2,r)*step(1.-k*.9,h);
      float m=mix(g*(1.1-r),k*.32,smoothstep(5.,16.,dist));
      return mix(a,vec3(.74,.79,.85),clamp(m,0.,1.));
    }
    vec2 rides(vec2 p,float force){
      vec2 n=vec2(0.);
      for(int k=0;k<2;k++){
        vec2 q=p*(k==0?2.1:3.3)+float(k)*17.; vec2 c=floor(q);
        float h=h21(c+float(k)*9.); float t=fract(uTemps*1.25+h);
 vec2 o=vec2(h21(c+3.1+floor(uTemps*1.25+h)),h21(c+7.7+floor(uTemps*1.25+h)))*.5+.25;
        vec2 d=fract(q)-o; float r=length(d);
        float w=sin((r-t*.42)*62.)*smoothstep(.07,0.,abs(r-t*.42))*(1.-t);
 n+=d/max(r,.001)*w;
      }
      return n*force;
    }
  `;

  function materiau(opts) {
    return new T.ShaderMaterial(Object.assign({}, opts, {
      uniforms: Object.assign({}, U, opts.uniforms || {}),
      vertexShader: opts.vertexShader,
      fragmentShader: COMMUN + opts.fragmentShader
    }));
  }

  // Conversion finale linéaire vers écran, utilisée par la composition et les habitacles
  const SORTIE = /* glsl */`
    vec3 sortie(vec3 c){
      c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
      return pow(clamp(c,0.,1.),vec3(1./2.2));
    }
  `;

  // Balancement par le vent : onde de rafale qui traverse le terrain
  const VENT = /* glsl */`
    uniform vec2 uVent; uniform float uTemps,uPhase;
    vec2 balancement(vec2 base,float h,float graine){
      float v=length(uVent); vec2 d=uVent/max(v,.01);
      float onde=sin(dot(base,d)*.045-uPhase+graine*1.7)*.5+.5;
      float osc=sin(uTemps*(1.5+graine*.9)+graine*40.)*.35+sin(uTemps*3.7+graine*80.)*.12;
      float force=v*v*.00115+v*.006;
      vec2 cote=vec2(-d.y,d.x);
      return (d*(.35+.9*onde+osc*.5)+cote*osc*.35)*min(force,.75)*h;
    }
  `;

  O.rendu = { U, COMMUN, BRUIT, SORTIE, VENT, NB_LAMPES, materiau };
})();
