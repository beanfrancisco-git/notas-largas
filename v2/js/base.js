'use strict';
// Fiato 2 · base: datos guardados, música, puntos y niveles, avisos y hojas.
// Los archivos se cargan en orden (base → audio → engines → rutina → estudios → app) y comparten el ámbito global.

const APP_VERSION = '2026-12-17c';
const $ = id => document.getElementById(id);
const KEY = 'fiato2.';
function load(k, d) { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v == null ? d : v; } catch (e) { return d; } }
let NOSAVE = false;   // al importar una copia, mientras se recarga
function save(k, v) { if (NOSAVE) return; try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
function loadOld(k) { if (localStorage.getItem(KEY + 'fresh')) return null; try { return JSON.parse(localStorage.getItem('notasLargas.' + k)); } catch (e) { return null; } }

// ---------- Configuración ----------
const S_DEF = { instr: 'bb', a4: 440, volume: 0.7, timbre: 'campana', strict: false, theme: 'auto',
  pipUp: false, refMul: 1, fanfare: true, vib: true, sens: 5, rest: 10, replay: 6,
  ntMode: 'all', hold: 1.5, interval: 1.5, pipLen: 0.8,
  atkRef: true, atkHit: false, ivRef: true, ivHit: false, jRef: 'all', jSpd: 'normal', jHit: false, fxRef: true, fxHit: false,
  msRef: true, bdRef: 'one', bdTune: 'short', bdHit: 'off' };
const S_HAD = load('settings', null);
const S = Object.assign({}, S_DEF, S_HAD || {});
if (!S.v3) {   // una vez: los ajustes de la app anterior (si ya se usaba Fiato 2, sin pisar trompeta, La, volumen, sonido ni tema)
  const o = loadOld('settings') || {}, keep = S_HAD ? ['instr', 'a4', 'volume', 'timbre', 'theme', 'strict', 'rest'] : ['strict', 'rest'];
  Object.keys(S_DEF).forEach(k => { if (!keep.includes(k) && o[k] != null && typeof o[k] === typeof S_DEF[k]) S[k] = o[k]; });
  if (typeof o.jRef === 'boolean') S.jRef = o.jRef ? 'all' : 'none';
  S.v3 = 1;
  save('settings', S);
}
const saveS = () => save('settings', S);

// ---------- Música (MIDI; «escrita» = como se lee en la parte de trompeta) ----------
const NOTE_NAMES = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si'];
const SHIFT = { bb: 2, c: 0, eb: -3 };
const mod = (n, m) => ((n % m) + m) % m;
const noteName = w => NOTE_NAMES[mod(w, 12)];
const noteOct = w => Math.floor(w / 12) - 1;
const fullName = w => noteName(w) + noteOct(w);
const real = w => w - SHIFT[S.instr];          // escrita → real
const writ = m => m + SHIFT[S.instr];          // real → escrita
const midiToFreq = m => S.a4 * Math.pow(2, (m - 69) / 12);
const freqToMidi = f => 69 + 12 * Math.log2(f / S.a4);
const centsTo = (f, m) => (freqToMidi(f) - m) * 100;
const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const avg = a => a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '') + Math.abs(Math.round(v));
const fmtS = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const dayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return dayStr(new Date(y, m - 1, d + n)); };
const dayNo = () => Math.round(Date.parse(dayStr()) / 864e5);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// digitación (notas escritas; igual en trompeta en Si♭, Do o Mi♭). Del 42 al 53 (Fa3 hacia abajo): notas pedales,
// con la digitación de la octava de arriba.
const FING = { 42: '123', 43: '13', 44: '23', 45: '12', 46: '1', 47: '2', 48: '0', 49: '123', 50: '13', 51: '23', 52: '12', 53: '1',
  54: '123', 55: '13', 56: '23', 57: '12', 58: '1', 59: '2', 60: '0', 61: '123', 62: '13', 63: '23', 64: '12', 65: '1',
  66: '2', 67: '0', 68: '23', 69: '12', 70: '1', 71: '2', 72: '0', 73: '12', 74: '1', 75: '2', 76: '0', 77: '1', 78: '2', 79: '0',
  80: '23', 81: '12', 82: '1', 83: '2', 84: '0' };
const fingTxt = w => { const f = FING[w]; return f == null ? '' : f === '0' ? 'al aire' : f.split('').join('-'); };

// registro que ya se tocó afinado (notas escritas): con él se ubican escalas y saltos
const REACH = load('reach', null) || (() => {
  const sc = loadOld('scores') || {}, ws = Object.entries(sc).filter(([, s]) => (s.best || 0) >= 5000).map(([m]) => writ(+m)).filter(w => w >= 54 && w <= 86);
  return ws.length ? { lo: Math.min(55, ...ws), hi: Math.max(72, ...ws) } : { lo: 55, hi: 72 };
})();
let reachSaveAt = 0;
function reachNote(w) {
  if (w < 54 || w > 86 || (w >= REACH.lo && w <= REACH.hi)) return;
  REACH.lo = Math.min(REACH.lo, w); REACH.hi = Math.max(REACH.hi, w);
  if (Date.now() - reachSaveAt > 3000) { reachSaveAt = Date.now(); save('reach', REACH); }
}

// ---------- Puntos y niveles (mismos criterios: nivel n cuesta 1200 × n) ----------
const P = Object.assign({ total: 0, byDay: {}, ex: {}, secs: {} }, load('points', null) || (() => {
  const o = loadOld('points');   // primera vez: se traen los puntos de la app anterior
  return o && o.total ? { total: Math.max(0, Math.round(o.total)), imported: Math.round(o.total) } : {};
})());
const savePoints = () => save('points', P);
const levelCost = n => 1200 * n;
function levelInfo(total) {
  let lvl = 1, base = 0;
  while (total >= base + levelCost(lvl)) { base += levelCost(lvl); lvl++; }
  return { lvl, into: total - base, need: levelCost(lvl) };
}
const TITLES = [[1, '🌱', 'Primer soplido'], [2, '💨', 'Buen aire'], [3, '🎵', 'Nota firme'], [4, '🌬️', 'Aire constante'],
  [5, '🔵', 'Sonido redondo'], [6, '🫁', 'Respiración profunda'], [7, '💪', 'Pulmón de acero'], [8, '👄', 'Embocadura firme'],
  [9, '🎯', 'Afinación fina'], [10, '🏅', 'Sostenido de oro'], [12, '🌪️', 'Columna de aire'], [15, '🎓', 'Maestro de notas largas'],
  [20, '👑', 'Leyenda del metal'], [25, '✨', 'Virtuoso del aire'], [30, '🏆', 'Maestro del bronce'], [35, '🎺', 'Trompeta dorada'],
  [40, '♾️', 'Aliento infinito'], [50, '🌟', 'Leyenda viva'], [60, '🐉', 'Mito del metal'], [75, '🔱', 'Inmortal'], [100, '💎', 'Fiato supremo']];
const titleRow = lvl => { let t = TITLES[0]; for (const r of TITLES) if (lvl >= r[0]) t = r; return t; };
const titleOf = lvl => titleRow(lvl)[2];
const iconOf = lvl => titleRow(lvl)[1];
let onPoints = null;   // lo usa el inicio para redibujar el nivel
function addPoints(p, ex) {
  p = Math.round(p);
  if (!(p > 0)) return 0;
  const before = levelInfo(P.total).lvl;
  P.total += p;
  const d = dayStr();
  P.byDay[d] = (P.byDay[d] || 0) + p;
  if (ex) {
    P.ex[ex] = (P.ex[ex] || 0) + p;
    const dc = P.dayCat || (P.dayCat = {}), dd = dc[d] || (dc[d] = {});   // por día y ejercicio, para el gráfico de Progreso
    dd[ex] = (dd[ex] || 0) + p;
  }
  savePoints();
  const after = levelInfo(P.total).lvl;
  if (after > before) { toast(`⬆ ¡Nivel ${after} · ${titleOf(after)}!`); if (typeof playFanfare === 'function') playFanfare(); }
  if (onPoints) onPoints();
  return p;
}
// tiempo practicado por día (segundos con el micrófono abierto en una práctica)
function addSecs(s) { const d = dayStr(); P.secs[d] = (P.secs[d] || 0) + s; }
function streak() {
  const on = d => (P.byDay[d] || 0) > 0;
  let d = dayStr(), n = 0;
  if (!on(d)) d = addDays(d, -1);
  while (on(d)) { n++; d = addDays(d, -1); }
  return n;
}
const fmtK = n => { n = Math.round(n); return n < 1000 ? String(n) : n < 1e6 ? (Math.round(n / 100) / 10).toString().replace('.', ',') + 'K' : (Math.round(n / 1e5) / 10).toString().replace('.', ',') + 'M'; };
const fmtN = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// ---------- Avisos en fila ----------
const toastQ = [];
let toastBusy = false;
function toast(msg) { toastQ.push(msg); if (!toastBusy) nextToast(); }
function nextToast() {
  const el = $('toast');
  if (!toastQ.length) { toastBusy = false; return; }
  toastBusy = true;
  el.textContent = toastQ.shift();
  el.classList.add('show');
  setTimeout(() => { el.classList.remove('show'); setTimeout(nextToast, 350); }, 2400);
}

// ---------- Hoja inferior (configuración, nivel, información) ----------
let sheetOnClose = null;
function openSheet(html, onClose) {
  $('sheetIn').innerHTML = html;
  $('sheet').classList.add('on');
  lockScroll(true);
  sheetOnClose = onClose || null;
}
function closeSheet() {
  $('sheet').classList.remove('on');
  lockScroll(false);
  const f = sheetOnClose; sheetOnClose = null; if (f) f();
}
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('[data-close]')) closeSheet(); });
// el fondo queda quieto mientras haya algo encima (hoja o pantalla)
function lockScroll() {
  const on = $('sheet').classList.contains('on') || document.querySelector('.screen.on');
  document.documentElement.classList.toggle('lock', !!on);
  document.body.classList.toggle('lock', !!on);
}

// ⓘ explicaciones: en pantalla solo títulos; lo largo va acá
const INFO = {};
function openInfo(k) {
  const it = INFO[k]; if (!it) return;
  const [t, html] = typeof it === 'function' ? it() : it;
  const prev = $('sheet').classList.contains('on') ? $('sheetIn').innerHTML : null, prevClose = sheetOnClose;
  openSheet(`<h3><span>${t}</span></h3>${html}<button class="gbtn alt" data-close>Cerrar</button>`,
    prev ? () => { openSheet(prev, prevClose); } : null);
}
document.addEventListener('click', e => { const b = e.target.closest('.ibtn[data-info]'); if (b) { e.stopPropagation(); openInfo(b.dataset.info); } });

// errores: el primero se ve en la pantalla de práctica, con la versión
let errShown = false;
function showErr(e) {
  if (errShown) return;
  errShown = true;
  const el = $('pMsg'); if (!el) return;
  el.classList.add('err');
  el.textContent = '⚠️ ' + (e && e.message ? e.message : String(e)) + ' · v ' + APP_VERSION;
}
window.addEventListener('error', ev => showErr(ev.error || ev.message));
window.addEventListener('unhandledrejection', ev => showErr(ev.reason));
