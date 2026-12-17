'use strict';
// Fiato 2 · Mundo 1: la Rutina.
// Lo de todos los días: notas largas, notas pedales, ataques, flexibilidad y bends o messa di voce.
// Dura un tiempo (10 minutos al empezar) repartido entre los bloques; el reto es completar ese tiempo.
// Cada bloque tiene su nivel, que sube cuando sale bien (8 de cada 10) y baja si cuesta mucho (menos de 4 de cada 10).
// La duración sube un minuto al día siguiente de completarla bien (hasta 30) y baja uno si quedó muy a medias.

const EX = {
  notas: { name: 'Notas largas', c: '#e3a52c' },
  pedal: { name: 'Notas pedales', c: '#8b6fd6' },
  atk:   { name: 'Ataques', c: '#e0603a' },
  flex:  { name: 'Flexibilidad', c: '#2a9d8f' },
  bend:  { name: 'Bends', c: '#3d7bd9' },
  messa: { name: 'Messa di voce', c: '#d65c8e' }
};
const LV_MAX = { notas: 8, pedal: 7, atk: 8, flex: 4, bend: 4, messa: 5 };
const MIN_MIN = 10, MAX_MIN = 30, REST_BLOCK = 10;

// la nota más cómoda (escrita): la que más veces se sostuvo en la app anterior; si no, Sol4
function comfyOld() {
  const sc = loadOld('scores') || {};
  const held = Object.entries(sc).filter(([, s]) => (s.best || 0) >= 5000);
  if (!held.length) return 67;
  const m = +held.sort((a, b) => ((b[1].count || 0) - (a[1].count || 0)) || (b[1].best - a[1].best))[0][0];
  return clamp(writ(m), 57, 72);
}
const R = Object.assign({ min: MIN_MIN, next: null, lv: {}, center: null, flexPos: 0, today: null, done: {} }, load('rutina', {}));
R.lv = Object.assign({ notas: 1, pedal: 1, atk: 1, flex: 1, bend: 1, messa: 1 }, R.lv);
if (R.center == null) R.center = comfyOld();
const saveR = () => save('rutina', R);
// dificultad de toda la rutina de una vez (Configuración · Práctica)
const LV_PRESET = { facil: { notas: 1, pedal: 1, atk: 1, flex: 1, bend: 1, messa: 1 }, medio: { notas: 4, pedal: 3, atk: 4, flex: 2, bend: 2, messa: 3 },
  dificil: { notas: 7, pedal: 5, atk: 7, flex: 4, bend: 4, messa: 5 } };
// una vez: el nivel de cada bloque arranca desde lo que la app anterior ya sabía (sus dificultades y las mejores marcas)
if (!R.v3) {
  const o = loadOld('settings');
  if (o) {
    const pr = k => LV_PRESET[(o[k] && o[k].lvl) || 'facil'] || LV_PRESET.facil;
    const up = (ex, v) => { R.lv[ex] = Math.max(R.lv[ex], v || 1); };
    up('atk', pr('atk').atk); up('flex', pr('flex').flex); up('bend', pr('bend').bend); up('messa', pr('messa').messa); up('pedal', pr('flex').pedal);
    const bests = Object.entries(RECORDS).filter(([m]) => writ(+m) >= 57 && writ(+m) <= 76).map(([, b]) => b).sort((a, b) => b - a).slice(0, 5);
    if (bests.length >= 3) up('notas', clamp(Math.floor((0.6 * bests[Math.floor(bests.length / 2)] / 1000 - 6) / 2), 1, LV_MAX.notas));
  }
  R.v3 = 1; saveR();
}
// lo que cuesta vuelve más seguido (como en la app anterior): aciertos y fallos por nota en cada bloque
const HARD = load('hard', {});
function hardRec(k, ok, miss) {
  const h = HARD[k] || [0, 0]; h[0] += ok; h[1] += miss;
  if (h[0] + h[1] > 40) { h[0] *= 0.8; h[1] *= 0.8; }   // pesa más lo reciente
  HARD[k] = h; save('hard', HARD);
}
const hardW = k => { const h = HARD[k] || [0, 0]; return 1 + 4 * (h[1] + 1) / (h[0] + h[1] + 2); };   // sale ≈1 · sin datos 3 · falla hasta 5
function rndW(arr, wf) { const ws = arr.map(wf); let r = Math.random() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < arr.length; i++) if ((r -= ws[i]) <= 0) return arr[i]; return arr[arr.length - 1]; }
function withHard(next, lo, hi, ex) {
  return () => {
    if (Math.random() < 0.3) {
      const pool = [];
      for (let w = lo; w <= hi; w++) if (HARD[ex + '|' + w] && hardW(ex + '|' + w) > 2.5) pool.push(w);
      if (pool.length) return rndW(pool, w => hardW(ex + '|' + w));
    }
    return next();
  };
}

// laps: cada «Otra vuelta» del mismo día alterna bends y messa (y el sentido de las notas), para que no sea igual
function makePlan(t, min, laps = 0) {
  const both = min >= 16, alt = (dayNo() + laps) % 2 ? 'bend' : 'messa';
  const parts = [['notas', .3], ['pedal', .1], ['atk', .2], ['flex', .2]].concat(both ? [['bend', .1], ['messa', .1]] : [[alt, .2]]);
  const tot = min * 60;
  const blocks = parts.map(([ex, w]) => { const s = Math.max(45, Math.round(tot * w / 15) * 15); return { ex, secs: s, left: s, ok: 0, miss: 0 }; });
  const diff = tot - blocks.reduce((a, b) => a + b.secs, 0);
  blocks[0].secs += diff; blocks[0].left += diff;
  return { date: t, min, blocks, i: 0, done: false, pts0: P.byDay[t] || 0, laps: 0, lv0: Object.assign({}, R.lv) };   // lv0: para el resumen (qué nivel subió)
}
function planToday() {
  const t = dayStr();
  if (R.today && R.today.date === t) return R.today;
  const y = R.today;
  if (y && !y.done && !y.extra) {   // ayer quedó muy a medias: hoy un minuto menos
    const tot = y.blocks.reduce((a, b) => a + b.secs, 0), did = tot - y.blocks.reduce((a, b) => a + b.left, 0);
    if (did > 30 && did / tot < 0.6) R.min = Math.max(MIN_MIN, R.min - 1);
  }
  if (R.next) { R.min = R.next; R.next = null; }
  R.today = makePlan(t, R.min);
  saveR();
  return R.today;
}
const planLeft = T => T.blocks.reduce((a, b) => a + Math.max(0, b.left), 0);

// ---- cada bloque con su nivel ----
const FLEX_POS = ['0', '2', '1', '12', '23', '13', '123'];
const FLEX_DOWN = { '0': 0, '2': 1, '1': 2, '12': 3, '23': 4, '13': 5, '123': 6 };
const PARTIAL = { 2: 12, 3: 19, 4: 24, 5: 28, 6: 31 };   // semitonos sobre la pedal (Do3 escrito, al aire)
const FLEX_PARTS = [[2, 3, 2], [2, 3, 4, 3, 2], [2, 3, 4, 5, 4, 3, 2], [2, 3, 4, 5, 6, 5, 4, 3, 2]];
const BEND_LV = [[50, 3, 350], [50, 4, 350], [100, 3, 350], [100, 4, 800]];   // profundidad (cents), cuántos, ms abajo
// registro según el nivel (notas escritas): al empezar, de Do4 a La4, sin graves ni agudos que cuesten;
// con el nivel se abre hacia los dos lados (en el 8, de Fa♯3 a Sol5)
const REG_LO = [60, 60, 59, 58, 57, 56, 55, 54], REG_HI = [69, 70, 71, 72, 74, 76, 77, 79];
const regOf = lv => { const i = clamp(lv, 1, 8) - 1; return [REG_LO[i], REG_HI[i]]; };
// focus: práctica por habilidad (no mueve el recorrido de la rutina) · vary: cambia el sentido (otra vuelta, otra práctica)
function blockEngine(ex, onItem, focus, vary = 0) {
  const lv = R.lv[ex], [rlo, rhi] = regOf(lv), c = clamp(R.center, rlo + 2, rhi - 2), strict = S.strict, mult = (1 + 0.15 * (lv - 1)) * (strict ? 1.25 : 1), dir = (dayNo() + vary) % 2 ? 1 : -1;
  if (ex === 'notas') {
    // como en los métodos: desde la nota cómoda, medio tono por vez y volviendo a ella (Sol · Fa♯ · Sol · Fa · Sol…)
    const p = Math.min(6, 1 + lv), seq = [c];
    for (let k = 1; k <= p; k++) { let w = c + dir * k; if (w < rlo || w > rhi) w = c - dir * k; seq.push(clamp(w, rlo, rhi), c); }
    let k = 0;
    return LongNote({ next: () => seq[k++ % seq.length], hold: Math.min(20, 6 + 2 * lv), tol: 10, rate: 2 * mult, ex, onItem, tip: 'Nota larga' });
  }
  if (ex === 'pedal') {
    // la primera pedal es Fa3 y de ahí hacia abajo, medio tono por vez: Fa3, Mi3, Mi♭3… (con el nivel llega más abajo)
    const seq = Array.from({ length: lv + 1 }, (_, i) => 53 - i);
    let k = 0;
    return LongNote({ next: () => seq[k++ % seq.length], hold: Math.min(8, 3 + lv), tol: 20, low: true, rate: 3 * mult, ex, onItem, tip: 'Nota pedal · labios sueltos' });
  }
  if (ex === 'atk') {
    const lo = clamp(c - 1 - lv, rlo, rhi), hi = clamp(c + 1 + lv, rlo, rhi), next = withHard(stepper(lo, hi, c, dir), lo, hi, ex);
    return Attack({ next, need: Math.min(6, 3 + Math.floor((lv - 1) / 2)), tol: lv <= 2 ? 15 : 10, strict, rate: 20 * mult, ex, onItem });
  }
  if (ex === 'flex') {
    const parts = FLEX_PARTS[Math.min(lv, 4) - 1];
    // posiciones según el registro del nivel: la nota grave (Do4 al aire; cada posición, medio tono más abajo) no baja más de un tono
    // del registro: en los niveles 1 y 2, al aire, 2 y 1 (Do4, Si3, Si♭3); con el nivel se suman 1-2, 2-3, 1-3 y 1-2-3
    const poss = FLEX_POS.filter(p => 60 - FLEX_DOWN[p] >= rlo - 2);
    let fp = R.flexPos;
    return Seq({ repeat: true, ref: S.fxRef ? 'first' : 'none', hit: S.fxHit, secs: lv >= 3 ? 0.5 : 0.6, tol: 20, win: 800, strict, rate: 12 * mult, ex, stat: 'flex', onItem, restMs: 3000,
      next: () => {
        const pos = poss[(focus ? fp++ : R.flexPos) % poss.length];
        if (!focus) { R.flexPos = (R.flexPos + 1) % poss.length; saveR(); }
        const notes = parts.map(p => 48 + PARTIAL[p] - FLEX_DOWN[pos]);
        return { notes, cut: notes.map((_, i) => i === 0), tip: 'Ligado · ' + (pos === '0' ? 'al aire' : pos.split('').join('-')) };
      } });
  }
  if (ex === 'bend') {
    const [depth, reps, hold] = BEND_LV[Math.min(lv, 4) - 1];
    const lo = clamp(c - 2 - lv, rlo, rhi), hi = clamp(c + 1, rlo, rhi);
    return Bend({ next: withHard(stepper(lo, hi, c, -1), lo, hi, ex), depth, reps, hold, strict, rate: 10 * mult, ex, onItem });
  }
  const lo = clamp(c - 1 - lv, rlo, rhi), hi = clamp(c + lv, rlo, rhi);
  return Messa({ next: withHard(stepper(lo, hi, c, -1), lo, hi, ex), secs: 6 + 2 * lv, range: 4 + 2 * lv, rate: 50 * mult, ex, onItem });
}
function adaptBlock(b, min = 3) {
  const n = b.wok + b.wmiss, ex = b.ex;
  if (n < min) return 0;
  const r = b.wok / n;
  b.wok = b.wmiss = 0;
  if (r >= 0.8 && R.lv[ex] < LV_MAX[ex]) { R.lv[ex]++; return 1; }
  if (r < 0.4 && R.lv[ex] > 1) { R.lv[ex]--; return -1; }
  return 0;
}
function finishRoutine() {
  const T = R.today;
  T.done = true;
  const ok = T.blocks.reduce((a, b) => a + b.ok, 0), miss = T.blocks.reduce((a, b) => a + b.miss, 0), rate = ok + miss ? ok / (ok + miss) : 1;
  addPoints(20 * T.min, 'rutina');
  statRut();
  if (!T.extra) {
    R.done[T.date] = T.min;
    R.next = rate >= 0.6 && T.min < MAX_MIN ? T.min + 1 : null;
  }
  saveR();
  return { min: T.min, pts: (P.byDay[T.date] || 0) - T.pts0, next: R.next || R.min };
}
function anotherLap() {
  const T = R.today;
  const laps = (T.laps || 0) + 1;
  R.today = Object.assign(makePlan(T.date, T.min, laps), { laps, extra: true, pts0: P.byDay[T.date] || 0 });
  saveR();
}

// ---------- Resumen al terminar: una sola tarjeta ----------
// siempre: minutos, puntos y la semana; solo si pasó: los niveles que subieron y la mejor marca del día
function sumHTML(T, r) {
  const t = dayStr(), dow = (new Date().getDay() + 6) % 7;   // la semana va de lunes a domingo
  let inWk = 0;
  const wk = 'LMMJVSD'.split('').map((l, i) => {
    const d = addDays(t, i - dow), on = (P.byDay[d] || 0) > 0;
    if (on) inWk++;
    return `<span class="${on ? 'on' : ''}${d === t ? ' hoy' : ''}"><i>${on ? '✓' : ''}</i>${l}</span>`;
  }).join('');
  const ups = T.lv0 ? Object.keys(R.lv).filter(ex => EX[ex] && T.lv0[ex] != null && R.lv[ex] > T.lv0[ex]) : [];
  const hl = [];
  if (ups.length) hl.push('⬆ ' + ups.map(ex => `${EX[ex].name}: nivel ${R.lv[ex]}`).join(' · '));
  if (RECDAY.d === t) hl.push(`🏅 ${fullName(writ(RECDAY.m))}: ${fmtS(RECDAY.ms)}, mejor marca`);
  return `<div class="big">🏆</div><h3>¡Rutina completa!</h3><div class="pts">${r.min} min · +${fmtN(r.pts)} puntos</div>` +
    `<div class="wk">${wk}</div><div class="wkt">${inWk} ${inWk === 1 ? 'día' : 'días'} esta semana</div>` +
    (hl.length ? `<div class="hl">${hl.map(h => `<div>${esc(h)}</div>`).join('')}</div>` : '') +
    `<div class="btns"><button class="gbtn" data-a="close">Listo</button><button class="lbtn" data-a="again">Otra vuelta</button></div>`;
}

// ---------- La rutina en la pantalla de práctica ----------
const RutCtl = {
  pause: true,
  saveAt: 0,
  begin() {
    const T = planToday();
    if (!T.lv0) T.lv0 = Object.assign({}, R.lv);   // rutinas armadas antes del resumen
    if (T.done) anotherLap();
    this.drawSeg();
    if (R.today.i >= R.today.blocks.length) return this.finish();
    this.startBlock();
  },
  startBlock() {
    const T = R.today, b = T.blocks[T.i];
    setTitle(EX[b.ex].name, '');
    b.wok = b.wmiss = 0; this.lv0 = R.lv[b.ex]; this.rebuild = false;
    this.closing = 0; this.doneAt = 0; this.itemAt = performance.now();
    this.onItem = r => {
      this.itemAt = performance.now();
      if (this.closing) this.doneAt = this.itemAt;   // se terminó el tiempo y ya se completó lo que estaba a medias
      b.ok += r.ok || 0; b.miss += r.miss || 0; b.wok += r.ok || 0; b.wmiss += r.miss || 0;
      if (r.w != null) hardRec(b.ex + '|' + r.w, r.ok || 0, r.miss || 0);
      const ch = adaptBlock(b, 5);   // se adapta en el momento, sin esperar al día siguiente
      if (ch) { saveR(); this.rebuild = true; toast(ch > 0 ? `⬆ ${EX[b.ex].name}: nivel ${R.lv[b.ex]}` : `${EX[b.ex].name}: un poco más fácil`); }
    };
    setEngine(blockEngine(b.ex, this.onItem, false, T.laps || 0));
    this.drawSeg();
  },
  drawSeg() {
    const T = R.today;
    $('pSeg').innerHTML = T.blocks.map((b, k) => `<i style="flex:${b.secs} 1 0;--c:${EX[b.ex].c}"><b id="sg${k}" style="--p:${((b.secs - b.left) / b.secs * 100).toFixed(1)}%"></b></i>`).join('');
  },
  tick(now, dt) {
    const T = R.today, b = T.blocks[T.i];
    if (!b) return;
    if (now - PL.lastSound < 30000) addSecs(dt / 1000);   // minutos de práctica (sin contar silencios largos)
    // el tiempo de la rutina corre solo con la nota afinada; cada ataque afinado suma 2 s y cada nota lograda de una serie, 1 s
    const live = now - PL.goodAt < 250;
    PL.autoPaused = now - PL.goodAt > 1500;
    if (live) b.left -= dt / 1000;
    if (PL.E && PL.E.credit) { b.left -= PL.E.credit; PL.E.credit = 0; }
    const g = $('sg' + T.i); if (g) g.style.setProperty('--p', ((b.secs - Math.max(0, b.left)) / b.secs * 100).toFixed(1) + '%');
    setSub('quedan ' + mmss(planLeft(T)) + (this.closing ? ' · último' : PL.autoPaused ? ' · ⏸' : ''));
    if (now - this.saveAt > 5000) { this.saveAt = now; saveR(); savePoints(); }
    // con el nivel nuevo, el ejercicio se arma de nuevo al terminar el descanso del intento
    if (this.rebuild && !this.closing && PL.E && PL.E.phase === 'rest' && now >= PL.E.restUntil - 60) { this.rebuild = false; setEngine(blockEngine(b.ex, this.onItem, false, T.laps || 0)); }
    if (b.left <= 0) {
      b.left = 0;
      // se terminó el tiempo: si hay algo a medias (los ataques pedidos, la nota, la serie), se completa y recién ahí sigue
      if (!this.closing) {
        this.closing = now;
        if ((PL.E && PL.E.phase === 'rest') || PL.goodAt <= this.itemAt) return this.endBlock();   // nada empezado: sigue ya
      }
      // se ve el ✔ y sigue; si se deja de tocar 3 s, también (tope: 1,5 min)
      if ((this.doneAt && now - this.doneAt >= 1200) || (now - this.closing > 3000 && now - PL.lastSound > 3000) || now - this.closing > 90000) this.endBlock();
    }
  },
  endBlock() {
    const T = R.today, b = T.blocks[T.i];
    if (b.wok == null) b.wok = b.wmiss = 0;
    adaptBlock(b);
    const ch = R.lv[b.ex] - (this.lv0 != null ? this.lv0 : R.lv[b.ex]);
    if (PL.E && PL.E.stop) PL.E.stop();
    lgCheck(false);
    T.i++;
    saveR();
    if (T.i >= T.blocks.length) return this.finish();
    const nb = T.blocks[T.i];
    const up = ch > 0 ? `\n⬆ ${EX[b.ex].name}: nivel ${R.lv[b.ex]}` : ch < 0 ? `\n${EX[b.ex].name}: un poco más fácil la próxima` : '';
    showRest(S.rest, '✓ ' + EX[b.ex].name + up, EX[nb.ex].name, () => this.startBlock());
  },
  finish() {
    if (PL.E && PL.E.stop) PL.E.stop();
    PL.E = null;
    const T = R.today, r = finishRoutine();
    playFanfare();
    showOver(sumHTML(T, r), { close: () => playerClose(), again: () => { hideOver(); this.begin(); } });
  },
  close() { saveR(); savePoints(); }
};
