'use strict';
// Fiato 2 · lo que se mide al tocar: la afinación de cada nota, lo hecho cada día y los logros.
// Todo usa el mismo formato que la app anterior, así se traen sus datos y sus logros la primera vez.

// ================= Afinación por nota =================
// { día: { notaReal: { s|a|l|f: { cents: veces }, v: [notas, suma] } } }
// s: sostenida · a: ataque (lo primero después de un silencio) · l: llegada (al ligar desde otra nota) · f: en fuerte (messa)
const TM_DAYS = 30, TM_OTHER = 80, TM_GAP = 150, TM_OK = 80, TM_TOL = 10, TM_TOL_PED = 20;
const tmTol = m => writ(+m) < 54 ? TM_TOL_PED : TM_TOL;   // las pedales (Fa3 hacia abajo), con el mismo margen que su ejercicio
const TM_PARTS = [['s', 'Sostenida', 50, 35], ['a', 'Ataque', 8, 30], ['l', 'Llegada', 8, 20], ['f', 'En fuerte', 10, 15]];   // clave, nombre, mínimo, peso
const TM = load('tm', null) || loadOld('tuning2') || {};
{ const cut = addDays(dayStr(), -45); for (const d of Object.keys(TM)) if (d < cut) delete TM[d]; }
let tmSaved = 0, tmDirty = false;
function tmSave() { tmSaved = performance.now(); if (tmDirty) { tmDirty = false; save('tm', TM); } }
function tmRec(m, part, c) {
  const day = TM[dayStr()] || (TM[dayStr()] = {}), e = day[m] || (day[m] = {});
  if (part === 'v') { const v = e.v || (e.v = [0, 0]); v[0] += 1; v[1] = Math.round((v[1] + c) * 10) / 10; }
  else { const h = e[part] || (e[part] = {}), k = Math.round(c); h[k] = (h[k] || 0) + 1; }
  tmDirty = true;
  if (performance.now() - tmSaved > 5000) tmSave();
}

// la nota que se está midiendo y cómo empezó (ataque, llegada o ninguna)
let tmSeg = null, tmRaw = [], tmSound = -1e9, tmEndAt = -1e9, tmEndM = null, tmOn = null;
function tmAtk(g) {   // el ataque: de los 20 a los 150 ms, el desvío que cubre el 70 % de ese tramo
  const cs = tmOn ? tmOn.fr.filter(([t]) => t - tmOn.t >= 20 && t - tmOn.t <= 150).map(([, mf]) => clamp((mf - g.m) * 100, -99, 99)) : [];
  if (cs.length < 3) return;
  cs.sort((p, q) => Math.abs(p) - Math.abs(q));
  tmRec(g.m, 'a', cs[Math.round(0.7 * (cs.length - 1))]);
}
const tmNew = (m, t0, kind) => ({ m, t0, kind, on: [], pend: [], sv: [], lastS: 0, lastAt: t0, alt: null, altN: 0, altT: 0 });
function tmEnd() {
  const g = tmSeg; tmSeg = null;
  if (!g) return;
  tmEndAt = g.lastAt; tmEndM = g.m;
  if (g.sv.length >= 10) { const mu = avg(g.sv); tmRec(g.m, 'v', Math.sqrt(avg(g.sv.map(c => (c - mu) * (c - mu))))); }
}
// T: notas reales que pide el ejercicio ([] = libre, la más cercana; null = no medir)
function tmFeed(freq, now, muted, T) {
  if (muted) { if (tmSeg) { tmSeg.lastAt = now; tmSound = now; } tmRaw = []; return; }
  if (!T) { tmEnd(); tmRaw = []; tmOn = null; return; }
  if (tmSeg && now - tmSeg.lastAt > TM_GAP) tmEnd();
  if (!freq) { tmRaw = []; return; }
  tmRaw.push(freq); if (tmRaw.length > 3) tmRaw.shift();
  const mf = freqToMidi(median(tmRaw));
  const m = T.length ? T.reduce((b, t) => Math.abs(mf - t) < Math.abs(mf - b) ? t : b, T[0]) : Math.round(mf);
  const c = (mf - m) * 100, silent = now - tmSound > TM_GAP;
  tmSound = now;
  if (silent) tmOn = { t: now, fr: [] };
  if (tmOn && now - tmOn.t <= 300) tmOn.fr.push([now, mf]);
  if (Math.abs(c) >= TM_OTHER) return;   // otra nota: no se registra
  let g = tmSeg;
  if (g && m !== g.m) {   // cambio de nota: hacen falta 3 lecturas seguidas en la nueva
    if (g.alt !== m) { g.alt = m; g.altN = 0; g.altT = now; }
    if (++g.altN < 3) return;
    const t0 = g.altT;
    if (g.kind === 'a') tmSeg = g = tmNew(m, g.t0, 'a');
    else { tmEnd(); tmSeg = g = tmNew(m, t0, 'l'); }
  } else if (g) g.alt = null;
  if (!g) tmSeg = g = tmOn && now - tmOn.t <= 300 ? tmNew(m, tmOn.t, 'a') : tmNew(m, now, now - tmEndAt <= TM_GAP && tmEndM != null && tmEndM !== m ? 'l' : null);
  g.lastAt = now;
  const t = now - g.t0;
  if (g.kind === 'a') { if (t > 250) { tmAtk(g); g.kind = null; } }
  else if (g.kind) {
    if (t >= 50 && t <= 200) g.on.push(c);
    else if (t > 200) { if (g.on.length >= 3) tmRec(m, g.kind, median(g.on)); g.kind = null; }
  }
  if (t >= 300 && now - g.lastS >= 100) { g.lastS = now; g.pend.push([now, c]); }
  while (g.pend.length && now - g.pend[0][0] > TM_GAP) { const c0 = g.pend.shift()[1]; tmRec(m, 's', c0); g.sv.push(c0); }
}
// Messa di voce: lo que suena cerca del ff (hasta 3 dB por debajo del pico) cuenta como «en fuerte»
function tmMessa(m, s) {
  if (!s || s.length < 20) return;
  const sm = s.map((p, i) => avg(s.slice(Math.max(0, i - 3), i + 4).map(q => q.db)));
  const b0 = sm.filter((_, i) => s[i].t < 1000), base = b0.length ? avg(b0) : sm[0], peak = Math.max(...sm);
  if (peak - base < 6) return;
  s.forEach((p, i) => { if (i % 2 === 0 && sm[i] >= peak - 3 && Math.abs(p.c) < TM_OTHER) tmRec(m, 'f', p.c); });
}

// suma de los días [desde, hasta] por nota real
function tmSum(from, to) {
  const out = {};
  for (const [d, day] of Object.entries(TM)) if (d >= from && d <= to)
    for (const [m, e] of Object.entries(day)) {
      const o = out[m] || (out[m] = { v: [0, 0] });
      if (e.v) { o.v[0] += e.v[0]; o.v[1] += e.v[1]; }
      for (const [p] of TM_PARTS) if (e[p]) {
        const q = o[p] || (o[p] = { n: 0, in: 0, hi: 0, hiS: 0, lo: 0, loS: 0, sum: 0 });
        for (const [k, cnt] of Object.entries(e[p])) {
          const c = +k; q.n += cnt; q.sum += c * cnt;
          if (Math.abs(c) <= tmTol(m)) q.in += cnt; else if (c > 0) { q.hi += cnt; q.hiS += c * cnt; } else { q.lo += cnt; q.loS += c * cnt; }
        }
      }
    }
  return out;
}
// una nota: % dentro del margen de cada parte y el general según los pesos (con pocas mediciones, una parte pesa menos)
function tmEval(o, only, div = 1) {
  const parts = {};
  let sum = 0, wt = 0, k = 0, hiF = 0, loF = 0, cs = 0;
  for (const [p, , min, peso] of TM_PARTS) {
    if (only && p !== only) continue;
    const q = o && o[p]; if (!q || !q.n) continue;
    const mn = Math.ceil(min / div), ok = q.n >= mn, w = peso * Math.min(1, q.n / mn);
    parts[p] = { n: q.n, ok, pct: q.in / q.n * 100, hi: q.hi, lo: q.lo, hiC: q.hi ? q.hiS / q.hi : 0, loC: q.lo ? q.loS / q.lo : 0, c: q.sum / q.n };
    if (ok) k++;
    sum += parts[p].pct * w; wt += w; hiF += w * q.hi / q.n; loF += w * q.lo / q.n; cs += w * parts[p].c;
  }
  return { parts, ok: k > 0, any: !!Object.keys(parts).length, pct: wt ? sum / wt : 0, c: wt ? cs / wt : 0, dir: hiF >= loF ? 'hi' : 'lo', v: o && o.v && o.v[0] ? o.v[1] / o.v[0] : null };
}
const tmCls = r => !r.ok ? 'nd' : r.pct >= TM_OK ? 't0' : r.dir + (r.pct >= 50 ? '1' : '2');
const pctS = v => Math.round(v) + ' %';
// cada nota escrita de los últimos 30 días, su avance (esta semana contra las 3 anteriores) y las que más se salen
function tmCalc(only) {
  const t = dayStr(), all = tmSum(addDays(t, -(TM_DAYS - 1)), t), wk = tmSum(addDays(t, -6), t), old = tmSum(addDays(t, -27), addDays(t, -7));
  const data = {}, tips = [];
  for (let w = 42; w <= 88; w++) {
    const m = real(w), r = tmEval(all[m], only);
    if (!r.any) continue;
    const a = tmEval(wk[m], only), b = tmEval(old[m], only);
    r.cls = tmCls(r); r.trend = a.ok && b.ok ? a.pct - b.pct : null;
    data[w] = r;
    if (r.ok && r.pct < TM_OK) tips.push([w, r]);
  }
  tips.sort((p, q) => p[1].pct - q[1].pct);
  const ov = sm => { const ps = Object.values(sm).map(o => tmEval(o, only)).filter(r => r.ok).map(r => r.pct); return ps.length ? avg(ps) : null; };
  const ws = Object.keys(data).map(Number).filter(w => data[w].ok);
  return { data, tips, ws, ok: ws.filter(w => data[w].cls === 't0').length, avg: ws.length ? avg(ws.map(w => data[w].pct)) : null, wk: ov(wk), old: ov(old) };
}
// % de cada día (promedio de las notas medidas ese día) en los últimos 30 días
function tmDaily(only) {
  const out = [], t = dayStr();
  for (let i = TM_DAYS - 1; i >= 0; i--) {
    const d = addDays(t, -i); if (!TM[d]) continue;
    const ps = Object.values(tmSum(d, d)).map(o => tmEval(o, only, 5)).filter(r => r.ok).map(r => r.pct);
    if (ps.length) out.push([TM_DAYS - 1 - i, avg(ps)]);
  }
  return out;
}
// desvío típico cuando se sale, para el lado que más se sale
function tmOutC(r) {
  let n = 0, s = 0;
  for (const q of Object.values(r.parts)) { const k = r.dir === 'hi' ? q.hi : q.lo; n += k; s += (r.dir === 'hi' ? q.hiC : q.loC) * k; }
  return n ? s / n : 0;
}
const SLOW5 = [73, 74, 75, 76];   // 5to armónico: tienden a salir bajas
function tmTip(w, c) {
  const f = FING[w] || '0';
  if (Math.abs(c) <= 5) return '<p>Está afinada. 👌</p>';
  if (c > 0) {
    if (f === '13' || f === '123') return '<p>Las notas con los pistones 1 y 3 salen altas por cómo está hecha la trompeta.</p><p><b>Mientras dura la nota, estirar la tercera bomba</b> (la del anillo) y volverla al soltar.</p>';
    if (f === '23') return '<p>Los pistones 2 y 3 juntos tienden a dar la nota un poco alta.</p><p><b>Estirar apenas la tercera bomba</b> mientras dura la nota.</p>';
    if (f.includes('1')) return '<p>Si la <b>primera bomba tiene apoyo para el pulgar</b>, estirarla un poco mientras dura la nota.</p>' +
      (f === '12' ? '<p>Si no, probar con el <b>3er pistón solo</b> (es la misma nota y suele salir más baja) o bajarla con los labios.</p>' : '<p>Si no, bajarla con los labios: aflojar un poco y abrir la garganta, sin apretar.</p>');
    return '<p><b>Bajarla con los labios:</b> aflojar un poco y abrir la garganta, sin apretar la boquilla.</p>';
  }
  if (SLOW5.includes(w)) return '<p>Es del 5to armónico: en la trompeta estas notas tienden a salir bajas.</p><p><b>Subirla con más velocidad de aire</b>, sin apretar la boquilla.</p>';
  return '<p><b>Subirla con más velocidad de aire</b> y los labios firmes, sin apretar la boquilla.</p>';
}

// ================= Lo hecho cada día =================
// X.d[día][tipo|v2] = { done, ms, tries, hits, cs, first } · X.d[día].notas = { n, ms, l } · X.d[día].rut = rutinas completas
// tipos (los de la app anterior): note = ataques, iv = intervalos, jump = saltos, flex, messa, bend, scale = escalas
const X = Object.assign({ d: {}, shown: {}, wall: [], unseen: [] }, load('stats', null) || (() => {
  const o = loadOld('stats');
  return o ? { d: o.d || {}, shown: o.shown || {}, wall: o.wall || [], top: o.top, bottom: o.bottom, famV: o.famV } : {};
})());
if (!X.unseen) X.unseen = [];
const H = load('history', null) || loadOld('history') || {};   // { día: { notaReal: ms más larga de ese día (5 s o más) } }
let xSaveT = 0;
function saveX() { clearTimeout(xSaveT); save('stats', X); save('history', H); }
function saveXSoon() { clearTimeout(xSaveT); xSaveT = setTimeout(saveX, 1500); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { tmSave(); saveX(); } });
function statDay() { const d = dayStr(); return X.d[d] || (X.d[d] = {}); }
function statCat(cat) { const t = statDay(); return t[cat] || (t[cat] = { done: 0, ms: 0, tries: 0, hits: 0, cs: 0 }); }
function statHour() { const t = statDay(); (t.h || (t.h = {}))[new Date().getHours()] = 1; }
function statTry(kind, ok, c) {   // cada ataque o intervalo
  const s = statCat(kind + '|v2');
  s.tries++;
  if (ok) { s.hits++; s.cs += Math.abs(c || 0); }
  statHour(); saveXSoon();
}
function statDone(kind, ms, tries, ok = true) {   // un ejercicio completo (tries: intentos que llevó)
  const s = statCat(kind + '|v2');
  if (ok) { s.done++; s.ms += ms; }
  s.tries += tries || 1;
  if (ok && tries === 1) s.first = (s.first || 0) + 1;
  statHour(); saveXSoon();
}
function statNote(m, dur) {   // una nota larga de 5 s o más (m: nota real)
  if (dur < 5000) return;
  const t = statDay(), s = t.notas || (t.notas = { n: 0, ms: 0 });
  s.n++; s.ms += dur; (s.l || (s.l = [])).push(Math.round(dur / 1000));
  const h = H[dayStr()] || (H[dayStr()] = {});
  h[m] = Math.max(h[m] || 0, Math.round(dur));
  statHour(); saveXSoon();
}
function statRut() { const t = statDay(); t.rut = (t.rut || 0) + 1; saveX(); }
function statSum(cat, from, to) {
  const o = { done: 0, ms: 0, tries: 0, hits: 0, cs: 0, first: 0, days: 0, off: 0 }, today = dayStr();
  for (let i = from; i <= to; i++) {
    const day = X.d[addDays(today, -i)] || {};
    let any = false;
    for (const [k, s] of Object.entries(day)) if (k === cat || k.startsWith(cat + '|')) { any = true; for (const f in o) if (typeof s[f] === 'number' && f !== 'days' && f !== 'off') o[f] += s[f]; }
    if (any) { o.days++; o.off += i; }
  }
  if (o.days) o.off = Math.round(o.off / o.days);
  return o;
}
const BY_DONE = k => k === 'jump' || k === 'flex' || k === 'messa' || k === 'bend' || k === 'scale';
function statTotals() {
  const tot = { note: 0, iv: 0, jump: 0, flex: 0, messa: 0, bend: 0, scale: 0, notas: 0, notasMs: 0, rut: 0 };
  for (const t of Object.values(X.d)) for (const [c, s] of Object.entries(t)) {
    if (c === 'notas') { tot.notas += s.n; tot.notasMs += s.ms; continue; }
    if (c === 'rut') { tot.rut += s; continue; }
    if (!c.includes('|')) continue;
    const k = c.split('|')[0];
    if (k in tot) tot[k] += BY_DONE(k) ? s.done || 0 : s.hits || 0;
  }
  return tot;
}

// ================= Logros =================
// Tarjetas que comparan el ahora con el antes, hitos y datos del día. Cada una queda en el mural (Logros).
const pick = a => a[Math.floor(Math.random() * a.length)];
const dec = v => v.toFixed(1).replace('.', ',');
const num = n => fmtN(Math.round(n));
const fmtMin = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const agoTxt = n => n >= 28 ? 'hace un mes' : n >= 14 ? `hace ${Math.round(n / 7)} semanas` : n >= 7 ? 'hace una semana' : `hace ${n} días`;
const daysAgo = d => Math.round((new Date(dayStr()) - new Date(d)) / 864e5);
const EXN = { note: ['ataque', 'ataques', '⚡'], iv: ['intervalo', 'intervalos', '🎵'], jump: ['serie de saltos', 'series de saltos', '🦘'], scale: ['escala', 'escalas', '🎼'],
  flex: ['serie de flexibilidad', 'series de flexibilidad', '🌀'], messa: ['messa di voce', 'messas di voce', '📈'], bend: ['serie de bends', 'series de bends', '〽'] };
const HEADS = {
  up: ['Mejorando', 'Progreso real', 'Se nota la práctica', 'Para arriba', 'Subiendo'],
  mile: ['Logro', 'Hito alcanzado', 'Lo lograste', 'Número redondo', 'Para festejar', 'Desbloqueado'],
  day: ['El día', 'Dato de hoy', 'Hoy'],
  first: ['Primera vez', 'Nuevo', 'Estreno']
};
const THEMES = ['gold', 'navy', 'green', 'violet', 'coral', 'teal', 'rose', 'sky'];
const RAR = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' };
const WEIGHT = { comun: 3, raro: 4, epico: 5, legendario: 6 };
const nextOf = (n, steps, fmt, gap = fmt) => { const nx = steps.find(x => x > n); return nx ? `Próximo: ${fmt(nx)} · faltan ${gap(nx - n)}` : ''; };
const rarOf = (i, len) => i >= len - 2 ? 'legendario' : i >= len / 2 ? 'epico' : i >= 1 ? 'raro' : 'comun';
function famOf(key) {   // las tarjetas de una misma familia se reemplazan en el mural
  const p = String(key || '').split('|');
  switch (p[0]) {
    case 'nota': case 'med': case 'nueva': return 'n|' + p[1];
    case 'first': case 'rap': case 'cen': case 'ace': return p[0] + '|' + p[1];
    case 'm': return 'm|' + p[1];
    case 'day': return 'day|' + p[1].replace(/\d+$/, '');
    case 'afn': case 'key': case 'dom': return p[0] + '|' + p[1];
    default: return p[0];
  }
}
function lgCands() {
  const out = [], today = dayStr(), yest = addDays(today, -1), add = c => out.push(c);
  const days = Object.keys(H).sort(), NAME = k => fullName(writ(Number(k)));
  // ---- notas largas más largas que hace unas semanas ----
  for (const d0 of [today, yest]) for (const [k, v] of Object.entries(H[d0] || {})) {
    let old = null, oldD = null;
    for (const d of days) {
      const ago = daysAgo(d);
      if (ago < 14 || ago > 60 || !H[d][k]) continue;
      if (old === null || Math.abs(ago - 30) < Math.abs(oldD - 30)) { old = H[d][k]; oldD = ago; }
    }
    if (old && v - old >= 1000 && v / old >= 1.1) {
      const n = NAME(k), a = Math.round(old / 1000), b = Math.round(v / 1000), when = d0 === today ? 'Hoy' : 'Ayer', pct = Math.round((v / old - 1) * 100);
      const ser = days.filter(d => H[d][k]).slice(-12).map(d => H[d][k]);
      add({ key: 'nota|' + k, ex: 'notas', rar: pct >= 50 ? 'epico' : pct >= 25 ? 'raro' : 'comun', tpl: pick(['compare', 'bars', 'spark']), head: pick(HEADS.up), icon: '🎺',
        title: pick([`${n} más largo`, `+${b - a} s en ${n}`]), before: a + ' s', after: b + ' s', fb: old, fa: v, ser, lb: agoTxt(oldD), la: when.toLowerCase(),
        text: pick([`${when}: ${b} s. ${cap(agoTxt(oldD))}: ${a} s.`, `Un ${pct} % más largo que ${agoTxt(oldD)}.`]) });
    }
  }
  // ---- medallas por nota (solo la más alta) ----
  for (const [k, best] of Object.entries(RECORDS)) MEDALS.forEach(([ms, icon, name], i) => {
    if (best < ms || (MEDALS[i + 1] && best >= MEDALS[i + 1][0])) return;
    add({ key: `med|${k}|${i}`, once: true, ex: 'notas', rar: ['comun', 'raro', 'epico', 'legendario'][i], tpl: 'badge', head: pick(['¡Medalla!', 'Nueva medalla']), icon,
      title: `${NAME(k)} ${name}`, text: `${NAME(k)} sostenida ${ms / 1000} s.`,
      next: MEDALS[i + 1] ? `Próximo: ${MEDALS[i + 1][1]} ${MEDALS[i + 1][2]} a los ${MEDALS[i + 1][0] / 1000} s` : 'La medalla más alta' });
  });
  // ---- ejercicios: más rápido, más afinado, más aciertos ----
  for (const kind of Object.keys(EXN)) {
    const nw = statSum(kind, 0, 6), od = statSum(kind, 14, 45), all = statSum(kind, 0, 400), [s1, pl, ic] = EXN[kind];
    if (kind === 'scale' && all.done >= 1) add({ key: 'first|scale', ex: kind, once: true, rar: 'raro', tpl: 'badge', head: pick(HEADS.first), icon: ic, title: 'Primera escala', text: 'La primera de muchas.' });
    if (nw.done >= 2 && od.done >= 2) {
      const a = od.ms / od.done, b = nw.ms / nw.done;
      if (b <= a * 0.9 && a - b >= 3000)
        add({ key: 'rap|' + kind, ex: kind, rar: b <= a * 0.6 ? 'epico' : 'raro', tpl: pick(['compare', 'bars']), head: pick(HEADS.up), icon: '⏱', title: `${cap(pl)} más rápidos`,
          before: fmtMin(a), after: fmtMin(b), fb: a, fa: b, lb: agoTxt(od.off), la: 'ahora', text: `${Math.round((1 - b / a) * 100)} % más rápido que ${agoTxt(od.off)}.` });
    }
    if (!BY_DONE(kind) && nw.hits >= 10 && od.hits >= 10) {
      const a = od.cs / od.hits, b = nw.cs / nw.hits;
      if (b <= a - 1 && b <= a * 0.85)
        add({ key: 'cen|' + kind, ex: kind, rar: b <= a * 0.6 ? 'epico' : 'raro', tpl: pick(['compare', 'bars']), head: pick(HEADS.up), icon: '🎯', title: pick(['Más afinado', 'Más al centro']),
          before: '±' + dec(a), after: '±' + dec(b), unit: 'cents', fb: a, fa: b, lb: agoTxt(od.off), la: 'esta semana', text: `${cap(pl)}: de ±${dec(a)} a ±${dec(b)} cents.` });
    }
    if (nw.tries >= 15 && od.tries >= 15) {
      const a = BY_DONE(kind) ? od.done / od.tries : od.hits / od.tries, b = BY_DONE(kind) ? nw.done / nw.tries : nw.hits / nw.tries;
      if (b - a >= 0.08)
        add({ key: 'ace|' + kind, ex: kind, rar: b - a >= 0.25 ? 'epico' : 'raro', tpl: 'ring', head: pick(HEADS.up), icon: '✅', pct: Math.round(b * 100), title: 'Más aciertos',
          text: `${cap(pl)}: ${Math.round(a * 100)} % → ${Math.round(b * 100)} %.` });
    }
    const td = statSum(kind, 0, 0);
    if (BY_DONE(kind) && td.first >= 3)
      add({ key: 'day|first' + kind + '|' + today, ex: kind, rar: 'raro', tpl: 'big', head: pick(HEADS.day), icon: '🎯', big: String(td.first), cap: 'al primer intento',
        title: 'Al primer intento', text: `Hoy, ${td.first} ${pl} sin fallar.` });
  }
  // ---- afinación: notas que pasaron a estar afinadas y el promedio de la semana ----
  const tc = tmCalc();
  X.afin = X.afin || {};
  for (const w of tc.ws) {
    const r = tc.data[w];
    if (r.cls === 't0' && r.trend != null && r.trend > 0 && !X.afin[w])
      add({ key: 'afn|' + w, once: true, ex: 'afin', rar: r.pct >= 95 ? 'epico' : 'raro', tpl: 'ring', head: pick(HEADS.up), icon: '🎯', pct: Math.round(r.pct),
        title: `${fullName(w)} afinada`, text: `${fullName(w)} sale afinada el ${pctS(r.pct)} de las veces.`, afinW: w });
  }
  if (tc.wk != null && tc.old != null && tc.wk - tc.old >= 4)
    add({ key: 'afinup|' + today, ex: 'afin', rar: tc.wk - tc.old >= 10 ? 'epico' : 'raro', tpl: 'compare', head: pick(HEADS.up), icon: '🎯', title: 'Más afinado en general',
      before: pctS(tc.old), after: pctS(tc.wk), lb: 'semanas anteriores', la: 'esta semana', text: `Las notas salen afinadas el ${pctS(tc.wk)} de las veces.` });
  // ---- hitos ----
  const tot = statTotals();
  const mile = (key, n, steps, f, fmt = num, gap = fmt) => {
    const i = steps.filter(x => n >= x).length - 1;
    if (i < 0) return;
    const top = steps[i];
    add(Object.assign({ key: 'm|' + key + '|' + top, once: true, rar: rarOf(i, steps.length), tpl: pick(['big', 'big', 'quote']), head: pick(HEADS.mile), next: nextOf(n, steps, fmt, gap) }, f(top)));
  };
  mile('note', tot.note, [50, 100, 250, 500, 1000, 2500, 5000, 10000], t => ({ ex: 'note', icon: '⚡', big: num(t), cap: 'ataques afinados', title: `${num(t)} ataques`, text: `${num(t)} ataques afinados.` }));
  mile('iv', tot.iv, [50, 100, 250, 500, 1000, 2500, 5000], t => ({ ex: 'iv', icon: '🎵', big: num(t), cap: 'intervalos afinados', title: `${num(t)} intervalos`, text: `${num(t)} intervalos afinados.` }));
  mile('jump', tot.jump, [5, 10, 25, 50, 100, 250, 500], t => ({ ex: 'jump', icon: '🦘', big: num(t), cap: 'series de saltos', title: `${num(t)} series`, text: `${num(t)} series de saltos completas.` }));
  mile('scale', tot.scale, [5, 10, 25, 50, 100, 250, 500], t => ({ ex: 'scale', icon: '🎼', big: num(t), cap: 'escalas completas', title: `${num(t)} escalas`, text: `${num(t)} escalas y arpegios completos.` }));
  mile('flex', tot.flex, [5, 10, 25, 50, 100, 250, 500], t => ({ ex: 'flex', icon: '🌀', big: num(t), cap: 'series de flexibilidad', title: `${num(t)} series`, text: `Labios más ágiles: ${num(t)} series.` }));
  mile('messa', tot.messa, [3, 10, 25, 50, 100, 250, 500], t => ({ ex: 'messa', icon: '📈', big: num(t), cap: 'messas di voce logradas', title: `${num(t)} messas`, text: `pp → ff → pp, ${num(t)} veces.` }));
  mile('bend', tot.bend, [5, 10, 25, 50, 100, 250, 500], t => ({ ex: 'bend', icon: '〽', big: num(t), cap: 'series de bends', title: `${num(t)} series de bends`, text: `${num(t)} veces bajando y volviendo al centro.` }));
  mile('nn', tot.notas, [10, 25, 50, 100, 250, 500, 1000, 2500], t => ({ ex: 'notas', icon: '🎺', big: num(t), cap: 'notas largas de 5 s o más', title: `${num(t)} notas largas`, text: `Van ${num(t)} notas de 5 s o más.` }));
  const hm = t => t >= 60 ? (t % 60 ? dec(t / 60) : t / 60) + ' h' : t + ' min';
  mile('nmin', Math.floor(tot.notasMs / 60000), [5, 10, 30, 60, 120, 300, 600, 1200], t => ({ ex: 'notas', icon: '💨', big: hm(t), cap: 'de aire en notas largas', title: `${hm(t)} de aire`, text: `Todo el aire junto: ${hm(t)}.` }), hm);
  mile('rut', tot.rut, [1, 5, 10, 25, 50, 100, 200, 365], t => ({ icon: '✅', big: num(t), cap: t === 1 ? 'rutina completa' : 'rutinas completas', title: t === 1 ? 'Primera rutina' : `${num(t)} rutinas`, text: `${num(t)} ${t === 1 ? 'rutina completa' : 'rutinas completas'}.` }));
  mile('rmin', R.min, [12, 15, 20, 25, 30], t => ({ icon: '⏱', big: t + ' min', cap: 'de rutina diaria', title: `Rutina de ${t} minutos`, text: `La rutina ya dura ${t} minutos.` }), t => t + ' min');
  {
    const sc = Object.entries(RECORDS), five = sc.filter(([, b]) => b >= 5000);
    mile('rng', five.length, [3, 5, 10, 15, 20, 25, 30], t => ({ ex: 'notas', icon: '🎼', big: String(t), cap: 'notas firmes', title: `${t} notas firmes`, text: `${t} notas distintas de 5 s o más.` }));
    MEDALS.forEach(([ms, icon, name], i) => {
      const c = sc.filter(([, b]) => b >= ms).length;
      mile('med' + i, c, [1, 3, 5, 10, 15, 20, 25], t => ({ ex: 'notas', icon, big: String(t), cap: t === 1 ? `nota en ${name}` : `notas en ${name}`, title: `${t} en ${name}`, text: `${t} ${t === 1 ? 'nota llegó' : 'notas llegaron'} a ${name}.` }));
    });
    if (five.length) {
      const hi = Math.max(...five.map(([k]) => +k)), lo = Math.min(...five.map(([k]) => +k));
      if (X.top == null) X.top = hi;
      if (X.bottom == null) X.bottom = lo;
      if (hi > X.top) add({ key: 'top|' + hi, once: true, ex: 'reg', rar: 'epico', tpl: 'badge', head: pick(HEADS.mile), icon: '🏔', title: `Nuevo techo: ${NAME(hi)}`, text: 'La nota más aguda sostenida.', next: `Siguiente: ${NAME(hi + 1)}` });
      if (lo < X.bottom) add({ key: 'bot|' + lo, once: true, ex: 'reg', rar: 'raro', tpl: 'badge', head: pick(HEADS.mile), icon: '⚓', title: `Nuevo piso: ${NAME(lo)}`, text: 'La nota más grave sostenida.' });
    }
  }
  // ---- estudios: tonalidades y lecciones dominadas ----
  if (typeof ES !== 'undefined') {
    for (const [k, mode] of SC_KEYS) if (SC_ORDER.every(p => lesState(`sc|${k}${mode}|${p}`).st[0] >= 3))
      add({ key: `key|${k}${mode}`, once: true, ex: 'scale', rar: 'raro', tpl: 'badge', head: pick(HEADS.mile), icon: '🎼', title: scKeyName(k, mode), text: 'Los cinco dibujos de la tonalidad, sin errores.' });
    const dom = Object.values(ES.les).filter(mastered).length;
    mile('dom', dom, [1, 5, 10, 25, 50, 100], t => ({ ex: 'scale', icon: '👑', big: String(t), cap: t === 1 ? 'lección dominada' : 'lecciones dominadas', title: t === 1 ? 'Primera lección dominada' : `${t} lecciones dominadas`, text: 'Ligado, con ataque y más rápido, sin errores.' }));
  }
  mile('pts', P.total, [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1e6, 2e6, 3e6], t => ({ icon: '💰', big: fmtK(t), cap: 'puntos', title: `${fmtK(t)} puntos`, text: `${fmtK(t)} puntos acumulados.` }), fmtK);
  {
    const lv = levelInfo(P.total);
    mile('lvl', lv.lvl, [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100], t => ({ icon: iconOf(t), big: 'Nv ' + t, cap: titleOf(t), title: `Nivel ${t}`, text: `Nivel ${t}: ${titleOf(t)}.` }), t => 'nivel ' + t, t => t === 1 ? '1 nivel' : t + ' niveles');
  }
  const pdays = Object.keys(P.byDay).filter(d => P.byDay[d] > 0);
  mile('dias', pdays.length, [3, 7, 15, 30, 50, 75, 100, 150, 200, 300, 365, 500], t => ({ icon: '📆', big: String(t), cap: 'días de práctica', title: `${t} días tocando`, text: `${t} días distintos con la trompeta.` }));
  mile('run', streak(), [3, 5, 7, 10, 14, 21, 30, 50, 75, 100], t => ({ icon: '🔥', big: String(t), cap: 'días seguidos', title: `${t} días seguidos`, text: `Racha de ${t} días.` }), t => t + ' días');
  // ---- el día ----
  {
    const t = X.d[today] || {};
    if (t.notas && t.notas.ms >= 60000)
      add({ key: 'aire|' + today, ex: 'notas', rar: t.notas.ms >= 300000 ? 'raro' : 'comun', tpl: 'big', head: pick(HEADS.day), icon: '💨', big: fmtMin(t.notas.ms), cap: 'de aire hoy', title: 'Aire de hoy', text: `${t.notas.n} notas largas, ${fmtMin(t.notas.ms)} en total.` });
    const longest = Object.entries(H[today] || {}).sort((a, b) => b[1] - a[1])[0];
    if (longest && longest[1] >= 15000)
      add({ key: 'larga|' + today, ex: 'notas', rar: 'comun', tpl: 'big', head: pick(HEADS.day), icon: '🏅', big: Math.round(longest[1] / 1000) + ' s', cap: NAME(longest[0]), title: 'La más larga de hoy', text: `${NAME(longest[0])}, ${Math.round(longest[1] / 1000)} s.` });
  }
  // lo que ya salió: los hitos una vez; lo demás descansa 7 días
  return out.filter(c => { const s = X.shown[c.key]; return !s || (!c.once && daysAgo(s) >= 7); }).map(c => Object.assign(c, { w: WEIGHT[c.rar] }));
}
// la primera vez: lo ya logrado (en la app anterior) queda como visto, sin festejarlo de nuevo
function lgSilent() {
  X.afin = {};
  const t = tmCalc(); for (const w of t.ws) if (t.data[w].cls === 't0') X.afin[w] = dayStr();
  for (const c of lgCands()) if (c.once) { X.shown[c.key] = dayStr(); if (c.key.startsWith('top|')) X.top = +c.key.slice(4); if (c.key.startsWith('bot|')) X.bottom = +c.key.slice(4); }
}
const pickW = cs => { let r = Math.random() * cs.reduce((a, c) => a + c.w, 0); return cs.find(x => (r -= x.w) < 0) || cs[0]; };
// guarda la tarjeta en el mural (reemplaza a las de su familia)
function lgKeep(c) {
  const today = dayStr();
  c.theme = c.rar === 'legendario' ? 'gold' : pick(THEMES);
  c.date = today;
  X.shown[c.key] = today;
  if (c.key.startsWith('top|')) X.top = +c.key.slice(4);
  if (c.key.startsWith('bot|')) X.bottom = +c.key.slice(4);
  if (c.afinW) X.afin[c.afinW] = today;
  if (c.key.startsWith('med|')) { const k = c.key.split('|')[1]; for (let i = 0; i < +c.key.split('|')[2]; i++) X.shown[`med|${k}|${i}`] = today; }
  const keep = {};
  for (const k of ['key', 'tpl', 'icon', 'head', 'title', 'text', 'next', 'rar', 'theme', 'date', 'before', 'after', 'lb', 'la', 'unit', 'fb', 'fa', 'ser', 'pct', 'ringTxt', 'big', 'cap'])
    if (c[k] !== undefined && c[k] !== '') keep[k] = c[k];
  const fam = famOf(c.key);
  X.wall = X.wall.filter(w => famOf(w.key) !== fam);
  X.wall.unshift(keep);
  if (X.wall.length > 500) X.wall.length = 500;
  X.unseen.push(c.key);
  saveX();
  return keep;
}
// durante la práctica: los hitos nuevos se guardan y avisan con una línea; la tarjeta completa sale al terminar.
// end: al terminar una práctica, además puede salir una tarjeta de mejora (una cada 3 min como mucho)
let lgToastAt = 0;
function lgCheck(end, ex) {
  let cs;
  try { cs = lgCands(); } catch (e) { showErr(e); return; }
  const now = Date.now();
  for (const c of cs.filter(c => c.once)) {
    lgKeep(c);
    if (now - lgToastAt > 15000) { lgToastAt = now; toast('✨ Logro nuevo: ' + (c.title || c.head)); }
  }
  if (end) {
    const rest = cs.filter(c => !c.once);
    if (rest.length && (!X.last || now - X.last > 180000)) {
      if (ex) rest.forEach(c => { if (c.ex === ex) c.w *= 4; });
      X.last = now;
      lgKeep(pickW(rest));
    }
  }
}

// ---------- La tarjeta ----------
function cardHTML(c, again) {
  const ex = c.tpl;
  let body = '';
  const cmp = sm => `<div class="lg-cmp${sm ? ' sm' : ''}"><div><small>${esc(c.lb)}</small><b class="old">${esc(c.before)}</b></div><span class="lg-arr">→</span><div><small>${esc(c.la)}</small><b>${esc(c.after)}</b></div></div>`;
  if (ex === 'compare') body = cmp() + (c.unit ? `<div class="lg-unit">${c.unit}</div>` : '');
  else if (ex === 'bars') {
    const mx = Math.max(c.fb, c.fa), wb = Math.round(c.fb / mx * 100), wa = Math.round(c.fa / mx * 100);
    body = `<div class="lg-bars"><div class="r"><small>${esc(c.lb)}</small><i style="width:${wb}%" class="old"></i><b>${esc(c.before)}</b></div>` +
      `<div class="r"><small>${esc(c.la)}</small><i style="width:${wa}%"></i><b>${esc(c.after)}</b></div></div>`;
  } else if (ex === 'spark') {
    const s = c.ser && c.ser.length >= 2 ? c.ser : [c.fb, c.fa], mx = Math.max(...s), mn = Math.min(...s) * 0.8, W = 220, Hh = 64;
    const pts = s.map((v, i) => `${Math.round(i / (s.length - 1) * W)},${Math.round(Hh - (v - mn) / (mx - mn || 1) * (Hh - 8) - 4)}`).join(' ');
    const last = pts.split(' ').pop().split(',');
    body = `<svg class="lg-spark" viewBox="-6 -6 ${W + 12} ${Hh + 12}"><polyline points="${pts}"/><circle cx="${last[0]}" cy="${last[1]}" r="6"/></svg>` + cmp(true);
  } else if (ex === 'ring') {
    const Rr = 46, C = 2 * Math.PI * Rr;
    body = `<svg class="lg-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="${Rr}" class="bg"/><circle cx="60" cy="60" r="${Rr}" class="fg" style="--c:${C};stroke-dasharray:${C};stroke-dashoffset:${C * (1 - c.pct / 100)}"/><text x="60" y="68">${esc(c.ringTxt || c.pct + '%')}</text></svg>`;
  } else if (ex === 'big') body = `<div class="lg-big" data-n="${esc(c.big)}">${esc(c.big)}</div><div class="lg-unit">${esc(c.cap)}</div>`;
  else if (ex === 'quote') body = `<div class="lg-quote">“${esc(c.text)}”</div>`;
  else if (ex === 'badge') body = `<div class="lg-medal"><span>${c.icon}</span></div>`;
  return `<div class="lg-rar">${RAR[c.rar] || ''}</div>` +
    `<div class="lg-head"><span class="lg-ic">${ex === 'badge' ? '✨' : c.icon}</span>${esc(c.head || '')}</div>` +
    `<div class="lg-title">${esc(c.title || '')}</div>${body}` +
    (ex !== 'quote' ? `<p class="lg-txt">${esc(c.text || '')}</p>` : '') +
    (c.next ? `<div class="lg-next">${esc(c.next)}</div>` : '') +
    (c.date && again ? `<div class="lg-date">${fmtDate(c.date)}</div>` : '') +
    `<button class="lg-ok">${again ? 'Cerrar' : pick(['¡Seguir!', '¡Vamos!', '¡Genial!', '¡Bien!'])}</button>`;
}
const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('es', { day: 'numeric', month: 'short', year: y !== new Date().getFullYear() ? 'numeric' : undefined }).replace('.', ''); };
const CONF = ['#f6c453', '#f59a6b', '#5b8def', '#3fb489', '#8b7cf6', '#f472b6', '#ffffff'], SPARK = ['✨', '🎉', '⭐', '🎺', '🎶', '💫', '🌟'];
function confetti(big) {
  const box = $('logroFx'), r = $('logroCard').getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height * 0.3, n = big ? 90 : 55;
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'), emo = Math.random() < 0.22;
    if (emo) { e.textContent = pick(SPARK); e.className = 'fx-e'; }
    else { e.className = 'fx-c'; e.style.background = pick(CONF); if (Math.random() < 0.4) e.style.borderRadius = '50%'; }
    e.style.left = cx + 'px'; e.style.top = cy + 'px';
    box.appendChild(e);
    const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * (big ? 260 : 190);
    const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 120, rot = (Math.random() - 0.5) * 900, T = 1300 + Math.random() * 900;
    e.animate([
      { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.75}px), calc(-50% + ${dy * 0.75}px)) scale(1) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 380}px)) scale(.9) rotate(${rot}deg)`, opacity: 0 }
    ], { duration: T, easing: 'cubic-bezier(.15,.7,.4,1)', delay: Math.random() * 120 }).onfinish = () => e.remove();
  }
}
function chime(rar) {
  if (!ctx || !outGain) return;
  try {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    const seq = rar === 'legendario' ? [0, 4, 7, 12, 16, 19, 24] : rar === 'epico' ? [0, 4, 7, 12, 16] : [0, 7, 12], t0 = ctx.currentTime + 0.05;
    seq.forEach((s, i) => osc('sine', midiToFreq(84 + s), t0 + i * 0.07, outGain, .005, .18, .2, .25));
  } catch (e) {}
}
function openCard(c, again) {
  const ov = $('logro'), card = $('logroCard');
  card.className = 'lg-card lg-' + (c.theme || 'navy') + ' lg-t-' + c.tpl + ' lg-r-' + c.rar;
  card.innerHTML = cardHTML(c, again);
  ov.className = 'on' + (c.rar === 'epico' || c.rar === 'legendario' ? ' rays' : '');
  void card.offsetWidth;
  card.classList.add('in');
  const b = card.querySelector('.lg-big'), m = b && /^(\d[\d.]*)(.*)$/.exec(b.dataset.n);
  if (m && !again) {
    const target = Number(m[1].replace(/\./g, '')), suf = m[2], t0 = performance.now();
    if (target > 1) { const step = now => { const k = Math.min(1, (now - t0) / 900); b.textContent = num(target * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  }
  setTimeout(() => confetti(c.rar === 'epico' || c.rar === 'legendario'), 120);
  if (!again) { chime(c.rar); if (navigator.vibrate) { try { navigator.vibrate([25, 40, 25]); } catch (e) {} } }
}
function closeCard() { $('logro').className = ''; }
$('logro').onclick = closeCard;
// al volver al inicio: la mejor tarjeta de lo que salió durante la práctica (las demás quedan en Logros)
function showUnseen() {
  const U = X.unseen;
  if (!U.length) return;
  X.unseen = []; saveX();
  const cs = X.wall.filter(w => U.includes(w.key));
  if (!cs.length) return;
  const c = cs.reduce((a, b) => WEIGHT[b.rar] > WEIGHT[a.rar] ? b : a), more = cs.length - 1;
  openCard(Object.assign({}, c, more ? { next: `Y ${more} ${more === 1 ? 'logro más' : 'logros más'} en Logros` } : {}), false);
  if (typeof renderWall === 'function') renderWall();
}
