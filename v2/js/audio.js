'use strict';
// Fiato 2 · audio.
// El micrófono es el simple del principio (el que andaba en la app anclada al inicio): un solo audio que se arma
// una vez y se reutiliza; al entrar a practicar se abre el micrófono y al salir se cierra. Sin rearmados,
// sin reintentos, sin video para la pantalla y sin recargas. Cualquier agregado, de a uno y probado en el iPhone.

let ctx = null, outGain = null, hiOut = null, stream = null, analyser = null, buf = null, pbuf = null, lowBuf = null;
let micOn = false, rafId = 0, wakeLock = null, muteUntil = 0, lastFrameAt = 0, micT0 = 0, lastPitchAt = 0, diagAt = 0;
let lowMode = false;     // notas pedales: se analiza con más alcance hacia el grave
let softMode = false;    // messa di voce: se escucha también el pp más suave (el mínimo se acerca al ruido del lugar)
let noiseRms = 0;        // ruido del lugar: lo más bajo que llega cuando no suena ninguna nota (sube despacio si el lugar se vuelve ruidoso)
let frameHook = null;    // (freq, now, muted) → lo maneja la pantalla de práctica
let micLostHook = null;  // el sistema cortó el micrófono (al volver a la app)
const PITCH_N = 1024;   // muestras para el tono
const baseThresh = () => Math.pow(10, -1 - S.sens * 0.2);   // volumen mínimo (RMS) según la sensibilidad (5 → 0,01)
// en la messa: 8 dB por encima del ruido del lugar, entre −66 dB y 10 dB menos que el mínimo de siempre
const thresh = () => !softMode ? baseThresh() : !noiseRms ? baseThresh() * 0.3 : clamp(noiseRms * 2.5, 0.0005, baseThresh() * 0.3);
function trackNoise(r) { noiseRms = !noiseRms || r < noiseRms ? r : Math.min(r, noiseRms * 1.003); }

// ---------- Salida: cadena pensada para el parlante del celular (se oye sobre la trompeta) ----------
const PIP_BOOST = 2.2, MAKEUP = 4, CEIL = 0.8;
function chain() {
  const inp = ctx.createGain();
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280; hp.Q.value = 0.7;
  const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2600; pres.Q.value = 0.8; pres.gain.value = 6;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -30; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.15;
  const makeup = ctx.createGain(); makeup.gain.value = MAKEUP;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -0.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.05;
  const ceil = ctx.createGain(); ceil.gain.value = CEIL;
  inp.connect(hp); hp.connect(pres); pres.connect(comp); comp.connect(makeup); makeup.connect(lim); lim.connect(ceil); ceil.connect(ctx.destination);
  return { inp, ceil };
}
function ensureCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    outGain = chain().inp;
    hiOut = chain();   // las notas muy agudas van aparte: se bajan al final, después del compresor
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  setVolume();
}
function setVolume() { if (outGain) outGain.gain.value = hiOut.inp.gain.value = S.volume * S.volume * PIP_BOOST; }

const REL = 0.08;
function osc(type, f, t, dest, attack, peak, keep, len) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(Math.max(peak * keep, 0.0002), t + attack + len);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + len + REL);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + attack + len + REL + 0.03);
  return attack + len + REL;
}
const TIMBRES = {
  campana(f, t, d, L) { osc('sine', f * 2, t, d, .005, .2, .2, L); osc('sine', f * 3, t, d, .005, .1, .1, L); return osc('sine', f, t, d, .005, .7, .35, L); },
  puro(f, t, d, L) { return osc('sine', f, t, d, .01, 1, 1, L); },
  organo(f, t, d, L) { osc('sine', f * 2, t, d, .02, .25, 1, L); osc('sine', f * 3, t, d, .02, .12, 1, L); return osc('sine', f, t, d, .02, .6, 1, L); },
  beep(f, t, d, L) { return osc('triangle', f, t, d, .005, 1, 1, L); },
  madera(f, t, d, L) { osc('sine', f * 4, t, d, .002, .15, .05, L); return osc('triangle', f, t, d, .002, .85, .4, L); },
  marimba(f, t, d, L) { osc('sine', f * 4, t, d, .002, .15, .02, L); return osc('sine', f, t, d, .003, .85, .3, L); },
  digital(f, t, d, L) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(f * 4, 8000); lp.connect(d);
    return osc('square', f, t, lp, .005, .5, 1, L);
  },
  suave(f, t, d, L) { return osc('sine', f, t, d, .06, 1, 1, L); }
};
const TIMBRE_N = { campana: 'Campanita', puro: 'Tono puro', organo: 'Órgano', beep: 'Beep', madera: 'Madera', marimba: 'Marimba', digital: 'Digital', suave: 'Suave' };
const BRILLO_KEEP = { campana: .5, puro: 1, organo: 1, beep: 1, madera: .3, marimba: .3, digital: 1, suave: 1 };
// armónicos de refuerzo: el parlante del celu casi no da graves, así la altura se oye igual
function brillo(f, t, d, L, keep, amt) {
  osc('sine', f * 2, t, d, .005, .5 * amt, keep, L);
  osc('sine', f * 3, t, d, .005, .28 * amt, keep, L);
  if (f * 4 < 9000) osc('sine', f * 4, t, d, .005, .18 * amt, keep, L);
}
// altura del bip: la nota real; una nota sola desde Do5 escrito suena una octava abajo (no satura)
// y las pedales una octava arriba (el parlante no las da). Desde Mi5 suena un poco más suave.
// Con «Una octava arriba» (S.pipUp) la guía de una nota sola hasta Si4 suena una octava más aguda.
function pipShift(m, one) { const w = writ(m); return w < 54 ? 12 : one && w >= 72 ? -12 : one && S.pipUp ? 12 : 0; }
function pip(m, t, len, one) {
  const st = pipShift(m, one), w = writ(m) + st, f = midiToFreq(m + st);
  const db = w < 76 ? 0 : Math.min(6, 1.5 + (w - 76) * 0.5), vol = Math.pow(10, -db / 20), amt = w <= 72 ? 1 : Math.max(0.4, 1 - (w - 72) * 0.05);
  let dest = outGain;
  if (vol < 1) { dest = hiOut.inp; hiOut.ceil.gain.setValueAtTime(CEIL * vol, t); }
  const dur = (TIMBRES[S.timbre] || TIMBRES.campana)(f, t, dest, len);
  brillo(f, t, dest, len, BRILLO_KEEP[S.timbre] || .5, amt);
  return dur;
}
// una nota de referencia (real); devuelve cuánto dura en ms. Mientras suena, el micrófono no escucha.
function playPip(m, len = 0.8, one = true) {
  ensureCtx();
  const t = ctx.currentTime + 0.02, dur = pip(m, t, len, one) * 1000;
  muteUntil = Math.max(muteUntil, performance.now() + 20 + dur + 180);
  if (S.vib && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) { try { navigator.vibrate(30); } catch (e) {} }
  return dur + 20;
}
const hitPip = (m, one = true) => playPip(m, S.pipLen * 0.5, one);   // bip corto de acierto (opcional)
const refLen = v => v * (S.refMul || 1);                             // duración de las notas de referencia
// varias notas seguidas (reales): ligado = casi pegadas
function playSeq(ms, len = 0.4, lig = true) {
  ensureCtx();
  const gap = lig ? 0.04 : 0.16, t0 = ctx.currentTime + 0.05;
  let end = 0;
  ms.forEach((m, i) => { const t = t0 + i * (len + gap); end = t - ctx.currentTime + pip(m, t, len, false); });
  muteUntil = Math.max(muteUntil, performance.now() + end * 1000 + 180);
  return end * 1000;
}
// festejo sutil: arpegio mayor sobre una nota cómoda
function playFanfare(m) {
  if (!ctx || !S.fanfare) return;
  if (m == null) m = real(67);
  const base = m + pipShift(m, true), delay = Math.max(0, muteUntil - 180 - performance.now()) / 1000, t0 = ctx.currentTime + 0.03 + delay;
  let end = 0;
  [0, 4, 7, 12].forEach((iv, i) => {
    const last = i === 3, t = t0 + i * 0.11;
    end = t + osc('sine', midiToFreq(base + iv), t, outGain, .01, last ? .45 : .32, last ? .4 : .6, last ? .35 : .08);
  });
  muteUntil = Math.max(muteUntil, performance.now() + (end - ctx.currentTime) * 1000 + 180);
}

// ---------- Detección de tono (autocorrelación normalizada, método McLeod) ----------
let nsdf = null;
function detectPitch(x, sr, minHz, maxHz) {
  const N = x.length;
  let rms = 0;
  for (let i = 0; i < N; i++) rms += x[i] * x[i];
  rms = Math.sqrt(rms / N);
  if (rms < thresh()) return null;
  const minLag = Math.max(2, Math.floor(sr / maxHz));
  const maxLag = Math.min(Math.floor(sr / minHz), N >> 1);
  if (!nsdf || nsdf.length < maxLag + 2) nsdf = new Float32Array(maxLag + 2);
  let m = 0;
  for (let i = 0; i < N; i++) m += x[i] * x[i];
  m *= 2;
  for (let tau = 0; tau <= maxLag + 1; tau++) {
    if (tau > 0) m -= x[tau - 1] * x[tau - 1] + x[N - tau] * x[N - tau];
    let acf = 0;
    const lim = N - tau;
    for (let i = 0; i < lim; i++) acf += x[i] * x[i + tau];
    nsdf[tau] = m > 0 ? (2 * acf) / m : 0;
  }
  let t = 1;
  while (t <= maxLag && nsdf[t] > 0) t++;
  const peaks = [];
  let inPos = false, curMax = -1, curPos = -1;
  for (; t <= maxLag; t++) {
    const v = nsdf[t];
    if (v > 0) { if (!inPos) { inPos = true; curMax = -1; } if (v > curMax) { curMax = v; curPos = t; } }
    else if (inPos) { inPos = false; peaks.push(curPos); }
  }
  if (inPos && curPos > 0) peaks.push(curPos);
  if (!peaks.length) return null;
  let highest = 0;
  for (const p of peaks) if (nsdf[p] > highest) highest = nsdf[p];
  const cut = 0.9 * highest;
  let p = -1;
  for (const q of peaks) if (q >= minLag && nsdf[q] >= cut) { p = q; break; }
  if (p < 1) return null;
  const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1];
  const den = a - 2 * b + c;
  const shift = den !== 0 ? 0.5 * (a - c) / den : 0;
  if (b < 0.8) return null;
  return sr / (p + shift);
}
// pedales: las 2048 muestras a la mitad de frecuencia (promedio de a pares): llega hasta ~60 Hz con el mismo costo
function detectLow() {
  for (let i = 0; i < 1024; i++) lowBuf[i] = (buf[2 * i] + buf[2 * i + 1]) * 0.5;
  return detectPitch(lowBuf, ctx.sampleRate / 2, 60, 700);
}
// volumen en dB (para la messa di voce)
function levelDb() { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return 10 * Math.log10(s / buf.length + 1e-12); }

// ---------- Micrófono ----------
function micMsg(t, err) { const el = $('pMsg'); el.textContent = t || ''; el.classList.toggle('err', !!err); }
async function micStart() {
  if (micOn) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    micMsg('Este navegador no permite usar el micrófono acá: hace falta abrir la app desde una dirección https://.', true);
    return false;
  }
  try {
    ensureCtx();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    micMsg('No se pudo acceder al micrófono. Revisar el permiso del micrófono para Safari o para el navegador.', true);
    return false;
  }
  const src = ctx.createMediaStreamSource(stream);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  src.connect(analyser);
  buf = new Float32Array(analyser.fftSize);
  pbuf = buf.subarray(buf.length - PITCH_N);
  lowBuf = new Float32Array(1024);
  micOn = true; micT0 = performance.now(); lastPitchAt = 0;
  micMsg('');
  requestWakeLock();
  loop();
  return true;
}
function micStop() {
  micOn = false;
  cancelAnimationFrame(rafId);
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; analyser = null;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  micMsg('');
}
// como mucho ~60 análisis por segundo (en pantallas de 120 Hz no se analiza cada cuadro)
function loop() {
  if (!micOn) return;
  rafId = requestAnimationFrame(loop);
  const now = performance.now();
  if (now - lastFrameAt < 12.5) return;
  lastFrameAt = now;
  analyser.getFloatTimeDomainData(buf);
  const muted = now < muteUntil;
  let f = null;
  if (!muted) {
    f = lowMode ? detectLow() : detectPitch(pbuf, ctx.sampleRate, 90, 1600);
    if (f) lastPitchAt = now;
    else { let r = 0; for (let i = 0; i < pbuf.length; i++) r += pbuf[i] * pbuf[i]; trackNoise(Math.sqrt(r / pbuf.length)); }
  }
  diag(now);
  if (frameHook) { try { frameHook(f, now, muted); } catch (e) { showErr(e); } }
}
// si pasan 4 s sin reconocer ninguna nota, una línea chica dice qué llega del micrófono (solo mira, no toca nada)
function diag(now) {
  if (now - diagAt < 500 || errShown) return;
  diagAt = now;
  const el = $('pMsg');
  if (now - micT0 < 4000 || now - lastPitchAt < 4000 || now < muteUntil) { if (el.textContent) el.textContent = ''; return; }
  let r = 0;
  for (let i = 0; i < buf.length; i++) r += buf[i] * buf[i];
  r = Math.sqrt(r / buf.length);
  const db = v => v > 0 ? Math.round(20 * Math.log10(v)) + ' dB' : 'silencio total';
  const t = stream && stream.getAudioTracks()[0];
  el.textContent = `Micrófono: ${db(r)} · audio ${ctx.state} ${ctx.sampleRate} Hz · ` +
    (t ? (t.readyState === 'live' ? (t.muted ? 'pista en pausa' : 'pista activa') : 'pista cortada') : 'sin pista') + ` · v ${APP_VERSION}`;
}

// pantalla prendida mientras se practica (Wake Lock, como al principio)
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !micOn) return;
  if (!wakeLock) requestWakeLock();
  // al volver: si el sistema cortó el micrófono, se avisa (y se vuelve a abrir con un toque)
  const t = stream && stream.getAudioTracks()[0];
  if (!t || t.readyState === 'ended') { micStop(); if (micLostHook) micLostHook(); }
});
