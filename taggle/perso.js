"use strict";
/* Les personnages : pièces dessinées, rendu et éditeur.
   Pour ajouter un cosmétique, ajoute une ligne ["Nom", "<svg…>"] à la FIN d'une liste. */

const INK = "#24111f";
const HEART = "M0 9C-14-1-10-11-4-11-1-11 0-8 0-7 0-8 1-11 4-11 10-11 14-1 0 9Z";
const STAR = "M0-13 4-4 13-4 6 3 8 12 0 7-8 12-6 3-13-4-4-4Z";
const two = f => f(36) + f(64);

const COLORS = ["#ff9fcb", "#ff4fb8", "#ff4a3d", "#ff9a2e", "#ffd84a", "#c3e84a", "#14a874", "#8ff0c4", "#7fd8f7", "#3f6df2", "#b69cff", "#7a3fd1", "#d98a5f", "#f3b6a0", "#ffffff", "#8fa3b8", "#3a2a3d"];

const PARTS = {
  // [nom, dessin, hauteur où se pose le chapeau]
  s: [
    ["Rond", '<circle cx="50" cy="50" r="46"/>', 7],
    ["Carré", '<rect x="6" y="8" width="88" height="86" rx="27"/>', 10],
    ["Triangle", '<path d="M50 13 87 82H13Z" stroke-width="22" stroke-linejoin="round"/>', 11],
    ["Fleur", '<circle cx="50" cy="22" r="20"/><circle cx="76" cy="38" r="20"/><circle cx="68" cy="70" r="22"/><circle cx="32" cy="70" r="22"/><circle cx="24" cy="38" r="20"/><circle cx="50" cy="50" r="26"/>', 7],
    ["Dôme", '<path d="M4 94V50a46 46 0 0 1 92 0v44Z"/>', 7],
    ["Losange", '<path d="M50 6 94 50 50 94 6 50Z" stroke-width="12" stroke-linejoin="round"/>', 11],
    ["Œuf", '<ellipse cx="50" cy="50" rx="39" ry="48"/>', 6],
    ["Boulon", '<path d="M30 8h40l24 24v38L70 94H30L6 70V32Z" stroke-width="8" stroke-linejoin="round"/>', 6],
    ["Patate", '<path d="M50 5c30-4 48 18 44 46s-20 46-46 43S2 78 6 50 24 8 50 5Z"/>', 8],
    ["Chat", '<path d="M8 30 22 4 36 18h28L78 4l14 26v36a28 28 0 0 1-28 28H36A28 28 0 0 1 8 66Z"/>', 20],
    ["Goutte", '<path d="M50 2C62 22 92 38 92 60a42 36 0 0 1-84 0C8 38 38 22 50 2Z"/>', 15],
    ["Cœur", '<path d="M50 96C20 74 3 54 3 32A24 24 0 0 1 50 20 24 24 0 0 1 97 32C97 54 80 74 50 96Z"/>', 14]
  ],
  p: [
    ["Uni", ""],
    ["Pois", '<circle cx="14" cy="20" r="7"/><circle cx="50" cy="16" r="7"/><circle cx="86" cy="20" r="7"/><circle cx="12" cy="56" r="7"/><circle cx="88" cy="56" r="7"/><circle cx="28" cy="86" r="7"/><circle cx="72" cy="86" r="7"/>'],
    ["Rayures", '<path d="M0-4h12v110H0ZM24-4h12v110H24ZM48-4h12v110H48ZM72-4h12v110H72Z"/>'],
    ["Moitié", '<path d="M50-4h54v110H50Z"/>'],
    ["Vache", '<path d="M0 0h34c4 14-8 24-20 22S0 34-4 30ZM70 0h34v36c-14 6-22-4-20-14S68 12 70 0ZM60 104c-4-14 8-22 20-18s16-10 24-8v26ZM-4 70c14-4 22 6 18 16s8 12 6 18H-4Z"/>'],
    ["Slip", '<path d="M-4 78h108v28H-4Z"/>'],
    ["Vagues", '<path d="M-4 30q9-12 18 0t18 0 18 0 18 0 18 0 18 0V-6H-4Z"/>'],
    ["Étoiles", [[16, 24], [84, 24], [50, 14], [16, 74], [84, 74], [50, 92]].map(([x, y]) => `<path d="${STAR}" transform="translate(${x} ${y}) scale(.7)"/>`).join("")]
  ],
  e: [
    ["Ronds", two(x => `<circle cx="${x}" cy="42" r="6"/>`)],
    ["Blasés", '<path d="M27 38h17a8.500 8.500 0 0 1-17 0ZM56 38h17a8.500 8.500 0 0 1-17 0Z"/>'],
    ["Choqués", two(x => `<circle cx="${x}" cy="41" r="11" fill="#fff"/><circle cx="${x}" cy="42" r="4.500"/>`)],
    ["Contents", '<path d="M27 45q9-13 18 0M55 45q9-13 18 0" fill="none" stroke="#24111f" stroke-width="5" stroke-linecap="round"/>'],
    ["Furieux", '<path d="M25 32 45 40a9 9 0 0 1-17 5ZM75 32 55 40a9 9 0 0 0 17 5Z"/>'],
    ["Amoureux", two(x => `<path d="${HEART}" transform="translate(${x} 43)" fill="#f0264f"/>`)],
    ["Cyclope", '<circle cx="50" cy="40" r="16" fill="#fff"/><circle cx="50" cy="41" r="7"/>'],
    ["Clin d'œil", '<circle cx="36" cy="42" r="6"/><path d="M55 43h18" stroke="#24111f" stroke-width="5" stroke-linecap="round"/>'],
    ["Aguicheurs", two(x => `<circle cx="${x}" cy="43" r="6"/>`) + '<path d="m30 37-7-5m11 3-4-8m40 10 7-5m-11 3 4-8" stroke="#24111f" stroke-width="3" stroke-linecap="round"/>'],
    ["Bigleux", two(x => `<circle cx="${x}" cy="41" r="11" fill="#fff"/>`) + '<circle cx="43" cy="43" r="4.500"/><circle cx="57" cy="43" r="4.500"/>'],
    ["K.-O.", two(x => `<path d="m${x - 7} 35 14 14m0-14-14 14" stroke="#24111f" stroke-width="5" stroke-linecap="round"/>`)],
    ["Défoncés", two(x => `<circle cx="${x}" cy="42" r="10" fill="#ffc9c2"/><path d="M${x - 10} 42a10 10 0 0 0 20 0Z" fill="#e8574d"/><circle cx="${x}" cy="45" r="4"/>`)]
  ],
  m: [
    ["Grande gueule", '<ellipse cx="50" cy="67" rx="15" ry="11"/>'],
    ["Dentier", '<rect x="31" y="58" width="38" height="17" rx="8"/><rect x="36" y="58" width="28" height="6" fill="#fff"/>'],
    ["Sourire en coin", '<path d="M33 62c12 9 25 7 36-4-1 13-10 20-19 20s-15-7-17-16Z"/>'],
    ["Langue", '<path d="M32 59h36a18 18 0 0 1-36 0Z"/><ellipse cx="52" cy="72" rx="9" ry="5" fill="#ff5a3c"/>'],
    ["Boudeuse", '<path d="M36 73q14-15 28 0" fill="none" stroke="#24111f" stroke-width="5" stroke-linecap="round"/>'],
    ["Bisou", '<path d="M50 60c5-6 14-1 12 5s-7 11-12 11-10-5-12-11 7-11 12-5Z" fill="#e0214f"/><path d="M41 67h18" stroke="#24111f" stroke-width="2.500"/>'],
    ["Vampire", '<path d="M31 60h38q-4 15-19 15T31 60Z"/><path d="m37 60 4 10 4-10Zm18 0 4 10 4-10Z" fill="#fff"/>'],
    ["Dents en or", '<rect x="32" y="59" width="36" height="16" rx="8"/><path d="M38 62h7v8h-7Zm9 0h7v8h-7Zm9 0h7v8h-7Z" fill="#ffc21f"/>'],
    ["Tirée", '<path d="M36 61h28" stroke="#24111f" stroke-width="5" stroke-linecap="round"/><path d="M44 62h16v13a8 8 0 0 1-16 0Z" fill="#ff6f8d"/><path d="M52 63v11" stroke="#c93a5c" stroke-width="2"/>'],
    ["Neutre", '<path d="M39 67h22" stroke="#24111f" stroke-width="5" stroke-linecap="round"/>']
  ],
  // Origine (0,0) : le sommet du crâne
  h: [
    ["Rien", ""],
    ["Casquette", '<path d="M-27 6a27 25 0 0 1 54 0Z" fill="#2743e3"/><path d="M4 0h38q6 8-4 8H4Z" fill="#1a2ea8"/><circle cy="-19" r="3.500" fill="#ffd84a"/>'],
    ["Couronne", '<path d="M-26 6-30-20-14-8 0-26 14-8 30-20 26 6Z" fill="#ffc21f"/><circle cx="-13" cy="-1" r="3" fill="#ff4a3d"/><circle cy="-1" r="3" fill="#3f6df2"/><circle cx="13" cy="-1" r="3" fill="#ff4a3d"/>'],
    ["Haut-de-forme", '<rect x="-20" y="-26" width="40" height="30" rx="3" fill="#24111f"/><path d="M-20-7h40v7h-40Z" fill="#ff4a3d"/><rect x="-33" y="0" width="66" height="7" rx="3.500" fill="#24111f"/>'],
    ["Bonnet", '<circle cy="-20" r="7" fill="#fff"/><path d="M-28 2a28 21 0 0 1 56 0Z" fill="#14a874"/><rect x="-31" y="-1" width="62" height="10" rx="5" fill="#fff"/>'],
    ["Cornes", '<path d="M-31 11C-42-3-36-17-27-22-30-8-22-1-14 4ZM31 11C42-3 36-17 27-22 30-8 22-1 14 4Z" fill="#e02838"/>'],
    ["Auréole", '<ellipse cy="-14" rx="25" ry="7" fill="none" stroke="#ffd84a" stroke-width="6"/>'],
    ["Anniversaire", '<path d="M0-24 19 6h-38Z" fill="#ff4fb8"/><path d="m-9-9 14 8-4 7h-11l-6-3Z" fill="#7fd8f7"/><circle cy="-22" r="5" fill="#ffd84a"/>'],
    ["Toque", '<path d="M-20-2c-16-2-14-20-1-18 4-9 38-9 42 0 13-2 15 16-1 18Z" fill="#fff"/><rect x="-20" y="-5" width="40" height="13" rx="2" fill="#e6e0ea"/>'],
    ["Cow-boy", '<path d="M-20 2c0-30 12-26 20-20 8-6 20-10 20 20Z" fill="#9a5a2b"/><path d="M-20-6h40v6h-40Z" fill="#5f3214"/><path d="M-44-6q44 18 88 0-6 16-44 16T-44-6Z" fill="#9a5a2b"/>'],
    ["Lapin", '<g fill="#fff"><ellipse cx="-14" cy="-8" rx="8" ry="18" transform="rotate(-10 -14 -8)"/><ellipse cx="14" cy="-8" rx="8" ry="18" transform="rotate(10 14 -8)"/></g><g fill="#ff9fcb"><ellipse cx="-14" cy="-7" rx="4" ry="12" transform="rotate(-10 -14 -7)"/><ellipse cx="14" cy="-7" rx="4" ry="12" transform="rotate(10 14 -7)"/></g>'],
    ["Crête", '<path d="M-24 10-27-8-15-3-13-20-3-9 3-26 9-9 20-19 18-3 29-7 24 10Z" fill="#b8f02c"/>'],
    ["Nœud", '<path d="M0-4-24-18V10ZM0-4 24-18V10Z" fill="#ff4fb8"/><circle cy="-4" r="6" fill="#c91f83"/>'],
    ["Sorcier", '<path d="M-20 3C-12-8-8-20 10-27 6-18 14-6 20 3Z" fill="#5b21b6"/><ellipse cy="4" rx="37" ry="6" fill="#43158c"/><path d="M-3-12 0-7 5-7 1-3 3 2-2-1-7 1-5-4-8-8-4-8Z" fill="#ffd84a"/>'],
    ["Slip", '<path d="M-32-14h64v8C18-4 12 4 8 14H-8C-12 4-18-4-32-6Z" fill="#fff"/><path d="M-32-16h64v6h-64Z" fill="#3f6df2"/>'],
    ["Caca", '<path d="M-24 8c-10 0-10-12-1-12-4-8 3-11 8-10-2-8 8-7 14-13 6 4 9 8 5 13 7 0 11 4 8 10 14-1 13 12 5 12Z" fill="#8a5430"/><circle cx="-6" cy="-3" r="2.500" fill="#fff"/><circle cx="6" cy="-3" r="2.500" fill="#fff"/>'],
    ["Cône", '<path d="M-6-25H6L17 3h-34Z" fill="#ff7a1a"/><path d="M-10-14h20l4 9h-28Z" fill="#fff"/><rect x="-26" y="1" width="52" height="7" rx="3" fill="#ff7a1a"/>']
  ],
  g: [
    ["Rien", ""],
    ["Rondes", '<g fill="#ffffff55" stroke="#24111f" stroke-width="4"><circle cx="35" cy="42" r="13"/><circle cx="65" cy="42" r="13"/><path d="M48 41h4" fill="none"/></g>'],
    ["Soleil", '<path d="M14 33h72v5h-4c0 14-6 18-14 18s-14-6-15-15h-6c-1 9-7 15-15 15s-14-4-14-18h-4Z" fill="#24111f"/><path d="m25 40 8-1-7 10Zm34 0 8-1-7 10Z" fill="#ffffff66"/>'],
    ["Cœurs", two(x => `<path d="${HEART}" transform="translate(${x} 43) scale(1.500)" fill="#ff2f6d"/>`) + '<path d="M46 38h8" stroke="#ff2f6d" stroke-width="4"/>'],
    ["Étoiles", two(x => `<path d="${STAR}" transform="translate(${x} 42) scale(1.250)" fill="#ffc21f"/>`)],
    ["Monocle", '<circle cx="64" cy="42" r="13" fill="#ffffff55" stroke="#d99a00" stroke-width="4"/><path d="M76 47q6 18 0 32" fill="none" stroke="#d99a00" stroke-width="2.500"/>'],
    ["Pirate", '<path d="M10 26 90 40" stroke="#24111f" stroke-width="4"/><path d="M52 34h25c1 14-5 20-12 20s-13-6-13-20Z" fill="#24111f"/>'],
    ["Cinéma 3D", '<rect x="18" y="30" width="64" height="24" rx="4" fill="#fff"/><rect x="23" y="34" width="24" height="16" rx="2" fill="#ff2f3f"/><rect x="53" y="34" width="24" height="16" rx="2" fill="#19c8f0"/>'],
    ["Justicier", '<path fill-rule="evenodd" d="M14 32q36-8 72 0c0 18-8 24-18 23-8 0-12-7-18-7s-10 7-18 7c-10 1-18-5-18-23Zm14 10a8 7 0 0 0 16 0 8 7 0 0 0-16 0Zm28 0a8 7 0 0 0 16 0 8 7 0 0 0-16 0Z" fill="#24111f"/>'],
    ["Censuré", '<rect x="16" y="32" width="68" height="19" fill="#000"/>']
  ],
  x: [
    ["Rien", ""],
    ["Joues roses", '<ellipse cx="22" cy="57" rx="8" ry="5.500" fill="#ff5f86aa"/><ellipse cx="78" cy="57" rx="8" ry="5.500" fill="#ff5f86aa"/>'],
    ["Moustache", '<path d="M50 56c-5-5-14-4-18 2-3 4-8 3-10 0 0 11 20 13 28 4 8 9 28 7 28-4-2 3-7 4-10 0-4-6-13-7-18-2Z" fill="#4b2a18"/>'],
    ["Rousseurs", '<g fill="#a34f22"><circle cx="21" cy="54" r="2"/><circle cx="27" cy="58" r="2"/><circle cx="19" cy="61" r="2"/><circle cx="79" cy="54" r="2"/><circle cx="73" cy="58" r="2"/><circle cx="81" cy="61" r="2"/></g>'],
    ["Cicatrice", '<path d="M72 24 80 60M69 35l10-3M71 45l10-3M73 55l10-3" stroke="#a3213d" stroke-width="3" stroke-linecap="round"/>'],
    ["Larme", '<path d="M29 50c6 8 7 11 7 14a7 7 0 0 1-14 0c0-3 1-6 7-14Z" fill="#46b8f5"/>'],
    ["Clown", '<circle cx="50" cy="53" r="8" fill="#ff2f3f"/><circle cx="47" cy="50" r="2.500" fill="#fff"/>'],
    ["Papillon", '<path d="M50 90 30 80v20ZM50 90 70 80v20Z" fill="#ff2f3f"/><circle cx="50" cy="90" r="5" fill="#a80f22"/>'],
    ["Chaîne en or", '<path d="M22 78q28 22 56 0" fill="none" stroke="#ffc21f" stroke-width="5" stroke-dasharray="6 2"/><circle cx="50" cy="93" r="8" fill="#ffc21f"/><path d="M50 88v10m3-8c-7-3-7 3-3 3s4 6-3 3" fill="none" stroke="#8a5a00" stroke-width="2"/>'],
    ["Suçon", '<ellipse cx="76" cy="75" rx="7" ry="5" fill="#a8246b99" transform="rotate(-25 76 75)"/><ellipse cx="70" cy="80" rx="4" ry="3" fill="#a8246b77"/>'],
    ["Anneau", '<path d="M45 54a5 5 0 1 0 10 0" fill="none" stroke="#ffc21f" stroke-width="3" stroke-linecap="round"/>']
  ]
};

/* Pièces NSFW+ : ajoutées à la fin des listes, visibles seulement si le joueur a activé l'option. */
const NSFW = {
  p: [
    ["Bas résille", '<path d="M-10 66h120v40H-10Z" opacity=".35"/><path d="M-10 66h120M-10 90 14 66M2 102 38 66M26 102 62 66M50 102 86 66M74 102 110 66M110 90 86 66M98 102 62 66M74 102 38 66M50 102 14 66M26 102-10 66" stroke="#24111f" stroke-width="2.500" fill="none"/>']
  ],
  e: [
    ["Extase", two(x => `<circle cx="${x}" cy="41" r="11" fill="#fff"/><path d="M${x - 6} 32a6 6 0 0 0 12 0Z"/>`)]
  ],
  m: [
    ["Bâillon", '<path d="M4 60 40 63v9L4 69ZM96 60 60 63v9l36-3Z"/><circle cx="50" cy="67" r="12" fill="#f0264f"/><ellipse cx="46" cy="62" rx="4" ry="2.500" fill="#ffffff99"/>'],
    ["Bave", '<path d="M32 58h36a18 19 0 0 1-36 0Z"/><path d="M43 66h15v14a7.500 7.500 0 0 1-15 0Z" fill="#ff6f8d"/><path d="M62 70q5 9 5 14a4 4 0 0 1-8 0q0-6 3-14Z" fill="#bdeeff"/>'],
    ["Mordille", '<path d="M33 64q17 8 34 0-4 13-17 13T33 64Z" fill="#e0214f"/><path d="M42 65h7v7h-7Zm9 0h7v7h-7Z" fill="#fff"/>']
  ],
  h: [
    ["Capote", '<path d="M-27 4C-27-14-16-19-6-20-6-28 6-28 6-20 16-19 27-14 27 4Z" fill="#ffe39acc"/><path d="M-18-3q2-10 9-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><rect x="-31" y="1" width="62" height="8" rx="4" fill="#f0c654"/>'],
    ["Soutif", '<path d="M-30 4a14 20 0 0 1 28 0ZM2 4a14 20 0 0 1 28 0Z" fill="#e0214f"/><rect x="-35" y="1" width="70" height="6" rx="3" fill="#24111f"/><circle cy="2" r="4" fill="#ff9fcb"/>'],
    ["Aubergine", '<ellipse cx="1" cy="-7" rx="11" ry="15" fill="#6a2bb8"/><path d="M-9-19q10-6 20 0l-4 6-6-3-6 3Z" fill="#14a874"/><rect x="-1" y="-27" width="4" height="8" rx="2" fill="#14a874"/><path d="M-5-9q-1 6 2 10" fill="none" stroke="#ffffff88" stroke-width="3" stroke-linecap="round"/>'],
    ["Pêche", '<circle cx="-8" cy="-6" r="13" fill="#ff9a6b"/><circle cx="8" cy="-6" r="13" fill="#ff9a6b"/><path d="M0-17q-4 12 0 24" fill="none" stroke="#d9603a" stroke-width="3" stroke-linecap="round"/><path d="M0-18q4-10 15-8-3 9-15 8Z" fill="#14a874"/>'],
    ["Vibro", '<rect x="-8" y="-27" width="16" height="30" rx="8" fill="#ff4fb8"/><rect x="-11" y="-2" width="22" height="9" rx="3" fill="#fff"/><path d="M-16-22q-4 5 0 10m32-10q4 5 0 10M-22-25q-6 8 0 16m44-16q6 8 0 16" fill="none" stroke="#ff4fb8" stroke-width="3" stroke-linecap="round"/>'],
    ["Casquette cuir", '<path d="M-33-6q4-18 33-18T33-6L25 3h-50Z" fill="#24111f"/><path d="M-25-2h50v7h-50Z" fill="#4a3a47"/><path d="M-24 1h48" stroke="#d9d9e2" stroke-width="3" stroke-dasharray="4 2"/><path d="M-26 5h52q-6 8-26 8T-26 5Z" fill="#24111f"/><circle cy="-13" r="4" fill="#d9d9e2"/>']
  ],
  g: [
    ["Bandeau", '<path d="M5 34q45-9 90 0v17q-45 8-90 0Z" fill="#8f1239"/><path d="M12 39q38-7 76 0" fill="none" stroke="#ffffff55" stroke-width="3" stroke-linecap="round"/>'],
    ["Culotte", '<path d="M12 28h76v10C72 40 62 50 58 60H42C38 50 28 40 12 38Z" fill="#ff4fb8"/><path d="M12 28h76v5H12Z" fill="#fff"/><circle cx="50" cy="36" r="3" fill="#fff"/>'],
    ["Latex", '<path fill-rule="evenodd" d="M12 26q38-16 76 0 6 22-8 28-14 3-22 0-8-3-16 0-8 3-22 0-14-6-8-28Zm15 16a9 8 0 0 0 18 0 9 8 0 0 0-18 0Zm28 0a9 8 0 0 0 18 0 9 8 0 0 0-18 0Z" fill="#24111f"/><path d="M22 27q12-5 22-5" fill="none" stroke="#ffffff88" stroke-width="3" stroke-linecap="round"/>']
  ],
  x: [
    ["Collier SM", '<path d="M16 79q34 17 68 0v9q-34 17-68 0Z" fill="#24111f"/><path d="m24 83 4-7 5 10Zm16 6 4-8 4 9Zm12 1 4-9 4 8Zm15-4 5-10 4 7Z" fill="#d9d9e2"/><circle cx="50" cy="98" r="5" fill="none" stroke="#d9d9e2" stroke-width="3"/>'],
    ["Menottes", '<g fill="none" stroke="#c4c8d4" stroke-width="5"><circle cx="30" cy="88" r="9"/><circle cx="70" cy="88" r="9"/><path d="M40 88h20" stroke-dasharray="5 2" stroke-width="4"/></g>'],
    ["Cache-tétons", [32, 68].map(x => `<path d="M${x} 86v17m-3-17-2 15m8-15 2 15" stroke="#ffc21f" stroke-width="2" stroke-linecap="round"/><path d="${STAR}" transform="translate(${x} 84) scale(.75)" fill="#ff2f6d"/>`).join("")],
    ["Bisous", [[20, 60, -20], [80, 27, 15], [76, 78, -12]].map(([x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-9 0q4-7 9-3 5-4 9 3-4 7-9 7T-9 0Z" fill="#e0214f"/><path d="M-6 0H6" stroke="#8f1239" stroke-width="1.500"/></g>`).join("")],
    ["Harnais", '<path d="M10 66 50 84 90 66M50 84v16" fill="none" stroke="#24111f" stroke-width="6"/><circle cx="50" cy="84" r="7" fill="none" stroke="#d9d9e2" stroke-width="4"/>'],
    ["Fouet", '<path d="M84 96 94 66" stroke="#24111f" stroke-width="6" stroke-linecap="round"/><path d="M94 66q3-22-8-20t2 12 12-6-6-22" fill="none" stroke="#8f1239" stroke-width="3" stroke-linecap="round"/>']
  ]
};
for (const k in NSFW) PARTS[k].push(...NSFW[k].map(([n, d]) => [n, d, 0, true]));

let nsfwOn = localStorage.taggleNsfw === "1";
const allowed = part => nsfwOn || !part[3];
/* Remplace chaque pièce NSFW+ par la première de sa liste. */
function tame(a) {
  const out = { ...a };
  for (const k in PARTS) if (PARTS[k][out[k]][3]) out[k] = 0;
  return out;
}

/* Boudeuse et Neutre ne sont qu'un trait : ce trou, invisible sinon, s'ouvre quand le joueur parle au micro. */
const GAP = '<ellipse class="gap" cx="50" cy="67" rx="12" ry="12" transform="scale(0)"/>';
for (const m of PARTS.m) if (["Boudeuse", "Neutre"].includes(m[0])) m[1] += GAP;

/* Pièces de la boutique (cosmetiques.js) : [nom, dessin, hauteur du chapeau, NSFW+, prix] */
for (const [k, list] of Object.entries(BOUTIQUE())) (PARTS[k] ||= []).push(...list.map(([n, d, price, hat = 0, adult = false]) => [n, d, hat, adult, price]));
const owned = (k, i) => !PARTS[k][i][4] || purse.own.includes(k + i);

const TAPE = `<g transform="rotate(-9 50 67)"><rect x="24" y="59" width="52" height="16" rx="3" fill="#fff5e4"/><path d="m38 62 8 10m0-10-8 10m16-10 8 10m0-10-8 10" stroke="${INK}" stroke-width="3" stroke-linecap="round"/></g>`;

// Un masque par forme, partagé par tous les personnages : le motif ne déborde jamais.
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${PARTS.s.map((s, i) => `<mask id="forme${i}" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120"><g fill="#fff" stroke="#fff" stroke-width="0">${s[1]}</g></mask>`).join("")}</defs></svg>`);

const any = n => Math.floor(Math.random() * n);
/* Au hasard parmi ce que le joueur possède ; les bots, eux, se servent dans toute la boutique. */
function randomAv(all = false) {
  const c = COLORS[any(COLORS.length)];
  let c2; do c2 = COLORS[any(COLORS.length)]; while (c2 === c);
  const one = (k, from = 0) => { const ok = PARTS[k].map((_, i) => i).filter(i => i >= from && allowed(PARTS[k][i]) && (all || owned(k, i))); return ok[any(ok.length)] || 0; };
  const some = (k, chance) => Math.random() < chance ? one(k, 1) : 0;
  return { s: one("s"), c, p: some("p", .45), c2, e: one("e"), m: one("m"), h: some("h", .75), g: some("g", .35), x: some("x", .5), a: some("a", .25), v: some("v", .4), o: some("o", .3) };
}
/* Les données viennent d'autres joueurs : on ne garde que des valeurs connues. */
function cleanAv(a) {
  if (!a || typeof a !== "object") return randomAv();
  const out = {};
  for (const k in PARTS) out[k] = Number.isInteger(a[k]) && PARTS[k][a[k]] ? a[k] : 0;
  for (const k of ["c", "c2"]) out[k] = /^#[0-9a-f]{6}$/i.test(a[k]) ? a[k] : COLORS[k === "c" ? 0 : 1];
  return out;
}
function isDark(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 < 80;
}
function face(raw, mood = "") {
  const a = nsfwOn ? cleanAv(raw) : tame(cleanAv(raw)), shape = PARTS.s[a.s];
  // Sur un corps très sombre, un liseré clair garde le visage lisible.
  const rim = isDark(a.c) ? ' style="filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)"' : "";
  return `<svg class="face ${mood}" viewBox="${a.h ? "0 -26 100 126" : "0 0 100 100"}" aria-hidden="true" color="${a.c}">${PARTS.a[a.a][1]}<g fill="${a.c}" stroke="${a.c}" stroke-width="0">${shape[1]}</g>${a.p ? `<g mask="url(#forme${a.s})" fill="${a.c2}">${PARTS.p[a.p][1]}</g>` : ""}${a.v ? `<g mask="url(#forme${a.s})">${PARTS.v[a.v][1]}</g>` : ""}<g fill="${INK}"${rim}><g class="eyes">${PARTS.e[a.e][1]}</g><g class="mouth">${mood === "shut" ? TAPE : PARTS.m[a.m][1]}</g></g>${PARTS.x[a.x][1]}${PARTS.g[a.g][1]}${a.h ? `<g transform="translate(50 ${shape[2]})">${PARTS.h[a.h][1]}</g>` : ""}${PARTS.o[a.o][1]}</svg>`;
}

/* ---------- Éditeur ---------- */
const TABS = { s: "Forme", c: "Couleurs", p: "Motif", e: "Yeux", m: "Bouche", h: "Chapeau", g: "Lunettes", v: "Tenue", o: "Objet", a: "Aura", x: "Détail" };
const editor = {
  av: null, tab: "s", changed: null, trying: null, // trying : pièce essayée mais pas encore achetée
  open(av, changed) {
    this.av = cleanAv(av); this.changed = changed; this.trying = null;
    this.draw();
    document.getElementById("dPerso").showModal();
  },
  set(part) { this.trying = null; Object.assign(this.av, part); this.changed({ ...this.av }); this.draw(); },
  draw() {
    const box = document.getElementById("dPerso"), focus = document.activeElement?.dataset?.key, a = this.av, t = this.tab;
    box.querySelector("#pView").innerHTML = face(this.trying ? { ...a, [this.trying.k]: this.trying.i } : a, "talk");
    this.drawBuy(box);
    box.querySelector("#pTabs").innerHTML = Object.entries(TABS).map(([k, n]) => `<button data-key="t${k}" data-tab="${k}" aria-pressed="${k === t}">${n}</button>`).join("");
    const colors = (k, title) => `<fieldset><legend>${title}</legend><div class="dots-row">${COLORS.map(c => `<button class="dot" data-key="${k}${c}" data-k="${k}" data-v="${c}" style="background:${c}" aria-label="${title} ${c}" aria-pressed="${a[k] === c}"></button>`).join("")}<label class="free">Au choix<input type="color" data-free="${k}" value="${a[k]}"></label></div></fieldset>`;
    box.querySelector("#pGrid").innerHTML = t === "c" ? colors("c", "Corps") + colors("c2", "Motif") + (a.p ? "" : "<p>La couleur du motif se verra quand tu en auras choisi un.</p>")
      : `<div class="parts">${PARTS[t].map((p, i) => allowed(p) ? `<button data-key="${t}${i}" data-k="${t}" data-v="${i}" class="${owned(t, i) ? "" : "locked"}" aria-pressed="${this.trying ? this.trying.k === t && this.trying.i === i : a[t] === i}">${face({ ...a, [t]: i })}<span>${p[0]}</span>${owned(t, i) ? "" : `<em class="price">${p[4]} pts</em>`}${p[3] ? '<em class="adult">18+</em>' : ""}</button>` : "").join("")}</div>`;
    if (focus) [...box.querySelectorAll("[data-key]")].find(b => b.dataset.key === focus)?.focus({ preventScroll: true });
  },
  drawBuy(box) {
    const bar = box.querySelector("#pBuy"), { k, i } = this.trying || {}, p = this.trying && PARTS[k][i];
    bar.hidden = !p;
    bar.innerHTML = p ? `<span><b>${p[0]}</b>${purse.coins >= p[4] ? `${p[4]} points` : `Il te manque ${plural(p[4] - purse.coins, "point")}`}</span>${purse.coins >= p[4] ? '<button class="btn alt" data-buy>Acheter</button>' : '<button class="btn" data-purse>Gagner des points</button>'}` : "";
  }
};
document.getElementById("dPerso").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  if ("buy" in b.dataset) { const { k, i } = editor.trying; if (buy(k, i)) editor.set({ [k]: i }); }
  else if (b.dataset.k && b.dataset.k[0] !== "c" && !owned(b.dataset.k, +b.dataset.v)) { editor.trying = { k: b.dataset.k, i: +b.dataset.v }; editor.draw(); }
  else if (b.dataset.tab) { editor.tab = b.dataset.tab; editor.draw(); }
  else if (b.dataset.k) editor.set({ [b.dataset.k]: b.dataset.k[0] === "c" ? b.dataset.v : +b.dataset.v });
  else if (b.id === "pRandom") editor.set(randomAv());
});
document.getElementById("dPerso").addEventListener("change", e => { if (e.target.dataset.free) editor.set({ [e.target.dataset.free]: e.target.value }); });
