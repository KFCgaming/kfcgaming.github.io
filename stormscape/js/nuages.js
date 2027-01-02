// Nuages volumiques : la lumière est calculée à travers l'épaisseur réelle du nuage, pas par pas.
// Trois volumes dans le même lancer de rayons : voile élevé, nuages bas, rideaux de pluie.
(function () {
  'use strict';
  window.Orage.glslNuages = /* glsl */`
    precision highp float; precision highp sampler3D;
    uniform sampler3D tBruit; uniform sampler2D tSat; uniform mat4 uInvVP;
    uniform vec3 uCam,uNuageHaut,uNuageBas,uBrume,uSoleil,uCouleurSoleil,uCFlash;
    uniform vec4 uSatZone; uniform vec2 uSatDer;
    uniform float uCouv,uSombre,uPas,uDensite,uOeil,uSat,uCirrus,uRideau; uniform vec2 uDefile; uniform vec4 uFlash,uMur; varying vec2 vUv;
    const float B=930.;
    float epais(){ return mix(850.,3300.,max(uSombre,uCouv*uCouv*.4)); }
    // couverture et hauteur locales : image satellite quand elle est là, moyenne de la météo sinon
    vec2 local(vec2 p){
      if(uSat<.01) return vec2(uCouv,.5);
      vec2 s=(p-(uDefile-uSatDer)-uSatZone.xy)/uSatZone.zw; vec2 v=texture2D(tSat,clamp(s,0.,1.)).rg;
      float bord=smoothstep(0.,.06,min(min(s.x,1.-s.x),min(s.y,1.-s.y)));
      return mix(vec2(uCouv,.5),v,uSat*bord);
    }
    float dens(vec3 p,bool fin){
      vec2 xz=p.xz-uDefile; vec2 lo=local(p.xz);
      float m=texture(tBruit,vec3(xz/23000.,.31)).r;
      float bosse=texture(tBruit,vec3(xz/4300.,.77)).r;
      // base irrégulière : poches qui pendent sous l'orage, abaissement au-dessus d'une tornade
      float b=B+70.-(150.+300.*uSombre)*bosse;
      vec2 dm=p.xz-uMur.xz; float mur=uMur.w*exp(-dot(dm,dm)/810000.); b-=330.*mur;
      float E=epais()*(.4+1.05*m)*mix(1.,.45+1.25*lo.y,uSat)*(1.+uOeil*.5);
      float h=(p.y-b)/E; if(h<0.||h>1.) return 0.;
      vec3 q=vec3(xz.x,p.y*1.25,xz.y);
      // rotation du mur de nuages autour de la tornade
      if(mur>.02){ float a=mur*2.6; vec2 c=uMur.xz-uDefile,v=q.xz-c; q.xz=c+vec2(v.x*cos(a)-v.y*sin(a),v.x*sin(a)+v.y*cos(a)); }
      float n=texture(tBruit,q/7300.).r*.58+texture(tBruit,q/2500.+.37).g*.42;
      float seuil=mix(.84,.24,pow(lo.x,.8))-(m-.5)*mix(.42,.2,uSat)-mur*.4;
      // œil du cyclone : trou circulaire bordé d'un mur de nuages
      seuil+=uOeil*1.3*smoothstep(6500.,4300.,length(p.xz)+900.*bosse);
      // base plate, sommet en chou-fleur
      float d=smoothstep(seuil,seuil+.19,n-.16*h*h)*smoothstep(0.,.07,h)*smoothstep(1.,.6,h);
      if(fin&&d>.01){ float f=texture(tBruit,q/760.+.11).g*.6+texture(tBruit,q/270.+.5).g*.4; d=max(0.,d-(1.-f)*.62*(1.-d*.55)); }
      return d;
    }
    float phase(float mu){ return .5+.35*mu*mu+2.2*pow(max(mu,0.),14.); }
    void main(){
      vec4 w=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(w.xyz/w.w-uCam);
      gl_FragColor=vec4(0.,0.,0.,1.);
      if(rd.y<-.03) return;
      float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float mu=dot(rd,uSoleil),ph=phase(mu),tr=1.; vec3 c=vec3(0.);

      // rideaux de pluie suspendus sous la base, au loin
      if(uRideau>.01&&rd.y<.45){
 float tm=min((B-uCam.y)/max(rd.y,.004),15000.),t0=900.; if(tm>t0){ float pas=(tm-t0)/9.,t=t0+pas*j;
 for(int i=0;i<9;i++){ vec3 p=uCam+rd*t; vec2 xz=p.xz-uDefile; xz+=(B-p.y)*vec2(.22,.1);
          float r=texture(tBruit,vec3(xz/9000.,.13)).r*.7+texture(tBruit,vec3(xz/1900.,p.y/9000.)).r*.3; float d=smoothstep(.52,.72,r+.25*(local(p.xz).x-.6))*uRideau*smoothstep(B,B-250.,p.y)*(.75+.25*texture(tBruit,vec3(xz/420.,p.y/5000.)).r);
          if(d>.005){ float a=1.-exp(-d*pas*.00032); float df=length(uFlash.xyz-p); vec3 l=mix(uNuageBas,uBrume,.45)*.95+uCouleurSoleil*ph*.1+uCFlash*uFlash.w*.5/(1.+pow(df/2200.,2.)); c+=l*a*tr; tr*=1.-a; }
          t+=pas; } }
      }

      float lo=B-(380.*uSombre+80.)-330.*uMur.w, hi=B+70.+epais()*1.75*(1.+uOeil*.5), y=max(rd.y,.004);
      float t0=max(0.,(lo-uCam.y)/y), t1=min((hi-uCam.y)/y,t0+13000.); float avant=tr; vec3 cb=vec3(0.); float tb=1.;
      if(t1>t0&&rd.y>.004&&(uCouv>.01||uSat>.5)&&t0<45000.){
 // pas serrés près de l'observateur, plus larges au loin
        float L=t1-t0,ka=1./uPas,x=ka*j;
        for(int i=0;i<64;i++){
   if(x>=1.||tb<.02) break;
          float e=x*x*.55+x*.45,pas=L*ka*(1.1*x+.45); vec3 p=uCam+rd*(t0+L*e); float d=dens(p,true);
   if(d>.01){
     float o=(dens(p+uSoleil*130.,false)*150.+dens(p+uSoleil*420.,false)*320.+dens(p+uSoleil*1050.,false)*650.)*.0046;
     float au=(dens(p+vec3(0.,240.,0.),false)*300.+dens(p+vec3(0.,800.,0.),false)*700.)*.0019;
     vec3 l=mix(uNuageBas,uNuageHaut,exp(-au)*(1.-.35*d));
     // lumière directe puis diffusée plusieurs fois dans la masse ; les bords minces sont plus sombres vus de face
     l+=uCouleurSoleil*(exp(-o)*ph+.34*exp(-o*.28)*(.5+.5*ph)+.12*exp(-o*.07))*(1.-.55*exp(-d*7.))*.75;
     float df=length(uFlash.xyz-p);
     l+=uCFlash*uFlash.w*(5.5/(1.+pow(df/850.,2.))+.45/(1.+pow(df/5200.,2.)));
     float a=1.-exp(-d*pas*.0062); cb+=l*a*tb; tb*=1.-a;
   }
   x+=ka;
        }
 float loin=exp(-t0*min(uDensite,.0009)*.16)*smoothstep(.004,.1,rd.y); cb=mix(uBrume*(1.-tb),cb,loin);
      }
      c+=cb*tr; tr*=tb;

      // voile de cirrus : tranche fine étirée par le vent d'altitude
      if(uCirrus>.01&&tr>.03&&rd.y>.02){
        float t=(7600.-uCam.y)/rd.y,pas=1100./rd.y/4.; t+=pas*j; float tc=1.; vec3 cc=vec3(0.);
 for(int i=0;i<4;i++){ vec3 p=uCam+rd*t; vec2 q=(p.xz-uDefile*1.8); q=vec2(q.x*.8+q.y*.6,(q.y*.8-q.x*.6)*3.4); float n=texture(tBruit,vec3(q/52000.,p.y/21000.)).r*.62+texture(tBruit,vec3(q/15000.,p.y/9000.)).r*.38;
   float d=smoothstep(.72-.42*uCirrus,.98-.3*uCirrus,n); float a=1.-exp(-d*pas*.00016); cc+=(uNuageHaut*.9+uCouleurSoleil*ph*.5)*a*tc; tc*=1.-a; t+=pas; }
        float k=smoothstep(.02,.16,rd.y); c+=cc*k*tr; tr*=mix(1.,tc,k);
      }
      gl_FragColor=vec4(c,tr);
    }`;
})();
