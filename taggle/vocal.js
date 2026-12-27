"use strict";
/* Vocal facultatif : chaque participant appelle directement les autres.
   V.mics contient les identifiants de ceux qui sont dans le vocal. */
const voc = { on: false, mute: false, stream: null, ear: null, raf: 0, calls: new Map() };

/* ---------- Bouches synchronisées ----------
   Chacun mesure chez lui le volume des voix qu'il reçoit (et de son propre micro) : rien de plus ne passe par le réseau. */
function vocEar(stream) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const node = audio.createMediaStreamSource(stream), an = audio.createAnalyser();
    an.fftSize = 1024;
    node.connect(an); // pas relié aux haut-parleurs : on mesure seulement
    return { node, an, buf: new Float32Array(an.fftSize), open: 0, heard: false };
  } catch { return null; } // la bouche garde alors son animation automatique
}
function vocLevel(ear) {
  ear.an.getFloatTimeDomainData(ear.buf);
  let sum = 0;
  for (const v of ear.buf) sum += v * v;
  const rms = Math.sqrt(sum / ear.buf.length);
  if (rms > .0003) ear.heard = true; // un participant sans micro envoie un silence parfait
  // De -48 dB (bouche fermée) à -16 dB (grande ouverte). S'ouvre vite, se referme en douceur.
  const goal = rms ? Math.min(1, Math.max(0, (20 * Math.log10(rms) + 48) / 32)) : 0;
  ear.open += (goal - ear.open) * (goal > ear.open ? .6 : .25);
  return ear.open;
}
function vocMouths() {
  voc.raf = requestAnimationFrame(vocMouths);
  if (!V) return;
  const open = new Map();
  if (!calm.matches) for (const p of V.players) {
    const ear = p.id === V.me ? voc.ear : p.mic && voc.calls.get(p.mic)?.ear;
    if (!ear) continue;
    const o = vocLevel(ear);
    if (ear.heard) open.set(p.id, o.toFixed(2));
  }
  for (const el of document.querySelectorAll("#game [data-who]")) {
    const o = open.get(el.dataset.who);
    el.classList.toggle("live", o !== undefined);
    if (o !== undefined) el.style.setProperty("--open", o);
  }
}

function silence() { // écouter sans micro : un flux vide suffit pour ouvrir l'appel
  const c = new (window.AudioContext || window.webkitAudioContext)();
  return c.createMediaStreamDestination().stream;
}
async function vocToggle() {
  if (voc.on) { send({ t: "mic", on: false }); vocStop(); return render(); }
  if (!peer || !peer.open) return toast("Le vocal a besoin que le salon soit en ligne.");
  const s = session;
  let stream;
  if (V.spec) stream = silence();
  else {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { stream = silence(); toast("Micro indisponible : tu écoutes, mais on ne t'entend pas."); }
  }
  if (s !== session || !V) return stream.getTracks().forEach(t => t.stop());
  Object.assign(voc, { on: true, mute: false, stream, ear: vocEar(stream) });
  cancelAnimationFrame(voc.raf); vocMouths();
  send({ t: "mic", on: true });
  render();
}
function vocMute() {
  voc.mute = !voc.mute;
  voc.stream.getAudioTracks().forEach(t => { t.enabled = !voc.mute; });
  render();
}
function vocForget(id, call) {
  const c = voc.calls.get(id);
  if (!c || (call && c.call !== call)) return;
  voc.calls.delete(id);
  c.ear?.node.disconnect();
  c.audio.srcObject = null;
  c.call.close();
}
function vocAdd(call) {
  vocForget(call.peer);
  const c = { call, audio: new Audio(), ok: false };
  voc.calls.set(call.peer, c);
  call.on("stream", s => { c.ok = true; c.ear?.node.disconnect(); c.ear = vocEar(s); c.audio.srcObject = s; c.audio.play().catch(() => toast("Touche l'écran pour activer le son du vocal.")); });
  call.on("close", () => vocForget(call.peer, call));
  call.on("error", () => vocForget(call.peer, call));
  setTimeout(() => { if (!c.ok) vocForget(call.peer, call); }, 9000); // sera retenté par vocSync
}
function vocListen(p) {
  p.on("call", call => {
    if (p !== peer || !voc.on || !V || !V.mics.includes(call.peer)) return call.close();
    call.answer(voc.stream);
    vocAdd(call);
  });
}
function vocSync() {
  if (!voc.on || !V || !peer || !peer.open) return;
  for (const id of [...voc.calls.keys()]) if (!V.mics.includes(id)) vocForget(id);
  // Un seul des deux appelle : celui dont l'identifiant vient en premier.
  for (const id of V.mics) if (peer.id < id && !voc.calls.has(id)) { const call = peer.call(id, voc.stream); if (call) vocAdd(call); }
}
function vocDrop() { for (const id of [...voc.calls.keys()]) vocForget(id); }
function vocStop() {
  vocDrop();
  if (voc.stream) voc.stream.getTracks().forEach(t => t.stop());
  cancelAnimationFrame(voc.raf);
  voc.ear?.node.disconnect();
  for (const el of document.querySelectorAll(".live")) el.classList.remove("live");
  Object.assign(voc, { on: false, mute: false, stream: null, ear: null });
}
setInterval(vocSync, 3000);
document.addEventListener("click", () => { for (const c of voc.calls.values()) if (c.ok && c.audio.paused) c.audio.play().catch(() => {}); });
