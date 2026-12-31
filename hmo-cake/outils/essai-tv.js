// Mode TV avec deux téléphones et un vrai swipe tactile : node essai-tv.js
const fs = require("fs"), path = require("path");
// Réutilise le serveur et les onglets de essai-navigateur.js, avec un autre scénario.
const source = fs.readFileSync(path.join(__dirname, "essai-navigateur.js"), "utf8");
const debut = source.slice(0, source.indexOf("  const h = await onglet"))
  .replace('js: async x =>', 'cmd, js: async x =>');
const scenario = `
  const tv = await onglet("tv"), a = await onglet("A"), b = await onglet("B");
  const code = "Z" + Math.random().toString(36).slice(2, 7).toUpperCase();
  await tv.cmd("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await tv.js('$("code").value="' + code + '"; document.querySelector("[data-go=cree-tv]").click()');
  await pause(2000);
  for (const [o, n] of [[a, "Ana"], [b, "Bob"]]) {
    await o.js('$("pseudo").value="' + n + '"; $("code").value="' + code + '"; document.querySelector("[data-go=rejoint]").click()');
    await pause(1500);
  }
  await voit(tv, 'document.querySelectorAll("#membres .joueur").length===2', "deux téléphones sur la TV");
  await a.js('document.querySelectorAll("[data-gateau=theme]")[1].click()');
  await voit(tv, 'S.gateau.theme===1', "le chef active les thèmes");
  await a.js('$("lancer").click()');
  await voit(a, '$("jeu").classList.contains("manette") && $("panneau").textContent.includes("Thème")', "manette et thème sur le téléphone");
  await a.js('(()=>{const c=document.createElement("canvas");c.width=c.height=360;c.getContext("2d").fillRect(0,0,360,360);prete={img:c.toDataURL("image/jpeg"),forme:1,nom:"Test"};panneau()})()');
  await pause(500);
  const p = await a.js('(()=>{const r=$("swipe").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await a.cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
  await a.cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] });
  for (let k = 1; k <= 8; k++) await a.cmd("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x, y: p.y - k * 30 }] });
  await a.cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await voit(tv, 'S.photos.length===1', "le swipe tactile pose la photo sur la TV");
  await a.js('document.querySelector("[data-bruit=\\'1\\']").click()');
  await voit(tv, 'document.querySelector("#plateauJeu .annonce")?.textContent === "Test" && !document.querySelector("#plateauJeu .porte b")', "le nom s'affiche en pop-up, pas sous la photo");
  await voit(a, 'document.body.classList.contains("sons-bloques")', "planche bloquée après un son");
  await pause(6300);
  await voit(tv, '!document.querySelector("#plateauJeu .annonce")', "la pop-up disparaît");
  await a.js('(async()=>{await cherche("");ajoute(catalogue[0]);const l=document.querySelectorAll("[data-bruit]");l[l.length-1].click()})()');
  await voit(tv, 'Son.lecteur.src.includes("myinstants.com") && Son.lecteur.readyState>0 && !Son.lecteur.error', "un son MyInstants se charge sur la TV");
  await voit(a, '!Son.lecteur.src.includes("myinstants.com")', "le téléphone reste silencieux");
  await a.js('fenetreSons()');
  await voit(a, 'document.querySelectorAll("#resultats .ligne-son").length>20', "catalogue de sons dans le jeu");
  await a.capture("hmo-sons.png"); await a.js('ferme()');
  await b.js('document.querySelector("[data-note=nul]").click()');
  await pause(1000); await tv.capture("hmo-tv.png"); await a.capture("hmo-manette.png");
  await voit(a, 'document.documentElement.scrollWidth<=innerWidth', "pas de débordement sur téléphone");
  await b.js('recadre(); const t=new DataTransfer(); t.items.add(new File([Uint8Array.from(atob("R0lGODlhAQABAIAAAP8AAAD/ACH5BAoKAAAALAAAAAABAAEAAAICRAEAIfkECgoAAAAsAAAAAAEAAQAAAgJMAQA7"),c=>c.charCodeAt(0))],"a.gif",{type:"image/gif"})); choisit(t.files[0])');
  await pause(800); await b.js('choisitRatio(4); gardePhoto()');
  await a.js('document.querySelector("[data-a=fini]")?.click()'); await voit(b, 'S.turn.pid===Reseau.moi', "le tour passe seul en mode TV"); await b.js('pose()');
  await voit(tv, 'S.photos.length===2 && S.photos[1].r>1.7 && [...document.querySelectorAll("#plateauJeu img")].some(i=>i.src.includes("image/gif"))', "GIF en 16:9 affiche sur la TV");
  ;
  await a.js('$("bStop").click()'); await pause(500);
  await b.js('document.querySelector("[data-bulletin=\\'1\\']")?.click()');
  await voit(tv, 'S.phase==="end"', "fin de partie");
  await voit(a, '$("titres").textContent.includes("juge")', "titres de fin");
  await a.js('window.fichier=""; HTMLAnchorElement.prototype.click=function(){fichier=this.download}; $("affiche").click()');
  await voit(a, 'fichier.startsWith("affiche-hmo")', "affiche souvenir générée");
  await a.js('$("replay").click()'); await pause(1500);
  console.log(erreurs.length ? "Erreurs JavaScript :\\n" + erreurs.join("\\n") : "Aucune erreur JavaScript.");
  nav.kill(); serveur.close(); process.exit(0);
})();`;
new Function("require", "__dirname", "process", debut + scenario)(require, __dirname, process);
