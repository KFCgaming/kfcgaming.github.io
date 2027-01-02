// Casque VR (WebXR) : toute la chaîne de rendu est exécutée une fois par œil, à la définition du casque.
(function () {
  'use strict';
  const O = window.Orage;
  const T = window.THREE;
  const QUAL = { legere: 0.55, normale: 0.75, haute: 0.9, ultra: 1 };

  O.appVR = {
    async preparerVR(bouton) {
      let ok = false;
      try { ok = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { ok = false; }
      bouton.hidden = !ok;
      bouton.addEventListener('click', () => (this.vr ? this.vr.session.end() : this.entrerVR()));
    },

    async entrerVR() {
      try {
        const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
        const gl = this.rendu.getContext();
 await gl.makeXRCompatible();
        const couche = new XRWebGLLayer(session, gl, { antialias: false, depth: false, framebufferScaleFactor: QUAL[this.qualite] });
        session.updateRenderState({ baseLayer: couche, depthNear: 0.05, depthFar: 16000 });
 const ref = await session.requestReferenceSpace('local');
        const cible = new T.WebGLRenderTarget(couche.framebufferWidth, couche.framebufferHeight, { depthBuffer: false });
        cible.scissorTest = true;
        this.vr = { session, couche, ref, cible, tourne: 0, avant: {}, l: 0, h: 0, oeil: new T.Vector3(), rig: new T.Quaternion() };
        this.hab.vr = true;
        this.ouvrirPanneau(null);
        session.addEventListener('end', () => this.finVR());
        session.addEventListener('selectstart', () => this.declencher());
 document.body.classList.add('vr');
        const boucle = (t, f) => { if (!this.vr) return; session.requestAnimationFrame(boucle); this.image(t, f); };
        session.requestAnimationFrame(boucle);
      } catch (e) { this.signaler(O.t('La VR n\'a pas pu démarrer : {e}', { e: e.message })); }
    },

    finVR() {
      this.vr.cible.dispose();
      this.vr = null;
      this.hab.vr = false;
      this.cmds.vr = null;
      this.hab.camera.position.set(0, 0, 0);
      document.body.classList.remove('vr');
      this.taille();
      requestAnimationFrame((t) => this.image(t));
      this.relancer();
    },

    // Manettes du casque : gauche pour avancer, droite pour tourner par crans
    lireVR() {
      const v = this.vr, c = { x: 0, y: 0, gaz: 0, frein: 0 };
      for (const s of v.session.inputSources) {
        const g = s.gamepad; if (!g) continue;
        const ax = g.axes.length > 3 ? [g.axes[2], g.axes[3]] : [g.axes[0] || 0, g.axes[1] || 0], f = (a) => (Math.abs(a) < 0.18 ? 0 : a), grip = g.buttons[1] ? g.buttons[1].value : 0;
        if (s.handedness === 'left') { c.x = f(ax[0]); c.y = f(ax[1]); c.frein = Math.max(c.frein, grip); } else {
   c.gaz = Math.max(c.gaz, grip);
   const t = Math.abs(ax[0]) > 0.7 ? Math.sign(ax[0]) : 0;
          if (t && t !== v.tourne) this.lacet -= t * Math.PI / 6;
   v.tourne = t;
        }
 const a = g.buttons[4] && g.buttons[4].pressed;
        if (a && !v.avant[s.handedness]) this.choisirVue(O.VUES[(O.VUES.indexOf(this.vue) + 1) % O.VUES.length]);
        v.avant[s.handedness] = a;
      }
      // en voiture, pousser le stick gauche vers l'avant accélère aussi
      if (this.vue === 'voiture') { c.gaz = Math.max(c.gaz, -c.y); c.frein = Math.max(c.frein, c.y); }
      this.cmds.vr = c;
    },

    dessinerVR(frame) {
      const v = this.vr, pose = frame.getViewerPose(v.ref); if (!pose) return;
      const r = this.rendu, c = this.camera, h = this.hab.camera, base = c.position.clone(), q0 = c.quaternion.clone(), proj = c.projectionMatrix.clone();
      // la tête donne le regard ; le réglage de lacet ne fait que tourner le corps
      v.rig.setFromAxisAngle(new T.Vector3(0, 1, 0), this.lacet);
      if (this.conduite.actif) v.rig.premultiply(this.conduite.rot);
      r.setRenderTargetFramebuffer(v.cible, v.couche.framebuffer);
      for (const vue of pose.views) {
        const z = v.couche.getViewport(vue), o = vue.transform;
 if (v.l !== z.width || v.h !== z.height) { v.l = z.width; v.h = z.height; this.tailleRendu(z.width, z.height, 2 * Math.atan(1 / vue.projectionMatrix[5])); }
        v.oeil.set(o.position.x, o.position.y, o.position.z).applyQuaternion(v.rig);
 c.position.copy(base).add(v.oeil);
        c.quaternion.set(o.orientation.x, o.orientation.y, o.orientation.z, o.orientation.w).premultiply(v.rig);
        c.projectionMatrix.fromArray(vue.projectionMatrix); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
 c.updateMatrixWorld();
        h.position.copy(v.oeil); h.quaternion.copy(c.quaternion); h.projectionMatrix.fromArray(vue.projectionMatrix); h.projectionMatrixInverse.copy(h.projectionMatrix).invert(); h.updateMatrixWorld();
        v.cible.viewport.set(z.x, z.y, z.width, z.height); v.cible.scissor.copy(v.cible.viewport);
 this.dessiner(v.cible);
      }
      c.position.copy(base); c.quaternion.copy(q0); c.projectionMatrix.copy(proj); c.projectionMatrixInverse.copy(proj).invert(); c.updateMatrixWorld();
    }
  };
})();
