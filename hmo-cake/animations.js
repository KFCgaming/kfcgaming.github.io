"use strict";
/* Animations du jeu. Toutes respectent le réglage « réduire les animations » de l'appareil. */
function relance(e, classe) {
  if (!e) return;
  e.classList.remove(classe);
  void e.offsetWidth;
  e.classList.add(classe);
}

/* Projette des emojis, ou des vermicelles si aucun n'est donné, depuis un élément. */
function eclats(source, emoji = "", n = 12, bas = .5) {
  if (calme() || !source?.offsetParent) return;
  const r = source.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * bas, portee = Math.max(90, r.width * .45);
  for (let k = 0; k < n; k++) {
    const e = document.createElement("b"), a = -Math.PI * (.08 + .84 * Math.random()), d = portee * (.5 + Math.random() * .7);
    e.className = emoji ? "eclat" : "eclat miette";
    e.textContent = emoji;
    if (!emoji) e.style.background = VERMICELLES[k % VERMICELLES.length];
    e.style.left = x + "px"; e.style.top = y + "px";
    document.body.append(e);
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d, tour = Math.random() * 540 - 270;
    e.animate([
      { transform: "translate(-50%, -50%) scale(.3)" },
      { transform: `translate(${dx}px, ${dy}px) rotate(${tour * .6}deg) scale(1.1)`, offset: .45, easing: "ease-in" },
      { transform: `translate(${dx * 1.25}px, ${dy + 260}px) rotate(${tour}deg) scale(.8)`, opacity: 0 }
    ], { duration: 900 + Math.random() * 500, easing: "ease-out" }).onfinish = () => e.remove();
  }
}

function flammes() {
  if (calme()) return;
  const d = document.createElement("div");
  d.className = "brasier";
  d.innerHTML = Array.from({ length: 9 }, (_, k) => `<i style="left:${k * 11.5}%;animation-delay:${(k * 7 % 5) * .09}s;font-size:${70 + k * 37 % 80}px">🔥</i>`).join("");
  document.body.append(d);
  setTimeout(() => d.remove(), 2300);
}

/* Les scores du podium défilent quand la marche apparaît. */
function compteurs() {
  if (calme()) return;
  for (const e of document.querySelectorAll("#podiums .marche i")) {
    const [, total, unite] = e.textContent.match(/^(\d+)(.*)$/) || [];
    if (!total) continue;
    const place = e.parentNode.classList, debut = performance["now"]() + (place.contains("m1") ? 4300 : place.contains("m2") ? 2300 : 800);
    e.textContent = "0" + unite;
    requestAnimationFrame(function pas(t) {
      if (!e.isConnected) return;
      const p = Math.max(0, Math.min(1, (t - debut) / 900));
      e.textContent = Math.round(total * (1 - (1 - p) ** 3)) + unite;
      if (p < 1) requestAnimationFrame(pas);
    });
  }
}
