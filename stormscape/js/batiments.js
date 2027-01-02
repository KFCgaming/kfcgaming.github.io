// Bâtiments : matériaux, toits et fenêtres choisis d'après OpenStreetMap, la région, la taille et l'âge.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const { clamp, lerp, hash2 } = O.util;

  // Couches du tableau de textures, dans cet ordre
  const COUCHES = ['plastered_wall_04', 'brick_wall_10', 'red_brick_03', 'large_sandstone_blocks_01', 'rustic_stone_wall_02', 'concrete_wall_008', 'wood_plank_wall', 'box_profile_metal_sheet', 'white_stucco_02', 'beige_wall_001', 'rectangular_facade_tiles', 'rough_plaster_brick_04', 'clay_roof_tiles_02', 'roof_slates_02', 'grey_roof_tiles_02', 'corrugated_iron_02', 'bitumen'];
  const C = Object.fromEntries(COUCHES.map((n, i) => [n, i]));
  const [ENDUIT, BRIQUE, ROUGE, TAILLE, MOELLON, BETON, BOIS, BARDAGE, CREPI, BEIGE, CARREAU, VIEUX, TUILE, ARDOISE, GRISE, TOLE, BITUME] = COUCHES.map((_, i) => i);
  // taille réelle d'une répétition (m)
  const ECH = [2.6, 2.1, 2.2, 3.0, 2.2, 3.0, 2.0, 2.0, 2.4, 2.4, 2.4, 2.4, 1.9, 2.2, 2.0, 2.0, 3.0];

  // Familles d'enduits vues dans différentes régions (couleurs linéaires)
  const TEINTES = {
    mediterranee: [[0.62, 0.45, 0.27], [0.66, 0.5, 0.34], [0.6, 0.36, 0.22], [0.7, 0.6, 0.45], [0.55, 0.28, 0.18], [0.72, 0.66, 0.55]],
    europe: [[0.6, 0.55, 0.46], [0.66, 0.63, 0.57], [0.52, 0.47, 0.4], [0.58, 0.5, 0.36], [0.48, 0.5, 0.5], [0.62, 0.52, 0.44], [0.42, 0.45, 0.42]],
    nord: [[0.35, 0.05, 0.03], [0.62, 0.62, 0.58], [0.5, 0.36, 0.12], [0.16, 0.24, 0.3], [0.3, 0.33, 0.26], [0.55, 0.55, 0.53]],
    amerique: [[0.6, 0.6, 0.57], [0.5, 0.52, 0.53], [0.55, 0.5, 0.4], [0.3, 0.36, 0.4], [0.42, 0.45, 0.38], [0.64, 0.6, 0.5]],
    tropiques: [[0.66, 0.6, 0.46], [0.35, 0.52, 0.52], [0.64, 0.42, 0.36], [0.68, 0.66, 0.6], [0.5, 0.55, 0.4], [0.6, 0.5, 0.28]],
    asie: [[0.56, 0.54, 0.5], [0.62, 0.6, 0.56], [0.42, 0.4, 0.37], [0.5, 0.46, 0.4], [0.36, 0.37, 0.38], [0.58, 0.5, 0.42]]
  };
  const region = (la, lo) => {
    if (lo > -170 && lo < -30) return la > 24 ? 'amerique' : 'tropiques';
    if (lo > 60 && la > 20 && la < 55) return 'asie';
    if (Math.abs(la) < 24) return 'tropiques';
    if (la > 54) return 'nord';
    if (la < 44.6 && la > 28 && lo > -12 && lo < 45) return 'mediterranee';
    return 'europe';
  };
  const couleur = (s) => { try { if (s && CSS.supports('color', s)) { const c = new T.Color().setStyle(s, T.LinearSRGBColorSpace); return [c.r, c.g, c.b].map((v) => Math.pow(clamp(v, 0.02, 0.95), 2.2)); } } catch (e) { /* valeur libre illisible */ } return null; };

  // Décide de l'apparence d'un bâtiment. fen : 0 volets, 1 moderne en bandeau, 2 mur rideau, 3 atelier, 4 haute à garde-corps, 5 simple
  function styler(b, S, H, h, reg) {
    const t = b.t, type = t.building, mat = t['building:material'] || t['building:facade:material'] || '', annee = parseInt(t.start_date || t['building:year'] || '', 10) || 0;
    const r = { mur: ENDUIT, toit: TUILE, fen: 0, teinte: null, toitTeinte: null, plat: false };
    const pal = TEINTES[reg], petit = S < 260 && H < 11, tour = H > 32, usine = /^(industrial|warehouse|hangar|manufacture|depot|storage_tank)$/.test(type), magasin = /^(retail|supermarket|commercial|kiosk)$/.test(type), bureau = /^(office|government|public|hospital|university|hotel|civic)$/.test(type);
    const u = h(1), v = h(2), w = h(3);
    r.teinte = pal[Math.floor(u * pal.length)].map((c) => c * (0.88 + 0.24 * v));

    if (usine) { r.mur = v < 0.65 ? BARDAGE : v < 0.85 ? BETON : ROUGE; r.fen = 3; r.toit = TOLE; r.plat = S > 400; r.teinte = [[0.42, 0.45, 0.47], [0.3, 0.38, 0.44], [0.55, 0.55, 0.53], [0.32, 0.36, 0.28]][Math.floor(u * 4)]; } else if (/church|cathedral|chapel|castle|monastery/.test(type)) { r.mur = u < 0.7 ? TAILLE : MOELLON; r.fen = 4; r.toit = v < 0.5 ? ARDOISE : TUILE; } else if (/^(farm|farm_auxiliary|barn|stable|cowshed)$/.test(type)) { r.mur = u < 0.45 ? MOELLON : u < 0.8 ? BOIS : VIEUX; r.fen = 5; } else if (/^(garage|garages|shed|hut|carport|roof)$/.test(type)) { r.mur = u < 0.4 ? BOIS : u < 0.7 ? ENDUIT : BARDAGE; r.fen = 9; r.toit = v < 0.5 ? TOLE : TUILE; } else if (tour) { r.mur = u < 0.5 ? CARREAU : BETON; r.fen = u < 0.6 || bureau ? 2 : 1; r.plat = true; } else if (magasin || bureau) { r.mur = u < 0.3 ? BETON : u < 0.55 ? CARREAU : u < 0.8 ? CREPI : ROUGE; r.fen = v < 0.35 ? 2 : 1; r.plat = S > 350; } else if (petit) {
      if (reg === 'amerique' || reg === 'nord') { r.mur = u < 0.62 ? BOIS : u < 0.8 ? ROUGE : CREPI; r.fen = 5; r.toit = v < 0.7 ? GRISE : ARDOISE; } else if (reg === 'asie') { r.mur = u < 0.4 ? CARREAU : u < 0.75 ? CREPI : BOIS; r.fen = 5; r.toit = v < 0.7 ? GRISE : TOLE; } else if (reg === 'tropiques') { r.mur = u < 0.75 ? ENDUIT : BETON; r.fen = 5; r.toit = v < 0.65 ? TOLE : TUILE; } else if (reg === 'mediterranee') { r.mur = [CREPI, ENDUIT, VIEUX, MOELLON, BEIGE][Math.floor(w * 5)]; r.toit = TUILE; } else { r.mur = [CREPI, ENDUIT, BEIGE, ENDUIT, MOELLON, BRIQUE, VIEUX, ROUGE][Math.floor(w * 8)]; r.toit = [TUILE, TUILE, GRISE, ARDOISE, TUILE][Math.floor(v * 5)]; }
    } else {
      // immeubles : ancien en pierre, enduit à volets, ou barre récente
      const neuf = annee ? annee > 1950 : H > 19 ? v < 0.6 : v < 0.35;
      if (neuf) { r.mur = [BETON, CREPI, BEIGE, CARREAU, CREPI][Math.floor(w * 5)]; r.fen = 1; r.plat = true; r.toit = BITUME; } else if (reg === 'europe' && H > 13) { r.mur = [TAILLE, TAILLE, ENDUIT, BRIQUE, BEIGE][Math.floor(w * 5)]; r.fen = w < 0.55 ? 4 : 0; r.toit = ARDOISE; } else { r.mur = [ENDUIT, CREPI, BEIGE, VIEUX, ENDUIT, TAILLE][Math.floor(w * 6)]; r.fen = reg === 'amerique' || reg === 'asie' || reg === 'tropiques' ? 5 : 0; r.plat = reg !== 'europe' && reg !== 'mediterranee'; }
      if (reg === 'amerique' && !neuf) r.mur = w < 0.6 ? ROUGE : BRIQUE;
    }
    // ce que dit OpenStreetMap passe toujours avant
    if (/brick/.test(mat)) r.mur = u < 0.5 ? BRIQUE : ROUGE; else if (/sandstone|limestone|stone/.test(mat)) r.mur = u < 0.6 ? TAILLE : MOELLON; else if (/wood|timber/.test(mat)) r.mur = BOIS; else if (/glass|mirror/.test(mat)) { r.mur = CARREAU; r.fen = 2; } else if (/concrete|cement/.test(mat)) r.mur = BETON; else if (/metal|steel/.test(mat)) r.mur = BARDAGE; else if (/plaster|render|stucco/.test(mat)) r.mur = CREPI;
    const c = couleur(t['building:colour'] || t['building:color']);
    if (c) r.teinte = c; else if ([BRIQUE, ROUGE, TAILLE, MOELLON, VIEUX].includes(r.mur)) r.teinte = null;
    const rm = t['roof:material'] || '';
    if (/slate/.test(rm)) r.toit = ARDOISE; else if (/tile/.test(rm)) r.toit = TUILE; else if (/metal|tin|zinc|copper/.test(rm)) r.toit = TOLE; else if (/tar|concrete|gravel/.test(rm)) r.toit = BITUME;
    r.toitTeinte = couleur(t['roof:colour'] || t['roof:color']);
    const f = t['roof:shape'];
    if (f) r.plat = f === 'flat';
    r.forme = f || (h(4) < 0.34 ? 'hipped' : 'gabled');
    if (r.plat) r.toit = rm ? r.toit : BITUME;
    return r;
  }

  const FRAG = /* glsl */`
    precision highp sampler2DArray;
    uniform sampler2DArray tMurs,tMursN; uniform float uMursOk; uniform sampler2D tPres; uniform vec3 uPres;
    varying vec3 vP,vN; varying vec4 vM,vS; varying vec3 vT; varying float vG;
    float ech(float c){ return ${ECH.map((e, i) => (i === ECH.length - 1 ? e.toFixed(1) : `c<${i}.5?${e.toFixed(1)}:`)).join('')}; }
    vec3 texM(float c,vec2 u){ return versLin(texture(tMurs,vec3(u,c)).rgb); }
    vec3 moyM(float c){ return versLin(textureLod(tMurs,vec3(.5,.5,c),14.).rgb)+.004; }
    // pièce vue à travers la vitre, éclairée par une lampe au plafond
    vec3 piece(vec2 p,vec3 d,vec2 b,vec3 tl,float r){
      vec3 t=vec3((sign(d.x)*b.x-p.x)/(abs(d.x)<1e-4?1e-4:d.x),(sign(d.y)*b.y-p.y)/(abs(d.y)<1e-4?1e-4:d.y),(2.6+2.*r)/max(d.z,.05));
      float m=min(t.x,min(t.y,t.z)); vec3 h=vec3(p,0.)+d*m; vec3 c=mix(vec3(.62,.55,.45),vec3(.5,.57,.55),step(.6,r)); c=mix(c,vec3(.6,.42,.36),step(.85,r));
      if(m==t.y) c=h.y>0.?vec3(.75):vec3(.2,.12,.07);
      else if(m==t.z){ vec2 q=abs(h.xy-vec2((r-.5)*b.x,.25)); if(max(q.x-.42,q.y-.3)<0.) c*=vec3(.35,.42,.5)*(.6+.8*h21(floor(h.xy*6.)+r)); if(h.y<-b.y*.35&&abs(h.x+(r-.5)*2.)<.8) c=vec3(.14,.08,.06); }
      vec3 l=vec3(0.,b.y-.5,1.5)-h; return c*tl*(.16+1.1/(.55+dot(l,l)));
    }
    void main(){
      vec3 N=normalize(vN),G=N; vec3 a; float refl; vec3 em=vec3(0.);
      vec3 D=vP-cameraPosition; float dist=length(D); D/=dist; float pres=smoothstep(70.,25.,dist);
      vec3 Tg=vec3(-G.z,0.,G.x); float lm=floor(vS.x+.5),lt=floor(vS.y+.5),fen=floor(vS.z+.5);
      if(vM.z<0.){
        // toit : teinte vue du ciel, matière photographiée de près
        float pan=step(N.y,.985); vec3 sat=uPres.z<1e8?versLin(texture2D(tPres,(vP.xz-uPres.xy)/uPres.z).rgb):moyM(lt);
        vec2 u=pan>.5?vec2(vM.x,-vM.y)/ech(lt):vP.xz/ech(lt); float k=smoothstep(140.,60.,dist)*uMursOk;
        vec3 t=texM(lt,u); a=mix(sat,t*mix(vec3(1.),clamp(sat/moyM(lt),.4,1.8),.55),k*.85); if(vT.r<0.) a=mix(a,-vT*(.5+.5*t/moyM(lt)),.8);
 if(dist<120.) N=bosse(N,vP,u,texture(tMursN,vec3(u,lt)).xyz*2.-1.,k);
        a*=.85+.3*b2(vP.xz*6.); a*=1.-.35*uMouille; refl=uMouille*mix(.25,.6,1.-pan)+(lt==15.?.25:0.);
 a=mix(a,vec3(.78,.81,.86),uNeigeSol*smoothstep(.3,.7,G.y));
      } else if(vM.z>.35&&vM.z<.45){
        // garde-corps de balcon
        float e=fwidth(vM.x); float b=step(.97,vM.y)+step(vM.y,.1)+mix(step(abs(fract(vM.x*8.)-.5),.12),.24,smoothstep(.05,.2,e)); if(b<h21(gl_FragCoord.xy)*.999) discard;
 a=vS.w<.5?vec3(.03,.032,.034):vec3(.4,.4,.39); refl=.3+.3*uMouille;
      } else {
        float h1=h21(vec2(vG*91.,3.)),h2=h21(vec2(vG*57.,8.)); float nu=step(.15,vM.z)*step(vM.z,.25); float l=vM.z>.25&&vM.z<.35?2.:lm;
 vec2 uc=vec2(vM.x,-vM.y)/ech(l)+vec2(floor(vG*7.),floor(vG*13.))*.37;
        vec3 t=texM(l,uc); vec3 m=vT.r>0.?vT:moyM(l); vec3 mur=vT.r>0.&&l==lm?vT*mix(vec3(1.),t/moyM(l),uMursOk):mix(vec3(.4,.35,.3),t,uMursOk);
 // vieillissement : taches, coulures sous les appuis, bas de mur sali
        float sale=fbm2(vec2(vM.x*.6+vG*50.,vM.y*.22)),age=.35+.65*h21(vec2(vG*33.,1.)); a=mur*mix(1.,.62+.55*sale,age); a=mix(a,a*vec3(.72,.74,.68),age*smoothstep(.55,.8,fbm2(vM.xy*.33+vG*80.))*.7);
 a=mix(a,m*1.1*(.75+.3*fbm2(vP.xz*2.+vP.y)),nu);
        if(dist<60.&&nu<.5) { vec3 n=texture(tMursN,vec3(uc,l)).xyz*2.-1.; N=normalize(N+(Tg*n.x+vec3(0.,1.,0.)*n.y)*.9*smoothstep(60.,20.,dist)*uMursOk); }
        float coul=smoothstep(.35,.75,b2(vec2(vM.x*2.3+vG*9.,vM.y*.12))); a*=1.-uMouille*(.16+.26*coul);
 refl=.12*uMouille+(l==7.||l==10.?.18:0.);
        float et=vS.w>.5?3.4:3.05; if(fen==4.) et=3.5; float nbE=floor((vM.w-.3)/et);
        float trame=fen==1.?3.6:fen==2.?1.6:fen==3.?6.:mix(2.4,3.1,h2); float nbB=floor(vM.z/trame);
        if(nbB>.5&&nbE>.5&&vM.y>0.&&vM.y<nbE*et&&fen<8.5){
   float lb=vM.z/nbB; vec2 s=vec2(lb,et),c=vM.xy/s,id=floor(c),f=fract(c); float rdc=step(id.y,.5),r=h21(id+vG*371.+vN.xz*7.);
   float porte=rdc*step(1.5,nbB)*step(abs(id.x-floor(h2*nbB*.999)),.1)*(fen==2.?0.:1.);
   float vitrine=rdc*step(.5,h1)*step(9.,vM.w)*step(fen,4.5)*(1.-porte);
          // taille de l'ouverture selon le style
   vec2 hd=fen==1.?vec2(lb*.38,et*.24):fen==2.?vec2(lb*.47,et*.42):fen==3.?vec2(lb*.36,et*.16):fen==4.?vec2(.56,et*.36):fen==5.?vec2(min(lb*.28,.75),et*.21):vec2(min(lb*.22,.58),et*.25);
          vec2 ct=vec2(lb*.5,et*(fen==3.?.72:fen==4.?.44:.52)); hd=mix(hd,vec2(lb*.42,et*.36),vitrine); ct=mix(ct,vec2(lb*.5,et*.41),vitrine); hd=mix(hd,vec2(.52,1.12),porte); ct=mix(ct,vec2(lb*.5,1.12),porte);
   // certaines travées n'ont pas de fenêtre
          float aveugle=step(.9,h21(vec2(id.x,vG*77.)+vN.xz))*step(fen,.5)*(1.-rdc)+step(.5,h21(vec2(id.x,vG*17.)))*step(2.5,fen)*step(fen,3.5); if(aveugle>.5) hd=vec2(-1.);
          vec2 p=f*s-ct,fw=vec2(fwidth(vM.x),fwidth(vM.y))+.002; float tn=max(-dot(D,G),.12); vec3 dv=vec3(dot(D,Tg),D.y,tn);
          float prof=fen==2.?.04:fen==1.?.12:mix(.2,.3,porte); vec2 pf=p+dv.xy/tn*prof*pres,q0=abs(p)-hd,q1=abs(pf)-hd;
   // haut cintré sur les vieux immeubles de pierre
          float cintre=fen==4.&&h2>.55?1.:0.; q0.y+=cintre*.16*p.x*p.x/max(hd.x*hd.x,.01)*step(0.,p.y); q1.y+=cintre*.16*pf.x*pf.x/max(hd.x*hd.x,.01)*step(0.,pf.y);
   float ouv=(1.-smoothstep(-fw.x,fw.x,q0.x))*(1.-smoothstep(-fw.y,fw.y,q0.y)),fond=ouv*(1.-smoothstep(-fw.x,fw.x,q1.x))*(1.-smoothstep(-fw.y,fw.y,q1.y)),net=smoothstep(1.,.25,max(fw.x/max(hd.x,.1),fw.y/max(hd.y,.1)));
          float moul=fen==4.?.2:fen==0.?.13:fen==5.?.09:0.; float cad=(1.-smoothstep(-fw.x,fw.x,q0.x-moul))*(1.-smoothstep(-fw.y,fw.y,q0.y-moul))*(1.-ouv)*step(.01,moul)*step(h1,.8);
   float appui=(1.-porte)*step(fen,.5+4.*step(3.5,fen))*step(abs(p.x),hd.x+.2)*smoothstep(fw.y+.05,.05,abs(p.y+hd.y+.05));
          vec3 cc=mix(m*1.3,vec3(.58,.56,.52),.55)*(.8+.25*sale); if(fen==5.) cc=vec3(.62); a=mix(a,cc*(1.-.3*uMouille),max(cad*.85,appui)*net);
          a*=1.-.5*net*age*smoothstep(1.1,.1,-(p.y+hd.y))*step(p.y,-hd.y-.1)*smoothstep(.3,.6,b2(vec2(vM.x*9.,id.y)))*step(abs(p.x),hd.x+.1)*(1.-porte);
          vec3 vo=h1<.2?vec3(.09,.15,.14):h1<.4?vec3(.2,.13,.08):h1<.55?vec3(.33,.34,.33):h1<.7?vec3(.06,.1,.17):h1<.85?vec3(.24,.05,.04):vec3(.12,.16,.08); float lames=.68+.32*smoothstep(.15,.5,abs(fract(vM.y*13.)-.5)*mix(1.,2.,pres));
          float vb=step(fen,.5)*step(.3,h2)*(1.-vitrine)*(1.-porte)*step(hd.x+.03,abs(p.x))*step(abs(p.x),min(hd.x*1.95,lb*.49))*step(abs(p.y),hd.y+.02); a=mix(a,vo*lames,vb*net);
          // garde-corps en fer et climatiseurs
          float gc=step(3.5,fen)*step(fen,4.5)*(1.-rdc)*step(abs(p.x),hd.x+.06)*step(p.y,-hd.y+1.)*step(-hd.y,p.y); float fer=max(step(abs(fract(p.x*9.)-.5),.13),step(.94,p.y+hd.y)+step(p.y+hd.y,.06));
          float clim=step(4.5,fen)*step(.72,r)*(1.-rdc)*step(max(abs(p.x-hd.x*.2)-.4,abs(p.y+hd.y+.42)-.27),0.);
          a=mix(a,m*(.35+.3*step(p.y,0.)),ouv*(1.-fond)*net*(fen==2.?0.:1.));
   float store=(fen==1.||fen==5.)?fract(r*5.)*step(.4,r):0.; float volet=max(step(.84,r)*step(fen,.5)*(1.-rdc),step(hd.y-2.*hd.y*store,pf.y)*step(.01,store));
   float ouvrants=fen==1.?smoothstep(.03+fw.x,.03,abs(abs(pf.x)-hd.x*.34)):fen==2.?0.:smoothstep(.028+fw.x,.028,abs(pf.x));
          float men=max(ouvrants,smoothstep(-.06-fw.x,-.045,max(q1.x,q1.y)))*mix(1.,.7,vitrine); men=max(men,smoothstep(.02+fw.y,.02,abs(pf.y-hd.y*.35))*(1.-vitrine)*step(.5,abs(fen-1.))*step(.5,abs(fen-2.))); if(fen==3.) men=max(men,smoothstep(.03,.02,abs(fract(pf.x*1.4)-.5)/1.4));
          vec3 vit=vec3(.018,.022,.027); if(fen==2.) vit=mix(vec3(.012,.02,.026),vec3(.02,.03,.028),h1); float pli=.75+.25*sin(pf.x*55.+sin(pf.y*3.)*.8),rid=step(.35,fract(r*7.3))*smoothstep(-.02,.02,abs(pf.x)-hd.x*(.25+.6*fract(r*13.)))*(1.-vitrine)*(fen==2.||fen==3.?0.:1.);
   vec3 cm=fen==1.?(h2<.5?vec3(.05):vec3(.5)):fen==2.?vec3(.1,.11,.12):h1>.6&&fen<.5?vo*1.4:vec3(.45); vec3 dedans=mix(vit,vec3(.16,.155,.14)*pli,rid*.75),f0=mix(dedans,cm,men); f0=mix(f0,(fen<.5?vo:vec3(.42,.41,.38))*lames,volet);
          // allège opaque entre deux étages d'un mur rideau
   if(fen==2.&&f.y<.16){ f0=vit*2.2; fond=1.; ouv=1.; }
          vec3 ptc=fract(h1*9.)<.5?vo:vec3(.16,.09,.045); float pa=smoothstep(.02,.0,abs(max(abs(pf.x)-.33,abs(abs(pf.y)-.45)-.32)))+smoothstep(.012,.004,abs(pf.x)); vec3 pt=ptc*(1.05-.5*min(pa,1.)); pt=mix(pt,vec3(.35,.28,.12),smoothstep(.045,.03,length(pf-vec2(.38,-.1)))); f0=mix(f0,pt,porte);
   a=mix(a,f0,fond*net); a=mix(a,mix(vec3(.5),vec3(.1),step(length(p-vec2(hd.x*.2-.12,-hd.y-.42)),.2)),clim*net); a=mix(a,vec3(.02),gc*fer*net*pres);
          a=mix(a,mix(a,vit,fen==2.?.85:.34),1.-net);
          // enseigne au-dessus des vitrines
   float ens=vitrine*step(abs(vM.y-et*.86),.24); a=mix(a,mix(vo,vec3(.5),step(.6,r))*(.8+.4*step(.5,h21(floor(vec2(vM.x*5.,vM.y*3.)))*step(abs(vM.y-et*.86),.1))),ens*net);
          float glace=max(fond*net*(1.-volet)*(1.-men)*(1.-porte),fen==2.?.75*(1.-net):0.); refl=mix(refl,.95,glace); if(glace>.5) N=normalize(G+vec3(0.,(r-.5)*(fen==2.?.035:.02),0.)+Tg*(h21(id+4.)-.5)*(fen==2.?.03:.01));
          float alum=step(fen==2.?.68:.8,h21(id*1.7+vG*133.+vN.zx*3.))*(1.-volet)*(1.-porte); alum=max(alum,vitrine*step(.35,h2)); vec3 tl=mix(vec3(1.,.55,.24),vec3(1.,.8,.55),h21(id+2.+vG*19.)); if(fen==2.||fen==3.) tl=vec3(.85,.95,1.);
          if(alum*uVille>.01){ vec3 pc=mix(piece(pf,dv,vec2(lb*.5,et*.5),tl,r),tl*.3*pli,rid*.8); em=alum*uVille*mix(tl*.10,pc*fond*(1.-men)*(1.-gc*fer)*.95,net); }
        }
        float bd=step(1.5,nbE)*step(.5,nbB)*(fen==0.||fen==4.?1.:0.)*smoothstep(.13,.11,abs(vM.y-et-.02)); a=mix(a,m*1.2,bd*.6); a*=1.-.4*step(1.5,nbE)*step(.5,nbB)*smoothstep(.3,.0,et-.11-vM.y)*step(vM.y,et-.11);
        // dalles apparentes des immeubles récents, joints de bardage
        if(fen==1.&&h2>.5) a=mix(a,vec3(.5,.49,.47)*(.8+.2*sale),smoothstep(.14,.12,abs(mod(vM.y+.1,et)-.1))*step(vM.y,nbE*et+.1)*.8);
 a*=1.-.5*smoothstep(.9,.25,vM.w-vM.y)*step(vM.y,vM.w)*(1.-nu)*step(1.,vM.z);
        a=mix(a,a*.55,smoothstep(.7,.05,vM.y)*.75*(1.-nu)*step(1.,vM.z)); a=mix(a,vec3(.76,.79,.84),uNeigeSol*smoothstep(.5,.9,G.y));
        em+=a*vec3(1.,.6,.3)*uVille*.018*exp(-max(vM.y,0.)/7.);
      }
      gl_FragColor=vec4(brume(eclairer(a,N,vP,refl)+em,vP),1.);
    }`;

  Object.assign(O.Quartier.prototype, {
    async construireBatiments(bat, doux) {
      const pos = [], nor = [], mur = [], gra = [], sty = [], tei = [], idx = [], reg = region(this.proj.lat, this.proj.lon);
      let g = 0, H = 0, st = null, tm = [0, 0, 0], tt = [0, 0, 0];
      const sommet = (x, y, z, nx, ny, nz, u, v, l) => { pos.push(x, y, z); nor.push(nx, ny, nz); mur.push(u, v, l, H); gra.push(g); sty.push(st.mur, st.toit, st.fen, st.neuf); const c = l < 0 ? tt : tm; tei.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
      const quad = (P, nx, ny, nz, type, uv) => { const s = pos.length / 3; P.forEach((p, i) => sommet(p[0], p[1], p[2], nx, ny, nz, uv ? uv[i][0] : 0, uv ? uv[i][1] : 0, type)); idx.push(s, s + 1, s + 2, s, s + 2, s + 3); };
      const nombre = (v) => { const n = parseFloat(String(v || '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
      const aire = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.z - b.x * a.z; } return s / 2; };
      const dense = bat.length > 2200; let t0 = Date.now();
      this.nbBatiments = 0;
      for (const b of bat) {
        if (doux && Date.now() - t0 > 7) { await O.util.pause(); t0 = Date.now(); }
        let ext = b.ext;
 const A = aire(ext), S = Math.abs(A);
        if (ext.length < 3 || S < 8) continue;
        if (A < 0) ext = ext.slice().reverse();
        const id = Number(b.id) || Math.round(ext[0].x * 10), n1 = id % 1000003, n2 = Math.floor(id / 1000003), h = (k) => hash2(n1 + k * 7919, n2 + k * 31);
        g = h(0);
 let hmin = Infinity, hmoy = 0, cx = 0, cz = 0;
 for (const p of ext) { const y = this.terrain.hauteur(p.x, p.z); hmin = Math.min(hmin, y); hmoy += y / ext.length; cx += p.x / ext.length; cz += p.z / ext.length; }
 const t = b.t;
        H = nombre(t.height) || nombre(t['building:levels']) * 3.1 + (t['building:levels'] ? 1 : 0);
 if (!H) {
   if (/^(garage|garages|shed|hut|kiosk|roof|carport)$/.test(t.building)) H = 2.8;
   else if (/church|cathedral/.test(t.building)) H = 17;
   else if (/industrial|warehouse|hangar/.test(t.building)) H = 7 + g * 4;
   else if (/house|detached|terrace|bungalow/.test(t.building)) H = 5.2 + g * 2.6;
   else if (S < 45) H = 3.2;
   else H = dense ? (3 + Math.floor(g * 3.2)) * 3.1 + 1 : S > 500 ? 9 : 5.2 + g * 3;
        }
 H = clamp(H, 2.4, 830);
        st = styler(b, S, H, h, reg); st.neuf = st.fen === 1 || st.fen === 2 ? 1 : 0;
 tm = st.teinte || [0, 0, 0]; tt = st.toitTeinte ? st.toitTeinte.map((c) => -c) : [0, 0, 0];
        const sol = hmoy, top = sol + H, leve = nombre(t.min_height) ? sol + nombre(t.min_height) : hmin - 1.2, pres = Math.hypot(cx, cz);
        this.nbBatiments++;

 const trous = b.trous.filter((q) => q.length > 2).map((q) => (aire(q) > 0 ? q.slice().reverse() : q));
 for (const a of [ext, ...trous]) for (let i = 0; i < a.length; i++) {
          const p = a[i], q = a[(i + 1) % a.length], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
   if (L < 0.05) continue;
   const nx = dz / L, nz = -dx / L, ux = dx / L, uz = dz / L;
   quad([[p.x, leve, p.z], [q.x, leve, q.z], [q.x, top, q.z], [p.x, top, p.z]], nx, 0, nz, Math.max(L, 0.6), [[0, leve - sol], [L, leve - sol], [L, H], [0, H]]);
   // balcons en relief sur les immeubles proches
   if (pres < 420 && L > 9 && H > 9 && H < 60 && (st.fen === 1 || (st.fen === 4 && h(6) < 0.5)) && h(5 + i) < 0.5) {
            const et = st.fen === 4 ? 3.5 : 3.4, trame = st.fen === 1 ? 3.6 : lerp(2.4, 3.1, 0.5), nbB = Math.floor(L / trame), lb = L / nbB, pf = st.fen === 1 ? 1.25 : 0.55;
     for (let e = 1; e * et < H - 3; e++) for (let k = h(7) < 0.5 ? 0 : 1; k < nbB; k += st.fen === 4 ? 1 : 2) {
       const c = (k + 0.5) * lb, w = st.fen === 1 ? lb * 0.46 : 0.85, y = sol + e * et, P = (s, d) => [p.x + ux * (c + s * w) + nx * d, p.z + uz * (c + s * w) + nz * d], a0 = P(-1, 0), b0 = P(1, 0), b1 = P(1, pf), a1 = P(-1, pf);
       quad([[a0[0], y, a0[1]], [b0[0], y, b0[1]], [b1[0], y, b1[1]], [a1[0], y, a1[1]]], 0, 1, 0, 0.2);
       quad([[a0[0], y - 0.16, a0[1]], [b0[0], y - 0.16, b0[1]], [b1[0], y - 0.16, b1[1]], [a1[0], y - 0.16, a1[1]]], 0, -1, 0, 0.2);
for (const [m, n, ax, az, l] of [[a1, b1, nx, nz, 2 * w], [b0, b1, ux, uz, pf], [a1, a0, -ux, -uz, pf]]) { quad([[m[0], y - 0.16, m[1]], [n[0], y - 0.16, n[1]], [n[0], y, n[1]], [m[0], y, m[1]]], ax, 0, az, 0.2); quad([[m[0], y, m[1]], [n[0], y, n[1]], [n[0], y + 1.02, n[1]], [m[0], y + 1.02, m[1]]], ax, 0, az, 0.4, [[0, 0], [l, 0], [l, 1.02], [0, 1.02]]); }
     }
   }
        }

        const quatre = ext.length === 4 && S > 28 && S < 420 && H < 22 && !st.plat && !trous.length;
 let signe = 0, convexe = !trous.length;
        for (let i = 0; i < ext.length && convexe; i++) { const a = ext[i], c = ext[(i + 1) % ext.length], d = ext[(i + 2) % ext.length], k = (c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x); if (Math.abs(k) < 0.2) continue; if (signe && Math.sign(k) !== signe) convexe = false; signe = Math.sign(k); }
        const croupe = !quatre && convexe && !st.plat && S > 28 && S < 900 && H < 24, pente = quatre || croupe;
        // corniche, ou acrotère des toits plats
        if (S > 40 && H > 4.5 && H < 60 && st.fen !== 2) for (let i = 0; i < ext.length; i++) {
   const p = ext[i], k = ext[(i + 1) % ext.length], L = Math.hypot(k.x - p.x, k.z - p.z);
   if (L < 1.2) continue;
          const ux = (k.x - p.x) / L, uz = (k.z - p.z) / L, nx = uz, nz = -ux, mod = st.fen === 1 || st.fen === 3, d = pente ? 0.12 : mod ? 0.06 : 0.28, h0 = top - (pente ? 0.22 : mod ? 0.1 : 0.34), h1 = top + (pente ? 0 : mod ? 0.65 : 0.12);
   const A0 = [p.x - ux * d, p.z - uz * d], B0 = [k.x + ux * d, k.z + uz * d], A1 = [A0[0] + nx * d, A0[1] + nz * d], B1 = [B0[0] + nx * d, B0[1] + nz * d], e = pente ? 0 : 0.22, A2 = [A0[0] - nx * e, A0[1] - nz * e], B2 = [B0[0] - nx * e, B0[1] - nz * e];
   quad([[A1[0], h0, A1[1]], [B1[0], h0, B1[1]], [B1[0], h1, B1[1]], [A1[0], h1, A1[1]]], nx, 0, nz, 0.2);
          quad([[A0[0], h0, A0[1]], [B0[0], h0, B0[1]], [B1[0], h0, B1[1]], [A1[0], h0, A1[1]]], 0, -1, 0, 0.2);
   quad([[A2[0], h1, A2[1]], [B2[0], h1, B2[1]], [B1[0], h1, B1[1]], [A1[0], h1, A1[1]]], 0, 1, 0, 0.2);
   if (!pente) quad([[A2[0], top, A2[1]], [B2[0], top, B2[1]], [B2[0], h1, B2[1]], [A2[0], h1, A2[1]]], -nx, 0, -nz, 0.2);
        }

        const pan = (P) => {
   // P : deux coins d'égout puis un ou deux points hauts ; l'égout déborde de la façade
   const [a, b2, c, d] = P, lu = Math.hypot(b2[0] - a[0], b2[2] - a[2]) || 1, ex = (b2[0] - a[0]) / lu, ez = (b2[2] - a[2]) / lu;
   const w = new T.Vector3(c[0] - b2[0], c[1] - b2[1], c[2] - b2[2]), n = new T.Vector3(ex, 0, ez).cross(w).normalize(); if (n.y < 0) n.negate();
   const s0 = pos.length / 3;
   for (const q of P) { const dx = q[0] - a[0], dy = q[1] - a[1], dz = q[2] - a[2], u = dx * ex + dz * ez; sommet(q[0], q[1] + 0.05, q[2], n.x, n.y, n.z, u, Math.hypot(dx - u * ex, dy, dz - u * ez), -1); }
   for (let i = 2; i < P.length; i++) idx.push(s0, s0 + i - 1, s0 + i);
        };
        const cheminee = (x, z, y, ax, az) => {
   const e = 0.42, w = 0.28, Q = [[-e, -w], [e, -w], [e, w], [-e, w]].map(([u, v]) => [x + ax * u - az * v, z + az * u + ax * v]);
   Q.forEach((p, i) => { const k = Q[(i + 1) % 4], L = Math.hypot(k[0] - p[0], k[1] - p[1]); quad([[p[0], y - 0.9, p[1]], [k[0], y - 0.9, k[1]], [k[0], y + 0.85, k[1]], [p[0], y + 0.85, p[1]]], (k[1] - p[1]) / L, 0, -(k[0] - p[0]) / L, 0.3, [[0, 0], [L, 0], [L, 1.75], [0, 1.75]]); });
   quad(Q.map((p) => [p[0], y + 0.85, p[1]]), 0, 1, 0, 0.2);
        };
 if (quatre) {
   const l = (i) => Math.hypot(ext[i].x - ext[(i + 1) % 4].x, ext[i].z - ext[(i + 1) % 4].z), k = l(0) + l(2) < l(1) + l(3) ? 0 : 1, P = (i) => ext[(k + i) % 4];
          const larg = Math.min(l(k), l((k + 2) % 4)), f = top + larg * (st.toit === ARDOISE ? 0.42 : reg === 'mediterranee' ? 0.19 : 0.29), lg = Math.hypot(P(1).x - P(2).x, P(1).z - P(2).z) || 1;
   let m1 = { x: (P(0).x + P(1).x) / 2, z: (P(0).z + P(1).z) / 2 }, m2 = { x: (P(2).x + P(3).x) / 2, z: (P(2).z + P(3).z) / 2 };
   const ax = (m2.x - m1.x) / lg, az = (m2.z - m1.z) / lg, croup = st.forme === 'hipped' || st.forme === 'pyramidal' || st.forme === 'half-hipped', r = croup ? Math.min(lg * 0.5, larg * 0.5) : -0.2;
   m1 = { x: m1.x + ax * r, z: m1.z + az * r }; m2 = { x: m2.x - ax * r, z: m2.z - az * r };
   // égout : 40 cm au-delà du mur, plus bas dans le prolongement de la pente
   const deb = 0.42, dy = deb * (f - top) / (larg / 2), mx = (P(0).x + P(1).x + P(2).x + P(3).x) / 4, mz = (P(0).z + P(1).z + P(2).z + P(3).z) / 4;
   const E = [0, 1, 2, 3].map((i) => { const p = P(i), u = (p.x - mx) * ax + (p.z - mz) * az, v = -(p.x - mx) * az + (p.z - mz) * ax, u2 = u + Math.sign(u) * (croup ? deb : 0.2), v2 = v + Math.sign(v) * deb; return [mx + ax * u2 - az * v2, top - dy, mz + az * u2 + ax * v2]; });
   const M1 = [m1.x, f, m1.z], M2 = [m2.x, f, m2.z];
   pan([E[1], E[2], M2, M1]); pan([E[3], E[0], M1, M2]);
   if (croup) { pan([E[0], E[1], M1]); pan([E[2], E[3], M2]); } else for (const [a, c, m] of [[P(0), P(1), { x: (P(0).x + P(1).x) / 2, z: (P(0).z + P(1).z) / 2 }], [P(2), P(3), { x: (P(2).x + P(3).x) / 2, z: (P(2).z + P(3).z) / 2 }]]) {
     const L = Math.hypot(c.x - a.x, c.z - a.z) || 1, nx = (c.z - a.z) / L, nz = -(c.x - a.x) / L, s = sommet(a.x, top, a.z, nx, 0, nz, 0, H, 0.1);
     sommet(c.x, top, c.z, nx, 0, nz, L, H, 0.1); sommet(m.x, f, m.z, nx, 0, nz, L / 2, f - sol, 0.1); idx.push(s, s + 1, s + 2);
   }
   if (S > 45 && st.fen !== 3 && st.fen !== 9) { const q = 0.22 + 0.5 * g; cheminee(lerp(m1.x, m2.x, q), lerp(m1.z, m2.z, q), f, ax, az); }
 } else {
          let base = ext, haut = top;
   if (croupe) {
     // pans inclinés sur chaque côté, puis petite terrasse : convient aux plans à 5 côtés et plus
     const k = Math.max(0.35, 1 - 7.5 / Math.sqrt(S)), dh = Math.sqrt(S) * (1 - k) * 0.5 * (st.toit === ARDOISE ? 1.1 : 0.55), ins = ext.map((p) => ({ x: lerp(cx, p.x, k), z: lerp(cz, p.z, k) })), ou = ext.map((p) => ({ x: cx + (p.x - cx) * 1.035, z: cz + (p.z - cz) * 1.035 }));
     ext.forEach((_, i) => { const j = (i + 1) % ext.length; pan([[ou[i].x, top - 0.1, ou[i].z], [ou[j].x, top - 0.1, ou[j].z], [ins[j].x, top + dh, ins[j].z], [ins[i].x, top + dh, ins[i].z]]); });
     base = ins; haut = top + dh;
   }
   const Vx = (a) => a.map((p) => new T.Vector2(p.x, p.z)), faces = T.ShapeUtils.triangulateShape(Vx(base), (croupe ? [] : trous).map(Vx)), s = pos.length / 3;
   for (const a of [base, ...(croupe ? [] : trous)]) for (const p of a) sommet(p.x, haut, p.z, 0, 1, 0, 0, 0, -1);
   for (const q of faces) idx.push(s + q[0], s + q[1], s + q[2]);
   // édicules techniques sur les toits-terrasses
   if (!croupe && S > 180 && H > 8 && pres < 600) for (let k = 0; k < 2 + Math.min(4, S / 500); k++) {
     const a = h(20 + k) * 6.283, d = Math.sqrt(S) * 0.24 * h(30 + k), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
     if (!this.dansContour(x, z, ext)) continue;
     const e = 0.6 + 1.6 * h(40 + k), w = 0.5 + 1.1 * h(50 + k), y = 0.7 + 1.9 * h(60 + k) * (k ? 0.6 : 1), Q = [[-e, -w], [e, -w], [e, w], [-e, w]].map(([u, v]) => [x + Math.cos(g * 6) * u - Math.sin(g * 6) * v, z + Math.sin(g * 6) * u + Math.cos(g * 6) * v]);
     Q.forEach((p, i) => { const n = Q[(i + 1) % 4], L = Math.hypot(n[0] - p[0], n[1] - p[1]); quad([[p[0], top, p[1]], [n[0], top, n[1]], [n[0], top + y, n[1]], [p[0], top + y, p[1]]], (n[1] - p[1]) / L, 0, -(n[0] - p[0]) / L, 0.2); });
     quad(Q.map((p) => [p[0], top + y, p[1]]), 0, 1, 0, 0.2);
   }
 }
      }
      if (!idx.length) return;
      if (doux) await O.util.pause();
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('aMur', new T.Float32BufferAttribute(mur, 4)); geo.setAttribute('aGraine', new T.Float32BufferAttribute(gra, 1)); geo.setAttribute('aStyle', new T.Float32BufferAttribute(sty, 4)); geo.setAttribute('aTeinte', new T.Float32BufferAttribute(tei, 3));
      geo.setIndex(idx);
      const murs = O.obj.couches(COUCHES);
      const m = new T.Mesh(geo, O.rendu.materiau({
 side: T.DoubleSide,
 uniforms: { tPres: { value: this.terrain.texPres }, uPres: { value: this.terrain.zonePres }, tMurs: murs.d, tMursN: murs.n, uMursOk: murs.ok },
 vertexShader: `attribute vec4 aMur,aStyle; attribute vec3 aTeinte; attribute float aGraine; varying vec3 vP,vN,vT; varying vec4 vM,vS; varying float vG;
   void main(){ vP=position; vN=normal; vM=aMur; vG=aGraine; vS=aStyle; vT=aTeinte; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: O.obj.GLSL + FRAG
      }));
      m.frustumCulled = false;
      this.groupe.add(m);
      this.mBat = m;
      m.visible = !this.sansBat;
    },

    dansContour(x, z, p) { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].z > z) !== (p[j].z > z) && x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) d = !d; return d; }
  });
})();
