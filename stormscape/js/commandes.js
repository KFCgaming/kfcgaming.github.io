// Commandes : clavier, souris, écran tactile et manette ramenés aux mêmes ordres.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp } = O.util;
  const $ = (id) => document.getElementById(id);
  const VUES = ['rue', 'voiture', 'tente', 'fenetre', 'survol'];
  const zone = (v, mort) => { const a = Math.abs(v); return a < mort ? 0 : Math.sign(v) * (a - mort) / (1 - mort); };

  class Commandes {
    constructor(app) {
      this.app = app;
      this.touches = new Set();
      this.stick = { x: 0, y: 0 };
      this.pedales = { gaz: 0, frein: 0, gauche: 0, droite: 0 };
      this.vr = null;
      this.avant = [];
      this.repet = 0;
      this.souris();
      this.clavier();
      this.tactile();
      addEventListener('gamepadconnected', () => app.signaler(O.t('Manette détectée.')));
    }

    vider() { this.touches.clear(); this.stick.x = this.stick.y = 0; for (const k in this.pedales) this.pedales[k] = 0; }

    // ---------- Souris et doigts sur l'image ----------
    souris() {
      const a = this.app, v = $('vue'), doigts = new Map();
      let ecart = 0;
      v.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('tactile'); v.setPointerCapture(e.pointerId); doigts.set(e.pointerId, e); v.focus(); ecart = 0; });
      v.addEventListener('pointermove', (e) => {
 const d = doigts.get(e.pointerId); if (!d) return;
        if (doigts.size === 1) { const k = (a.camera.fov * O.util.RAD) / innerHeight; a.regarder((e.clientX - d.clientX) * k, (e.clientY - d.clientY) * k); }
        doigts.set(e.pointerId, e);
        if (doigts.size === 2) { const [p, q] = [...doigts.values()], l = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); if (ecart) a.avancer((l - ecart) * 0.02); ecart = l; }
      });
      for (const n of ['pointerup', 'pointercancel']) v.addEventListener(n, (e) => { doigts.delete(e.pointerId); ecart = 0; });
      v.addEventListener('wheel', (e) => { e.preventDefault(); a.avancer(-Math.sign(e.deltaY)); }, { passive: false });
    }

    clavier() {
      addEventListener('keydown', (e) => {
        const a = this.app;
 if (e.code === 'Escape' && !a.carte.ouverte && !$('credits').open) a.ouvrirPanneau(null);
 if (a.carte.ouverte || $('credits').open || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
        if (/BUTTON|^A$/.test(e.target.tagName) && /Space|Enter/.test(e.code)) return;
 if (!e.repeat) {
   if (e.code === 'KeyH') a.masquer(!document.body.classList.contains('nu'));
   if (e.code === 'KeyL') a.basculer('phares');
 }
        if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
        this.touches.add(e.code);
      });
      addEventListener('keyup', (e) => this.touches.delete(e.code));
      addEventListener('blur', () => this.vider());
    }

    // ---------- Commandes dessinées à l'écran ----------
    tactile() {
      if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('tactile');
      const rond = $('stick'), bouton = rond.firstElementChild;
      let id = null;
      const placer = (e) => {
        const r = rond.getBoundingClientRect(), R = r.width / 2;
        let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
        const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        this.stick.x = x; this.stick.y = y;
        bouton.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
      };
      const lacher = () => { id = null; this.stick.x = this.stick.y = 0; bouton.style.transform = ''; };
      rond.addEventListener('pointerdown', (e) => { id = e.pointerId; rond.setPointerCapture(id); placer(e); });
      rond.addEventListener('pointermove', (e) => { if (e.pointerId === id) placer(e); });
      rond.addEventListener('pointerup', lacher); rond.addEventListener('pointercancel', lacher);
      document.querySelectorAll('[data-pedale]').forEach((b) => {
        const k = b.dataset.pedale, met = (v) => { this.pedales[k] = v; b.classList.toggle('appui', v > 0); };
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); met(1); });
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => met(0));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }

    // ---------- Manette ----------
    manette(dt) {
      const r = { x: 0, y: 0, gaz: 0, frein: 0, main: 0 };
      if (!navigator.getGamepads) return r;
      const g = [...navigator.getGamepads()].find((m) => m && m.connected && m.mapping === 'standard');
      if (!g) { this.avant = []; return r; }
      const a = this.app, b = g.buttons.map((x) => x.value || (x.pressed ? 1 : 0)), neuf = (i) => b[i] > 0.5 && !(this.avant[i] > 0.5);
      const menu = a.panneau || a.carte.ouverte || $('credits').open || !$('accueil').hidden;
      if (menu) this.naviguer(b, neuf, g.axes, dt);
      else {
        r.x = zone(g.axes[0] || 0, 0.16); r.y = zone(g.axes[1] || 0, 0.16);
        const lx = zone(g.axes[2] || 0, 0.16), ly = zone(g.axes[3] || 0, 0.16);
        if (lx || ly) a.regarder(-lx * Math.abs(lx) * 2.6 * dt, -ly * Math.abs(ly) * 1.9 * dt);
        r.frein = b[6] || 0; r.gaz = b[7] || 0; r.main = b[1] || 0;
        if (neuf(4) || neuf(5)) a.choisirVue(VUES[(VUES.indexOf(a.vue) + (neuf(5) ? 1 : VUES.length - 1)) % VUES.length]);
        if (neuf(0)) a.declencher();
        if (neuf(2)) a.basculer('essuie');
 if (neuf(3)) a.basculer('phares');
        if (neuf(11)) a.recentrer();
        if (neuf(8)) a.masquer(!document.body.classList.contains('nu'));
        if (neuf(9)) { a.masquer(false); a.ouvrirPanneau('lieu'); this.viser(0); }
      }
      this.avant = b;
      return r;
    }

    // Croix : passer d'un réglage à l'autre ; gauche et droite : changer sa valeur
    cibles() {
      const r = $('credits').open ? $('credits') : !$('accueil').hidden ? $('accueil') : this.app.carte.ouverte ? $('carte') : $('panneau');
      const l = [...r.querySelectorAll('button,input,select,a[href]')];
      if (r === $('panneau')) l.push(...document.querySelectorAll('#rail button'));
      return l.filter((e) => !e.disabled && e.type !== 'file' && e.offsetParent !== null);
    }
    viser(d) {
      const l = this.cibles(), i = l.indexOf(document.activeElement);
      const e = l[i < 0 || !d ? 0 : (i + d + l.length) % l.length];
      if (e) { e.focus(); e.scrollIntoView({ block: 'nearest' }); }
    }
    naviguer(b, neuf, axes, dt) {
      const a = this.app, v = (b[13] || axes[1] > 0.6 ? 1 : 0) - (b[12] || axes[1] < -0.6 ? 1 : 0), h = (b[15] || axes[0] > 0.6 ? 1 : 0) - (b[14] || axes[0] < -0.6 ? 1 : 0);
      this.repet -= dt;
      if (!v && !h) { this.repet = 0; this.tenu = false; } else if (this.repet <= 0) {
 this.repet = this.tenu ? 0.11 : 0.34; this.tenu = true;
        const e = document.activeElement;
        if (h && e && e.type === 'range') { e.value = +e.value + h * Math.max(+e.step || 1, (e.max - e.min) / 40); e.dispatchEvent(new Event('input', { bubbles: true })); } else if (h && e && e.tagName === 'SELECT') { e.selectedIndex = clamp(e.selectedIndex + h, 0, e.options.length - 1); e.dispatchEvent(new Event('change', { bubbles: true })); } else this.viser(v || h);
      }
      if (neuf(0)) { const e = document.activeElement; if (!this.cibles().includes(e)) this.viser(0); else e.click(); }
      if (neuf(1) || neuf(9)) { if ($('credits').open) $('credits').close(); else if (a.carte.ouverte) a.carte.fermer(); else if ($('accueil').hidden) a.ouvrirPanneau(null); }
    }

    // Ordres de l'image en cours. avant/cote : marche ; volant : positif à droite
    lire(dt) {
      const k = (...n) => (n.some((x) => this.touches.has(x)) ? 1 : 0), m = this.manette(dt), p = this.pedales, v = this.vr || { x: 0, y: 0, gaz: 0, frein: 0 };
      const haut = k('KeyW', 'ArrowUp'), bas = k('KeyS', 'ArrowDown'), dr = k('KeyD', 'ArrowRight'), ga = k('KeyA', 'ArrowLeft');
      const c = (x, a, b) => clamp(x, a, b);
      return {
        avant: c(haut - bas - this.stick.y - m.y - v.y, -1, 1), cote: c(dr - ga + this.stick.x + m.x + v.x, -1, 1),
 monte: c(k('KeyE') - k('KeyQ') + m.gaz - m.frein, -1, 1), vite: k('ShiftLeft', 'ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.94 || this.avant[10] > 0.5,
        // au clavier on garde de la réserve ; Maj donne toute la puissance
        gaz: Math.max(haut * (k('ShiftLeft', 'ShiftRight') ? 1 : 0.62), m.gaz, p.gaz * 0.75, v.gaz), frein: Math.max(bas * 0.8, m.frein, p.frein * 0.8, v.frein),
        volant: c(dr - ga + m.x * Math.abs(m.x) + p.droite - p.gauche + v.x * Math.abs(v.x), -1, 1), main: Math.max(k('Space'), m.main)
      };
    }
  }

  O.Commandes = Commandes;
  O.VUES = VUES;
})();
