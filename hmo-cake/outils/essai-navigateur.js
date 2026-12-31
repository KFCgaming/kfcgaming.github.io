// Partie réelle à deux onglets dans Edge sans fenêtre : node essai-navigateur.js
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const { spawn } = require("child_process");
const racine = path.join(__dirname, "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const port = 9300 + Math.floor(Math.random() * 600);
const pause = ms => new Promise(r => setTimeout(r, ms));
const edge = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].map(d => path.join(d || "", "Microsoft/Edge/Application/msedge.exe")).find(fs.existsSync);

(async () => {
  const serveur = http.createServer((q, r) => {
    const f = path.join(racine, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"));
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "text/plain" }); r.end(d); });
  }).listen(8765);
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "hmo-"));
  const nav = spawn(edge, ["--headless=new", "--autoplay-policy=no-user-gesture-required", "--remote-debugging-port=" + port, "--user-data-dir=" + dossier, "about:blank"]);
  await pause(2500);
  const erreurs = [];
  async function onglet(nom) {
    // Un contexte séparé par joueur : chacun son stockage.
    const v = await (await fetch("http://127.0.0.1:" + port + "/json/version")).json();
    const ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);
    let n = 0, session; const attente = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id) attente.get(m.id)?.(m);
      if (m.method === "Runtime.exceptionThrown") erreurs.push(nom + " : " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    };
    const cmd = (method, params = {}) => new Promise(r => { attente.set(++n, m => r(m.result)); ws.send(JSON.stringify({ id: n, method, params, sessionId: session })); });
    const { browserContextId } = await cmd("Target.createBrowserContext");
    const { targetId } = await cmd("Target.createTarget", { url: "about:blank", browserContextId });
    session = (await cmd("Target.attachToTarget", { targetId, flatten: true })).sessionId;
    await cmd("Runtime.enable"); await cmd("Page.enable");
    await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cmd("Page.navigate", { url: "http://localhost:8765/" });
    await pause(3000);
    return {
      js: async x => (await cmd("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.value,
      capture: async f => fs.writeFileSync(path.join(os.tmpdir(), f), Buffer.from((await cmd("Page.captureScreenshot")).data, "base64"))
    };
  }
  const voit = async (o, x, quoi) => {
    for (let i = 0; i < 40; i++) { if (await o.js(x)) return console.log("OK  " + quoi); await pause(250); }
    console.log("ÉCHEC  " + quoi);
  };
  const h = await onglet("hôte"), i = await onglet("invité");
  const code = "Z" + Math.random().toString(36).slice(2, 7).toUpperCase();
  await h.js(`pseudo0=$("pseudo").value="Hote"; $("code").value="${code}"; document.querySelector('[data-go=cree]').click()`);
  await pause(2000);
  await i.js(`$("pseudo").value="Ami"; $("code").value="${code}"; document.querySelector('[data-go=rejoint]').click()`);
  await voit(h, `document.querySelectorAll("#membres .joueur").length===2`, "l'invité rejoint le salon");
  await voit(i, `!$("salon").hidden && !!document.querySelector("#qrSalon svg")`, "salon et QR code chez l'invité");
  await h.js(`$("lancer").click()`);
  await voit(i, `!$("jeu").hidden`, "la partie démarre");
  await h.js(`(()=>{const c=document.createElement("canvas");c.width=c.height=360;const x=c.getContext("2d");x.fillStyle="#3c9";x.fillRect(0,0,360,360);x.font="200px serif";x.fillText("🐸",70,250);prete={img:c.toDataURL("image/jpeg"),forme:0,nom:"Kermit"};panneau();pose()})()`);
  await voit(i, `!!document.querySelector("[data-note=pic]")`, "la photo arrive et le vote s'affiche");
  await i.js(`document.querySelector("[data-note=pic]").click(); document.querySelector("[data-react='4']").click()`);
  await voit(h, `S.photos[0] && Object.values(S.photos[0].votes)[0]==="pic"`, "le PicBuddy remonte à l'hôte");
  await voit(h, '!!document.querySelector(".reac")', "l'avis s'affiche comme une réaction");
  await voit(i, '/\\d s/.test($("finTour")?.textContent)', "compte à rebours après le dernier vote");
  await i.capture("hmo-jeu.png");
  await voit(i, `S.turn.pid===Reseau.moi`, "le tour passe seul quand tout le monde a voté");
  await i.js(`location.reload()`); await pause(4000);
  await voit(i, `!!S && S.phase==="play" && Object.keys(Reseau.imgs).length===1`, "reconnexion après rechargement");
  await h.js(`$("bStop").click()`);
  await voit(h, `S.phase==="end"`, "vote d'arrêt");
  await voit(i, `!$("bilan").hidden && !!document.querySelector("#galerie img")`, "bilan et galerie");
  await i.capture("hmo-bilan.png");
  console.log(erreurs.length ? "Erreurs JavaScript :\n" + erreurs.join("\n") : "Aucune erreur JavaScript.");
  console.log("Captures dans " + os.tmpdir());
  nav.kill(); serveur.close(); process.exit(0);
})();
