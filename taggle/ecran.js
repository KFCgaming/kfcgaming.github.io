"use strict";
/* L'affichage : transforme la vue V en écran. */

const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;
const ton = t => t ? ` <em class="ton">${esc(t)}</em>` : "";
const teamScore = (ps, t) => { const m = ps.filter(p => p.team === t), got = m.reduce((n, p) => n + p.got, 0), max = m.reduce((n, p) => n + p.max, 0); return { got, max, r: max ? got / max : 0 }; };
const ranking = s => s.players.filter(p => !p.out).sort((x, y) => (s.mode === "tournoi" ? (y.id === s.champ) - (x.id === s.champ) || y.lvl - x.lvl : 0) || ratio(y) - ratio(x) || y.sup - x.sup || y.got - x.got);
function headline(s, r) {
  if (s.mode === "equipes") {
    const [a, b] = [0, 1].map(t => teamScore(s.players, t).r);
    return a === b ? "Égalité parfaite" : `Les ${TEAMS[a > b ? 0 : 1]} l'emportent`;
  }
  return s.mode === "tournoi" && s.champ ? `${r[0].name} remporte le tournoi` : `${r[0].name} a le dernier mot`;
}

function cards(hand, type, playable, from = 0) {
  if (!hand) return "";
  return hand[type].map((c, ci) => `<article class="card ${type}" style="--n:${from + ci}"><h3>${type === "a" ? "Réflexion" : "Réplique"}</h3>${c.map((l, i) => playable
    ? `<button class="line ${l.u ? "used" : ""}" data-do="say" data-c="${ci}" data-i="${i}" ${l.u ? "disabled" : ""}>${esc(l.t)}${ton(l.ac)}</button>`
    : `<p class="line ${l.u ? "used" : ""}">${esc(l.t)}${ton(l.ac)}</p>`).join("")}</article>`).join("");
}
function duel(a, d) {
  const ph = V.phase, done = ph === "result", yes = done ? V.players.filter(p => p.vote) : [];
  const stamps = yes.map((p, i) => `<span class="stamp" style="--x:${(i * 37 + 4) % 72}%;--y:${(i * 29) % 62}%;--r:${(i % 2 ? 1 : -1) * (6 + i * 3 % 11)}deg;--d:${.3 + i * .16}s">Taggle</span>`).join("");
  return `<div class="duel">
    <div class="side ${ph !== "reply" ? "still" : ""}">
      ${V.l1 ? `<p class="bubble">${esc(V.l1)}${ton(V.a1)}</p>` : `<p class="bubble wait"><span class="dots">Cherche ses mots</span></p>`}
      ${pic(a, ph === "attack" ? "talk" : done && yes.length ? "shut" : "")}<p class="tag">${esc(a.name)}${badge(a)}</p>
    </div>
    <div class="side ${done ? "still" : ""}">
      ${V.l2 ? `<p class="bubble">${esc(V.l2)}${ton(V.a2)}</p>` : `<p class="bubble wait">${ph === "reply" ? '<span class="dots">Prépare sa réplique</span>' : "Attend l'attaque"}</p>`}
      ${stamps ? `<div class="stamps">${stamps}</div>` : ""}
      ${pic(d, ph === "reply" ? "talk" : "")}<p class="tag">${esc(d.name)}${badge(d)}</p>
    </div></div>`;
}
const pills = (what, list, cur, label) => `<div class="modes" role="group" aria-label="${label}">${list.map(([k, n]) => `<button data-do="${what}" data-v="${k}" aria-pressed="${k === cur}">${n}</button>`).join("")}</div>`;
const MODE_INFO = {
  libre: "Chacun vise qui il veut. Le meilleur ratio gagne.",
  equipes: "Vous attaquez l'équipe d'en face. Le meilleur ratio d'équipe gagne.",
  tournoi: "Duels à élimination : une attaque chacun, les autres votent. À partir de 4 joueurs, c'est mieux."
};

/* Le salon ne montre que l'essentiel : le code, les joueurs et le départ. Les réglages sont dans la fenêtre dSetup. */
function lobbyView(s) {
  if (tvOn) return tvLobby(s);
  const teams = s.mode === "equipes", full = s.players.length >= MAX;
  const one = p => `<div class="p">${pic(p)}${esc(p.name)}${badge(p)}${p.id === s.me ? `<button class="chip" data-do="look">Modifier</button>` : ""}${teams && (s.host || p.id === s.me) ? `<button class="chip" data-do="team" data-id="${p.id}" aria-label="Changer ${esc(p.name)} d'équipe">Changer</button>` : ""}${s.host && p.id !== s.me ? `<button class="chip" data-do="kick" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">Retirer</button>` : ""}</div>`;
  const free = (n, min) => '<div class="p ghost"><div class="pic"></div>Place libre</div>'.repeat(Math.max(0, min - n));
  const crew = teams
    ? [0, 1].map(t => { const m = s.players.filter(p => p.team === t); return `<section class="team"><h3 class="display">${TEAMS[t]}</h3><div class="crew">${m.map(one).join("")}${free(m.length, 2)}</div></section>`; }).join("")
    : `<div class="crew">${s.players.map(one).join("")}${free(s.players.length, MIN)}</div>`;
  const extras = [s.paris && "Paris", s.tones && "Accents"].filter(Boolean).join(", ") || "Aucun";
  const recap = [["Mode", GAME_MODES[s.mode]], ["Rythme", SPEEDS[s.speed][0] + (s.mode === "tournoi" ? "" : `, ${plural(s.rounds, "tour")}`)], ["Phrases", s.packs.map(k => PACKS[k]?.nom).join(", ") + (s.custom ? ` et ${s.custom} à vous` : "")], ["Options", extras], ["Accès", s.pub ? "Public" : "Sur invitation"]];
  return `<div class="lobby">
    <section class="ticket"><p><b>${s.online ? "Code du salon" : "Ouverture du salon en ligne…"}</b></p><div class="bigcode">${s.code}</div>
      <button class="btn alt" data-do="copy">${location.protocol === "file:" ? "Copier le code" : "Copier l'invitation"}</button>
      <dl class="recap">${recap.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      ${s.host ? `<button class="btn" data-do="setup">Régler la partie</button>` : ""}
      <div class="links"><button class="chip" data-do="voc">${voc.on ? "Quitter le vocal" : "Rejoindre le vocal"}</button><button class="chip" data-do="rules">Règles</button></div></section>
    <section class="lroom"><div class="lhead"><h2>Joueurs</h2><span>${s.players.length} sur ${MAX}</span>${s.host ? `<button class="btn" data-do="bot" ${full ? "disabled" : ""}>Ajouter un bot</button>` : `<button class="btn" data-do="seat" ${s.spec && full ? "disabled" : ""}>${s.spec ? "Jouer" : "Regarder seulement"}</button>`}</div>
      ${crew}${s.specs.length ? `<p>Dans le public : ${s.specs.map(p => esc(p.name)).join(", ")}</p>` : ""}</section>
    ${s.host ? `<button class="btn big" data-do="start" ${s.issue ? "disabled" : ""}>${s.issue || "Lancer la partie"}</button>` : `<p class="waiting"><b>L'hôte va lancer la partie.</b></p>`}</div>`;
}
/* Réglages de l'hôte */
function setupView(s) {
  const flip = (what, on, title, text) => `<button class="switch" role="switch" data-do="${what}" aria-checked="${!!on}"><span><b>${title}</b>${text}</span><i></i></button>`;
  return `<section><h3>Mode de jeu</h3>${pills("mode", Object.entries(GAME_MODES), s.mode, "Mode de jeu")}<p>${MODE_INFO[s.mode]}</p></section>
    <section><h3>Rythme</h3>${pills("speed", Object.entries(SPEEDS).map(([k, v]) => [k, v[0]]), s.speed, "Vitesse")}
      ${s.mode === "tournoi" ? "" : `<div class="step"><button class="arrow" data-do="less" aria-label="Moins de tours">−</button>${plural(s.rounds, "tour")}<button class="arrow" data-do="more" aria-label="Plus de tours">+</button></div>`}</section>
    <section><h3>Phrases</h3><div class="packs" role="group" aria-label="Packs de phrases">${Object.entries(PACKS).map(([k, p]) => `<button data-do="pack" data-v="${k}" aria-pressed="${s.packs.includes(k)}">${p.nom}</button>`).join("")}</div>
      <p>Les packs choisis se mélangent.</p><button class="btn" data-do="custom">Vos phrases${s.custom ? ` (${s.custom})` : ""}</button></section>
    <section><h3>Options</h3>${flip("paris", s.paris, "Paris", "Ceux qui attendent misent leurs points.")}${flip("tones", s.tones, "Accents imposés", "Certaines phrases se disent avec un ton.")}${flip("pub", s.pub, "Salon public", "Visible dans les parties publiques.")}</section>`;
}
function endView(s) {
  const r = ranking(s), cup = s.mode === "tournoi";
  if (!r.length) return "<h2>Tout le monde est parti</h2>";
  const slots = [[r[1], 120, "2e"], [r[0], 190, "1er"], [r[2], 80, "3e"]].filter(x => x[0]);
  return `<h2>${esc(headline(s, r))}</h2>
    ${s.mode === "equipes" ? `<div class="versus-score">${[0, 1].map(t => `<p><b>${TEAMS[t]}</b><span class="display">${fmt(teamScore(s.players, t).r)}</span></p>`).join("")}</div>` : ""}
    <div class="podium">${slots.map(([p, h, n]) => `<div class="${p === r[0] ? "first" : ""}">${pic(p, p === r[0] ? "talk" : "")}${esc(p.name)}<div class="block" style="--h:${h}px">${cup ? n : fmt(ratio(p))}</div></div>`).join("")}</div>
    <div class="row"><button class="btn alt" data-do="share">Partager le podium</button>${s.host ? `<button class="btn" data-do="again">Rejouer</button>` : ""}</div>
    <div class="endcols">
    
    <table class="scores"><thead><tr><th>Joueur</th><th>Taggles</th><th>Super</th><th>Ratio</th></tr></thead><tbody>${r.map((p, i) => `<tr><td><div class="rank">${pic(p)}<span><b>${i + 1}. ${esc(p.name)}</b>${esc(s.titles[p.id] || "")}</span></div></td><td>${p.got} / ${p.max}</td><td>${p.sup}</td><td><b>${fmt(ratio(p))}</b></td></tr>`).join("")}</tbody></table>${gainView(s)}</div>
    ${s.best ? `<div><p><b>La réplique de la partie, par ${esc(s.best.by)}</b></p><p>« ${esc(s.best.l1)} »</p><p class="display" style="font-size:1.5rem;margin-top:.5rem;max-width:26ch">« ${esc(s.best.l2)} »</p></div>` : ""}
    ${s.host ? "" : `<p>L'hôte peut relancer une partie.${s.spec ? " Tu pourras alors jouer." : ""}</p>`}`;
}
function railView(s) {
  const one = p => {
    const on = p.id === s.atk && ["pick", "attack"].includes(s.phase) || p.id === s.def && s.phase === "reply";
    const judge = s.phase === "vote" && p.id !== s.def && !(s.mode === "tournoi" && p.id === s.atk);
    const note = judge ? (p.voted ? "A voté" : "Réfléchit") : !p.on ? "Déconnecté" : plural(p.got, "Taggle");
    return `<li class="${on ? "on" : ""} ${p.on ? "" : "off"} ${p.mic ? "voc" : ""}">${pic(p)}<span>${esc(p.name)}</span><small>${note}</small></li>`;
  };
  const ps = s.players.filter(p => !p.out);
  if (s.mode !== "equipes") return ps.map(one).join("");
  return [0, 1].map(t => `<li class="sep"><b>${TEAMS[t]}</b><small>${fmt(teamScore(s.players, t).r)}</small></li>${ps.filter(p => p.team === t).map(one).join("")}`).join("");
}

function render() {
  const s = V, find = id => s.players.find(p => p.id === id), a = find(s.atk), d = find(s.def);
  const playing = !["lobby", "end"].includes(s.phase), cup = s.mode === "tournoi";
  $("info").textContent = !playing ? (s.phase === "end" ? "Partie terminée" : "") : cup ? s.stage + (s.m ? `, ${find(s.m.a).name} ${s.m.s[0]} - ${s.m.s[1]} ${find(s.m.b).name}` : "") : `Tour ${s.round} sur ${s.rounds}, duel ${Math.min(s.duel + 1, s.duels)} sur ${s.duels}`;
  $("bCards").hidden = !playing || !s.hand; $("bEnd").hidden = !(playing && s.host); $("time").hidden = $("rail").hidden = !playing;
  $("bEmo").hidden = s.spec; $("bPlayers").hidden = !(s.host && s.phase !== "lobby");
  $("bMic").hidden = s.phase === "lobby" || s.spec && voc.on;
  $("bMic").textContent = !voc.on ? "Vocal" : voc.mute ? "Micro coupé" : "Micro allumé";
  $("bVoc").textContent = voc.on ? "Quitter le vocal" : "Rejoindre le vocal";
  $("bMute").hidden = !voc.on || s.spec; $("bMute").textContent = voc.mute ? "Rallumer mon micro" : "Couper mon micro";
  put("allCards", playing ? cards(s.hand, "a", false) + cards(s.hand, "b", false) : "");
  put("rail", playing ? railView(s) : "");
  put("playerList", s.host ? [...s.players.filter(p => p.id !== s.me && !p.out), ...s.specs].map(p => `<div class="room"><span><b>${esc(p.name)}</b>${p.av ? (p.bot ? "Bot" : p.on ? "En jeu" : "Déconnecté") : "Dans le public"}</span><button class="btn" data-kick="${p.id}" data-name="${esc(p.name)}">Exclure</button></div>`).join("") || "<p>Il n'y a personne d'autre.</p>" : "");

  let stage = "", hand = "";
  if (s.phase === "lobby") stage = lobbyView(s);
  else if (s.phase === "end") stage = endView(s);
  else if (s.phase === "deal") {
    const intro = cup ? `<b>${s.stage}</b> : gagne ton duel pour passer.` : s.round === 1 ? `<b>${esc(a.name)}</b> a été tiré au sort pour ouvrir le bal.` : `<b>${esc(a.name)}</b> ouvre ce tour.`;
    if (!s.hand) stage = `<h2>Ça va commencer</h2><p>Les joueurs lisent leurs cartes. ${intro}</p>`;
    else {
      stage = `<h2>Voici tes armes</h2><p>Lis bien tes cartes. ${intro}</p>
        <button class="btn big" data-do="ready" ${s.ready ? "disabled" : ""}>${s.ready ? "On attend les autres" : "Je suis prêt"}</button>`;
      hand = cards(s.hand, "a", false) + cards(s.hand, "b", false, s.hand.a.length);
    }
  } else if (s.phase === "versus") {
    stage = `<h2>${s.stage}</h2><div class="versus">${pic(a, "talk")}<b class="display">contre</b>${pic(d, "talk")}<span>${esc(a.name)}</span><i></i><span>${esc(d.name)}</span></div>`;
  } else if (s.phase === "pick") {
    stage = s.me === s.atk
      ? `<h2>Qui va prendre ?</h2><div class="targets">${s.targets.map(find).map(p => `<button class="target" data-do="pick" data-id="${p.id}">${pic(p)}${esc(p.name)}</button>`).join("")}</div>`
      : `<div data-who="${a.id}" style="width:clamp(130px,22vw,230px)">${face(a.av, "talk")}</div><h2>${esc(a.name)} cherche sa cible</h2>`;
  } else {
    const n = s.players.filter(p => p.vote).length;
    stage = duel(a, d);
    if (s.phase === "attack" && s.me === s.atk) { stage = `<h2>Détruis ${esc(d.name)}</h2><p>Choisis ta phrase, puis dis-la à voix haute, les yeux dans les yeux.</p>`; hand = cards(s.hand, "a", true); }
    if (s.phase === "reply" && s.me === s.def) { stage = `<p class="bubble" style="font-size:clamp(1.3rem,3vw,2.1rem);line-height:1.2">${esc(s.l1)}</p><div data-who="${a.id}" style="width:110px">${face(a.av)}</div><h2>Réponds à ${esc(a.name)}</h2>`; hand = cards(s.hand, "b", true); }
    if (s.phase === "reply" && s.me === s.atk) stage = `<p class="aloud">${s.a1 ? `Dis-la ${esc(s.a1)} !` : "Dis-la à voix haute !"}</p>` + stage;
    if (s.phase === "result") stage += `<h2>${n ? `${plural(n, "Taggle")} pour ${esc(d.name)}` : "Silence dans la salle"}</h2>${betResults(s)}`;
  }
  if (s.canBet) hand = betView(s);
  // Pendant le vote, la zone du bas change seule pour ne pas rejouer l'animation du duel.
  if (s.phase === "vote" && s.me === s.def) hand = `<p class="aloud">${s.a2 ? `Dis-la ${esc(s.a2)}, la salle te juge !` : "Dis-la à voix haute, la salle te juge !"}</p>`;
  else if (s.canVote) hand = `<div class="votes">
    <button class="btn yes" data-do="yes" ${s.myVote !== undefined ? `aria-pressed="${s.myVote}"` : ""}>Taggle !</button>
    <button class="btn big" data-do="no" ${s.myVote !== undefined ? `aria-pressed="${!s.myVote}"` : ""}>Pas convaincu</button></div>`;
  if (s.spec && playing) hand = `<div class="reacts" role="group" aria-label="Réagir">${REACTS.map((r, i) => `<button data-do="react" data-i="${i}" aria-label="Réagir ${r}">${r}</button>`).join("")}</div>`;
  put("setup", s.host && s.phase === "lobby" ? setupView(s) : ""); put("stage", stage); put("hand", hand); drawEmotes();
}

function showReact(i) {
  if (!REACTS[i] || document.querySelectorAll(".react").length > 40) return;
  const e = document.createElement("span");
  e.className = "react"; e.textContent = REACTS[i]; e.style.left = 5 + rnd(85) + "%";
  document.body.append(e);
  reactSound(i);
  setTimeout(() => e.remove(), 2400);
}

/* ---------- Image à partager ---------- */
async function faceImage(av) {
  const a = nsfwOn ? cleanAv(av) : tame(cleanAv(av)), mask = `<defs><mask id="forme${a.s}" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120"><g fill="#fff" stroke="#fff" stroke-width="0">${PARTS.s[a.s][1]}</g></mask></defs>`;
  const wide = a.a || a.o, svg = face(av).replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${wide ? 560 : 400}" height="${wide || a.h ? 504 : 400}" `).replace(/viewBox="[^"]+"/, m => wide ? 'viewBox="-20 -26 140 126"' : m).replace(">", ">" + mask);
  const img = new Image();
  img.src = "data:image/svg+xml," + encodeURIComponent(svg);
  await img.decode();
  return img;
}
async function podiumImage(s) {
  const css = getComputedStyle(document.documentElement), col = n => css.getPropertyValue(n).trim();
  const [red, blue, sun, paper, ink] = ["--tomato", "--cobalt", "--sun", "--paper", "--ink"].map(col);
  await Promise.all(['400 80px "Bowlby One"', '700 40px "Bricolage Grotesque"'].map(f => document.fonts.load(f).catch(() => {})));
  const c = document.createElement("canvas"), g = c.getContext("2d"), W = c.width = 1080, H = c.height = 1350;
  const big = n => `400 ${n}px "Bowlby One", sans-serif`, small = n => `700 ${n}px "Bricolage Grotesque", sans-serif`;
  const text = (t, x, y, font, size, width, lines, color = ink) => { // réduit la police jusqu'à ce que tout rentre
    for (; ; size -= 3) {
      g.font = font(size);
      const out = [""];
      for (const w of t.split(" ")) { const l = (out.at(-1) + " " + w).trim(); if (g.measureText(l).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = l; }
      if (size > 18 && (out.length > lines || out.some(l => g.measureText(l).width > width))) continue;
      g.fillStyle = color; g.textAlign = "center";
      out.forEach((l, i) => g.fillText(l, x, y + i * size * 1.15));
      return y + out.length * size * 1.15;
    }
  };
  const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const r = ranking(s), cup = s.mode === "tournoi";
  g.fillStyle = sun; g.fillRect(0, 0, W, H);
  text("Taggle", W / 2, 110, big, 84, 900, 1);
  text(headline(s, r), W / 2, 200, big, 60, 980, 2);
  for (const [p, x, h, color, label] of [[r[1], 200, 130, paper, "2e"], [r[0], 540, 210, red, "1er"], [r[2], 880, 90, paper, "3e"]]) {
    if (!p) continue;
    const img = await faceImage(p.av), w = (p === r[0] ? 230 : 180) * img.width / 400, ih = w * img.height / img.width, top = 850 - h;
    box(x - 150, top, 300, h, [36, 36, 0, 0], color);
    text(cup ? label : fmt(ratio(p)), x, top + h / 2 + 22, big, 58, 260, 1);
    text(p.name, x, top - 18, small, 38, 300, 1);
    g.drawImage(img, x - w / 2, top - 62 - ih, w, ih);
  }
  box(0, 850, W, 500, 0, blue);
  if (s.best) {
    box(60, 895, 960, 350, 44, paper);
    text("La réplique de la partie, par " + s.best.by, W / 2, 950, small, 32, 880, 1);
    const y = text("« " + s.best.l1 + " »", W / 2, 1005, small, 32, 880, 2);
    text("« " + s.best.l2 + " »", W / 2, y + 40, big, 44, 880, 3);
  }
  text("kfcgaming.github.io/taggle", W / 2, 1310, small, 34, 900, 1, col("--onb"));
  return new Promise(k => c.toBlob(k, "image/png"));
}
async function sharePodium() {
  try {
    const file = new File([await podiumImage(V)], "taggle-podium.png", { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("Image enregistrée dans tes téléchargements.");
  } catch (e) { if (e.name !== "AbortError") toast("L'image n'a pas pu être créée."); }
}
