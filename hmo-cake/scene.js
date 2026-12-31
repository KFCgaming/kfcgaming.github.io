"use strict";
/* Le gâteau est dessiné sur canvas ; les photos sont des éléments posés dessus, pour que les GIF restent animés.
   L'image à télécharger redessine tout sur le canvas. */
const GOUTS = [["Vanille", "#f7d58b", "#fff3cf"], ["Chocolat", "#6d3f26", "#3f2013"], ["Fraise", "#ff9dbb", "#ff4d84"], ["Pistache", "#b9de7c", "#7dae3f"], ["Myrtille", "#a58fff", "#5b3fc9"], ["Licorne", "#8fe3ff", "#ff6fc4"]];
const DECOS = [["🎊", "Vermicelles"], ["🍒", "Cerises"], ["🕯️", "Bougies"], ["🍓", "Fraises"], ["🤍", "Nature"]];
const FONDS = [["Soirée", "#2743e3", "#ff5a3c", "🎈"], ["Nuit étoilée", "#141a4d", "#2d3da6", "✨"], ["Pique-nique", "#0b7350", "#12935f", "🌼"], ["Synthwave", "#6a1bc4", "#e8347f", "🌴"], ["Tribunal", "#6b3219", "#b4551f", "⚖️"], ["Espace", "#1a1030", "#4a2391", "🪐"]];
const TIGES = ["Cure-dent", "Brochette", "Paille rayée", "Sucre d'orge", "Sabre laser", "Tige en or"];
const ANIMS = ["Chute", "Toupie", "Météore", "Rebond", "Fantôme", "Catapulte"];
const FORMES = ["Libre", "Ovale", "Cœur", "Étoile", "Hexagone"];

/* Contours en coordonnées 0..1, communs au CSS et au canvas. */
const POLY = {
  2: Array.from({ length: 48 }, (_, i) => { const t = i / 48 * 2 * Math.PI; return [.5 + 16 * Math.sin(t) ** 3 / 33, .45 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 31]; }),
  3: Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? .36 : .55; return [.5 + Math.cos(a) * k, .53 + Math.sin(a) * k]; }),
  4: [[.5, 0], [1, .25], [1, .75], [.5, 1], [0, .75], [0, .25]]
};
const decoupe = f => POLY[f] ? `clip-path:polygon(${POLY[f].map(([x, y]) => `${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`).join(",")})` : f === 1 ? "border-radius:50%" : "border-radius:8%";

/* Position de l'image dans son cadre (en fractions du cadre), pour un ratio de cadre r et d'image ri. */
function placement({ r = 1, ri = 1, z = 1, x = 0, y = 0 }) {
  const w = (ri > r ? ri / r : 1) * z, h = (ri > r ? 1 : r / ri) * z;
  const borne = (v, t) => Math.max(-(t - 1) / 2, Math.min((t - 1) / 2, v));
  return { w, h, l: (1 - w) / 2 + borne(x, w), t: (1 - h) / 2 + borne(y, h) };
}
function vignette(p, src) {
  const q = placement(p);
  return `<span class="vg" style="aspect-ratio:${p.r || 1};${decoupe(p.forme)}"><img src="${src}" alt="" draggable="false" style="left:${q.l * 100}%;top:${q.t * 100}%;width:${q.w * 100}%;height:${q.h * 100}%"></span>`;
}

const Scene = (() => {
  const images = new Map(), arrivees = new Map();
  const maintenant = () => performance["now"]();
  const image = url => { let i = images.get(url); if (!i) { i = new Image(); i.src = url; images.set(url, i); } return i; };
  const ovale = (c, x, y, rx, ry, fill) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = fill; c.fill(); };
  const degrade = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };

  function fond(c, [, a, b], t) {
    c.fillStyle = a; c.fillRect(0, 0, 800, 800);
    c.fillStyle = b; c.beginPath(); c.moveTo(480, 0); c.lineTo(800, 0); c.lineTo(800, 800); c.lineTo(320, 800); c.fill();
    for (let i = 0; i < 22; i++) {
      c.save(); c.translate(i % 2 ? 690 + i * 29 % 100 : i * 23 % 110, (i * 173 + 40) % 790); c.rotate(i * 1.7);
      c.fillStyle = ["#ffcb2e", "#fff5e4", "#ff9fc2", "#24111f", "#8ff0c4"][i % 5]; c.beginPath(); c.roundRect(-20, -6, 40, 12, 6); c.fill(); c.restore();
    }
    ovale(c, 400, 424, 352, 352, "#ffcb2e");
  }

  function support(c) {
    ovale(c, 400, 776, 190, 20, "#24111f33");
    c.fillStyle = "#e3cda9"; c.beginPath(); c.moveTo(340, 700); c.quadraticCurveTo(390, 742, 290, 772); c.lineTo(510, 772); c.quadraticCurveTo(410, 742, 460, 700); c.fill();
    ovale(c, 400, 712, 380, 90, "#e3cda9");
    ovale(c, 400, 698, 380, 90, "#fff5e4");
  }

  /* Aplats : une couleur, une ombre franche à droite, un reflet à gauche. */
  function etage(c, y, rx, haut, gout) {
    const ry = rx * .34, [, pate, glace] = GOUTS[gout] || GOUTS[0], licorne = gout === 5;
    ovale(c, 400, y + haut + 10, rx + 14, ry + 4, "#24111f2e");
    c.save();
    c.beginPath(); c.ellipse(400, y + haut, rx, ry, 0, 0, Math.PI); c.lineTo(400 - rx, y); c.lineTo(400 + rx, y); c.closePath(); c.clip();
    c.fillStyle = pate; c.fillRect(0, 0, 800, 800);
    c.strokeStyle = "#fff5e4"; c.lineWidth = 20; c.beginPath(); c.ellipse(400, y + haut * .6, rx + 4, ry, 0, 0, Math.PI); c.stroke();
    c.fillStyle = "#24111f24"; c.fillRect(400 + rx * .5, 0, rx, 800);
    c.fillStyle = "#ffffff4d"; c.fillRect(400 - rx * .84, 0, rx * .13, 800);
    c.restore();
    const nappe = licorne ? degrade(c, 400 - rx, 0, 400 + rx, 0, "#ff6fc4", "#a97bff", "#3fc4f5") : glace;
    c.fillStyle = nappe;
    for (let i = 0; i <= 12; i++) {
      const a = i * Math.PI / 12, x = 400 + Math.cos(a) * (rx - 17), yy = y + Math.sin(a) * ry;
      c.beginPath(); c.roundRect(x - 18, yy - 14, 36, 34 + i * 29 % 50, 18); c.fill();
    }
    ovale(c, 400, y + 7, rx, ry, nappe);
    ovale(c, 400, y + 7, rx, ry, "#24111f1f");
    ovale(c, 400, y, rx, ry, nappe);
    ovale(c, 400, y - 2, rx * .86, ry * .82, "#ffffff2e");
    for (let i = 0; i <= 16; i++) {
      const a = i * Math.PI / 16, x = 400 + Math.cos(a) * rx, yy = y + haut + Math.sin(a) * ry;
      ovale(c, x, yy, 24, 19, "#ffe2cf"); ovale(c, x, yy - 6, 18, 14, "#fff5e4"); ovale(c, x, yy - 14, 9, 8, "#fff");
    }
  }

  function decor(c, deco, y, rx, t) {
    const n = [130, 14, 10, 13, 0][deco] || 0;
    const liste = Array.from({ length: n }, (_, i) => {
      const a = deco ? i * 2 * Math.PI / n : i * 2.39996, k = deco ? .88 : Math.sqrt((i + .5) / n) * .92;
      return { i, x: 400 + Math.cos(a) * rx * k, y: y + Math.sin(a) * rx * .34 * k, a };
    }).sort((p, q) => p.y - q.y);
    for (const { i, x, y: yy, a } of liste) {
      c.save(); c.translate(x, yy);
      if (deco === 0) { c.rotate(a * 3); c.fillStyle = ["#ff4fb8", "#ffd84a", "#3f6df2", "#14c98a", "#fff"][i % 5]; c.beginPath(); c.roundRect(-8, -3, 16, 6, 3); c.fill(); }
      else if (deco === 1) { c.strokeStyle = "#3d7a2a"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(6, -34, 17, -38); c.stroke(); ovale(c, 0, -10, 15, 15, "#c4143c"); ovale(c, -5, -15, 5, 4, "#fff9"); }
      else if (deco === 2) {
 c.fillStyle = i % 2 ? "#ff9fcb" : "#7fd8f7"; c.fillRect(-5, -44, 10, 44); c.fillStyle = "#fff8"; c.fillRect(-2, -44, 3, 44);
 c.shadowColor = "#ffb41f"; c.shadowBlur = 24; ovale(c, 0, -55 + Math.sin(t / 110 + i) * 2, 7, 11, "#ffd84a");
      } else {
 c.fillStyle = "#e8263f"; c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-28, -14, -14, -36, 0, -28); c.bezierCurveTo(14, -36, 28, -14, 0, 6); c.fill();
        ovale(c, 0, -28, 11, 5, "#3f9b3a"); for (let k = -1; k < 2; k++) ovale(c, k * 7, -14 + Math.abs(k) * -4, 1.5, 2, "#ffe27a");
      }
      c.restore();
    }
  }

  /* Place de chaque photo : spirale de tournesol, stable quand d'autres arrivent. */
  function disposition(S) {
    const deux = S.gateau.etages > 1, y = deux ? 440 : 480, rx = deux ? 270 : 330, n = S.photos.length;
    const taille = Math.max(58, 160 * Math.min(1, Math.sqrt(8 / (n || 1))));
    return { y, rx, piques: S.photos.map((p, i) => {
      const k = n === 1 ? 0 : Math.sqrt((i * .618034 + .08) % 1) * .86, a = i * 2.39996 + 1;
      const q = Math.sqrt(p.r || 1);
      return { p, x: 400 + Math.cos(a) * rx * k, y: y + Math.sin(a) * rx * .34 * k, h: taille * (.7 + (i % 3) * .2), w: taille * q, ht: taille / q };
    }).sort((a, b) => a.y - b.y) };
  }

  /* Décalage d'une pique pendant son arrivée (p va de 0 à 1). */
  function mouvement(anim, p) {
    const r = 1 - p, o = { x: 0, y: -r * r * 620, rot: 0, s: 1, a: 1 };
    if (anim === 1) { o.rot = r * 14; o.s = .3 + .7 * p; }
    if (anim === 2) { o.x = r * 520; o.rot = .6 * r; o.s = 1 + r; o.y = -r * 620; }
    if (anim === 3) o.y = -Math.abs(Math.cos(p * Math.PI * 3.5)) * r * 420;
    if (anim === 4) { o.y = -r * 90; o.x = Math.sin(p * 18) * r * 70; o.a = p; }
    if (anim === 5) { o.x = -r * 700; o.y = -Math.sin(p * Math.PI) * 360; o.rot = -r * 9; }
    return o;
  }
  const avance = (id, t) => arrivees.has(id) ? Math.min(1, (t - arrivees.get(id)) / 1300) : 1;
  const doree = p => p.votes && Object.values(p.votes).includes("pic");

  const COULEURS_TIGE = [["#f1d9a7"], ["#c99a5b"], ["#fff", "#3f6df2"], ["#fff", "#e0214f"], ["#c8ffdc"], ["#e9b93c"]];
  function contour(c, forme, w, h) {
    c.beginPath();
    if (POLY[forme]) POLY[forme].forEach(([x, y]) => c.lineTo((x - .5) * w, (y - .5) * h));
    else if (forme === 1) c.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
    else c.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * .08);
    c.closePath();
  }
  /* Version entièrement dessinée, pour les fichiers à télécharger (les GIF y sont figés). */
  function photosCanvas(c, piques, imgs) {
    for (const q of piques) {
      const [fonce, raye] = COULEURS_TIGE[q.p.tige] || COULEURS_TIGE[0];
      c.save(); c.translate(q.x, q.y); c.lineCap = "round"; c.lineWidth = 9; c.strokeStyle = fonce;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -q.h); c.stroke();
      if (raye) { c.strokeStyle = raye; c.setLineDash([9, 9]); c.stroke(); c.setLineDash([]); }
      c.translate(0, -q.h - q.ht / 2 + 4);
      c.shadowColor = "#0007"; c.shadowBlur = 14; contour(c, q.p.forme, q.w + 12, q.ht + 12); c.fillStyle = doree(q.p) ? "#ffc21f" : "#fff"; c.fill(); c.shadowBlur = 0;
      const img = image(imgs[q.p.id] || ""), m = placement(q.p);
      c.save(); contour(c, q.p.forme, q.w, q.ht); c.clip();
      if (img.complete && img.naturalWidth) c.drawImage(img, (m.l - .5) * q.w, (m.t - .5) * q.ht, m.w * q.w, m.h * q.ht);
      c.restore();
      c.restore();
    }
  }

  function dessine(canvas, S, imgs, t = maintenant(), avecPhotos = true) {
    const c = canvas.getContext("2d"), d = disposition(S);
    c.setTransform(canvas.width / 800, 0, 0, canvas.height / 800, 0, 0);
    // En direct, le décor est celui de la page ; il n'est dessiné que dans les fichiers à télécharger.
    if (avecPhotos) fond(c, FONDS[S.gateau.fond] || FONDS[0], t); else c.clearRect(0, 0, 800, 800);
    support(c);
    if (S.gateau.etages > 1) { etage(c, 560, 340, 115, S.gateau.gout); etage(c, d.y, d.rx, 105, S.gateau.gout); }
    else etage(c, d.y, d.rx, 185, S.gateau.gout);
    decor(c, S.gateau.deco, d.y, d.rx, t);
    if (avecPhotos) photosCanvas(c, d.piques, imgs);
    return d;
  }

  /* Affichage vivant : canvas + un élément par photo. */
  function affiche(plateau, S, imgs, t) {
    const d = dessine(plateau.querySelector("canvas"), S, imgs, t, false), calque = plateau.querySelector(".calque");
    plateau.piques ||= new Map();
    const vus = new Set();
    d.piques.forEach((q, rang) => {
      vus.add(q.p.id);
      let e = plateau.piques.get(q.p.id);
      const src = imgs[q.p.id] || "", cle = [src.length, q.p.forme, q.p.r, q.p.tige, q.p.nom, q.w | 0, doree(q.p)].join("|");
      if (!e) { e = document.createElement("div"); calque.append(e); plateau.piques.set(q.p.id, e); }
      if (e.cle !== cle) {
 e.cle = cle; e.className = "pique";
        e.innerHTML = `<i class="tige t${q.p.tige}" style="height:${q.h / 8}cqw"></i><button class="porte ${doree(q.p) ? "or" : ""}" data-voir="${q.p.id}" style="width:${q.w / 8}cqw;bottom:${(q.h - 4) / 8}cqw"><span style="${decoupe(q.p.forme)}">${vignette(q.p, src)}</span></button>`;
      }
      const av = avance(q.p.id, t), m = mouvement(q.p.anim, Math.max(0, av));
      e.style.left = q.x / 8 + "%"; e.style.top = q.y / 8 + "%"; e.style.zIndex = rang + 1;
      e.style.opacity = av < 0 ? 0 : m.a;
      e.style.transform = `translate(${m.x / 8}cqw, ${m.y / 8}cqw) rotate(${m.rot + Math.sin(t / 700 + q.x) * .025}rad) scale(${m.s})`;
      e.classList.toggle("feu", q.p.anim === 2 && av > 0 && av < 1);
    });
    for (const [id, e] of plateau.piques) if (!vus.has(id)) { e.remove(); plateau.piques.delete(id); }
  }

  return {
    dessine, affiche,
    arrive: (id, delai = 0) => arrivees.set(id, maintenant() + delai),
    vide: () => { images.clear(); arrivees.clear(); }
  };
})();
