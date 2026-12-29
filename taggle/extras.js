"use strict";
/* Paris, émotes, mode télé, coffres surprise et code de sauvegarde. */

/* ---------- Paris ----------
   On mise pendant l'attaque et la réplique. Le vote du parieur ne compte pas dans son propre pari. */
const STAKES = [10, 20, 50];
const BETS = { bide: "Bide", passe: "Ça passe", super: "Super-Taggle" };
let stake = 10;
const jury = (s, id) => s.players.filter(p => !p.out && p.id !== s.def && p.id !== id && (s.mode !== "tournoi" || p.id !== s.atk));
const odds = (k, n) => k === "super" ? Math.min(6, 1.5 + n * .5) : k === "passe" ? 1.5 : n > 1 ? 3 : 2;
function betGain(s, id, bet) {
  const j = jury(s, id), y = j.filter(p => p.vote).length;
  const real = j.length && y === j.length ? "super" : y * 2 >= j.length ? "passe" : "bide";
  return bet.k === real ? Math.round(bet.n * (odds(bet.k, j.length) - 1)) : -bet.n;
}
const signed = n => (n < 0 ? "−" : "+") + Math.abs(n);
function betView(s) {
  if (purse.coins < STAKES[0]) return `<p>Il te faut ${STAKES[0]} points pour parier.</p>`;
  const n = jury(s, s.me).length, who = s.players.find(p => p.id === s.def), mine = s.myBet;
  return `<div class="bets"><p><b>Parie sur la réplique de ${esc(who.name)}</b> Tu as ${plural(purse.coins, "point")}.</p>
    ${pills("stake", STAKES.filter(x => x <= purse.coins).map(x => [x, `Miser ${x}`]), mine ? mine.n : Math.min(stake, purse.coins), "Mise")}
    <div class="betrow">${Object.entries(BETS).filter(([k]) => k !== "passe" || n > 1).map(([k, t]) => `<button class="btn ${mine && mine.k === k ? "alt" : ""}" data-do="bet" data-v="${k}" aria-pressed="${!!mine && mine.k === k}">${t}<small>${mine && mine.k === k ? "Misé" : "× " + fmt(odds(k, n))}</small></button>`).join("")}</div></div>`;
}
function betResults(s) {
  if (!s.bets || !s.bets.length) return "";
  return `<p class="betline"><b>Paris</b> ${s.bets.map(b => `${esc(s.players.find(p => p.id === b.id)?.name || "")} ${signed(betGain(s, b.id, b))}`).join(", ")}</p>`;
}
function setStake(n) {
  stake = n;
  if (V.myBet) send({ t: "bet", k: V.myBet.k, n }); else render();
}
function placeBet(k) {
  const n = V.myBet ? V.myBet.n : STAKES.filter(x => x <= Math.min(stake, purse.coins)).at(-1);
  sfx.pop();
  send({ t: "bet", k: V.myBet && V.myBet.k === k ? "" : k, n }); // un second appui annule
}
/* Une seule fois par verdict, même si la page est rechargée. */
function settle(s) {
  const key = s.gid + "-" + s.nv;
  if (s.phase !== "result" || !s.myBet || purse.bet === key) return;
  const g = betGain(s, s.me, s.myBet);
  purse.bet = key; purse.coins = Math.max(0, purse.coins + g);
  savePurse(); showPurse();
  toast(g > 0 ? `Pari gagné : ${signed(g)} points` : `Pari perdu : ${signed(g)} points`);
}

/* ---------- Émotes ---------- */
const EMOTES = { danse: ["🕺", "Danser"], rire: ["🤣", "Rire"], pleure: ["😭", "Pleurer"], doigt: ["🖕", "Faire un doigt"], bisou: ["😘", "Envoyer un bisou"], dodo: ["😴", "S'endormir"] };
const emoting = new Map();
function drawEmotes() {
  for (const e of document.querySelectorAll("#game [data-who]")) {
    const k = emoting.get(e.dataset.who)?.k, old = e.dataset.emo || "";
    if (k === old || !k && !old) continue;
    if (old) { e.classList.remove("emo", "emo-" + old); e.querySelector(".emo-b")?.remove(); delete e.dataset.emo; }
    if (k) { e.dataset.emo = k; e.classList.add("emo", "emo-" + k); e.insertAdjacentHTML("beforeend", `<span class="emo-b">${EMOTES[k][0]}</span>`); }
  }
}
function showEmote(id, k) {
  if (!Object.hasOwn(EMOTES, k)) return;
  clearTimeout(emoting.get(id)?.timer);
  emoting.set(id, { k, timer: setTimeout(() => { emoting.delete(id); drawEmotes(); }, 2800) });
  drawEmotes();
  if (k === "pleure") [0, .25, .5].forEach(t => tone(620 - t * 300, t, .22, "sine", .08, 380 - t * 200));
  else play({ danse: "ressort", rire: "toon", doigt: "prout1", bisou: "bisou", dodo: "disparait" }[k], .25);
}
const emoMenu = open => { $("emotes").hidden = !open; $("bEmo").setAttribute("aria-expanded", open); };
$("emotes").innerHTML = Object.entries(EMOTES).map(([k, [e, t]]) => `<button data-emote="${k}" aria-label="${t}">${e}</button>`).join("");
document.addEventListener("click", e => {
  const b = e.target.closest("[data-emote]");
  if (b) send({ t: "emote", k: b.dataset.emote });
  emoMenu(!!e.target.closest("#bEmo") && $("emotes").hidden);
});

/* ---------- Mode télé : un spectateur en très grand, sans bouton de jeu ---------- */
let tvOn = false;
function setTv(on) {
  if (tvOn === on) return;
  tvOn = on; document.body.classList.toggle("tv", on);
  try { (on ? document.documentElement.requestFullscreen?.() : document.fullscreenElement && document.exitFullscreen())?.catch?.(() => {}); } catch { /* plein écran refusé : la page suffit */ }
}
function openTv(code) {
  if (peer || V) leave();
  setTv(true);
  return join(code, "Télé", av, true);
}
function tvLobby(s) {
  return `<div class="tvlobby"><h2>Prenez vos téléphones</h2><p>Va sur <b>${esc(location.host + location.pathname.replace(/index\.html$/, ""))}</b> et entre ce code</p>
    <div class="bigcode">${s.code}</div>
    <div class="crew">${s.players.map(p => `<div class="p">${pic(p)}${esc(p.name)}${badge(p)}</div>`).join("")}</div>
    <p>${s.issue ? esc(s.issue) : "L'hôte peut lancer la partie depuis son téléphone."}</p></div>`;
}
$("bTv").onclick = () => { $("tvMsg").textContent = ""; $("dTv").showModal(); };
$("tvForm").onsubmit = e => {
  e.preventDefault();
  const c = $("tvCode").value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(c)) { $("tvMsg").textContent = "Le code du salon contient 4 lettres."; return; }
  $("dTv").close(); openTv(c);
};

/* ---------- Coffres surprise : jamais de doublon, les pièces chères sont plus rares ---------- */
const CHEST = 100, RARITY = { 50: ["Commun", 50], 120: ["Rare", 30], 250: ["Épique", 15], 500: ["Légendaire", 5] };
const chestPool = () => Object.entries(PARTS).flatMap(([k, l]) => l.map((p, i) => ({ k, i, p }))).filter(x => x.p[4] && allowed(x.p) && !owned(x.k, x.i));
let prize = null;
function openChest() {
  const pool = chestPool();
  if (!pool.length || purse.coins < CHEST) return null;
  // On tire d'abord la rareté, puis une pièce au hasard dedans.
  const tiers = Object.keys(RARITY).filter(r => pool.some(x => x.p[4] === +r));
  let roll = Math.random() * tiers.reduce((n, r) => n + RARITY[r][1], 0);
  const tier = tiers.find(r => (roll -= RARITY[r][1]) < 0) || tiers[0];
  prize = pickOne(pool.filter(x => x.p[4] === +tier));
  purse.coins -= CHEST; purse.own.push(prize.k + prize.i); bump("chests");
  const won = claimDefis();
  savePurse(); showPurse(); showChest(won);
  return prize;
}
function showChest(won) {
  const { k, i, p } = prize, more = chestPool().length && purse.coins >= CHEST;
  $("chestBox").innerHTML = `<div class="chest" aria-hidden="true"><svg viewBox="0 0 120 100"><path class="lid" d="M12 46V34a24 24 0 0 1 24-24h48a24 24 0 0 1 24 24v12Z" fill="var(--tomato)"/><path d="M12 48h96v40a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8Z" fill="var(--cobalt)"/><rect x="50" y="38" width="20" height="24" rx="5" fill="var(--sun)"/></svg></div>
    <div class="prize"><div class="prizeface">${face({ ...av, [k]: i })}</div><h3 class="display">${esc(p[0])}</h3><p>${RARITY[p[4]]?.[0] || "Rare"}, valeur ${p[4]} points${won.length ? `. Défi « ${esc(won[0][1])} » réussi : +${won[0][5]}` : ""}</p>
    <div class="row"><button class="btn alt" data-wear>Le porter</button><button class="btn" data-chest ${more ? "" : "disabled"}>Encore un, ${CHEST} pts</button></div></div>`;
  if (!$("dChest").open) $("dChest").showModal();
  [220, 260, 310, 370].forEach((f, n) => tone(f, n * .16, .1, "square", .05));
  play("magie", .45, .75);
}

/* ---------- Code de sauvegarde ---------- */
const checksum = t => [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(36);
function saveCode() {
  const own = {};
  for (const x of purse.own) own[x[0]] = (own[x[0]] || 0n) | 1n << BigInt(x.slice(1));
  for (const k in own) own[k] = own[k].toString(16);
  const bytes = new TextEncoder().encode(JSON.stringify({ c: purse.coins, o: own, d: purse.done, s: purse.stats, j: purse.day, t: purse.title, a: av, n: $("name").value.trim() }));
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `TAGGLE.${body}.${checksum(body)}`;
}
/* Rend le contenu du code, ou null s'il est abîmé. */
function readCode(text) {
  try {
    const [head, body, sum] = text.replace(/\s/g, "").split(".");
    if (head !== "TAGGLE" || checksum(body) !== sum) return null;
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
    const own = [];
    for (const k in PARTS) if (/^[0-9a-f]+$/.test(d.o?.[k] || "")) { const bits = BigInt("0x" + d.o[k]); PARTS[k].forEach((p, i) => { if (p[4] && bits >> BigInt(i) & 1n) own.push(k + i); }); }
    const stats = {};
    for (const k in d.s) if (Number.isFinite(d.s[k])) stats[k] = d.s[k];
    return { coins: Math.max(0, Math.floor(+d.c || 0)), own, stats, done: DEFIS.map(x => x[0]).filter(x => d.d?.includes(x)), day: String(d.j || ""), title: TITRES.includes(d.t) ? d.t : "", av: cleanAv(d.a), name: String(d.n || "").slice(0, 14) };
  } catch { return null; }
}
function restoreCode(text) {
  const d = readCode(text);
  if (!d) return false;
  const { av: look, name, ...rest } = d;
  Object.assign(purse, rest); savePurse(); showPurse();
  setLook(look);
  if (name) $("name").value = localStorage.taggleName = name;
  shareBadge();
  return true;
}
$("copySave").onclick = async () => {
  try { await navigator.clipboard.writeText($("saveOut").value); toast("Code copié. Garde-le dans tes messages ou tes notes."); }
  catch { $("saveOut").select(); toast("Copie impossible : sélectionne le code à la main."); }
};
$("useSave").onclick = () => {
  const t = $("saveIn").value;
  if (!readCode(t)) { $("saveMsg").textContent = "Ce code est incomplet ou abîmé. Copie-le en entier."; return; }
  sure("Remplacer les points, les achats et le perso de cet appareil par ceux du code ?", () => { restoreCode(t); $("dSave").close(); toast("Progression retrouvée."); });
};

document.addEventListener("click", e => {
  if (e.target.closest("[data-chest]")) openChest();
  if (e.target.closest("[data-wear]") && prize) { setLook({ ...av, [prize.k]: prize.i }); $("dChest").close(); toast(`${prize.p[0]} est sur ton perso.`); }
  if (e.target.closest("[data-save]")) { $("saveOut").value = saveCode(); $("saveIn").value = ""; $("saveMsg").textContent = ""; $("dSave").showModal(); }
  const t = e.target.closest("[data-title]");
  if (t) { purse.title = t.dataset.title; savePurse(); showPurse(); shareBadge(); }
});
