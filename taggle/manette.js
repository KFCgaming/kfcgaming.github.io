"use strict";
/* Manette : tout le jeu se pilote au stick ou à la croix. Les boutons du jeu restent les mêmes,
   on déplace seulement la sélection de l'un à l'autre. Boutons selon la norme des navigateurs :
   0 A/croix, 1 B/rond, 2 X/carré, 3 Y/triangle, 4-5 gâchettes hautes, 8 vue, 9 menu, 12-15 croix. */
const pad = { on: false, raf: 0, was: new Map(), dir: "", next: 0, wait: 0, phase: "", scope: null, seen: new Map(), stack: [], tap: -999, hit: -999, told: false };
const getPads = () => [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected);
const clock = () => Date.now();

document.body.insertAdjacentHTML("beforeend", `
  <div id="padHelp" aria-hidden="true"></div>
  <dialog id="dSure"><h2></h2><div class="row"><button class="btn alt" data-yes>Oui</button><button class="btn" data-no>Annuler</button></div></dialog>
  <dialog id="dKeys"><div class="dhead"><h2></h2><button class="chip" data-act="ok">C'est bon</button></div><p id="keysText"></p><div id="keys"></div></dialog>`);

/* Confirmation : la fenêtre du navigateur ne répond pas à la manette, on affiche la nôtre. */
let onSure = null;
function sure(text, yes) {
  if (!pad.on) { if (confirm(text)) yes(); return; }
  onSure = yes;
  $("dSure").querySelector("h2").textContent = text;
  $("dSure").showModal();
}
$("dSure").onclick = e => {
  const b = e.target.closest("button");
  if (!b) return;
  const yes = "yes" in b.dataset && onSure;
  $("dSure").close();
  if (yes) yes();
};

/* ---------- Clavier à l'écran ---------- */
const keys = { el: null, up: true };
const KEY_ROWS = ["1234567890", "azertyuiop", "qsdfghjklm", "wxcvbn'-,.", "éèêàçùô!?:"];
function openKeys(el) {
  const code = el.matches(".code");
  keys.el = el; keys.up = code || !el.value;
  $("dKeys").querySelector("h2").textContent = document.querySelector(`label[for="${el.id}"]`)?.textContent || "Écrire";
  $("keys").innerHTML = (code ? KEY_ROWS.slice(1, 4).map(r => r.replace(/[^a-z]/g, "")) : KEY_ROWS).map(r => [...r].map(c => `<button data-char="${esc(c)}"></button>`).join("")).join("")
    + (code ? "" : `<button class="wide" data-act="maj">Maj</button><button class="wide" data-act="space">Espace</button>`)
    + `<button class="wide" data-act="del">Effacer</button>` + (el.tagName === "TEXTAREA" ? `<button class="wide" data-act="line">Ligne suivante</button>` : "");
  drawKeys();
  $("dKeys").showModal();
}
function drawKeys() {
  $("keysText").textContent = keys.el.value.slice(-160) + "|";
  $("keys").querySelectorAll("[data-char]").forEach(b => { b.textContent = keys.up ? b.dataset.char.toUpperCase() : b.dataset.char; });
}
function typeKey(act, char = "") {
  const el = keys.el;
  if (!el) return;
  if (act === "ok") return $("dKeys").close();
  if (act === "maj") keys.up = !keys.up;
  else {
    const add = { space: " ", line: "\n" }[act] || char;
    if (act === "del") el.value = el.value.slice(0, -1);
    else if (!(el.maxLength > 0 && el.value.length >= el.maxLength)) el.value += keys.up ? add.toUpperCase() : add;
    keys.up = el.matches(".code") || !el.value || el.value.endsWith("\n");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  drawKeys();
}
$("dKeys").onclick = e => { const b = e.target.closest("button"); if (b) typeKey(b.dataset.act, b.dataset.char); };

/* ---------- Sélection ---------- */
// La fenêtre ouverte en dernier est au-dessus : c'est elle qui reçoit la manette.
for (const d of document.querySelectorAll("dialog")) new MutationObserver(() => {
  pad.stack = pad.stack.filter(x => x !== d);
  if (d.open) pad.stack.push(d);
}).observe(d, { attributes: true, attributeFilter: ["open"] });
const padScope = () => pad.stack.filter(d => d.open).at(-1) || ($("game").hidden ? $("home") : $("game"));
// Menu ouvert sur petit écran : il recouvre le jeu, la sélection reste dedans.
const padItems = scope => [...(scope === $("game") && $("nav").classList.contains("open") ? $("nav") : scope).querySelectorAll('button:not(:disabled), input:not([type="color"]), textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden"; });
/* L'écran est redessiné à chaque action : on retrouve le même bouton grâce à ses données. */
const padSign = e => e.id || JSON.stringify([e.dataset, Object.keys(e.dataset).length ? "" : e.textContent]);
const PAD_FIRST = ["#hand button.line", ".votes .yes", "#stage .target", '[data-do="ready"]', '[data-do="start"]', '[data-do="again"]', '[data-do="bot"]', ".reacts button"];
function padStart(scope) {
  const items = padItems(scope);
  if (scope === $("game")) for (const s of PAD_FIRST) { const e = items.find(x => x.matches(s)); if (e) return e; }
  if (scope === $("home")) return $("name").value ? $("create") : $("name");
  return items.find(e => !e.matches('[data-close], .coins, [data-act="ok"]')) || items[0];
}
function padFocus(e) {
  if (!e) return;
  e.focus({ preventScroll: true });
  e.scrollIntoView({ block: "center", inline: "center", behavior: calm.matches ? "auto" : "smooth" });
  pad.seen.set(pad.scope, padSign(e));
}
function padKeep() {
  const scope = padScope(), phase = V ? V.seq + V.phase : "";
  if (phase !== pad.phase) { // nouvelle étape : on se place sur l'action à faire, sans valider par réflexe
    pad.phase = phase; pad.wait = clock() + 450;
    pad.seen.delete($("game"));
    if (scope === $("game")) pad.scope = null;
  }
  if (scope !== pad.scope) {
    pad.scope = scope;
    if (!pad.seen.has(scope) || scope.tagName === "DIALOG") return padFocus(padStart(scope));
  }
  const at = document.activeElement;
  if (at && at !== scope && scope.contains(at) && !at.disabled && at.getClientRects().length) return;
  const sign = pad.seen.get(scope);
  padFocus(padItems(scope).find(e => padSign(e) === sign) || padStart(scope));
}
/* Le bouton le plus proche dans une direction. */
function padNear(from, dir, items) {
  const a = from.getBoundingClientRect(), flat = dir === "left" || dir === "right", back = dir === "left" || dir === "up";
  const [lo, hi, l2, h2] = flat ? ["left", "right", "top", "bottom"] : ["top", "bottom", "left", "right"];
  let best = null, top = Infinity;
  for (const e of items) {
    if (e === from) continue;
    const b = e.getBoundingClientRect(), size = Math.min(a[hi] - a[lo], b[hi] - b[lo]);
    const far = back ? a[lo] - b[hi] : b[lo] - a[hi];
    if (far < -size / 2) continue;
    const side = Math.max(0, b[l2] - a[h2], a[l2] - b[h2]), mid = Math.abs(b[l2] + b[h2] - a[l2] - a[h2]) / 2;
    const off = flat && side > 0 ? 1e4 : 0; // à gauche et à droite, la même ligne d'abord, le reste seulement s'il n'y a rien
    const score = Math.max(0, far) + side * 2 + mid * .3 + off;
    if (score < top) { top = score; best = e; }
  }
  return best;
}
function padScroll(y) {
  let e = document.activeElement;
  while (e && e !== document.body && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
  (e && e !== document.body ? e : document.scrollingElement).scrollBy(0, y);
}
function padMove(dir) {
  const from = document.activeElement, to = from && padNear(from, dir, padItems(pad.scope));
  if (to) { padFocus(to); tone(520, 0, .04, "sine", .05); }
  else if (dir === "up" || dir === "down") padScroll(dir === "up" ? -120 : 120);
}

/* ---------- Boutons ---------- */
function padTab(step) {
  const tabs = [...$("pTabs").children], i = tabs.findIndex(b => b.getAttribute("aria-pressed") === "true");
  tabs[(i + step + tabs.length) % tabs.length].click();
  const items = padItems($("pGrid"));
  padFocus(items.find(b => b.getAttribute("aria-pressed") === "true") || items[0]);
}
function padMenu() {
  if (pad.scope !== $("game")) return;
  if ($("bMenu").getClientRects().length && !$("nav").classList.contains("open")) $("bMenu").click();
  padFocus(padItems($("nav"))[0]);
}
function padPress(i) {
  const scope = pad.scope, at = document.activeElement, box = scope.tagName === "DIALOG", game = scope === $("game");
  if (scope === $("dKeys")) {
    if (i === 2) return typeKey("del");
    if (i === 3) return keys.el.matches(".code") ? undefined : typeKey("space");
    if (i === 9) return typeKey("ok");
  }
  if (i === 0) {
    if (clock() < pad.wait || clock() - pad.tap < 250) return;
    if (at.matches("input, textarea")) return openKeys(at);
    pad.hit = clock();
    at.click();
  }
  else if (i === 1) { if (box) scope.close(); else menu(false); }
  else if (i === 2) {
    if (scope === $("dCards")) scope.close();
    else if (scope === $("dPerso")) $("pBuy").querySelector("[data-buy]")?.click();
    else if (game && !$("bCards").hidden) $("bCards").click();
  }
  else if (i === 3 && game) { if (!voc.on) vocToggle(); else if (!V.spec) { vocMute(); toast(voc.mute ? "Micro coupé." : "Micro allumé."); } }
  else if ((i === 4 || i === 5) && scope === $("dPerso")) padTab(i === 4 ? -1 : 1);
  else if (i === 8 && !box) openRules();
  else if (i === 9) padMenu();
}
// Sur console, A peut aussi cliquer avec le curseur du navigateur : un appui ne doit compter qu'une fois.
addEventListener("pointerdown", () => { pad.tap = clock(); padOff(); }, true);
addEventListener("click", e => { if (e.isTrusted && clock() - pad.hit < 250) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

function padOff() { if (pad.on) { pad.on = false; document.body.classList.remove("pad"); } }
function padOn(p) {
  pad.on = true; pad.scope = null; pad.wait = 0;
  document.body.classList.add("pad");
  const ps = /054c|dualsense|dualshock|playstation|^wireless controller/i.test(p.id), [a, b, x, y] = ps ? ["✕", "○", "□", "△"] : ["A", "B", "X", "Y"];
  $("padHelp").innerHTML = [[a, "Valider"], [b, "Retour"], [x, "Mes cartes"], [y, "Vocal / micro"], [ps ? "Options" : "Menu", "Menu"]].map(([k, t]) => `<span><b>${k}</b>${t}</span>`).join("");
  loadSounds();
  if (!pad.told) {
    pad.told = true;
    toast(soundLocked() ? "Manette prête. Pour avoir le son, clique ou touche l'écran une fois." : "Manette prête.");
  }
}
function rumble() {
  if (pad.on) for (const p of getPads()) try { p.vibrationActuator?.playEffect?.("dual-rumble", { duration: 180, strongMagnitude: .5, weakMagnitude: .7 })?.catch?.(() => {}); } catch { /* manette sans vibration */ }
}

function padLoop() {
  const pads = getPads(), now = clock();
  pad.raf = pads.length ? requestAnimationFrame(padLoop) : 0;
  if (!pads.length) return padOff();
  let dir = "", scroll = 0;
  const hits = [];
  for (const p of pads) {
    const down = p.buttons.map(b => b.pressed), was = pad.was.get(p.index) || [], [x = 0, y = 0, , ry = 0] = p.axes;
    pad.was.set(p.index, down);
    const fresh = down.flatMap((d, i) => d && !was[i] ? [i] : []);
    const way = down[12] ? "up" : down[13] ? "down" : down[14] ? "left" : down[15] ? "right" : Math.hypot(x, y) < .55 ? "" : Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down";
    if (!pad.on) { // le premier appui réveille la manette, sans rien valider
      if (fresh.length || way && way !== pad.dir) { padOn(p); pad.dir = dir = way; pad.next = now + 400; }
      continue;
    }
    hits.push(...fresh.filter(i => i < 12)); dir ||= way;
    if (p.mapping === "standard" && Math.abs(ry) > .25) scroll = ry;
  }
  if (!pad.on) { pad.dir = dir; return; }
  padKeep();
  if (scroll) padScroll(scroll * 16);
  if (dir !== pad.dir) { pad.dir = dir; pad.next = now + 380; if (dir) padMove(dir); }
  else if (dir && now > pad.next) { pad.next = now + 130; padMove(dir); }
  for (const i of hits) { padPress(i); padKeep(); }
}
const padWatch = () => { if (!pad.raf && getPads().length) padLoop(); };
addEventListener("gamepadconnected", padWatch);
setInterval(padWatch, 1000);
