"use strict";
/* Préparation d'une photo : formats libres, formes, et images animées (GIF, WebP, APNG) envoyées telles quelles. */
const RATIOS = [["Original", 0], ["1:1", 1], ["4:3", 4 / 3], ["3:4", 3 / 4], ["16:9", 16 / 9], ["9:16", 9 / 16]];
const POIDS_MAX = 4 * 1024 * 1024;
let prete = null, coupe = null;

async function estAnimee(f) {
  if (f.type === "image/gif") return true;
  const debut = new TextDecoder("latin1").decode(await f.slice(0, 4096).arrayBuffer());
  return (f.type === "image/webp" && debut.includes("ANIM")) || (f.type === "image/png" && debut.includes("acTL"));
}
const lit = f => new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = non; l.readAsDataURL(f); });

async function choisit(f) {
  if (!f) return;
  const animee = await estAnimee(f);
  if (animee && f.size > POIDS_MAX) return toast("Image animée trop lourde : 4 Mo maximum.");
  const src = await lit(f), img = new Image();
  img.onload = () => { if (!coupe) return; Object.assign(coupe, { img, src, animee, x: 0, y: 0, z: 1 }); $("zoom").value = 1; montreCoupe(); };
  img.onerror = () => toast("Cette image ne peut pas être lue.");
  img.src = src;
}
const reglage = () => {
  const ri = coupe.img.naturalWidth / coupe.img.naturalHeight, r = Math.max(.4, Math.min(2.5, coupe.ratio || ri));
  return { r, ri, z: coupe.z, x: coupe.x, y: coupe.y, forme: coupe.forme };
};
function montreCoupe() {
  if (!coupe.img) return;
  const p = reglage(), q = placement(p), zone = $("coupe");
  // On mémorise le décalage borné, sinon le doigt « accroche » au bord.
  coupe.x = q.l - (1 - q.w) / 2; coupe.y = q.t - (1 - q.h) / 2;
  zone.innerHTML = vignette(p, coupe.src);
  zone.style.width = `min(100%, ${Math.round(280 * Math.min(1.5, Math.max(.55, p.r)))}px)`;
}
function recadre() {
  ouvre(`<h2>Ton hear me out</h2>
    <label class="btn sec">📷 Choisir une image ou un GIF<input type="file" id="fichier" accept="image/*" hidden></label>
    <div id="coupe"><p>Photo, GIF ou WebP animé.<br>Fais glisser pour recadrer.</p></div>
    <input type="range" id="zoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom">
    <small>Format</small><div class="rangee">${RATIOS.map(([n], i) => `<button class="puce" data-ratio="${i}" aria-pressed="${i === 0}">${n}</button>`).join("")}</div>
    <small>Forme</small><div class="rangee">${FORMES.map((f, i) => `<button class="puce" data-forme="${i}" aria-pressed="${i === 0}">${f}</button>`).join("")}</div>
    <input id="nomPhoto" maxlength="30" placeholder="Qui est-ce ? (facultatif)"><button class="btn enorme" data-pret>Garder cette photo</button>`);
  coupe = { img: null, z: 1, x: 0, y: 0, forme: 0, ratio: 0 };
  const zone = $("coupe");
  $("fichier").onchange = e => choisit(e.target.files[0]);
  $("zoom").oninput = e => { coupe.z = +e.target.value; montreCoupe(); };
  let avant = null;
  zone.onpointerdown = e => { avant = [e.clientX, e.clientY]; zone.setPointerCapture(e.pointerId); };
  zone.onpointerup = zone.onpointercancel = () => { avant = null; };
  zone.onpointermove = e => {
    const v = zone.querySelector(".vg");
    if (!avant || !v) return;
    coupe.x += (e.clientX - avant[0]) / v.clientWidth; coupe.y += (e.clientY - avant[1]) / v.clientHeight;
    avant = [e.clientX, e.clientY]; montreCoupe();
  };
}
function choisitRatio(i) { coupe.ratio = RATIOS[i][1]; coupe.x = coupe.y = 0; montreCoupe(); }
function choisitForme(i) { coupe.forme = i; montreCoupe(); }

function gardePhoto() {
  if (!coupe.img) return toast("Choisis d'abord une image.");
  const p = { ...reglage(), nom: $("nomPhoto").value.trim() };
  if (coupe.animee) prete = { ...p, img: coupe.src };
  else {
    // Image fixe : on découpe et on réduit avant l'envoi.
    const cv = document.createElement("canvas"), q = placement(p);
    cv.width = Math.round(520 * Math.min(1, p.r)); cv.height = Math.round(cv.width / p.r);
    const c = cv.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(coupe.img, q.l * cv.width, q.t * cv.height, q.w * cv.width, q.h * cv.height);
    prete = { ...p, ri: p.r, z: 1, x: 0, y: 0, img: cv.toDataURL("image/jpeg", .82) };
  }
  ferme(); panneau();
}
