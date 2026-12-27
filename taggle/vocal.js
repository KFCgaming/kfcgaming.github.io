"use strict";
/* Vocal facultatif : chaque participant appelle directement les autres.
   V.mics contient les identifiants de ceux qui sont dans le vocal. */
const voc = { on: false, mute: false, stream: null, calls: new Map() };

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
  Object.assign(voc, { on: true, mute: false, stream });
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
  c.audio.srcObject = null;
  c.call.close();
}
function vocAdd(call) {
  vocForget(call.peer);
  const c = { call, audio: new Audio(), ok: false };
  voc.calls.set(call.peer, c);
  call.on("stream", s => { c.ok = true; c.audio.srcObject = s; c.audio.play().catch(() => toast("Touche l'écran pour activer le son du vocal.")); });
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
  Object.assign(voc, { on: false, mute: false, stream: null });
}
setInterval(vocSync, 3000);
document.addEventListener("click", () => { for (const c of voc.calls.values()) if (c.ok && c.audio.paused) c.audio.play().catch(() => {}); });
