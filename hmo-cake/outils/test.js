// Vérifie les règles : node test.js
const assert = require("assert");
const { nouvelEtat, applique, classement, seuil, recharge } = require("../regles.js");

const salon = n => {
  const S = nouvelEtat("TEST");
  for (let i = 0; i < n; i++) S.players.push({ id: "j" + i, on: true, picAt: null, bonus: 0, tige: 0, anim: 0 });
  S.boss = "j0";
  return S;
};
assert.strictEqual(seuil(salon(5)), 2);
assert.strictEqual(seuil(salon(10)), 3);
assert.strictEqual(recharge(salon(20)), 5);
assert.strictEqual(recharge(salon(10)), 3);

const S = salon(5);
applique(S, "j1", { t: "start" });
assert.strictEqual(S.phase, "lobby", "seul le chef lance");
applique(S, "j0", { t: "start" });
assert.strictEqual(S.turn.pid, "j0");
applique(S, "j0", { t: "pose", id: "a" });
applique(S, "j0", { t: "vote", id: "a", v: "like" });
assert.deepStrictEqual(S.photos[0].votes, {}, "pas de vote pour soi");
applique(S, "j1", { t: "vote", id: "a", v: "pic" });
applique(S, "j3", { t: "ask" }, 1000);
applique(S, "j1", { t: "askVote", ok: true }, 1100);
assert.ok(S.ask);
applique(S, "j2", { t: "askVote", ok: true }, 1200);
assert.strictEqual(S.queue, "j3");
applique(S, "j0", { t: "fini" });
assert.strictEqual(S.photos[0].verdict, "valide");
assert.strictEqual(S.turn.pid, "j3", "Je peux ?! accepté");
applique(S, "j3", { t: "fini" });
const ordre = [];
for (let i = 0; i < 4; i++) { ordre.push(S.turn.pid); applique(S, "j0", { t: "fini" }); }
assert.deepStrictEqual(ordre, ["j1", "j2", "j4", "j0"]);
assert.strictEqual(classement(S)[0].id, "j0");
// Soundboard : un son à la fois, 6 s d'attente par joueur, 5 s au maximum.
S.gateau.sons = 1;
const son = (pid, t, d = 2) => applique(S, pid, { t: "bruit", u: "synth:bravo", v: 9, d }, t)[0];
assert.deepStrictEqual(son("j1", 100000, 60), { e: "bruit", pid: "j1", u: "synth:bravo", v: 1, d: 5 });
assert.strictEqual(son("j2", 102000).e, "occupe", "un son est déjà en cours");
assert.strictEqual(son("j1", 105500).e, "occupe", "le même joueur doit attendre");
assert.strictEqual(son("j2", 105500).e, "bruit");
applique(S, "j0", { t: "stopStart" }, 5000);
assert.strictEqual(S.phase, "play");
applique(S, "j4", { t: "stopVote", ok: true }, 5100);
assert.strictEqual(S.phase, "end");
console.log("Règles : tout est bon.");
