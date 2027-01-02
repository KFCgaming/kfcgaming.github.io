// Nuages volumiques : la lumière est calculée à travers l'épaisseur réelle du nuage, pas par pas.
(function () {
  'use strict';
  window.Orage.glslNuages = /* glsl */`
    precision highp float; precision highp sampler3D;
    uniform sampler3D tBruit; uniform mat4 uInvVP;
    uniform vec3 uCam,uNuageHaut,uNuageBas,uBrume,uSoleil,uCouleurSoleil,uCFlash;
    uniform float uCouv,uSombre,uPas,uDensite,uOeil; uniform vec2 uDefile; uniform vec4 uFlash,uMur; varying vec2 vUv;
    const float B=930.;
    float epais(){ return mix(850.,3300.,max(uSombre,uCouv*uCouv*.4)); }
    float dens(vec3 p,bool fin){
      vec2 xz=p.xz-uDefile;
      float m=texture(tBruit,vec3(xz/23000.,.31)).r;
      float bosse=texture(tBruit,vec3(xz/4300.,.77)).r;
      // base irrégulière : poches qui pendent sous l'orage, abaissement au-dessus d'une tornade
      float b=B+70.-(150.+300.*uSombre)*bosse;
      vec2 dm=p.xz-uMur.xz; float mur=uMur.w*exp(-dot(dm,dm)/810000.); b-=330.*mur;
      float E=epais()*(.4+1.05*m)*(1.+uOeil*.5);
      float h=(p.y-b)/E; if(h<0.||h>1.) return 0.;
      vec3 q=vec3(xz.x,p.y*1.25,xz.y);
      float n=texture(tBruit,q/7300.).r*.6+texture(tBruit,q/2200.+.37).r*.4;
      float seuil=mix(.84,.24,pow(uCouv,.8))-(m-.5)*.42-mur*.4;
      // œil du cyclone : trou circulaire bordé d'un mur de nuages
      seuil+=uOeil*1.3*smoothstep(6500.,4300.,length(p.xz)+900.*bosse);
      // base plate, sommet en chou-fleur
      float d=smoothstep(seuil,seuil+.2,n-.16*h*h)*smoothstep(0.,.07,h)*smoothstep(1.,.6,h);
      if(fin&&d>.01){ float f=texture(tBruit,q/640.+.11).r*.65+texture(tBruit,q/230.+.5).r*.35; d=max(0.,d-(1.-f)*.5*(1.-d*.6)); }
      return d;
    }
    void main(){
      vec4 w=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam);
      gl_FragColor=vec4(0.,0.,0.,1.);
      if(rd.y<.012||uCouv<.01) return;
      float lo=B-(380.*uSombre+80.)-330.*uMur.w, hi=B+70.+epais()*1.45*(1.+uOeil*.5);
      float t0=max(0.,(lo-uCam.y)/rd.y), t1=min((hi-uCam.y)/rd.y,t0+12000.);
      if(t1<=t0) return;
      float pas=(t1-t0)/uPas;
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float t=t0+pas*j, tr=1.; vec3 c=vec3(0.);
      float mu=dot(rd,uSoleil); float ph=.5+.35*mu*mu+2.2*pow(max(mu,0.),14.);
      for(int i=0;i<64;i++){
 if(float(i)>=uPas||tr<.02) break;
        vec3 p=uCam+rd*t; float d=dens(p,true);
        if(d>.01){
   float o=(dens(p+uSoleil*130.,false)*150.+dens(p+uSoleil*420.,false)*320.+dens(p+uSoleil*1050.,false)*650.)*.0046;
   float au=(dens(p+vec3(0.,240.,0.),false)*300.+dens(p+vec3(0.,800.,0.),false)*700.)*.0019;
          vec3 l=mix(uNuageBas,uNuageHaut,exp(-au)*(1.-.35*d));
   // lumière directe + diffusion dans la masse ; les bords minces sont plus sombres vus de face
   l+=uCouleurSoleil*(exp(-o)+.26*exp(-o*.2))*(1.-.55*exp(-d*7.))*ph*.75;
          float df=length(uFlash.xyz-p);
          l+=uCFlash*uFlash.w*(5.5/(1.+pow(df/850.,2.))+.45/(1.+pow(df/5200.,2.)));
          float a=1.-exp(-d*pas*.0062); c+=l*a*tr; tr*=1.-a;
        }
 t+=pas;
      }
      float loin=exp(-t0*min(uDensite,.0009)*.16)*smoothstep(.012,.13,rd.y);
      gl_FragColor=vec4(mix(uBrume*(1.-tr),c,loin),tr);
    }`;
})();
