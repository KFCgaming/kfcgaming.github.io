"use strict";
/* Fin de partie : replay du gâteau et affiche souvenir. */
let minuteurs = [];
function replay() {
  minuteurs.forEach(clearTimeout);
  Scene.vide();
  minuteurs = S.photos.map((p, i) => {
    Scene.arrive(p.id, i * 900);
    return setTimeout(() => Son.joue("pose"), i * 900 + 900);
  });
  $("plateauFin").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function affiche() {
  // Les images peuvent ne pas être décodées (après un replay, par exemple).
  await Promise.all(S.photos.map(p => { const i = new Image(); i.src = Reseau.imgs[p.id]; return i.decode().catch(() => {}); }));
  const gateau = document.createElement("canvas"); gateau.width = gateau.height = 1200;
  const champions = classement(S).filter(x => x.points).slice(0, 3), prix = titres(S);
  const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 1500 + (champions.length + prix.length) * 70;
  // Une arrivée passée affiche toutes les photos à leur place, même en plein replay.
  for (const p of S.photos) Scene.arrive(p.id, -5000);
  const c = cv.getContext("2d"), pseudoDe = id => S.players.find(p => p.id === id)?.name || "?";
  Scene.dessine(gateau, S, Reseau.imgs);
  await new Promise(r => setTimeout(r, 200));
  Scene.dessine(gateau, S, Reseau.imgs);
  c.fillStyle = "#2a0f4a"; c.fillRect(0, 0, cv.width, cv.height);
  c.textAlign = "center"; c.fillStyle = "#ffd84a"; c.font = "90px 'Lilita One', sans-serif"; c.fillText("Hear Me Out Cake", 600, 130);
  c.drawImage(gateau, 0, 180);
  let y = 1470;
  c.font = "46px 'Lilita One', sans-serif"; c.fillStyle = "#fff6e9";
  champions.forEach((x, i) => { c.fillText(`${["🥇", "🥈", "🥉"][i]} ${pseudoDe(x.id)} · ${x.points} pts`, 600, y); y += 70; });
  for (const t of prix) { c.fillText(`${t.emoji} ${t.titre} : ${pseudoDe(t.id)}`, 600, y); y += 70; }
  cv.toBlob(b => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `affiche-hmo-${S.code}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
