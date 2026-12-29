"use strict";
/* Les cosmétiques de la boutique et le porte-monnaie du joueur.
   Une ligne = ["Nom", "<svg…>", prix, hauteur du chapeau (formes seulement), réservé NSFW+ ?]
   IMPORTANT : ajoute toujours à la FIN d'une liste, sinon les achats des joueurs se décalent. Prix 0 = offert. */

/* ---------- Porte-monnaie (gardé sur l'appareil, comme le perso) ---------- */
const purse = { coins: 150, own: [], done: [], games: [], stats: {}, day: "", title: "", bet: "" };
try {
  const saved = JSON.parse(localStorage.tagglePurse || "{}");
  if (Number.isFinite(saved.coins)) purse.coins = Math.max(0, Math.floor(saved.coins));
  for (const k of ["own", "done", "games"]) if (Array.isArray(saved[k])) purse[k] = saved[k].filter(x => typeof x === "string");
  if (saved.stats && typeof saved.stats === "object") for (const k in saved.stats) if (Number.isFinite(saved.stats[k])) purse.stats[k] = saved.stats[k];
  purse.day = String(saved.day || ""); purse.title = String(saved.title || ""); purse.bet = String(saved.bet || "");
} catch { /* sauvegarde illisible : on repart avec le cadeau de départ */ }
const savePurse = () => { localStorage.tagglePurse = JSON.stringify(purse); };

/* ---------- Dessins ---------- */
const BOUTIQUE = () => {
  const K = "#24111f", A = 50, B = 120, C = 250, D = 500;
  const at = (list, f) => list.map(p => f(...p)).join("");
  const put2 = (d, list, fill = "") => at(list, (x, y, s = 1, r = 0) => `<path d="${d}" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"${fill ? ` fill="${fill}"` : ""}/>`);
  const burst = (n, R, r, cx = 50, cy = 50) => "M" + Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * (i / n - .5), d = i % 2 ? r : R; return (cx + d * Math.cos(a)).toFixed(1) + " " + (cy + d * Math.sin(a)).toFixed(1); }).join("L") + "Z";
  const both = d => d + `<g transform="matrix(-1 0 0 1 100 0)">${d}</g>`;
  const line = (d, c = K, w = 5, more = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const dot = (x, y, r, c = "") => `<circle cx="${x}" cy="${y}" r="${r}"${c ? ` fill="${c}"` : ""}/>`;
  const tee = (c, more = "") => `<path d="M-10 78Q50 96 110 78V110H-10Z" fill="${c}"/>` + more;
  const hand = '<circle cx="97" cy="78" r="8.500" fill="currentColor" stroke="#24111f" stroke-width="2.500"/>';
  const BOLT = "M3-14-9 2h7l-4 12L9-3H2Z";
  return {
    s: [
      ["Étoile", `<path d="${burst(5, 44, 28, 50, 52)}" stroke-width="13" stroke-linejoin="round"/>`, B, 9],
      ["Nuage", '<circle cx="26" cy="62" r="24"/><circle cx="50" cy="36" r="29"/><circle cx="75" cy="60" r="25"/><rect x="26" y="50" width="49" height="36" rx="6"/>', A, 9],
      ["Fantôme", '<path d="M8 97V50a42 44 0 0 1 84 0v47l-14-10-14 10-14-10-14 10-14-10Z"/>', B, 8],
      ["Pilule", '<rect x="16" y="2" width="68" height="96" rx="34"/>', A, 4],
      ["Tartine", '<path d="M14 42C0 32 8 7 28 7h44c20 0 28 25 14 35v45a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8Z"/>', B, 9],
      ["Ours", '<circle cx="18" cy="20" r="15"/><circle cx="82" cy="20" r="15"/><circle cx="50" cy="54" r="44"/>', B, 12],
      ["Hexagone", '<path d="M50 9 87 30V70L50 91 13 70V30Z" stroke-width="12" stroke-linejoin="round"/>', A, 6],
      ["Explosion", `<path d="${burst(12, 49, 38)}" stroke-width="3" stroke-linejoin="round"/>`, C, 6],
      ["Poire", '<path d="M50 4C68 4 70 22 74 34 82 46 95 54 95 70 95 90 74 97 50 97S5 90 5 70C5 54 18 46 26 34 30 22 32 4 50 4Z"/>', A, 6],
      ["Citrouille", '<ellipse cx="28" cy="54" rx="25" ry="38"/><ellipse cx="72" cy="54" rx="25" ry="38"/><ellipse cx="50" cy="54" rx="27" ry="43"/>', B, 13],
      ["Télé", '<rect x="5" y="18" width="90" height="74" rx="15"/><path d="M50 22 32 3M50 22 68 3" stroke-width="5" stroke-linecap="round"/>', C, 19],
      ["Alien", '<path d="M50 4C84 4 97 28 91 50 85 74 66 97 50 97S15 74 9 50C3 28 16 4 50 4Z"/>', B, 6],
      ["Chien", '<ellipse cx="12" cy="42" rx="12" ry="27" transform="rotate(10 12 42)"/><ellipse cx="88" cy="42" rx="12" ry="27" transform="rotate(-10 88 42)"/><ellipse cx="50" cy="51" rx="41" ry="45"/>', C, 8],
      ["Diamant", '<path d="M24 12H76L93 40 50 93 7 40Z" stroke-width="10" stroke-linejoin="round"/>', D, 9],
      ["Zizi", '<circle cx="22" cy="79" r="19"/><circle cx="78" cy="79" r="19"/><rect x="24" y="14" width="52" height="82" rx="22"/><path d="M17 27C17 9 33 1 50 1S83 9 83 27Q50 39 17 27Z"/><path d="M21 28Q50 38 79 28" fill="none" stroke="#24111f66" stroke-width="2.500" stroke-linecap="round"/>', C, 5, true]
    ],
    p: [
      ["Damier", at(Array.from({ length: 18 }, (_, i) => [(i % 3) * 34 + (Math.floor(i / 3) % 2) * 17, Math.floor(i / 3) * 17]), (x, y) => `<rect x="${x}" y="${y}" width="17" height="17"/>`), A],
      ["Petits cœurs", put2(HEART, [[14, 24, .6], [86, 24, .6], [50, 14, .6], [12, 66, .6], [88, 66, .6], [30, 88, .6], [70, 88, .6]]), A],
      ["Zigzag", '<path d="M-6 26 10 10 26 26 42 10 58 26 74 10 90 26 106 10V20L90 36 74 20 58 36 42 20 26 36 10 20-6 36ZM-6 96 10 80 26 96 42 80 58 96 74 80 90 96 106 80V90L90 106 74 90 58 106 42 90 26 106 10 90-6 106Z"/>', A],
      ["Diagonales", '<path d="M-10 20 20-10H36L-10 36ZM-10 62 62-10H78L-10 78ZM-10 104 104-10H120L4 106ZM30 110 110 30V46L46 110ZM72 110 110 72V88L88 110Z"/>', A],
      ["Camouflage", '<path d="M-4 8C14-2 30 10 24 22S2 34-4 28ZM44-4c16 6 34-4 40 8s-12 18-26 12S36 6 44-4ZM78 40c14-6 26 4 26 16s-16 12-22 4-14-14-4-20ZM-4 58c12-6 22 2 20 12S2 86-4 82ZM30 84c10-8 28-6 32 4s-8 18-20 18-22-14-12-22Z"/>', B],
      ["Éclair", '<path d="M58-6 20 48h22L30 106 84 38H58L74-6Z" opacity=".8"/>', B],
      ["Flammes", '<path d="M-6 106V76Q4 84 8 64 18 78 22 82 28 70 26 60 40 74 42 86 52 78 52 66 62 76 64 86 74 76 74 60 82 72 84 82 92 78 94 62 104 78 106 72V106Z"/>', B],
      ["Léopard", at([[14, 22], [42, 10], [72, 14], [90, 34], [10, 52], [88, 62], [18, 80], [46, 90], [76, 86]], (x, y) => `<path d="M${x - 7} ${y}a7 6 0 0 1 10-5l-2 4a4 4 0 0 0-4 3ZM${x + 5} ${y - 3}a7 7 0 0 1-6 11l0-4a4 4 0 0 0 3-5Z"/>`), C],
      ["Briques", '<path d="M0 0h30v11H0ZM34 0h40v11H34ZM78 0h30v11H78ZM-8 15h22v11H-8ZM18 15h36v11H18ZM58 15h38v11H58ZM0 78h30v11H0ZM34 78h40v11H34ZM78 78h30v11H78ZM-8 93h22v11H-8ZM18 93h36v11H18ZM58 93h38v11H58Z"/>', A],
      ["Cible", '<path fill-rule="evenodd" d="M50-6a56 56 0 1 0 .1 0ZM50 8a42 42 0 1 1-.1 0ZM50 20a30 30 0 1 0 .1 0ZM50 32a18 18 0 1 1-.1 0Z" opacity=".75"/>', B],
      ["Panda", '<ellipse cx="34" cy="43" rx="16" ry="18" transform="rotate(20 34 43)"/><ellipse cx="66" cy="43" rx="16" ry="18" transform="rotate(-20 66 43)"/><path d="M-6 86q56-14 112 0v24H-6Z"/>', B],
      ["Ventre rond", '<ellipse cx="50" cy="76" rx="32" ry="30"/>', A],
      ["Galaxie", at(Array.from({ length: 34 }, (_, i) => [(i * 37) % 101, (i * 61 + 7) % 99, [1.2, 2, 2.8][i % 3]]), (x, y, r) => dot(x, y, r)), C],
      ["Bandeau", '<path d="M-6 26h112v32H-6Z"/>', A],
      ["Soleil levant", `<path d="${Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 + i / 9), b = a + .17; return `M50 100L${(50 + 130 * Math.cos(a)).toFixed(0)} ${(100 + 130 * Math.sin(a)).toFixed(0)}L${(50 + 130 * Math.cos(b)).toFixed(0)} ${(100 + 130 * Math.sin(b)).toFixed(0)}Z`; }).join("")}"/>`, C],
      ["Tigre", '<path d="M-4 24 26 32-4 38ZM-4 48 20 54-4 62ZM-4 72 26 74-4 86ZM104 24 74 32 104 38ZM104 48 80 54 104 62ZM104 72 74 74 104 86ZM40-4 45 20 50-4ZM54-4 58 16 64-4Z"/>', C]
    ],
    e: [
      ["Chat", two(x => `<ellipse cx="${x}" cy="42" rx="11" ry="10" fill="#d8f24a"/><ellipse cx="${x}" cy="42" rx="2.800" ry="9"/>`), A],
      ["Étoilés", put2(STAR, [[36, 42, .9], [64, 42, .9]], "#ffc21f"), B],
      ["Dollars", two(x => dot(x, 42, 11, "#3fbf6a") + line(`M${x + 4} 37c-8-4-10 4-4 5s5 9-5 5M${x} 33v18`, K, 2.8)), C],
      ["Hypnotisés", two(x => dot(x, 42, 12, "#fff") + line(`M${x} 42a3 3 0 0 1 4 3 6 6 0 0 1-11-2 8 8 0 0 1 15-3 9 9 0 0 1-3 9`, K, 2.6)), B],
      ["Robot", '<rect x="26" y="33" width="20" height="17" rx="3" fill="#19e0f0"/><rect x="54" y="33" width="20" height="17" rx="3" fill="#19e0f0"/><path d="M33 37h6v9h-6ZM61 37h6v9h-6Z"/>', B],
      ["Grosses larmes", two(x => dot(x, 40, 11, "#fff") + dot(x, 41, 6) + `<path d="M${x - 7} 48h14l3 26a10 6 0 0 1-20 0Z" fill="#59c4f7cc"/>`), B],
      ["Trois yeux", dot(50, 24, 8, "#fff") + dot(50, 25, 4) + two(x => dot(x, 44, 9, "#fff") + dot(x, 45, 4.5)), C],
      ["Manga", two(x => `<ellipse cx="${x}" cy="42" rx="10" ry="13"/><ellipse cx="${x}" cy="47" rx="7" ry="7" fill="#7a5cff"/>` + dot(x - 3, 36, 4, "#fff") + dot(x + 4, 47, 2, "#fff")), B],
      ["Lasers", '<path d="M36 38 122 62V72L36 46ZM64 38 122 54V62L64 46Z" fill="#ff2f3f99"/>' + two(x => dot(x, 42, 8, "#ff2f3f") + dot(x, 42, 3.5, "#fff")), D],
      ["Dodo", line("M27 42q9 8 18 0M55 42q9 8 18 0") + line("M78 22h9l-9 10h9M91 8h7l-7 8h7", K, 3), A],
      ["Serrés", line("M28 34 42 42 28 50M72 34 58 42 72 50"), A],
      ["Araignée", at([[30, 44, 7], [70, 44, 7], [43, 38, 5], [57, 38, 5], [24, 31, 4], [76, 31, 4], [44, 50, 3], [56, 50, 3]], (x, y, r) => dot(x, y, r) + dot(x - r * .3, y - r * .3, r * .3, "#fff")), C],
      ["En feu", two(x => `<path d="M${x} 24c8 8 12 14 12 20a12 11 0 0 1-24 0c0-5 3-8 5-12 2 3 3 4 4 5 2-4 3-8 3-13Z" fill="#ff7a1a"/><path d="M${x} 38c4 4 6 6 6 10a6 5 0 0 1-12 0c0-3 3-5 6-10Z" fill="#ffd84a"/>`), D],
      ["Pixels", at([[28, 34], [56, 34]], (x, y) => `<path d="M${x} ${y}h16v16h-16Z" fill="#fff"/><path d="M${x + 6} ${y + 6}h10v10h-10Z"/>`), A],
      ["Boutons", two(x => dot(x, 42, 10, "#8a5430") + at([[-3, -3], [3, -3], [-3, 3], [3, 3]], (a, b) => dot(x + a, 42 + b, 1.6)) + line(`M${x - 3} 39l6 6m0-6-6 6`, K, 1.2)), B],
      ["Sourcils épais", two(x => dot(x, 44, 6)) + line("M25 31 44 34M75 31 56 34", K, 7), A],
      ["Cils XXL", two(x => dot(x, 44, 7)) + line("M29 38 21 30M33 35 28 25M39 35 38 24M71 38 79 30M67 35 72 25M61 35 62 24", K, 3), A],
      ["Yeux au ciel", two(x => dot(x, 41, 11, "#fff") + dot(x + 2, 34, 4.5)), A]
    ],
    m: [
      ["Grand sourire", '<path d="M26 58h48c0 16-10 23-24 23S26 74 26 58Z"/><path d="M30 58h40v7H30Z" fill="#fff"/><path d="M37 77q13-9 26 0-13 8-26 0Z" fill="#ff5a6e"/>', A],
      ["Crocs", '<path d="M28 58h44v18H28Z"/><path d="m28 58 5 9 5-9 6 9 6-9 6 9 6-9 5 9 5-9ZM28 76l5-8 5 8 6-8 6 8 6-8 6 8 5-8 5 8Z" fill="#fff"/>', B],
      ["Petit O", '<ellipse cx="50" cy="68" rx="7" ry="9"/>', A],
      ["Chewing-gum", '<ellipse cx="50" cy="66" rx="8" ry="5"/>' + dot(60, 70, 14, "#ff7fc0") + dot(55, 65, 3.5, "#ffffffaa"), B],
      ["Clope", line("M38 67h22") + GAP + '<path d="M58 65 80 70l-1 5-22-5Z" fill="#fff"/><path d="m80 70 5 1-1 5-5-1Z" fill="#ff7a1a"/>' + line("M86 66q5-6 0-11t2-11", "#c9c4d0", 3), B],
      ["Rose aux dents", line("M36 66h28") + GAP + line("M24 72 74 63", "#14a874", 3.5) + '<path d="M34 72q-8 8-12 2 4-6 12-2Z" fill="#14a874"/>' + dot(78, 62, 8, "#e02838") + line("M75 62a3 3 0 1 1 3 3", "#8f1239", 2), C],
      ["Fermeture éclair", line("M30 67h40", "#c4c8d4", 6) + line("M32 63v8M38 63v8M44 63v8M50 63v8M56 63v8M62 63v8", K, 2) + '<path d="M66 63h8v8l4 7h-6l-6-7Z" fill="#ffc21f"/>', B],
      ["Zigzag", line("M30 67 37 62 44 71 51 62 58 71 65 62 71 67") + GAP, A],
      ["Tétine", '<ellipse cx="50" cy="67" rx="17" ry="10" fill="#7fd8f7"/>' + dot(50, 67, 6, "#fff") + line("M44 72a7 8 0 1 0 12 0", "#ff4fb8", 3), B],
      ["Bagues", '<rect x="31" y="58" width="38" height="17" rx="8" fill="#fff"/>' + line("M32 66.5h36", "#8fa3b8", 2) + at([[37, 64], [44, 64], [51, 64], [58, 64]], (x, y) => `<rect x="${x}" y="${y}" width="5" height="5" fill="#3f6df2"/>`), A],
      ["Bec", '<path d="M32 62q18-12 36 0L50 70Z" fill="#ffae1f"/><path d="M36 65 50 71 64 65 50 80Z" fill="#e07a10"/>', B],
      ["Masque chirurgical", line("M28 60 6 50M72 60 94 50M28 76 10 80M72 76 90 80", "#dff3f7", 2.5) + '<path d="M27 57q23-8 46 0v18q-23 14-46 0Z" fill="#9fdcea"/>' + line("M31 64q19-6 38 0M31 71q19-5 38 0", "#6fbccd", 2), B],
      ["Petit chat", line("M36 64q7 9 14 0 7 9 14 0", K, 4.5) + GAP, A],
      ["Arc-en-ciel", '<path d="M34 60h32v8H34Z"/>' + at([[37, "#ff3b3b"], [42, "#ff9a2e"], [47, "#ffe14a"], [52, "#2fd06f"], [57, "#3f8df2"]], (x, c) => `<path d="M${x} 64h6v38h-6Z" fill="${c}"/>`), D],
      ["Sucette", line("M38 67h20") + GAP + line("M56 68 72 80", "#fff", 3.5) + dot(76, 83, 9, "#ff4fb8") + line("M76 83a3 3 0 1 1 3 3 6 6 0 0 1-8-4", "#fff", 2), B],
      ["Moulin à paroles", '<ellipse cx="50" cy="68" rx="20" ry="14"/><path d="M34 62q16-9 32 0Z" fill="#fff"/><ellipse cx="50" cy="77" rx="11" ry="5" fill="#ff5a6e"/>' + line("M76 58l7-4M78 67h8M76 76l7 4", K, 3), C],
      ["Paille", line("M40 67h16") + GAP + line("M52 67 74 88", "#ff2f3f", 5) + line("M52 67 74 88", "#fff", 5, 'stroke-dasharray="4 7" stroke-linecap="butt"'), A]
    ],
    h: [
      ["Béret", '<path d="M-32 4C-38-14-14-22 4-20S36-8 28 4Z" fill="#c81e3a"/><path d="M0-20 3-27" stroke="#c81e3a" stroke-width="4" stroke-linecap="round"/>', A],
      ["Viking", '<path d="M-24-2C-42-2-44-18-38-27-34-16-28-14-20-14ZM24-2C42-2 44-18 38-27 34-16 28-14 20-14Z" fill="#fff5e4"/><path d="M-27 5a27 25 0 0 1 54 0Z" fill="#8fa3b8"/><path d="M-29 1h58v7h-58ZM-4-20h8V4h-8Z" fill="#d99a00"/>', B],
      ["Tricorne", '<path d="M-40 4C-36-10-20-24 0-26 20-24 36-10 40 4 20-4-20-4-40 4Z" fill="#24111f"/><path d="M-38 3Q0-8 38 3" fill="none" stroke="#ffc21f" stroke-width="3"/><circle cy="-15" r="5" fill="#fff"/><path d="M-3-11h6v5h-6Z" fill="#fff"/><circle cx="-2" cy="-15" r="1.300" fill="#24111f"/><circle cx="2" cy="-15" r="1.300" fill="#24111f"/>', B],
      ["Sombrero", '<path d="M-15 0C-14-32 14-32 15 0Z" fill="#ffc21f"/><path d="M-48-4C-30 8 30 8 48-4 44 14-44 14-48-4Z" fill="#e08a10"/><path d="M-15-5q15 6 30 0v5q-15 6-30 0Z" fill="#e02838"/>', B],
      ["Casque de chantier", '<path d="M-25 2a25 25 0 0 1 50 0Z" fill="#ffc21f"/><path d="M-5-26H5V2H-5Z" fill="#ffdf6b"/><rect x="-33" y="0" width="66" height="7" rx="3.500" fill="#e8a800"/>', A],
      ["Casque audio", '<path d="M-41 38C-46-28 46-28 41 38" fill="none" stroke="#24111f" stroke-width="6"/><rect x="-51" y="26" width="15" height="25" rx="7" fill="#ff4a3d"/><rect x="36" y="26" width="15" height="25" rx="7" fill="#ff4a3d"/>', C],
      ["Pâquerette", '<path d="M0 6V-8" stroke="#14a874" stroke-width="4"/><g fill="#fff"><circle cy="-24" r="6"/><circle cx="8" cy="-18" r="6"/><circle cx="5" cy="-9" r="6"/><circle cx="-5" cy="-9" r="6"/><circle cx="-8" cy="-18" r="6"/></g><circle cy="-16" r="5" fill="#ffc21f"/>', A],
      ["Hélice", '<path d="M-26 5a26 22 0 0 1 52 0Z" fill="#ff4a3d"/><path d="M-10 5C-10-8-5-16 0-17 5-16 10-8 10 5Z" fill="#ffd84a"/><path d="M0-17v-8" stroke="#24111f" stroke-width="3"/><path d="M0-25C-8-32-22-30-24-25-20-20-8-20 0-25 8-32 22-30 24-25 20-20 8-20 0-25Z" fill="#3f6df2"/>', B],
      ["Fez", '<path d="M-16-22h32l5 28h-42Z" fill="#c81e3a"/><path d="M0-22 18-18 20-4" fill="none" stroke="#24111f" stroke-width="2.500"/><path d="M17-5h6l1 8h-8Z" fill="#24111f"/>', A],
      ["Police", '<path d="M-32-12C-22-26 22-26 32-12L24 2h-48Z" fill="#1a2ea8"/><path d="M-24-2h48v6h-48Z" fill="#24111f"/><path d="M-26 4h52q-8 9-26 9T-26 4Z" fill="#24111f"/><path d="M0-19 7-14 4-6h-8l-3-8Z" fill="#ffc21f"/>', B],
      ["Pompier", '<path d="M-24 2a24 25 0 0 1 48 0Z" fill="#e02838"/><path d="M-4-27H4V0H-4Z" fill="#ffc21f"/><path d="M-36 0h72q-4 10-36 10T-36 0Z" fill="#b8152a"/><path d="M-8-14H8V-2L0 4-8-2Z" fill="#ffd84a"/>', B],
      ["Samouraï", '<path d="M-6-14C-26-14-34-24-32-30-22-24-12-24 0-20 12-24 22-24 32-30 34-24 26-14 6-14Z" fill="#ffc21f"/><path d="M-28 4a28 22 0 0 1 56 0Z" fill="#8f1239"/><path d="M-36 6-28-2h56l8 8-8 3h-56Z" fill="#24111f"/>', C],
      ["Diplômé", '<path d="M-18-10h36V4Q0 11-18 4Z" fill="#3a2a3d"/><path d="M0-25 38-12 0 1-38-12Z" fill="#24111f"/><path d="M0-12 26-8V6" fill="none" stroke="#ffc21f" stroke-width="2.500"/><circle cx="26" cy="7" r="3.500" fill="#ffc21f"/>', B],
      ["Bougie", '<path d="M-6-14H6V6H-6Z" fill="#fff"/><path d="M-6-6 6-11V-6L-6-1Z" fill="#ff4fb8"/><path d="M0-31C6-24 6-16 0-16S-6-24 0-31Z" fill="#ffa21f"/>', A],
      ["Champignon", '<path d="M-12-4h24v12h-24Z" fill="#fff5e4"/><path d="M-33 0C-34-34 34-34 33 0Z" fill="#e02838"/><circle cy="-17" r="7" fill="#fff"/><circle cx="-20" cy="-9" r="5" fill="#fff"/><circle cx="20" cy="-9" r="5" fill="#fff"/>', B],
      ["Aileron", '<path d="M-20 8C-14-10-4-24 18-28 10-14 12-2 20 8Z" fill="#7f93a8"/><path d="M-9 8C-6-4 0-12 8-17" fill="none" stroke="#a9bacb" stroke-width="3"/>', B],
      ["Licorne", '<path d="M0-34 8 6H-8Z" fill="#ffe39a"/><path d="M-6-4 7-9M-4-14 5-18M-2-23 3-26" stroke="#ff9fcb" stroke-width="3"/><path d="M-10 8C-24 6-28-6-18-12-20-2-12-2-8 2Z" fill="#b69cff"/><path d="M10 8C24 6 28-6 18-12 20-2 12-2 8 2Z" fill="#7fd8f7"/>', C],
      ["Antennes", '<path d="M-10 6Q-12-14-22-20M10 6Q12-14 22-20" fill="none" stroke="#24111f" stroke-width="3.500"/><circle cx="-23" cy="-22" r="6" fill="#b8f02c"/><circle cx="23" cy="-22" r="6" fill="#b8f02c"/>', A],
      ["Œuf au plat", '<path d="M-34 2C-36-10-20-8-14-14S8-20 16-12 38-8 34 2 18 12 4 8-32 14-34 2Z" fill="#fff"/><circle cy="-6" r="9" fill="#ffb41f"/><circle cx="-3" cy="-9" r="2.500" fill="#ffe39a"/>', A],
      ["Pizza", '<path d="M-26-14Q0-30 26-14L0 12Z" fill="#ffd04a"/><path d="M-29-12Q0-34 29-12L25-7Q0-25-25-7Z" fill="#c9752b"/><circle cx="-8" cy="-10" r="4.500" fill="#d92b2b"/><circle cx="8" cy="-11" r="4.500" fill="#d92b2b"/><circle cx="1" cy="1" r="4" fill="#d92b2b"/>', B],
      ["Donut", '<path fill-rule="evenodd" d="M-28-6a28 14 0 1 0 56 0 28 14 0 1 0-56 0ZM-9-8a9 4 0 1 1 18 0 9 4 0 1 1-18 0Z" fill="#ff8fc4"/><path d="M-18-12l5 2M-20-2l5-1M-4 3l4 2M12 2l4-3M17-11l3 3M4-16l5 1" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/>', B],
      ["Ananas", '<path d="M0-18C-6-30-14-28-16-24-10-24-8-18-6-14H6C8-18 10-24 16-24 14-28 6-30 0-18Z" fill="#14a874"/><ellipse cy="-2" rx="15" ry="14" fill="#ffc21f"/><path d="M-13-8 8 10M-6-15 14 2M13-8-8 10M6-15-14 2" stroke="#c98a10" stroke-width="2"/>', B],
      ["Canard en plastique", '<path d="M-26-4C-20 2-14-4-8-6H16C24-4 22 9 6 9H-10C-22 9-26 4-26-4Z" fill="#ffd84a"/><circle cx="8" cy="-13" r="11" fill="#ffd84a"/><path d="M17-15 29-12 17-8Z" fill="#ff7a1a"/><circle cx="11" cy="-16" r="2" fill="#24111f"/>', B],
      ["Casserole", '<path d="M-24-16h48V-2q0 8-8 8h-32q-8 0-8-8Z" fill="#8fa3b8"/><rect x="-28" y="-19" width="56" height="6" rx="3" fill="#b9c7d6"/><rect x="24" y="-14" width="28" height="6" rx="3" fill="#24111f"/>', A],
      ["Papier toilette", '<path d="M-18-20H18V4H-18Z" fill="#fff"/><ellipse cy="4" rx="18" ry="5" fill="#fff"/><ellipse cy="-20" rx="18" ry="6" fill="#e6e0ea"/><ellipse cy="-20" rx="6" ry="2.500" fill="#9a6b45"/><path d="M18-16h9V24l-5-3-4 3Z" fill="#f4eff6"/>', B],
      ["Couronne de fleurs", '<path d="M-34 6Q0-14 34 6" fill="none" stroke="#14a874" stroke-width="5"/>' + at([[-28, 0, "#ff4fb8"], [-14, -7, "#ffd84a"], [0, -10, "#ff4a3d"], [14, -7, "#b69cff"], [28, 0, "#7fd8f7"]], (x, y, c) => `<g fill="${c}"><circle cx="${x - 4}" cy="${y}" r="4"/><circle cx="${x + 4}" cy="${y}" r="4"/><circle cx="${x}" cy="${y - 4}" r="4"/><circle cx="${x}" cy="${y + 4}" r="4"/></g><circle cx="${x}" cy="${y}" r="3" fill="#fff"/>`), B],
      ["Afro", '<g fill="#3b2114"><circle cx="-28" cy="6" r="15"/><circle cx="28" cy="6" r="15"/><circle cx="-18" cy="-9" r="16"/><circle cx="18" cy="-9" r="16"/><circle cy="-13" r="17"/><rect x="-28" y="-6" width="56" height="16"/></g>', C],
      ["Laurier d'or", both(at([[14, 14, -60], [18, 4, -45], [26, -4, -25], [36, -9, -8]], (x, y, r) => `<ellipse cx="${x - 0}" cy="${y}" rx="8" ry="4" transform="rotate(${r} ${x} ${y})" fill="#ffc21f"/>`)).replace(/^/, '<g transform="translate(-50 0)">') + "</g>", C],
      ["Bob", '<path d="M-20-2-15-20h30L20-2Z" fill="#c3e84a"/><path d="M-20-4h40l14 13q-34 6-68 0Z" fill="#a3c92e"/>', A],
      ["Tête en feu", '<path d="M-28 8C-36-8-24-14-22-26-14-18-12-14-10-10-8-22-2-30 4-34 4-22 10-18 12-10 16-14 18-20 18-26 28-14 36-6 28 8Z" fill="#ff5a1f"/><path d="M-16 8C-20-2-12-6-10-12-4-8-4-4-2-2 0-10 4-14 6-16 8-8 20-4 16 8Z" fill="#ffd84a"/>', D],
      ["Nuage de pluie", '<g fill="#8fa3b8"><circle cx="-15" cy="-14" r="10"/><circle cx="14" cy="-14" r="11"/><circle cx="-1" cy="-20" r="12"/><rect x="-15" y="-16" width="30" height="12" rx="4"/></g><path d="M-14 1-17 8M-2 1-5 8M10 1 7 8" stroke="#3f8df2" stroke-width="3.500" stroke-linecap="round"/>', C],
      ["Père Noël", '<path d="M-26 2C-22-24 8-34 30-14L24-8C18-14 16-12 24 2Z" fill="#e02838"/><circle cx="29" cy="-10" r="7" fill="#fff"/><rect x="-31" y="-1" width="62" height="10" rx="5" fill="#fff"/>', B],
      ["Diadème", '<path d="M-28 6Q-24-8-14-8L-10-14-4-10 0-27 4-10 10-14 14-8Q24-8 28 6Q0-4-28 6Z" fill="#d9e6f2"/><circle cy="-13" r="4" fill="#3f8df2"/><circle cx="-13" cy="-3" r="3" fill="#ff4fb8"/><circle cx="13" cy="-3" r="3" fill="#ff4fb8"/>', C],
      ["Couronne royale", '<path d="M-28 6-32-20-18-10-12-26 0-12 12-26 18-10 32-20 28 6Z" fill="#ffc21f"/><path d="M-28-1h56v8h-56Z" fill="#c81e3a"/><circle cx="-32" cy="-21" r="4" fill="#7fd8f7"/><circle cx="-12" cy="-27" r="4" fill="#ff4fb8"/><circle cx="12" cy="-27" r="4" fill="#ff4fb8"/><circle cx="32" cy="-21" r="4" fill="#7fd8f7"/><circle cy="3" r="3" fill="#fff"/>', D],
      ["Hache plantée", '<path d="M-6 8 18-26" stroke="#8a5430" stroke-width="6" stroke-linecap="round"/><path d="M-14 8C-26 0-24-14-14-20L2-6C-2 2-6 6-14 8Z" fill="#b9c7d6"/><path d="M-20 8q8 4 18 0l-3 9-4-4-4 6-3-7Z" fill="#c81e3a"/>', C],
      ["Banane", '<path d="M-24-14C-20 6 8 12 26-10L30-18C24-18 22-14 18-10 4 0-10-4-18-18Z" fill="#ffd84a"/><path d="M26-19h6v5h-5Z" fill="#6b4a1a"/>', A, 0, true],
      ["String sur la tête", '<path d="M-31 4Q0-12 31 4" fill="none" stroke="#ff4fb8" stroke-width="5" stroke-linecap="round"/><path d="M-19-2Q0-9 19-2L4-26H-4Z" fill="#ff4fb8"/><path d="M0-6-8-11V-1ZM0-6 8-11V-1Z" fill="#fff"/>', B, 0, true]
    ],
    g: [
      ["Aviateur", '<path d="M20 34h26v8c0 10-6 15-13 15s-13-6-13-16ZM54 34h26v7c0 10-6 16-13 16s-13-5-13-15Z" fill="#5a4a2acc" stroke="#d99a00" stroke-width="3"/><path d="M46 36h8" stroke="#d99a00" stroke-width="3"/>', A],
      ["Deal with it", '<path d="M10 34h80v6h-4v6h-4v6h-4v4H62v-4h-4v-6h-4v-6h-8v6h-4v6h-4v4H22v-4h-4v-6h-4v-6h-4Z" fill="#000"/><path d="M22 40h4v4h4v4h-4v-4h-4ZM58 40h4v4h4v4h-4v-4h-4Z" fill="#fff"/>', C],
      ["Ski", '<path d="M4 38h92v8H4Z" fill="#24111f"/><rect x="16" y="27" width="68" height="31" rx="14" fill="#ff7a1a" stroke="#fff" stroke-width="4"/><path d="M27 48 41 34M37 50 53 34" stroke="#ffffff99" stroke-width="4" stroke-linecap="round"/>', B],
      ["Plongée", '<path d="M88 44h10V4" fill="none" stroke="#ffd84a" stroke-width="6"/><rect x="15" y="26" width="70" height="34" rx="14" fill="#7fd8f766" stroke="#3f6df2" stroke-width="6"/><path d="M44 60q6-10 12 0Z" fill="#3f6df2"/>', B],
      ["Casque VR", '<path d="M4 36h92v10H4Z" fill="#3a2a3d"/><rect x="15" y="26" width="70" height="33" rx="9" fill="#24111f"/><path d="M24 34h52" stroke="#19e0f0" stroke-width="3" stroke-linecap="round"/>' + dot(28, 50, 3, "#ff4fb8"), C],
      ["Loupe", '<circle cx="64" cy="42" r="19" fill="#d9f3ff66" stroke="#24111f" stroke-width="5"/><path d="M78 56 94 74" stroke="#8a5430" stroke-width="8" stroke-linecap="round"/>', B],
      ["Rondes teintées", '<circle cx="35" cy="42" r="12" fill="#ff4fb8cc" stroke="#24111f" stroke-width="2.500"/><circle cx="65" cy="42" r="12" fill="#ff4fb8cc" stroke="#24111f" stroke-width="2.500"/><path d="M47 41h6" stroke="#24111f" stroke-width="2.500"/>', A],
      ["Visière laser", '<path d="M10 32h80l-3 18H57l-7-5-7 5H13Z" fill="#ffc21f"/><path d="M16 38h68l-1 7H59l-9-5-9 5H17Z" fill="#ff2f3f"/>', C],
      ["Ninja", '<path d="M0 26h100v32H0Z" fill="#24111f"/><path d="M20 34h60q4 8 0 16H20q-4-8 0-16Z" fill="#f3b6a0"/><path d="M96 34 116 24 108 40 118 50 96 46Z" fill="#24111f"/>' + two(x => dot(x, 42, 5, K)), C],
      ["Papillon", '<path d="M48 44C36 60 14 58 12 44 6 40 6 30 10 28 24 24 46 30 48 44ZM52 44C64 60 86 58 88 44 94 40 94 30 90 28 76 24 54 30 52 44Z" fill="#7a3fd1"/><path d="M42 45C34 53 22 52 21 44 24 36 38 36 42 45ZM58 45C66 53 78 52 79 44 76 36 62 36 58 45Z" fill="#e8d6ff"/>', B],
      ["Stores", '<g fill="#b8f02c"><path d="M16 32h31v4H16ZM53 32h31v4H53ZM16 39h31v4H16ZM53 39h31v4H53ZM18 46h28v4H18ZM54 46h28v4H54ZM21 53h22v4H21ZM57 53h22v4H57Z"/><path d="M16 32h3v22h-3ZM44 32h3v22h-3ZM53 32h3v22h-3ZM81 32h3v22h-3ZM47 37h6v4h-6Z"/></g>', B],
      ["Œil bionique", '<path d="M50 26h38v34H58L50 50Z" fill="#8fa3b8"/><circle cx="67" cy="42" r="11" fill="#24111f"/><circle cx="67" cy="42" r="6" fill="#ff2f3f"/><circle cx="65" cy="40" r="2" fill="#fff"/><path d="M82 31h.1M82 54h.1" stroke="#24111f" stroke-width="4" stroke-linecap="round"/>', D],
      ["Concombre", two(x => dot(x, 42, 13, "#3f9a3a") + dot(x, 42, 10.5, "#c8ec9a") + at([[-4, -2], [3, -4], [4, 3], [-2, 4]], (a, b) => dot(x + a, 42 + b, 1.3, "#8dbb5a"))), A],
      ["Groucho", '<g fill="#ffffff44" stroke="#24111f" stroke-width="4"><circle cx="34" cy="41" r="12"/><circle cx="66" cy="41" r="12"/><path d="M46 40h8" fill="none"/></g><path d="M22 26q12-6 22 0M56 26q10-6 22 0" fill="none" stroke="#24111f" stroke-width="6" stroke-linecap="round"/><path d="M50 42c8 6 10 16 0 17s-8-11 0-17Z" fill="#f3a98a"/><path d="M50 60C40 54 30 60 28 66 40 70 46 66 50 64 54 66 60 70 72 66 70 60 60 54 50 60Z" fill="#24111f"/>', C],
      ["Diamants", at([[35, 0], [65, 0]], x => `<path d="M${x - 9} 33h18l5 8-14 15-14-15Z" fill="#8fe9ff" stroke="#fff" stroke-width="2"/><path d="M${x - 14} 41h28M${x - 5} 41 ${x} 55 ${x + 5} 41 ${x} 33Z" fill="none" stroke="#fff" stroke-width="1.500"/>`) + '<path d="M48 40h4" stroke="#fff" stroke-width="4"/>', D],
      ["Slip sur la tête", '<path d="M8 20h84v12C76 34 66 44 62 60H38C34 44 24 34 8 32Z" fill="#fff"/><path d="M8 18h84v7H8Z" fill="#ff4a3d"/>' + two(x => dot(x, 42, 5, K)), B]
    ],
    x: [
      ["Grosse barbe", '<path fill-rule="evenodd" d="M10 52C14 60 26 56 34 54 40 50 60 50 66 54 74 56 86 60 90 52 94 78 74 100 50 102S6 78 10 52ZM31 67a19 12 0 1 0 38 0 19 12 0 1 0-38 0Z" fill="#6b3f22"/>', B],
      ["Barbe blanche", '<path fill-rule="evenodd" d="M12 54C20 62 28 56 36 54 44 50 56 50 64 54 72 56 80 62 88 54 92 76 76 86 70 94 62 92 58 102 50 108 42 102 38 92 30 94 24 86 8 76 12 54ZM31 67a19 12 0 1 0 38 0 19 12 0 1 0-38 0Z" fill="#fff"/>', C],
      ["Bouc", '<path d="M42 81h16q-1 13-8 17-7-4-8-17Z" fill="#4b2a18"/>', A],
      ["Peinture de guerre", '<path d="M12 50 32 53M13 57 32 59M88 50 68 53M87 57 68 59" stroke="#c81e3a" stroke-width="4" stroke-linecap="round"/>', A],
      ["Pansement", '<g transform="rotate(-28 74 58)"><rect x="61" y="53" width="26" height="10" rx="5" fill="#f2c39a"/><rect x="70" y="53" width="8" height="10" fill="#e0a676"/></g>', A],
      ["Tatouage « Maman »", `<path d="${HEART}" transform="translate(77 62)" fill="#e02838"/><path d="M62 60h30l-3 4 3 4H62l3-4Z" fill="#ffe39a"/><text x="77" y="66.500" font-family="sans-serif" font-size="6.500" font-weight="700" text-anchor="middle" fill="#24111f">MAMAN</text>`, B],
      ["Médaille", '<path d="M36 76 50 90 64 76" fill="none" stroke="#3f6df2" stroke-width="6"/><circle cx="50" cy="94" r="9" fill="#ffc21f"/><path d="M50 88l2 4 4 0-3 3 1 4-4-2-4 2 1-4-3-3 4 0Z" fill="#fff5c4"/>', C],
      ["Perles", at([[20, 78], [27, 83], [35, 87], [44, 89], [53, 89], [62, 87.5], [70, 84], [78, 79]], (x, y) => dot(x, y, 4.6, "#fff") + dot(x - 1.3, y - 1.3, 1.3, "#ffd6ea")), A],
      ["Boucles d'oreilles", at([[5, 0], [95, 0]], x => line(`M${x} 54v6`, "#ffc21f", 2.5) + `<path d="M${x} 60 ${x + 6} 68 ${x} 78 ${x - 6} 68Z" fill="#19c8f0"/>`), B],
      ["Écharpe", '<path d="M8 78Q50 98 92 78L94 88Q50 108 6 88Z" fill="#ff4a3d"/><path d="M66 88h14v24H66Z" fill="#e02838"/>' + line("M20 84v8M34 89v8M48 91v8M68 100h10", "#fff", 3), B],
      ["Morve", '<path d="M46 52h7v9a3.500 3.500 0 0 1-7 0Z" fill="#a8e04a"/>', A],
      ["Stress", '<path d="M86 14c6 8 7 11 7 14a7 7 0 0 1-14 0c0-3 1-6 7-14ZM14 20c4 6 5 8 5 10a5 5 0 0 1-10 0c0-2 1-4 5-10Z" fill="#59c4f7"/>', A],
      ["Code-barres", '<rect x="65" y="22" width="24" height="15" fill="#fff"/><path d="M68 24h1.500v11H68ZM71 24h3v11h-3ZM75.500 24h1v11h-1ZM78 24h2v11h-2ZM81.500 24h1v11h-1ZM84 24h2.500v11H84Z" fill="#24111f"/>', A],
      ["Paillettes", put2("M0-8 2-2 8 0 2 2 0 8-2 2-8 0-2-2Z", [[18, 28, 1], [82, 30, .8], [14, 62, .7], [86, 64, 1], [70, 20, .6], [28, 18, .6]], "#fff"), B],
      ["Mouches", at([[6, 18], [90, 10], [96, 40]], (x, y) => `<ellipse cx="${x - 3}" cy="${y - 3}" rx="4" ry="2.500" fill="#ffffffbb" transform="rotate(30 ${x} ${y})"/><ellipse cx="${x + 3}" cy="${y - 3}" rx="4" ry="2.500" fill="#ffffffbb" transform="rotate(-30 ${x} ${y})"/>` + dot(x, y, 2.6, K)), A],
      ["Veine énervée", line("M72 18 78 24 72 30M90 18 84 24 90 30M75 15 81 21 87 15M75 33 81 27 87 33", "#e02838", 3), A],
      ["Couteau dans le dos", '<path d="M88 52 104 40 110 46 94 58Z" fill="#24111f"/><path d="M92 58 80 66 88 50Z" fill="#c9d3de"/><path d="M80 66q-2 12-6 14-1-9 2-15Z" fill="#c81e3a"/>', C],
      ["Écran de fumée", '<g fill="#ffffff88"><circle cx="16" cy="88" r="13"/><circle cx="36" cy="96" r="13"/><circle cx="62" cy="96" r="14"/><circle cx="84" cy="88" r="13"/></g>', B]
    ],
    // Aura : dessinée derrière le perso, peut déborder de -20 à 120
    a: [
      ["Rien", "", 0],
      ["Halo", '<circle cx="50" cy="50" r="60" fill="#ffd84a55"/><circle cx="50" cy="50" r="54" fill="#ffd84a66"/>', 0],
      ["Étincelles", put2(STAR, [[-8, 20, .5], [108, 26, .6], [-6, 74, .6], [106, 80, .45], [16, -4, .4], [88, -2, .5]], "#ffd84a"), 0],
      ["Rayons", `<path d="${burst(14, 68, 44)}" fill="#ffc21f"/>`, B],
      ["Ailes d'ange", both('<path d="M22 66C-4 68-24 44-20 12-10 22-2 22 8 22 22 26 30 44 22 66Z" fill="#fff"/>' + line("M-13 26C-8 44 4 54 18 56M-4 28C0 40 8 46 18 48", "#cfd8e6", 2.5)), C],
      ["Ailes de démon", both('<path d="M22 64C8 52 0 56-4 66-8 54-14 50-22 52-20 32-10 14 4 6 4 22 12 30 24 32Z" fill="#8f1239"/>' + line("M4 8C-2 24-4 40-4 62M4 8C-8 22-16 34-21 50", "#5c0a24", 2.5)), C],
      ["Ailes de papillon", both('<path d="M22 50C2 50-22 32-18 10-2 2 20 20 24 44Z" fill="#7fd8f7"/><path d="M22 52C6 52-12 62-10 82 4 94 22 78 26 58Z" fill="#ff9fcb"/>' + dot(-4, 20, 5, "#fff") + dot(2, 74, 5, "#fff")), C],
      ["Flammes", '<path d="M50 108C6 108-18 82-12 50-6 58-2 58 0 54-4 32 8 14 20-6 24 6 30 10 34 8 38-2 44-12 52-22 58-8 66-2 70 8 76 4 80-2 82-8 96 14 104 34 100 54 104 58 108 56 112 48 118 82 94 108 50 108Z" fill="#ff5a1f"/><path d="M50 106C16 106-4 86 2 62 8 66 10 64 12 60 12 40 24 28 32 14 40 22 46 8 52-4 60 10 66 24 72 16 82 32 88 44 88 60 92 64 94 64 98 60 104 86 84 106 50 106Z" fill="#ffc21f"/>', C],
      ["Cape", '<path d="M18 40C2 70-10 92-16 106 6 98 28 110 50 104 72 110 94 98 116 106 110 92 98 70 82 40Z" fill="#c81e3a"/>', B],
      ["Pluie de cœurs", put2(HEART, [[-9, 18, .8, -15], [109, 14, .7, 15], [-12, 58, .55, -10], [111, 60, .85, 12], [10, -10, .5, -20], [92, -12, .6, 15], [-6, 90, .6], [106, 94, .5]], "#ff4f7d"), B],
      ["Électrique", put2(BOLT, [[-9, 24, 1.1, 15], [109, 22, 1.1, -15], [-10, 74, .9, -10], [110, 76, .9, 10], [14, -8, .8, 20], [86, -8, .8, -20]], "#ffe14a"), B],
      ["Arc-en-ciel", at([[66, "#ff3b3b"], [61, "#ff9a2e"], [56, "#ffe14a"], [51, "#2fd06f"]], (r, c) => `<circle cx="50" cy="54" r="${r}" fill="${c}"/>`), D],
      ["Bulles", at([[-8, 24, 8], [108, 40, 9], [-10, 66, 5], [106, 78, 6], [12, -6, 6], [94, 2, 5], [-2, 92, 7]], (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#bfeaff66" stroke="#7fd8f7" stroke-width="2"/>` + dot(x - r * .3, y - r * .3, r * .25, "#fff")), A],
      ["Paon", at(Array.from({ length: 9 }, (_, i) => [-68 + i * 17]), r => `<g transform="rotate(${r} 50 70)"><ellipse cx="50" cy="12" rx="10" ry="22" fill="#14a874"/><circle cx="50" cy="1" r="6.500" fill="#ffc21f"/><circle cx="50" cy="1" r="3.500" fill="#2743e3"/></g>`), D],
      ["Tentacules", both(line("M30 80C10 84 6 100-10 96S-14 80-6 84", "#7a3fd1", 9) + line("M22 62C4 60 0 72-12 66S-14 50-6 54", "#7a3fd1", 8) + line("M22 40C6 34 2 44-10 36S-10 22-3 27", "#7a3fd1", 7)), C],
      ["Billets", at([[-9, 20, -20], [109, 26, 18], [-10, 62, 12], [110, 70, -14], [14, -10, 10], [88, -10, -12], [-4, 94, -8]], (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-12" y="-7" width="24" height="14" rx="2" fill="#3fbf6a"/><circle r="4" fill="#c9f5d4"/></g>`), C],
      ["Fumée noire", '<g fill="#3a2a3d99"><circle cx="-4" cy="70" r="16"/><circle cx="104" cy="70" r="16"/><circle cx="4" cy="36" r="17"/><circle cx="96" cy="36" r="17"/><circle cx="26" cy="6" r="17"/><circle cx="74" cy="6" r="17"/><circle cx="50" cy="-4" r="15"/></g>', B],
      ["Notes de musique", at([[-10, 28, "#ff4fb8"], [106, 20, "#3f6df2"], [-8, 78, "#14a874"], [108, 74, "#ff7a1a"]], (x, y, c) => `<path d="M${x} ${y}v-18l12-3v18" fill="none" stroke="${c}" stroke-width="3.500"/>` + `<ellipse cx="${x - 3}" cy="${y}" rx="5" ry="4" fill="${c}"/><ellipse cx="${x + 9}" cy="${y - 3}" rx="5" ry="4" fill="${c}"/>`), B],
      ["Aura divine", `<path d="${burst(24, 72, 56)}" fill="#fff3b0"/><circle cx="50" cy="50" r="58" fill="#ffc21f"/><circle cx="50" cy="50" r="52" fill="#fff"/>`, D],
      ["Trou noir", '<ellipse cx="50" cy="52" rx="74" ry="24" fill="#ff7a1a" transform="rotate(-18 50 52)"/><ellipse cx="50" cy="52" rx="66" ry="17" fill="#ffe39a" transform="rotate(-18 50 52)"/><circle cx="50" cy="50" r="53" fill="#1a0c22"/>', D]
    ],
    // Tenue : coupée à la forme du corps, à partir de y = 78
    v: [
      ["Rien", "", 0],
      ["T-shirt blanc", tee("#fff", line("M34 85q16 7 32 0", "#d5ccd9", 2.5)), 0],
      ["Marinière", tee("#fff", line("M-6 90Q50 106 106 90M-6 98Q50 114 106 98", "#1a2ea8", 3.5)), 0],
      ["Costard", tee("#2b2f45", '<path d="M36 84 50 104 64 84Q50 89 36 84Z" fill="#fff"/><path d="M47 88h6l3 14h-12Z" fill="#c81e3a"/>'), B],
      ["Smoking", tee("#1a1018", '<path d="M34 84 50 106 66 84Q50 90 34 84Z" fill="#fff"/><path d="M50 90 40 85v10ZM50 90 60 85v10Z" fill="#24111f"/>' + dot(50, 98, 1.6, K)), C],
      ["Maillot bleu", tee("#2743e3", line("M36 85q14 7 28 0", "#fff", 3) + '<text x="50" y="99" font-family="sans-serif" font-size="11" font-weight="800" text-anchor="middle" fill="#fff">10</text>'), B],
      ["Maillot rayé", tee("#fff", '<path d="M4 76h12v30H4ZM28 76h12v30H28ZM60 76h12v30H60ZM84 76h12v30H84Z" fill="#6fc3f0"/>'), A],
      ["Hawaïenne", tee("#ff7a5c", put2(HEART, [[16, 90, .5, 0], [16, 90, .5, 90], [16, 90, .5, 180], [16, 90, .5, 270], [82, 91, .5, 0], [82, 91, .5, 90], [82, 91, .5, 180], [82, 91, .5, 270]], "#fff3a0") + '<path d="M40 86 50 100 60 86Q50 89 40 86Z" fill="#fff"/>'), B],
      ["Gilet jaune", tee("#e6ff2a", '<path d="M44 84h12v26H44Z" fill="#fff"/><path d="M-4 91h48v5H-4ZM56 91h48v5H56Z" fill="#c4c8d4"/>'), A],
      ["Kimono", tee("#fff", '<path d="M30 82 54 106h-8L24 82ZM70 82 44 110h10L76 82Z" fill="#e02838"/><path d="M-4 96h108v12H-4Z" fill="#24111f"/>'), B],
      ["Pull moche", tee("#14a874", line("M-4 86l7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6", "#fff", 2.5) + '<path d="M44 102 50 92 56 102Z" fill="#ff4a3d"/>' + dot(20, 99, 3, "#ffd84a") + dot(80, 99, 3, "#ffd84a")), A],
      ["Salopette", tee("#ff4a3d", '<path d="M26 76h9v16h30V76h9v34H26Z" fill="#3f6df2"/>' + dot(31, 92, 3, "#ffd84a") + dot(69, 92, 3, "#ffd84a")), B],
      ["Prisonnier", tee("#fff", '<path d="M-6 84Q50 101 106 84V89Q50 106-6 89ZM-6 94Q50 111 106 94V99Q50 116-6 99Z" fill="#24111f"/><rect x="60" y="86" width="20" height="8" fill="#ffd84a"/>'), A],
      ["Super-héros", tee("#2743e3", '<path d="M36 82h28l6 7-20 19-20-19Z" fill="#ffd84a"/><path d="M50 87l3 5h5l-4 4 2 6-6-3-6 3 2-6-4-4h5Z" fill="#e02838"/>'), C],
      ["Armure", tee("#a9b7c6", line("M50 88v20M-4 90Q50 107 104 90", "#6f8093", 2.5) + dot(16, 88, 2, "#5a6a7c") + dot(84, 88, 2, "#5a6a7c") + dot(34, 97, 2, "#5a6a7c") + dot(66, 97, 2, "#5a6a7c")), C],
      ["Blouse blanche", tee("#fff", line("M38 85 50 104 62 85", "#cfd8e6", 2.5) + line("M34 82C30 98 44 100 44 94M66 82v10", "#3f6df2", 2.5) + dot(66, 94, 3.5, "#8fa3b8")), B],
      ["Fourrure léopard", tee("#e0a34a", at([[8, 88], [22, 93], [36, 97], [64, 97], [78, 93], [92, 88]], (x, y) => dot(x, y, 3.6, "#5f3214") + dot(x, y, 1.6, "#e0a34a")) + '<path d="M34 83 50 104 66 83Q50 90 34 83Z" fill="#fff5e4"/>'), C],
      ["Toge", '<path d="M-10 60 110 96V112H-10Z" fill="#fff"/>' + line("M-6 68 106 101M-6 82 60 104", "#d9cfe0", 2.5) + dot(14, 70, 5, "#ffc21f"), B],
      ["Blouson de cuir", tee("#24111f", '<path d="M34 83 50 108 66 83 76 84 60 110H40L24 84Z" fill="#4a3a47"/><path d="M42 87 50 104 58 87Q50 90 42 87Z" fill="#fff"/>' + dot(22, 90, 1.8, "#d9d9e2") + dot(78, 90, 1.8, "#d9d9e2")), C],
      ["Tenue en or", tee("#ffc21f", line("M12 92l6-6M30 98l8-8M62 100l8-8M82 94l6-6", "#fff5c4", 3) + '<path d="M44 85h12l4 6-10 11-10-11Z" fill="#8fe9ff"/>'), D],
      ["Dentelle", tee("#24111fcc", at([[6, 80], [18, 83], [30, 86], [42, 87], [54, 87], [66, 86], [78, 83], [90, 80]], (x, y) => `<circle cx="${x + 2}" cy="${y}" r="5" fill="none" stroke="#24111f" stroke-width="2.500"/>`) + '<path d="M50 90 43 86v9ZM50 90 57 86v9Z" fill="#ff4fb8"/>'), B, 0, true],
      ["Latex rouge", tee("#c81e3a", line("M14 90q10 5 20 7M66 97q12-2 18-6", "#ffffffaa", 3) + line("M50 88v20", "#d9d9e2", 3, 'stroke-dasharray="2 2" stroke-linecap="butt"')), C, 0, true],
      ["String rouge", line("M-6 78Q50 92 106 78", "#e0214f", 4) + '<path d="M30 84Q50 88 70 84L53 110H47Z" fill="#e0214f"/>' + dot(50, 87, 2.5, "#fff"), A, 0, true],
      ["String en dentelle", line("M-6 77Q50 91 106 77M-6 82Q50 96 106 82", K, 2) + `<path d="M28 84Q50 89 72 84L53 110H47Z" fill="${K}cc"/>` + at([[38, 89], [50, 91], [62, 89], [45, 97], [55, 97]], (x, y) => dot(x, y, 2, "#ff9fcb")) + '<path d="M50 86 43 82v8ZM50 86 57 82v8Z" fill="#ff4fb8"/>', B, 0, true],
      ["String léopard", line("M-6 78Q50 92 106 78", "#5f3214", 4) + '<path d="M28 84Q50 88 72 84L53 110H47Z" fill="#e0a34a"/>' + at([[37, 88], [48, 91], [60, 88], [44, 98], [55, 98]], (x, y) => dot(x, y, 2.8, "#5f3214") + dot(x, y, 1.1, "#e0a34a")), B, 0, true],
      ["String éléphant", line("M-6 78Q50 92 106 78", "#6f8093", 4) + '<circle cx="33" cy="89" r="9" fill="#8fa3b8"/><circle cx="67" cy="89" r="9" fill="#8fa3b8"/><circle cx="33" cy="89" r="5" fill="#ff9fcb"/><circle cx="67" cy="89" r="5" fill="#ff9fcb"/><path d="M39 84h22l-5 26H44Z" fill="#a9bacb"/>' + line("M46 95h8M46 99h8", "#6f8093", 1.5) + dot(45, 89, 1.8, K) + dot(55, 89, 1.8, K), C, 0, true],
      ["String en or", line("M-6 78Q50 92 106 78", "#ffc21f", 4, 'stroke-dasharray="5 3" stroke-linecap="butt"') + '<path d="M30 84Q50 88 70 84L53 110H47Z" fill="#ffc21f"/>' + line("M39 89l5 5M56 88l-4 5", "#fff5c4", 2.5), D, 0, true],
      ["Mankini", line("M5 14 42 100M95 14 58 100", "#b8f02c", 6) + '<path d="M36 88Q50 92 64 88L54 110H46Z" fill="#b8f02c"/>', C, 0, true]
    ],
    // Objet : tenu à droite, la main (couleur du corps) est en (97, 78)
    o: [
      ["Rien", "", 0],
      ["Micro", '<path d="M93 60h8l-1 38h-6Z" fill="#24111f"/><circle cx="97" cy="52" r="10" fill="#8fa3b8"/><path d="M88 49h18M88 55h18M94 43v18M100 43v18" stroke="#5a6a7c" stroke-width="1.500"/>' + hand, 0],
      ["Fleur", line("M97 92V48", "#14a874", 4) + at([[97, 34], [106, 41], [103, 51], [91, 51], [88, 41]], (x, y) => dot(x, y, 6.5, "#ff4fb8")) + dot(97, 43, 5, "#ffd84a") + hand, 0],
      ["Bière", '<path d="M84 50h22v38H84Z" fill="#ffb41f"/><path d="M106 56h9v22h-9" fill="none" stroke="#fff" stroke-width="4"/><g fill="#fff"><circle cx="87" cy="49" r="6"/><circle cx="95" cy="46" r="7"/><circle cx="103" cy="49" r="6"/></g>' + hand, A],
      ["Baguette", '<g transform="rotate(14 97 70)"><rect x="90" y="26" width="14" height="72" rx="7" fill="#d9923b"/><path d="M92 40l10-5M92 52l10-5M92 64l10-5" stroke="#f7d79a" stroke-width="3" stroke-linecap="round"/></g>' + hand, A],
      ["Épée", '<path d="M93 70V30L97 20 101 30V70Z" fill="#d9e3ee"/><path d="M97 24V70" stroke="#a9b7c6" stroke-width="1.500"/><path d="M84 66h26v6H84Z" fill="#ffc21f"/><path d="M94 72h6v18h-6Z" fill="#8a5430"/>' + hand, C],
      ["Sabre laser", '<rect x="92" y="14" width="10" height="56" rx="5" fill="#4aff8c88"/><rect x="94.500" y="17" width="5" height="54" rx="2.500" fill="#eafff1"/><path d="M92 68h10v24H92Z" fill="#8fa3b8"/>' + hand, D],
      ["Pancarte CHUT", '<path d="M95 48h4v48h-4Z" fill="#8a5430"/><rect x="76" y="28" width="42" height="24" rx="3" fill="#fff"/><text x="97" y="45" font-family="sans-serif" font-size="13" font-weight="800" text-anchor="middle" fill="#c81e3a">CHUT</text>' + hand, B],
      ["Glace", '<path d="M88 58h18l-9 32Z" fill="#d9923b"/><circle cx="97" cy="52" r="10" fill="#ff9fcb"/><circle cx="97" cy="40" r="8" fill="#8ff0c4"/><circle cx="97" cy="31" r="3" fill="#e02838"/>' + hand, A],
      ["Téléphone", '<rect x="86" y="44" width="22" height="42" rx="4" fill="#24111f"/><rect x="88.500" y="48" width="17" height="32" fill="#7fd8f7"/>' + `<path d="${HEART}" transform="translate(97 62) scale(.45)" fill="#ff2f6d"/>` + hand, A],
      ["Marteau", '<path d="M94 46h6v48h-6Z" fill="#8a5430"/><path d="M82 34h26l7 6-7 10H82Z" fill="#6f8093"/>' + hand, A],
      ["Ballon", line("M97 78Q91 60 97 44", "#fff", 2) + '<ellipse cx="97" cy="26" rx="15" ry="18" fill="#ff4a3d"/><path d="M94 47 97 42 100 47Z" fill="#ff4a3d"/><ellipse cx="91" cy="19" rx="3.500" ry="5" fill="#ffffff88"/>' + hand, A],
      ["Sceptre", '<path d="M95 44h4v52h-4Z" fill="#ffc21f"/><circle cx="97" cy="36" r="10" fill="#7a3fd1"/><circle cx="94" cy="33" r="3" fill="#ffffffaa"/><path d="M85 44Q97 54 109 44L105 52H89Z" fill="#ffc21f"/>' + hand, C],
      ["Pilon de poulet", '<path d="M94 62h6v26h-6Z" fill="#fff5e4"/><circle cx="93.500" cy="90" r="4" fill="#fff5e4"/><circle cx="100.500" cy="90" r="4" fill="#fff5e4"/><path d="M97 66C84 62 82 38 97 34 112 38 110 62 97 66Z" fill="#b8652a"/>' + line("M91 46q2-5 6-6", "#e39a5a", 3) + hand, A],
      ["Café", '<path d="M86 52h22l-3 36H89Z" fill="#fff"/><path d="M87 62h20l-1 12H88Z" fill="#8a5430"/><rect x="84" y="47" width="26" height="6" rx="3" fill="#24111f"/>' + line("M93 42q4-4 0-9M101 42q4-4 0-9", "#ffffffcc", 2.5) + hand, A],
      ["Poêle", '<circle cx="97" cy="36" r="17" fill="#24111f"/><circle cx="97" cy="36" r="12.500" fill="#4a3a47"/><path d="M94 52h6v42h-6Z" fill="#24111f"/>' + hand, B],
      ["Mégaphone", '<path d="M84 60 112 42V82L84 70Z" fill="#ff4a3d"/><path d="M110 40h6v44h-6Z" fill="#fff"/><path d="M80 59h8v12h-8Z" fill="#24111f"/>' + line("M120 52l7-4M121 62h8M120 72l7 4", "#ffd84a", 3) + hand, C],
      ["Doigt d'honneur", '<path d="M93 74V44a4.500 4.500 0 0 1 9 0V74Z" fill="currentColor" stroke="#24111f" stroke-width="2.500"/><rect x="84" y="62" width="26" height="24" rx="8" fill="currentColor" stroke="#24111f" stroke-width="2.500"/>' + line("M91 64v8M103 64v8", K, 2), B],
      ["Cocktail", '<path d="M82 46h30L97 64Z" fill="#ff7fc0"/><path d="M95.500 62h3v24h-3ZM88 86h18v4H88Z" fill="#fff"/>' + dot(108, 44, 5, "#ffa21f") + line("M98 56 90 34", "#14a874", 2.5) + hand, B],
      ["Trophée", '<path d="M86 34h22c0 18-4 26-11 28-7-2-11-10-11-28Z" fill="#ffc21f"/>' + line("M86 38h-7q0 12 9 13M108 38h7q0 12-9 13", "#ffc21f", 3.5) + '<path d="M95 60h4v12h-4ZM88 84h18v7H88Z" fill="#d99a00"/>' + hand, D],
      ["Guitare", '<g transform="rotate(24 97 70)"><path d="M94 22h6v44h-6Z" fill="#8a5430"/><path d="M92 14h10v10H92Z" fill="#24111f"/><circle cx="97" cy="68" r="11" fill="#e02838"/><circle cx="97" cy="84" r="14" fill="#e02838"/><circle cx="97" cy="76" r="4.500" fill="#24111f"/></g>', D],
      ["Balai", '<path d="M95 24h4v52h-4Z" fill="#8a5430"/><path d="M88 80h18l5 20H83Z" fill="#ffc21f"/><path d="M88 80h18v4H88Z" fill="#c81e3a"/>' + hand, A],
      ["Tomate", '<circle cx="97" cy="62" r="13" fill="#f0362a"/><path d="M97 50l3 4 6-1-4 5-5-2-5 2-4-5 6 1Z" fill="#14a874"/><circle cx="92" cy="60" r="2.500" fill="#ffffff88"/>' + hand, A],
      ["Sac de billets", '<path d="M90 48C78 62 78 88 97 88S116 62 104 48Z" fill="#c9a26b"/><path d="M88 40h18l-4 9H92Z" fill="#c9a26b"/><path d="M89 47h16v4H89Z" fill="#8a5430"/><text x="97" y="77" font-family="sans-serif" font-size="18" font-weight="800" text-anchor="middle" fill="#14a874">€</text>', C],
      ["Tronçonneuse", '<path d="M94 26q4-6 8 0V62h-8Z" fill="#c9d3de" stroke="#6f8093" stroke-width="2.500" stroke-dasharray="3 2"/><path d="M84 60h28v18H84Z" fill="#ff7a1a"/><path d="M88 78h20v5H88Z" fill="#24111f"/>' + hand, D],
      ["Cravache", line("M97 88 104 30", K, 4) + '<path d="M99 30h11l-2-15h-7Z" fill="#c81e3a"/>' + hand, B, 0, true],
      ["Plumeau", '<path d="M95 56h4v38h-4Z" fill="#24111f"/><g fill="#ff9fcb"><circle cx="90" cy="50" r="8"/><circle cx="104" cy="50" r="8"/><circle cx="88" cy="38" r="8"/><circle cx="106" cy="38" r="8"/><circle cx="97" cy="30" r="9"/><circle cx="97" cy="43" r="9"/></g>' + hand, B, 0, true]
    ]
  };
};
