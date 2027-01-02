// Planche de bord vivante : compteurs et écran de navigation qui montre la vraie carte du lieu.
(function () {
  'use strict';
  const O = window.Orage;
  const { clamp } = O.util;
  const COUL = { motorway: '#e0904a', trunk: '#e0a04a', primary: '#e8c25a', secondary: '#cfd6dc', tertiary: '#b4bec6' };

  function cadrans(x, l, h, c) {
    const k = l / 1024, H = h / k;
    x.setTransform(k, 0, 0, k, 0, 0);
    x.fillStyle = '#020304'; x.fillRect(0, 0, 1024, H);
    for (const [cx, max, pas, t, v] of [[250, 220, 20, 'km/h', c.kmh], [774, 7, 1, '×1000 r/min', c.regime / 1000]]) {
      x.strokeStyle = '#1c2a36'; x.lineWidth = 8; x.beginPath(); x.arc(cx, 232, 188, 2.3, 7.13); x.stroke();
      if (pas === 1) { x.strokeStyle = '#a3261a'; x.beginPath(); x.arc(cx, 232, 188, 2.3 + 4.83 * 6 / 7, 7.13); x.stroke(); }
      x.fillStyle = '#dfe9f2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '500 27px sans-serif';
      const N = max / pas;
      for (let i = 0; i <= N * 2; i++) {
        const a = 2.3 + 4.83 * i / (N * 2), gros = i % 2 === 0;
 x.strokeStyle = gros ? '#e8f0f6' : '#6b7f90'; x.lineWidth = gros ? 4 : 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * 182, 232 + Math.sin(a) * 182); x.lineTo(cx + Math.cos(a) * (gros ? 160 : 170), 232 + Math.sin(a) * (gros ? 160 : 170)); x.stroke();
        if (gros) x.fillText(i / 2 * pas, cx + Math.cos(a) * 134, 232 + Math.sin(a) * 134);
      }
      x.fillStyle = '#7f93a5'; x.font = '20px sans-serif'; x.fillText(t, cx, 318);
      const a = 2.3 + 4.83 * clamp(v / max, 0, 1);
      x.strokeStyle = '#ff4a26'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, 232); x.lineTo(cx + Math.cos(a) * 158, 232 + Math.sin(a) * 158); x.stroke();
      x.fillStyle = '#15181b'; x.beginPath(); x.arc(cx, 232, 28, 0, 7); x.fill();
    }
    x.fillStyle = '#9fd0ff'; x.font = '500 64px sans-serif'; x.fillText(c.kmh, 512, 170);
    x.font = '500 34px sans-serif'; x.fillText(c.v < -0.3 ? 'R' : Math.abs(c.v) < 0.3 && !c.cmd.gaz ? 'P' : 'D' + c.rapport, 512, 236);
    x.fillStyle = '#8796a3'; x.font = '24px sans-serif'; x.fillText(Math.round(c.temp) + ' °C', 512, 290);
    if (c.phares) { x.fillStyle = '#4fd06a'; x.fillText('◐', 512, 336); }
    if (c.glisse > 0.3 || c.patine > 0.3) { x.fillStyle = '#ffb21a'; x.font = '500 30px sans-serif'; x.fillText('ESP', 512, 378); }
  }

  // Tracés préparés une fois par lieu, dessinés ensuite en quelques appels
  function preparer(q) {
    if (q.plan) return q.plan;
    const P = (q.plan = { bat: new Path2D(), eau: new Path2D(), rues: {}, source: q.groupe });
    const suivre = (p, l) => l.forEach((a, i) => (i ? p.lineTo(a.x, a.z) : p.moveTo(a.x, a.z)));
    for (const b of q.contours || []) { suivre(P.bat, b); P.bat.closePath(); }
    for (const e of q.eaux || []) for (const a of e) { suivre(P.eau, a); P.eau.closePath(); }
    for (const r of q.routes || []) { const k = (COUL[r.type] || (r.l > 3 ? '#8d99a3' : '#4b5a66')) + '|' + Math.max(1.5, r.l); suivre((P.rues[k] = P.rues[k] || new Path2D()), r.p); }
    return P;
  }

  function gps(x, l, h, q, c, lieu) {
    const P = preparer(q), e = 1.25 - 0.55 * clamp(Math.abs(c.v) / 30, 0, 1);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#121b23'; x.fillRect(0, 0, l, h);
    x.translate(l / 2, h * 0.68); x.scale(e, e); x.rotate(c.cap); x.translate(-c.x, -c.z);
    x.fillStyle = '#17415f'; x.fill(P.eau, 'evenodd');
    x.fillStyle = '#22303b'; x.fill(P.bat);
    x.lineCap = x.lineJoin = 'round';
    const rues = Object.entries(P.rues).sort((a, b) => a[0].split('|')[1] - b[0].split('|')[1]);
    for (const [k, p] of rues) { const [co, la] = k.split('|'); x.strokeStyle = '#0c1218'; x.lineWidth = +la + 3; x.stroke(p); x.strokeStyle = co; x.lineWidth = +la; x.stroke(p); }
    // rue où l'on roule
    let m = null;
    for (const r of q.routes || []) { if (r.l <= 3 || !r.pts) continue; for (let i = 0; i < r.pts.length; i += 2) { const d = (r.pts[i].x - c.x) ** 2 + (r.pts[i].z - c.z) ** 2; if (!m || d < m.d) m = { d, r }; } }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.translate(l / 2, h * 0.68);
    x.fillStyle = 'rgba(70,160,255,.25)'; x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill();
    x.fillStyle = '#4aa3ff'; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -15); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.fill(); x.stroke();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = 'rgba(6,10,14,.85)'; x.fillRect(0, 0, l, 36); x.fillRect(0, h - 30, l, 30);
    x.fillStyle = '#eef4f8'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = '600 18px sans-serif'; x.fillText(((m && m.d < 400 && m.r.nom) || lieu.nom).slice(0, 34), 12, 19);
    x.textAlign = 'right'; x.font = '16px sans-serif'; x.fillText(new Date().toLocaleTimeString(O.langue.region, { hour: '2-digit', minute: '2-digit' }), l - 12, 19);
    x.fillStyle = '#9fb0bc'; x.font = '13px sans-serif'; x.textAlign = 'left'; x.fillText(lieu.nom.slice(0, 26), 12, h - 15); x.textAlign = 'right'; x.fillText('© OpenStreetMap', l - 12, h - 15);
  }

  O.bord = { cadrans, gps };
})();
