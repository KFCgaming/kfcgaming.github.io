// Outils communs : maths, hasard reproductible, projection cartographique, astronomie.
// Repère local : x = est, y = haut, z = sud, en mètres, centré sur le lieu choisi.
(function () {
  'use strict';
  const O = (window.Orage = window.Orage || {});
  const RAD = Math.PI / 180;
  const CIRC = 40075016.686;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function hasard(graine) {
    let s = graine >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function bruit2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return lerp(
      lerp(hash2(xi, yi), hash2(xi + 1, yi), u),
      lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u),
      v
    );
  }

  function fbm(x, y, octaves) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < octaves; i++) {
      s += a * bruit2(x, y);
      n += a;
      a *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 9.7;
    }
    return s / n;
  }

  // Projection Web Mercator, ramenée en mètres réels à la latitude du lieu
  class Projection {
    constructor(lat, lon) {
      this.lat = lat;
      this.lon = lon;
      this.echelle = CIRC * Math.cos(lat * RAD);
      this.cx = Projection.fx(lon);
      this.cy = Projection.fy(lat);
    }
    static fx(lon) { return (lon + 180) / 360; }
    static fy(lat) {
      const s = Math.sin(clamp(lat, -85, 85) * RAD);
      return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
    }
    versLocal(lat, lon) {
      let dx = Projection.fx(lon) - this.cx;
      if (dx > 0.5) dx -= 1;
      if (dx < -0.5) dx += 1;
      return { x: dx * this.echelle, z: (Projection.fy(lat) - this.cy) * this.echelle };
    }
    versGeo(x, z) {
      const X = this.cx + x / this.echelle, Y = this.cy + z / this.echelle;
      return { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) / RAD), lon: ((X * 360 - 180 + 540) % 360) - 180 };
    }
    // Carré de n × n tuiles centré au mieux sur le lieu
    grille(zoom, n) {
      const t = Math.pow(2, zoom);
      const x0 = Math.round(this.cx * t - n / 2);
      const y0 = Math.round(this.cy * t - n / 2);
      const taille = this.echelle / t;
      return {
        zoom, n, x0, y0, total: t, taille,
        cote: taille * n,
        minX: (x0 / t - this.cx) * this.echelle,
        minZ: (y0 / t - this.cy) * this.echelle
      };
    }
  }

  function croise(a, b, c, d) {
    const k = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
    return k(a, b, c) * k(a, b, d) < 0 && k(c, d, a) * k(c, d, b) < 0;
  }

  function jourJulien(date) { return date.getTime() / 86400000 + 2440587.5; }

  // Convertit une ascension droite et une déclinaison en direction locale
  function versDirection(ra, dec, d, lat, lon) {
    const gmst = (280.46061837 + 360.98564736629 * d) * RAD;
    const H = gmst + lon * RAD - ra;
    const f = lat * RAD;
    const est = -Math.cos(dec) * Math.sin(H);
    const nord = Math.sin(dec) * Math.cos(f) - Math.cos(dec) * Math.cos(H) * Math.sin(f);
    const haut = Math.sin(dec) * Math.sin(f) + Math.cos(dec) * Math.cos(H) * Math.cos(f);
    return { x: est, y: haut, z: -nord };
  }

  function astres(date, lat, lon) {
    const d = jourJulien(date) - 2451545;
    const eps = 23.439 * RAD;
    const g = (357.529 + 0.98560028 * d) * RAD;
    const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
    const soleil = versDirection(
      Math.atan2(Math.cos(eps) * Math.sin(L), Math.cos(L)),
      Math.asin(Math.sin(eps) * Math.sin(L)), d, lat, lon);

    const l0 = (218.316 + 13.176396 * d) * RAD;
    const m = (134.963 + 13.064993 * d) * RAD;
    const F = (93.272 + 13.22935 * d) * RAD;
    const lo = l0 + 6.289 * RAD * Math.sin(m);
    const la = 5.128 * RAD * Math.sin(F);
    const lune = versDirection(
      Math.atan2(Math.sin(lo) * Math.cos(eps) - Math.tan(la) * Math.sin(eps), Math.cos(lo)),
      Math.asin(Math.sin(la) * Math.cos(eps) + Math.cos(la) * Math.sin(eps) * Math.sin(lo)),
      d, lat, lon);
    const phase = (1 - Math.cos(lo - L)) / 2; // 0 = nouvelle lune, 1 = pleine lune
    return { soleil, lune, phase };
  }

  function chargerImage(url, delai) {
    return new Promise((ok, ko) => {
      const im = new Image();
      const t = setTimeout(() => { im.src = ''; ko(new Error('délai dépassé')); }, delai || 15000);
      im.crossOrigin = 'anonymous';
      im.onload = () => { clearTimeout(t); ok(im); };
      im.onerror = () => { clearTimeout(t); ko(new Error('image indisponible')); };
      im.src = url;
    });
  }

  async function chargerJSON(url, options, delai) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), delai || 15000);
    try {
      const r = await fetch(url, Object.assign({ signal: c.signal }, options || {}));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  // Rend la main au navigateur pour qu'il affiche une image entre deux calculs
  const pause = () => new Promise((r) => setTimeout(r, 14));

  // Un exemplaire de chaque matériau reste en mémoire : sinon son programme serait recompilé à chaque lieu
  const gardes = new Map();
  const jeter = (m) => { const k = m.fragmentShader + m.vertexShader; if (!gardes.has(k)) gardes.set(k, m); if (gardes.get(k) !== m) m.dispose(); };

  O.util = {
    pause, jeter,
    RAD, clamp, lerp, smooth, hasard, hash2, bruit2, fbm,
    Projection, croise, astres, chargerImage, chargerJSON
  };
})();
