'use strict';
// Fiato 2 · pestañas Progreso y Logros, y la práctica enfocada de cada habilidad («Practicar …»).

const SVGI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const STAR = 'M12 3l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.4l6-.9z';

// ---------- Pestañas ----------
const TABS = [['practicar', 'Practicar', 'M8 5v14l11-7z'], ['progreso', 'Progreso', 'M5 20V11M12 20V5M19 20v-6'], ['logros', 'Logros', STAR]];
function setTab(t) {
  if (!TABS.some(([k]) => k === t)) t = 'practicar';
  S.tab = t; saveS();
  TABS.forEach(([k]) => { $('tab-' + k).hidden = k !== t; });
  $('tabbar').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  if (t === 'practicar') renderHome();
  if (t === 'progreso') renderProgreso();
  if (t === 'logros') renderWall();
  window.scrollTo(0, 0);
}
$('tabbar').innerHTML = TABS.map(([k, n, d]) => `<button data-t="${k}"><span class="tpill">${SVGI(d)}</span>${n}</button>`).join('');
$('tabbar').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); };

// ---------- Habilidades ----------
const SK = {
  afin: { name: 'Afinación', c: '#2bb3c0', ic: 'M3 12h4l3-8 4 16 3-8h4', go: 'Practicar afinación', what: 'Notas largas y bends en las notas que más se salen' },
  atk:  { name: 'Ataques', c: '#e0603a', ic: 'M13 3L5 14h6l-1 7 8-11h-6z', go: 'Practicar ataques', what: 'Ataques en las notas que salen menos afinadas' },
  aire: { name: 'Aire', c: '#e3a52c', ic: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7', go: 'Practicar notas largas', what: 'Superar la mejor marca en tres notas' },
  reg:  { name: 'Registro', c: '#8b6fd6', ic: 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5', go: 'Practicar registro', what: 'Las notas más agudas y las pedales' },
  flex: { name: 'Flexibilidad', c: '#2a9d8f', ic: 'M3 18C6 8 15 7 19 15M15 15h4v-4', go: 'Practicar flexibilidad', what: 'Series ligadas por los armónicos' },
  son:  { name: 'Sonido', c: '#d65c8e', ic: 'M3 12L21 6M3 12l18 6', go: 'Practicar sonido', what: 'Messa di voce y bends' },
  est:  { name: 'Estudios', c: '#3d7bd9', ic: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', go: 'Ir a Estudios', what: '' }
};
const trendS = v => v == null || Math.abs(v) < 1 ? '' : `<em class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '▲' : '▼'} ${Math.round(Math.abs(v))} %</em>`;
const firmNotes = () => Object.entries(RECORDS).filter(([, b]) => b >= 5000).map(([m]) => writ(+m)).sort((a, b) => a - b);
function medalCount() { const n = MEDALS.map(() => 0); for (const b of Object.values(RECORDS)) MEDALS.forEach(([ms], i) => { if (b >= ms) n[i]++; }); return n; }
function rate7(kind) { const s = statSum(kind, 0, 6); return s.tries >= 3 ? (BY_DONE(kind) ? s.done : s.hits) / s.tries * 100 : null; }
function rateOld(kind) { const s = statSum(kind, 7, 27); return s.tries >= 3 ? (BY_DONE(kind) ? s.done : s.hits) / s.tries * 100 : null; }
function skillVal(k) {   // [número grande, qué es, tendencia]
  if (k === 'afin') { const t = tmCalc(); return t.ws.length ? [`${t.ok} de ${t.ws.length}`, 'notas afinadas', t.wk != null && t.old != null ? t.wk - t.old : null] : ['—', 'se mide al tocar', null]; }
  if (k === 'atk') {
    const t = tmCalc('a');
    if (t.avg != null) return [pctS(t.avg), 'ataques afinados', t.wk != null && t.old != null ? t.wk - t.old : null];
    const r = rate7('note'); return r != null ? [pctS(r), 'ataques afinados', null] : ['—', 'se mide al tocar', null];
  }
  if (k === 'aire') { const b = Math.max(0, ...Object.values(RECORDS)); return b ? [fmtS(b), 'la nota más larga', null] : ['—', 'sin marcas todavía', null]; }
  if (k === 'reg') { const f = firmNotes(); return f.length ? [`${fullName(f[0])} – ${fullName(f[f.length - 1])}`, f.length + ' notas firmes', null] : [`${fullName(REACH.lo)} – ${fullName(REACH.hi)}`, 'registro tocado', null]; }
  if (k === 'flex') { const r = rate7('flex'), o = rateOld('flex'); return [`Nivel ${R.lv.flex}`, r != null ? pctS(r) + ' de series limpias' : 'de 4', r != null && o != null ? r - o : null]; }
  if (k === 'son') return [`${R.lv.messa} · ${R.lv.bend}`, 'nivel de messa · bends', null];
  const st = Object.values(ES.les), dom = st.filter(mastered).length, stars = st.reduce((a, s) => a + s.st.reduce((x, y) => x + y, 0), 0);
  return stars ? [`${stars} ★`, dom ? `${dom} ${dom === 1 ? 'dominada' : 'dominadas'}` : 'en lecciones', null] : ['—', 'sin empezar', null];
}
function skillRow(k) {
  const s = SK[k], [v, cap, tr] = skillVal(k);
  return `<button class="skr" data-sk="${k}"><span class="ib" style="--c:${s.c}">${SVGI(s.ic)}</span><span class="tx"><b>${s.name}</b><small>${esc(cap)}</small></span>` +
    `<span class="bv"><b>${esc(v)}</b>${trendS(tr)}</span><span class="chev">›</span></button>`;
}

// ---------- Progreso ----------
function renderProgreso() {
  const el = $('tab-progreso'); if (el.hidden) return;
  const { lvl, into, need } = levelInfo(P.total);
  let wk = 0; for (let i = 0; i < 7; i++) wk += P.secs[addDays(dayStr(), -i)] || 0;
  let h = `<div class="card lvcard"><div class="lvg"><div class="lvbadge"><b>${lvl}</b><small>NIVEL</small></div><div class="lvtx"><b>${iconOf(lvl)} ${titleOf(lvl)}</b>` +
    `<span class="muted">${fmtN(into)} / ${fmtN(need)} puntos</span></div><button class="ibtn" data-info="puntos" aria-label="Información">i</button></div>` +
    `<div class="lvbar"><i style="width:${(into / need * 100).toFixed(1)}%"></i></div>` +
    `<div class="stats3"><div><b>${streak()}</b><small>días seguidos</small></div><div><b>${Math.round(wk / 60)}</b><small>min en 7 días</small></div>` +
    `<div><b>${fmtK(P.byDay[dayStr()] || 0)}</b><small>puntos hoy</small></div></div></div>`;
  h += `<div class="card"><div class="ctitle"><h2>Habilidades</h2><button class="ibtn" data-info="habilidades" aria-label="Información">i</button></div><div class="sklist">` +
    Object.keys(SK).map(skillRow).join('') + `</div></div>`;
  h += `<div class="card"><div class="ctitle"><h2>Constancia</h2></div>${calendar()}</div>`;
  h += `<div class="card"><div class="ctitle"><h2>Puntos</h2></div>${pointsChart()}</div>`;
  el.innerHTML = h;
  el.querySelectorAll('.skr').forEach(b => b.onclick = () => openSkill(b.dataset.sk));
}
// las últimas 5 semanas: un punto por día con práctica; dorado lleno si se completó la rutina
function calendar() {
  const t = dayStr(), dow = (new Date(t + 'T12:00').getDay() + 6) % 7, start = addDays(t, -(28 + dow));
  let h = `<div class="cal">` + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span class="cd">${d}</span>`).join('');
  for (let i = 0; i < 35; i++) {
    const d = addDays(start, i), fut = d > t, rut = R.done[d], pr = (P.byDay[d] || 0) > 0;
    h += `<span class="cc${fut ? ' fut' : ''}${d === t ? ' today' : ''}${rut ? ' rut' : pr ? ' on' : ''}">${fut ? '' : +d.slice(8)}</span>`;
  }
  const days = Object.keys(P.byDay).filter(d => d >= addDays(t, -29) && P.byDay[d] > 0).length;
  return h + `</div><div class="callg"><span><i class="cc on"></i>Práctica</span><span><i class="cc rut"></i>Rutina completa</span><span class="muted">${days} días en 30</span></div>`;
}
const PCATS = [['notas', 'Notas largas', '#e3a52c'], ['pedal', 'Pedales', '#8b6fd6'], ['atk', 'Ataques', '#e0603a'], ['flex', 'Flexibilidad', '#2a9d8f'],
  ['bend', 'Bends', '#3d7bd9'], ['messa', 'Messa', '#d65c8e'], ['estudios', 'Estudios', '#5b8def'], ['rutina', 'Bonus de rutina', '#9bbf3a'], ['antes', 'Sin detalle', '#8a8f9c']];
function dayPts(d) {
  const c = Object.assign({}, (P.dayCat || {})[d] || {});
  const rest = (P.byDay[d] || 0) - Object.values(c).reduce((a, b) => a + b, 0);
  if (rest > 0) c.antes = rest;
  return c;
}
function pointsChart() {
  const today = dayStr(), N = 14, W = 340, Hh = 150, L = 34, Rr = 8, T = 18, B = 22;
  const ds = Array.from({ length: N }, (_, i) => addDays(today, i - N + 1)), dp = ds.map(dayPts), tot = dp.map(o => Object.values(o).reduce((a, b) => a + b, 0));
  if (!tot.some(Boolean)) return '<div class="muted">Al practicar, acá aparecen los puntos de cada día.</div>';
  const maxV = Math.max(100, ...tot) * 1.15, y = v => T + (1 - v / maxV) * (Hh - T - B), bw = (W - L - Rr) / N;
  let s = `<svg class="pchart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Puntos de cada día">`;
  const step = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].find(x => maxV / x <= 4) || 50000;
  for (let v = step; v < maxV; v += step) s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 4}" y="${y(v) + 3.5}" text-anchor="end">${fmtK(v)}</text>`;
  ds.forEach((d, i) => {
    const cx = L + i * bw + bw / 2, isT = d === today;
    let acc = 0;
    for (const [k, , col] of PCATS) { const v = dp[i][k]; if (!v) continue; s += `<rect x="${(cx - bw * 0.34).toFixed(1)}" y="${y(acc + v).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${Math.max(1, y(acc) - y(acc + v)).toFixed(1)}" fill="${col}"/>`; acc += v; }
    if (tot[i] && (isT || tot[i] === Math.max(...tot))) s += `<text x="${cx}" y="${y(tot[i]) - 4}" text-anchor="middle" class="tv">${fmtK(tot[i])}</text>`;
    if (i % 2 === 1 || isT) s += `<text x="${cx}" y="${Hh - 7}" text-anchor="middle" class="${isT ? 'tt' : ''}">${isT ? 'hoy' : +d.slice(8)}</text>`;
  });
  s += `</svg>`;
  const week = {}; dp.slice(7).forEach(o => { for (const [k, v] of Object.entries(o)) week[k] = (week[k] || 0) + v; });
  const used = PCATS.filter(([k]) => week[k] > 0);
  return s + `<div class="plg">` + used.map(([k, n, col]) => `<span><i style="background:${col}"></i>${n} <b>${fmtK(week[k])}</b></span>`).join('') + `</div>`;
}

// ---------- Detalle de una habilidad ----------
let skOpen = null;
function openSkill(k) {
  skOpen = k;
  const s = SK[k];
  $('skTitle').textContent = s.name;
  $('skInfo').dataset.info = 'sk_' + k;
  $('skBody').innerHTML = skillDetail(k);
  $('skScreen').classList.add('on'); $('skScreen').scrollTop = 0; lockScroll();
}
function closeSkill() { skOpen = null; $('skScreen').classList.remove('on'); lockScroll(); renderProgreso(); }
$('skBack').onclick = closeSkill;
$('skBody').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'go') { if (skOpen === 'est') { closeSkill(); openEstudios(); } else focusStart(skOpen); }
  if (a === 'tuner') playerOpen(TunerCtl);
  if (a === 'nota') noteSheet(+b.dataset.w);
});
function tmChart(daily) {
  const W = 320, Hh = 110, L = 4, B = 18, x = i => L + i / (TM_DAYS - 1) * (W - L - 4), y = v => 4 + (1 - v / 100) * (Hh - B - 4);
  const pts = daily.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg class="tmchart" viewBox="0 0 ${W} ${Hh}" aria-hidden="true"><rect class="okz" x="${L}" y="${y(100)}" width="${W - L - 4}" height="${(y(TM_OK) - y(100)).toFixed(1)}" rx="3"/>` +
    `<line class="ax" x1="${L}" x2="${W - 4}" y1="${y(0)}" y2="${y(0)}"/><text class="okt" x="${W - 8}" y="${y(100) + 12}" text-anchor="end">afinado</text>` +
    `<text x="${L + 2}" y="${y(100) + 12}">100 %</text><text x="${L + 2}" y="${y(0) - 4}">0 %</text>` +
    (daily.length > 1 ? `<polyline points="${pts}"/>` : '') + daily.map(([i, v]) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3"/>`).join('') +
    `<text x="${L}" y="${Hh - 2}">hace ${TM_DAYS} días</text><text x="${W - 4}" y="${Hh - 2}" text-anchor="end">hoy</text></svg>`;
}
// lista de notas con su desvío: barra a la izquierda si sale baja, a la derecha si sale alta
function noteRows(t) {
  return `<div class="tmaxis"><span>← baja</span><span>alta →</span></div>` + t.ws.slice().reverse().map(w => {
    const r = t.data[w], c = r.c, cc = r.cls === 't0' ? 't0' : c > 0 ? 'hi' : 'lo';
    const p = Math.max(3, Math.min(Math.abs(c), 30) / 30 * 50), left = cc === 't0' && Math.abs(c) < 1.5 ? 50 - p / 2 : c > 0 ? 50 : 50 - p;
    return `<button class="tmrow" data-a="nota" data-w="${w}"><b>${fullName(w)}</b><span class="tmbar"><i class="tmc-${cc}" style="left:${left.toFixed(1)}%;width:${p.toFixed(1)}%"></i></span>` +
      `<span class="v tmc-${cc}">${pctS(r.pct)}</span><span class="chev">›</span></button>`;
  }).join('');
}
function goBtn(k, extra) { return `<button class="gbtn" data-a="go">${SK[k].go}</button>` + (extra ? `<div class="gowhat">${extra}</div>` : ''); }
function skillDetail(k) {
  if (k === 'afin' || k === 'atk') {
    const t = tmCalc(k === 'atk' ? 'a' : null), daily = tmDaily(k === 'atk' ? 'a' : null);
    if (!t.ws.length) return `<div class="card"><div class="muted">Todavía hay pocos datos. Se arma solo al tocar: cada nota larga, ataque y llegada cuenta.</div></div>` + `<div class="card">${goBtn(k, SK[k].what)}</div>`;
    const tops = t.tips.slice(0, 3).map(([w]) => w), trend = t.wk != null && t.old != null ? t.wk - t.old : null;
    return `<div class="card"><div class="tmhero"><b>${k === 'atk' ? pctS(t.avg) : `${t.ok} de ${t.ws.length}`}</b><span>${k === 'atk' ? 'ataques afinados' : 'notas afinadas'}</span>${trendS(trend)}</div>` +
      `<div class="muted">Promedio ${pctS(t.avg)} · ±${TM_TOL} cents · últimos ${TM_DAYS} días</div>${daily.length ? tmChart(daily) : ''}</div>` +
      `<div class="card">` + (tops.length ? `<div class="tmfix"><span class="muted">Para trabajar</span>` + tops.map(w => `<button data-a="nota" data-w="${w}">${fullName(w)} <b class="tmc-${t.data[w].dir}">${pctS(t.data[w].pct)}</b></button>`).join('') + `</div>` : '<div class="muted">Todas las notas medidas salen afinadas. 👌</div>') +
      goBtn(k, SK[k].what) + `</div>` +
      `<div class="card"><div class="ctitle"><h2>Por nota</h2></div>${noteRows(t)}</div>`;
  }
  if (k === 'aire') {
    const ws = Object.entries(RECORDS).filter(([, b]) => b >= 1000).map(([m, b]) => [writ(+m), b]).sort((a, b) => b[0] - a[0]), mc = medalCount();
    return `<div class="card"><div class="tmhero"><b>${ws.length ? fmtS(Math.max(...ws.map(x => x[1]))) : '—'}</b><span>la nota más larga</span></div>` +
      `<div class="medals">` + MEDALS.map(([ms, ic, nm], i) => `<span>${ic}<b>${mc[i]}</b><small>${nm} · ${ms / 1000} s</small></span>`).join('') + `</div>` +
      goBtn(k, SK[k].what) + `<button class="lbtn" data-a="tuner">Afinador libre</button></div>` +
      (ws.length ? `<div class="card"><div class="ctitle"><h2>Mejor marca por nota</h2></div><div class="reclist">` + ws.map(([w, b]) => {
        const md = MEDALS.filter(([ms]) => b >= ms).pop();
        return `<div class="recr"><b>${fullName(w)}</b><span class="rbar"><i style="width:${Math.min(100, b / 600).toFixed(1)}%"></i></span><span>${md ? md[1] : ''} ${fmtS(b)}</span></div>`;
      }).join('') + `</div></div>` : '');
  }
  if (k === 'reg') {
    const f = firmNotes(), lo = f.length ? f[0] : REACH.lo, hi = f.length ? f[f.length - 1] : REACH.hi, ped = Object.keys(RECORDS).map(m => writ(+m)).filter(w => w < 54).sort((a, b) => a - b);
    const top = Math.max(84, hi + 2), bot = 42, pos = w => ((w - bot) / (top - bot) * 100).toFixed(1) + '%';
    return `<div class="card"><div class="tmhero"><b>${fullName(lo)} – ${fullName(hi)}</b><span>notas firmes (5 s o más)</span></div>` +
      `<div class="rng"><i class="rp" style="left:${pos(bot)};width:calc(${pos(54)} - ${pos(bot)})"></i><i class="rf" style="left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})"></i>` +
      `<span style="left:${pos(48)}">Do3</span><span style="left:${pos(60)}">Do4</span><span style="left:${pos(72)}">Do5</span><span style="left:${pos(84)}">Do6</span></div>` +
      `<div class="muted">${f.length} notas firmes${ped.length ? ' · pedales: ' + ped.map(fullName).join(', ') : ''} · registro tocado ${fullName(REACH.lo)} – ${fullName(REACH.hi)}</div>` +
      goBtn(k, `${fullName(REACH.hi - 1)}, ${fullName(REACH.hi)} y ${fullName(Math.min(86, REACH.hi + 1))}; después pedales`) + `</div>`;
  }
  if (k === 'flex' || k === 'son') {
    const exs = k === 'flex' ? ['flex'] : ['messa', 'bend'];
    return `<div class="card">` + exs.map(ex => {
      const kind = ex, r = rate7(kind), tot = statSum(kind, 0, 400);
      return `<div class="lvrow"><b>${EX[ex].name}</b><span class="lvdots">${Array.from({ length: LV_MAX[ex] }, (_, i) => `<i class="${i < R.lv[ex] ? 'on' : ''}" style="--c:${EX[ex].c}"></i>`).join('')}</span>` +
        `<small>Nivel ${R.lv[ex]} de ${LV_MAX[ex]} · ${tot.done} ${tot.done === 1 ? 'completa' : 'completas'}${r != null ? ' · ' + pctS(r) + ' sin errores esta semana' : ''}</small></div>`;
    }).join('') + goBtn(k, SK[k].what) + `</div>`;
  }
  // estudios
  const row = (t, n) => { const ls = lessonsOf(t), st = ls.map(L => lesState(L.id)); return `<div class="lvrow"><b>${n}</b><small>${st.filter(s => s.st[0] >= 3).length} de ${ls.length} con ★★★ ligado · ${st.filter(mastered).length} dominadas</small></div>`; };
  const keys = SC_KEYS.filter(([k2, m]) => SC_ORDER.every(p => lesState(`sc|${k2}${m}|${p}`).st[0] >= 3)).length;
  return `<div class="card"><div class="lvrow"><b>Escalas</b><small>${keys} de 24 tonalidades completas</small></div>${row('saltos', 'Saltos')}${row('intervalos', 'Intervalos')}${goBtn('est')}</div>`;
}
// detalle de una nota: sus partes y cómo corregirla, con «Practicar <nota>»
function noteSheet(w) {
  const r = tmCalc().data[w];
  let h = `<h3><span>${fullName(w)}</span></h3>`;
  if (!r || !r.any) h += '<div class="muted">Todavía sin datos de esta nota.</div>';
  else {
    const cc = r.cls === 't0' ? 't0' : r.dir;
    h += `<div class="tmhero"><b class="tmc-${cc}">${pctS(r.pct)}</b><span>${cc === 't0' ? 'afinada' : cc === 'hi' ? 'se sale alta' : 'se sale baja'}</span>${trendS(r.trend)}</div>` +
      `<div class="nparts">` + TM_PARTS.map(([p, nm]) => { const q = r.parts[p]; return `<div><small>${nm}</small><b class="${q ? 'tmc-' + (q.pct >= TM_OK ? 't0' : (q.hi >= q.lo ? 'hi' : 'lo')) : ''}">${q ? pctS(q.pct) : '—'}</b></div>`; }).join('') + `</div>` +
      (r.ok && r.cls !== 't0' ? tmTip(w, tmOutC(r)) : '');
  }
  h += `<button class="gbtn" data-a="pnota">Practicar ${fullName(w)}</button><button class="gbtn alt" data-close>Cerrar</button>`;
  openSheet(h);
  $('sheetIn').querySelector('[data-a=pnota]').onclick = () => { closeSheet(); focusStart('nota', w); };
}

// ---------- Práctica enfocada ----------
// pasos con una cantidad de notas o series; sin reloj ni pausa. Al final, un resumen.
const cyc = arr => { let k = 0; return () => arr[k++ % arr.length]; };
const inReach = w => clamp(w, Math.max(54, REACH.lo), Math.min(86, REACH.hi));
// Fundamentos (en el inicio): cada ejercicio de la rutina por separado, en su nivel, y el nivel se adapta igual que en la rutina
const FUND_N = { notas: 5, pedal: 4, atk: 5, flex: 4, bend: 3, messa: 3 };
// las notas que cuestan, pero dentro del registro del nivel (al empezar, nada de graves ni agudos que frustren)
const inLv = ex => w => { const [a, b] = regOf(R.lv[ex]); return w >= a && w <= b; };
function focusDef(k, w0) {
  const c = R.center, strict = S.strict;
  if (k.startsWith('f:')) {
    const ex = k.slice(2), fv = R.fv || (R.fv = {}), vary = fv[ex] = (fv[ex] || 0) + 1;
    saveR();
    const n = ex === 'pedal' ? Math.max(FUND_N.pedal, R.lv.pedal + 1) : FUND_N[ex];
    return { title: EX[ex].name, ex, c: EX[ex].c, steps: [{ name: 'Nivel ' + R.lv[ex], n, make: on => blockEngine(ex, on, true, vary) }] };
  }
  const near3 = ex => { const [a, b] = regOf(R.lv[ex]), m = clamp(c, a + 2, b - 2); return [m, m + 2, m - 2]; };
  if (k === 'afin') {
    const ns = tmCalc().tips.map(([w]) => w).filter(inLv('notas')).slice(0, 3), notes = ns.length ? ns : near3('notas');
    return { title: 'Afinación', notes, steps: [
      { name: 'Notas largas', n: notes.length, make: on => LongNote({ next: cyc(notes), hold: 10, tol: 10, rate: 2, ex: 'notas', onItem: on, tip: 'Afinar y sostener' }) },
      { name: 'Bends', n: Math.min(2, notes.length), make: on => Bend({ next: cyc(notes), depth: 50, reps: 3, hold: 350, strict, rate: 10, ex: 'bend', onItem: on }) }] };
  }
  if (k === 'atk') {
    const ns = tmCalc('a').tips.map(([w]) => w).filter(inLv('atk')).slice(0, 3), notes = ns.length ? ns : near3('atk');
    return { title: 'Ataques', notes, steps: [
      { name: 'Ataques', n: notes.length * 2, make: on => Attack({ next: cyc(notes), need: 3, tol: 10, strict, rate: 20, ex: 'atk', onItem: on }) }] };
  }
  if (k === 'aire') {
    const cand = [];
    for (let w = Math.max(55, REACH.lo); w <= Math.min(74, REACH.hi); w++) cand.push(w);
    const notes = cand.sort((a, b) => (RECORDS[real(a)] || 0) - (RECORDS[real(b)] || 0) || Math.abs(a - c) - Math.abs(b - c)).slice(0, 3).sort((a, b) => a - b);
    return { title: 'Notas largas', notes, steps: [
      { name: 'Superar la marca', n: notes.length, make: on => LongNote({ next: cyc(notes), holdFor: w => clamp(Math.round((RECORDS[real(w)] || 0) / 1000) + 3, 8, 60), record: true, tol: 15, rate: 2, ex: 'notas', onItem: on, tip: 'Superar la mejor marca', restMs: 4000 }) }] };
  }
  if (k === 'reg') {
    const top = [...new Set([REACH.hi - 1, REACH.hi, Math.min(86, REACH.hi + 1)])], ped = [53, 52];
    return { title: 'Registro', notes: top, steps: [
      { name: 'Agudo', n: top.length, make: on => LongNote({ next: cyc(top), hold: 5, tol: 20, rate: 3, ex: 'notas', onItem: on, tip: 'Aire rápido, sin apretar' }) },
      { name: 'Pedales', n: 2, make: on => LongNote({ next: cyc(ped), hold: 4, tol: 20, low: true, rate: 3, ex: 'pedal', onItem: on, tip: 'Nota pedal · labios sueltos' }) }] };
  }
  if (k === 'flex') return { title: 'Flexibilidad', steps: [{ name: 'Flexibilidad', n: 4, make: on => blockEngine('flex', on, true) }] };
  if (k === 'son') return { title: 'Sonido', steps: [{ name: 'Messa di voce', n: 2, make: on => blockEngine('messa', on, true) }, { name: 'Bends', n: 2, make: on => blockEngine('bend', on, true) }] };
  // una nota
  const nt = [w0];
  return { title: fullName(w0), notes: nt, steps: [
    { name: 'Nota larga', n: 2, make: on => LongNote({ next: cyc(nt), hold: 10, tol: 10, rate: 2, ex: 'notas', onItem: on, tip: 'Afinar y sostener' }) },
    { name: 'Ataques', n: 1, make: on => Attack({ next: cyc(nt), need: 4, tol: 10, strict, rate: 20, ex: 'atk', onItem: on }) }] };
}
function focusStart(k, w) {
  const def = focusDef(k, w);
  playerOpen(FocusCtl(k, w, def));
}
function FocusCtl(k, w, def) {
  const st = { i: 0, got: 0, pts0: P.byDay[dayStr()] || 0, t: 0, blk: null, rebuild: false };
  return {
    pause: false,
    begin() { st.i = 0; st.got = 0; st.pts0 = P.byDay[dayStr()] || 0; st.blk = def.ex ? { ex: def.ex, wok: 0, wmiss: 0 } : null; this.step(); },
    step() {
      const s = def.steps[st.i];
      st.got = 0; st.rebuild = false;
      setTitle(def.title, s.name + ' · ' + this.left());
      setEngine(s.make(r => this.item(r)));
      this.seg();
    },
    left() { const s = def.steps[st.i]; return `${Math.min(st.got + 1, s.n)} de ${s.n}`; },
    seg() {
      $('pSeg').innerHTML = def.steps.map((s, i) => `<i style="flex:${s.n} 1 0;--c:${def.c || (SK[k] ? SK[k].c : '#2bb3c0')}"><b style="--p:${i < st.i ? 100 : i > st.i ? 0 : (st.got / s.n * 100).toFixed(1)}%"></b></i>`).join('');
    },
    item(r) {
      const b = st.blk;
      if (b && r) {   // Fundamentos: el nivel se adapta como en la rutina (cada 5 intentos)
        b.wok += r.ok || 0; b.wmiss += r.miss || 0;
        if (r.w != null) hardRec(b.ex + '|' + r.w, r.ok || 0, r.miss || 0);
        const ch = adaptBlock(b, 5);
        if (ch) {
          saveR(); st.rebuild = true;
          def.steps[st.i].name = 'Nivel ' + R.lv[b.ex];
          toast(ch > 0 ? `⬆ ${EX[b.ex].name}: nivel ${R.lv[b.ex]}` : `${EX[b.ex].name}: un poco más fácil`);
        }
      }
      st.got++;
      this.seg();
      lgCheck(false);
      const s = def.steps[st.i];
      if (st.got < s.n) { setSub(s.name + ' · ' + this.left()); return; }
      clearTimeout(st.t);
      st.t = setTimeout(() => {
        if (!PL.ctl || PL.ctl !== this) return;
        if (PL.E && PL.E.stop) PL.E.stop();
        st.i++;
        if (st.i >= def.steps.length) return this.finish();
        showRest(8, '✓ ' + s.name, def.steps[st.i].name, () => this.step());
      }, 1300);
    },
    tick(now, dt) {
      addSecs(dt / 1000);
      // con el nivel nuevo, el ejercicio se arma de nuevo al terminar el descanso del intento
      const s = def.steps[st.i];
      if (st.rebuild && s && st.got < s.n && PL.E && PL.E.phase === 'rest' && now >= PL.E.restUntil - 60) { st.rebuild = false; setEngine(s.make(r => this.item(r))); }
    },
    finish() {
      PL.E = null;
      playFanfare();
      const pts = (P.byDay[dayStr()] || 0) - st.pts0;
      showOver(`<div class="big">✨</div><h3>${esc(def.title)}: listo</h3>` + (def.notes ? `<p>${def.notes.map(fullName).join(' · ')}</p>` : def.ex ? `<p>Nivel ${R.lv[def.ex]}</p>` : '') +
        `<div class="pts">+${fmtN(pts)} puntos</div><div class="btns"><button class="gbtn" data-a="close">Listo</button><button class="lbtn" data-a="again">Otra vuelta</button></div>`,
        { close: () => playerClose(), again: () => { hideOver(); def = focusDef(k, w); this.begin(); } });
    },
    close() { clearTimeout(st.t); if (skOpen) $('skBody').innerHTML = skillDetail(skOpen); }
  };
}

// ---------- Logros (mural) ----------
function wallCat(key) {
  const p = String(key || '').split('|'), k = p[0];
  const byKind = x => x === 'note' || x === 'iv' ? 'pre' : x === 'jump' || x === 'flex' || x === 'scale' || x === 'dom' ? 'agi' : /^(notas|messa|bend|nn|nmin|rng|med)/.test(x || '') ? 'son' : x === 'rut' || x === 'rmin' || x === 'dias' || x === 'run' ? 'con' : 'hit';
  if (['first', 'rap', 'cen', 'ace', 'm'].includes(k)) return byKind(p[1]);
  if (k === 'day') return /^(accnote|acciv|ivmax)/.test(p[1]) ? 'pre' : /^(accjump|firstjump|firstflex|firstscale)/.test(p[1]) ? 'agi' : /^first(messa|bend)/.test(p[1]) ? 'son' : 'hit';
  if (['nota', 'med', 'nueva', 'top', 'bot', 'fav', 'aire', 'larga', 'hits'].includes(k)) return 'son';
  if (['afn', 'afinup'].includes(k)) return 'pre';
  if (['key', 'dom'].includes(k)) return 'agi';
  if (['madru', 'buho', 'sem', 'finde', 'hab', 'vuelta'].includes(k)) return 'con';
  return 'hit';
}
const WCAT = [['son', 'Sonido', '#d9a23a', 'M3 12h18M3 7h10M3 17h14'], ['pre', 'Precisión', '#e0703a', 'M13 3L5 14h6l-1 7 8-11h-6z'],
  ['agi', 'Agilidad', '#3fb489', 'M3 18C6 8 15 7 19 15M15 15h4v-4'], ['con', 'Constancia', '#5b8def', 'M8 2v4M16 2v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z'],
  ['hit', 'Hitos', '#d65c8e', STAR]];
function renderWall() {
  const el = $('tab-logros'); if (el.hidden) return;
  const W = X.wall, cat = S.logCat || 'all';
  const tile = i => { const c = W[i]; return `<button class="mt lg-${c.theme || 'navy'} mt-${c.rar}" data-i="${i}"><span class="mt-ic">${c.icon}</span><span class="mt-t">${esc(c.title || c.head)}</span><span class="mt-d">${c.date ? fmtDate(c.date) : ''}</span></button>`; };
  const groups = WCAT.map(g => [g, W.map((c, i) => i).filter(i => wallCat(W[i].key) === g[0])]).filter(([g, ix]) => ix.length && (cat === 'all' || cat === g[0]));
  el.innerHTML = `<h2 class="th">Logros</h2>` + (W.length
    ? `<div class="mchips">` + [['all', 'Todos'], ...WCAT.map(g => [g[0], g[1]])].map(([k, l]) => `<button class="${cat === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('') + `</div>` +
      (groups.map(([g, ix]) => `<div class="card mcat"><div class="mh"><span class="ib sm" style="--c:${g[2]}">${SVGI(g[3])}</span><b>${g[1]}</b></div><div class="mt-grid">${ix.map(tile).join('')}</div></div>`).join('') ||
        `<div class="card muted">Todavía nada en esta categoría.</div>`)
    : `<div class="card"><div class="muted">Los logros van apareciendo acá al practicar ✨</div></div>`) +
    `<div class="muted" style="text-align:center;margin:6px 0 10px">Siempre hay más por descubrir…</div>`;
  el.querySelectorAll('.mchips button').forEach(b => b.onclick = () => { S.logCat = b.dataset.c; saveS(); renderWall(); });
  el.querySelectorAll('.mt[data-i]').forEach(b => b.onclick = () => openCard(W[+b.dataset.i], true));
}

// ---------- Explicaciones ----------
INFO.habilidades = ['Habilidades', `<p>Cada habilidad se mide sola al tocar, en la rutina, los estudios y el afinador.</p>` +
  `<p><b>Afinación</b>: de las notas medidas en los últimos 30 días, cuántas salen afinadas (dentro de ±${TM_TOL} cents, las pedales ±${TM_TOL_PED}, el ${TM_OK} % de las veces o más). Junta la nota sostenida, el ataque, la llegada desde otra nota y el fuerte de la messa.</p>` +
  `<p><b>Ataques</b>: el % de ataques que entran afinados. <b>Aire</b>: la nota más larga y las medallas. <b>Registro</b>: de la nota más grave a la más aguda sostenidas 5 s o más.</p>` +
  `<p>▲ y ▼ comparan esta semana con las tres anteriores. Dentro de cada una, «Practicar …» arma una práctica corta solo de eso.</p>`];
INFO.sk_afin = ['Afinación', `<p>Cada parte de la nota es el % de mediciones dentro de ±${TM_TOL} cents (las pedales, ±${TM_TOL_PED}): sostenida (35 %), ataque (30 %), llegada (20 %) y en fuerte (15 %). Afinada: ${TM_OK} % o más.</p><p>«Practicar afinación» trabaja las tres notas que más se salen: nota larga y después bends.</p>`];
INFO.sk_atk = ['Ataques', `<p>Lo primero que suena después de un silencio, de los 20 a los 150 ms, comparado con la nota en la que queda. Afinado: dentro de ±${TM_TOL} cents.</p><p>«Practicar ataques» va por las tres notas con menos ataques afinados.</p>`];
INFO.sk_aire = ['Aire', `<p>La mejor marca de cada nota se guarda en el afinador libre y al superar marcas acá. Medallas: 🥉 18 s, 🥈 30 s, 🥇 42 s, 💎 60 s.</p><p>«Practicar notas largas» elige las tres notas con la marca más baja y pide 3 s más que la marca.</p>`];
INFO.sk_reg = ['Registro', `<p>Notas firmes: las que se sostuvieron 5 s o más. El registro tocado (las que sonaron afinadas un momento) ubica las escalas y los saltos.</p><p>«Practicar registro»: las notas de arriba (incluida una nueva) y dos pedales.</p>`];
INFO.sk_flex = ['Flexibilidad', `<p>El nivel es el mismo de la rutina: sube con 8 de cada 10 series sin errores.</p>`];
INFO.sk_son = ['Sonido', `<p>Messa di voce y bends, con el mismo nivel que en la rutina.</p>`];
INFO.sk_est = ['Estudios', `<p>Escalas, saltos e intervalos: estrellas por etapa y lecciones dominadas (las tres etapas sin errores).</p>`];
