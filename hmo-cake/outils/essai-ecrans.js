// Contrôle la mise en page de chaque écran sur téléphone, tablette et ordinateur : node essai-ecrans.js
const fs = require("fs"), path = require("path");
const source = fs.readFileSync(path.join(__dirname, "essai-navigateur.js"), "utf8");
const debut = source.slice(0, source.indexOf("  const h = await onglet")).replace("js: async x =>", "cmd, js: async x =>");

// Exécuté dans la page : renvoie la liste des défauts mesurables.
function controle(principal) {
  const defauts = [], L = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > L) defauts.push("défilement horizontal");
  const visibles = [...document.querySelectorAll("main button, main input, main h2, main h3, .carte, #panneau")].filter(e => e.offsetParent && !e.closest(".plateau"));
  for (const e of visibles) {
    const r = e.getBoundingClientRect(), nom = e.id || e.textContent.trim().slice(0, 25) || e.className;
    if (r.left < -8 || r.right > L + 8) defauts.push("sort de l'écran : " + nom);
    if (e.matches(".btn, .puce, .rond") && e.scrollWidth > e.clientWidth + 2) defauts.push("texte coupé : " + nom);
  }
  const p = document.querySelector(principal)?.getBoundingClientRect();
  if (!p || !p.width) defauts.push("absent : " + principal);
  else if (p.bottom > innerHeight + 2 || p.top < 0) defauts.push("hors de la première vue : " + principal + " (bas à " + Math.round(p.bottom) + " sur " + innerHeight + ")");
  // Sur ordinateur : rien ne se chevauche, et seul le bilan a le droit de défiler.
  if (L >= 1000 && !document.body.classList.contains("tv")) {
    const blocs = [...document.querySelectorAll("h1, #vitrine, #plateauJeu, main h2, section > .carte, #panneau, header, .barre, #bSon")].filter(e => e.offsetParent || e.id === "bSon").map(e => [e.id || e.className || e.tagName, e.getBoundingClientRect()]).filter(b => b[1].width);
    const bilan = !document.getElementById("bilan").hidden;
    if (!bilan) blocs.forEach(([n, a], i) => blocs.slice(i + 1).forEach(([m, b]) => {
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) defauts.push("chevauchement : " + n + " et " + m);
    }));
    const reste = document.documentElement.scrollHeight - innerHeight;
    if (!bilan && reste > 1) defauts.push("défilement vertical de " + reste + " px");
  }
  if (!document.fonts.check("20px 'Bowlby One'")) defauts.push("police du jeu non chargée");
  return defauts;
}

const scenario = `
  const o = await onglet("écrans");
  const tailles = [["telephone", 390, 844], ["petit", 360, 640], ["tablette", 820, 1180], ["ordi", 1366, 650], ["ordi-moyen", 1536, 730], ["ordi-grand", 1920, 950], ["fenetre", 1024, 700]];
  async function passe(ecran, principal) {
    for (const [nom, width, height] of tailles) {
      await o.cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 900 });
      await o.js("scrollTo(0, 0)"); await pause(900);
      const d = await o.js("(" + controle + ")(" + JSON.stringify(principal) + ")");
      console.log((d && !d.length ? "OK  " : "À REVOIR  ") + ecran + " / " + nom + (d && d.length ? " : " + d.join(" ; ") : ""));
      await o.capture("hmo-" + ecran + "-" + nom + ".png");
    }
  }
  await passe("accueil", "[data-go=rejoint]");
  await o.js('$("pseudo").value="Ana"; document.querySelector("[data-go=cree]").click()');
  await pause(1500); await passe("salon", "#lancer");
  await o.js('$("lancer").click()');
  await pause(2500); await passe("jeu", "header");
  await o.js('S.phase="end"; S.photos=[{id:"x",pid:Reseau.moi,forme:0,r:1.6,ri:1.6,z:1,x:0,y:0,nom:"Test",tige:0,anim:0,votes:{},reac:0,verdict:"valide"}]; Reseau.imgs.x=demo; rendu()');
  await passe("bilan", "#bilan h2");
  // Page ouverte directement depuis le disque.
  const local = await onglet("file");
  await local.cmd("Page.navigate", { url: require("url").pathToFileURL(path.join(racine, "index.html")).href });
  await pause(2500);
  await local.js('fenetreSons()');
  await voit(local, 'location.protocol === "file:" && document.querySelectorAll("#resultats .ligne-son").length > 20', "catalogue de sons en file://");
  await local.js('Son.externe(catalogue[0].u, true)');
  await voit(local, 'Son.lecteur.src.includes("myinstants.com") && Son.lecteur.readyState > 0 && !Son.lecteur.error', "un son MyInstants se charge en file://");
  const vraie = await local.js('(async () => { for (const s of catalogue.filter(x => x.d === 5)) { const a = new Audio(s.u); const d = await new Promise(r => { a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(0); }); if (d > 9) { Son.externe(s.u, true, s.v); return d; } } })()');
  await pause(3500);
  const pendant = await local.js('!Son.lecteur.paused');
  await pause(3500);
  console.log((pendant && await local.js('Son.lecteur.paused && Son.lecteur.currentTime < 5.4') ? "OK  " : "ÉCHEC  ") + "un son de " + Math.round(vraie) + " s est coupé à " + await local.js('Son.lecteur.currentTime.toFixed(1)') + " s");
  // La TV : que de l'affichage, et tout doit tenir sans défiler.
  const tv = await onglet("TV");
  await tv.js('document.querySelector("[data-go=cree-tv]").click()'); await pause(1500);
  const joueurs = n => 'S.players=Array.from({length:' + n + '},(_,i)=>({id:"p"+i,name:"Joueur "+i,av:hasard(),on:true,picAt:null,bonus:3-i%4,tige:0,anim:0})); S.boss="p0"; rendu()';
  async function tele(ecran, principal) {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      await tv.cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await pause(700);
      const d = await tv.js("(" + controle + ")(" + JSON.stringify(principal) + ")") || ["contrôle impossible"];
      const reste = await tv.js('[...document.querySelectorAll("main button, main input, #panneau, #vote")].filter(e => e.offsetParent && !e.closest(".plateau")).length');
      const haut = await tv.js("document.documentElement.scrollHeight - innerHeight");
      if (reste) d.push(reste + " commande(s) visible(s)");
      if (haut > 1) d.push("défilement vertical de " + haut + " px");
      console.log((d.length ? "À REVOIR  " : "OK  ") + "TV " + ecran + " / " + width + (d.length ? " : " + d.join(" ; ") : ""));
      await tv.capture("hmo-tv-" + ecran + "-" + width + ".png");
    }
  }
  await tv.js(joueurs(6)); await tele("salon", "#membresTv");
  await tv.js(joueurs(48)); await tele("salon-48", "#membresTv");
  await tv.js(joueurs(6) + '; S.phase="play"; S.turn={pid:"p1",photo:null}; rendu()'); await tele("jeu", "#plateauJeu");
  await tv.js('S.phase="end"; rendu()'); await pause(5500); await tele("podium", "#podiums");
  await tv.js('window.confirm = () => true; $("quitterTv").click()');
  await voit(tv, '!$("accueil").hidden && !document.body.classList.contains("tv")', "le bouton Quitter de la TV ramène à l'accueil");
  console.log(erreurs.length ? "Erreurs JavaScript :\\n" + erreurs.join("\\n") : "Aucune erreur JavaScript.");
  nav.kill(); serveur.close(); process.exit(0);
})();`;
new Function("require", "__dirname", "process", "controle", debut + scenario)(require, __dirname, process, controle);
