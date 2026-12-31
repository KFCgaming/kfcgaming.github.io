"use strict";
/* Décor plein écran (deux couleurs et des vermicelles géants), confettis et secousse à l'impact. */
const VERMICELLES = ["#ffcb2e", "#fff5e4", "#ff9fc2", "#24111f", "#8ff0c4"];
let ambianceActuelle = -1;
function ambiance(i) {
  if (i === ambianceActuelle) return;
  ambianceActuelle = i;
  const [, a, b] = FONDS[i] || FONDS[0], style = document.documentElement.style;
  style.setProperty("--a", a);
  style.setProperty("--b", b);
  // Surtout sur les bords, pour laisser le centre lisible.
  $("motifs").innerHTML = Array.from({ length: 22 }, (_, k) =>
    `<i style="left:${k % 2 ? 78 + k * 29 % 21 : k * 23 % 19}%;top:${(k * 41 + 5) % 97}%;rotate:${k * 67 % 180}deg;background:${VERMICELLES[k % 5]};animation-delay:${-k * .9}s"></i>`).join("");
}

const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function confettis(n = 70) {
  if (calme()) return;
  const boite = document.createElement("div");
  boite.className = "confettis";
  boite.innerHTML = Array.from({ length: n }, (_, k) =>
    `<i style="left:${Math.random() * 100}%;background:${VERMICELLES[k % 5]};animation-duration:${1.8 + Math.random() * 1.8}s;animation-delay:${Math.random() * .5}s;--dx:${(Math.random() * 40 - 20).toFixed(1)}vw"></i>`).join("");
  document.body.append(boite);
  setTimeout(() => boite.remove(), 4500);
}
function impact() {
  const e = $("plateauJeu");
  e.classList.remove("saute");
  relance(e, "secoue");
  eclats(e, "", 12, .58);
}
