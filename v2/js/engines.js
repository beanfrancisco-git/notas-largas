'use strict';
// Fiato 2 · ejercicios. Cada uno es un objeto con start(), feed(f, now, muted), view(now), replay() y stop().
// La pantalla de práctica es una sola y dibuja lo que devuelve view().
//
// Fallar no castiga: en las series, un error repite desde la nota anterior (para practicar la unión) y, si una nota
// no sale en 3 intentos, se sigue con la próxima. En Ataques cuentan los afinados, no los seguidos.
// El modo estricto (Configuración) vuelve a lo de antes: la serie empieza de nuevo y los ataques piden seguidos.

const ENTER = 10, GRACE = 250, ATK_SILENCE = 120, ATK_FRAMES = 4, LIG_WINDOW = 600, LIG_CUT = 300;
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const near = (c, lim = 60) => c != null && Math.abs(c) <= lim ? c : null;
function missTxt(c, T) {
  if (c == null) return 'no sonó la nota';
  if (Math.abs(c) < 50) return c > 0 ? `llegó alta (${sgn(c)})` : `llegó baja (${sgn(c)})`;
  return 'sonó ' + fullName(writ(Math.round(T + c / 100)));
}
// por grado: la vecina de la anterior, en la misma dirección; en el borde da la vuelta
function stepper(lo, hi, start, dir = 1) {
  let cur = null, d = dir;
  return () => {
    if (cur == null) return (cur = clamp(start, lo, hi));
    let n = cur + d;
    if (n < lo || n > hi) { d = -d; n = cur + d; }
    if (n >= lo && n <= hi) cur = n;
    return cur;
  };
}
// pocas palabras: cuántos cents y para qué lado
const centsView = (c, z = ENTER) => c == null ? '' : Math.abs(c) <= 3 ? '0' : Math.abs(c) <= z ? sgn(c) : sgn(c) + (c > 0 ? ' · alta' : ' · baja');

// ---------- Nota larga (y notas pedales): sostener la nota afinada unos segundos ----------
// El tiempo afinado se suma; si se va de la nota, se frena (no vuelve a cero).
function LongNote(o) {
  const E = { phase: 'play', w: null, T: 0, hold: o.hold, held: 0, lastAt: 0, goodAt: 0, good: 0, nb: 0, f: null, c: null, cur: null, restUntil: 0, t0: 0, key: 0 };
  function nextNote() {
    E.w = o.next(); E.T = real(E.w); E.hold = o.holdFor ? o.holdFor(E.w) : o.hold;
    E.held = 0; E.lastAt = 0; E.goodAt = 0; E.nb = S.hold * 1000; E.phase = 'play'; E.key++; E.t0 = performance.now();
    playPip(E.T, 1, true);
  }
  E.start = () => { lowMode = !!o.low; nextNote(); };
  E.stop = () => { lowMode = false; };
  E.replay = () => { if (E.phase === 'play') playPip(E.T, 1, true); };
  E.targets = () => [E.T];
  E.feed = (f, now, muted) => {
    if (E.phase === 'rest') { if (now >= E.restUntil) nextNote(); return; }
    const dt = E.lastAt ? Math.min(100, now - E.lastAt) : 0;
    E.lastAt = now;
    if (muted) {   // mientras suena el bip de la nota sostenida, el tiempo sigue contando
      E.f = null;
      if (E.goodAt && now - E.goodAt < 400) { E.held += dt; E.goodAt = E.good = now; }
    } else {
      E.f = f;
      if (!f) { E.c = null; E.cur = null; }
      else {
        const mf = freqToMidi(f);
        E.cur = Math.round(mf); E.c = (mf - E.T) * 100;
        const on = Math.abs(E.c) <= o.tol;
        if (on) E.goodAt = now;
        if (on || (now - E.goodAt < GRACE && Math.abs(E.c) < 50)) { E.held += dt; E.good = now; }
      }
    }
    if (E.held < E.hold * 1000 && S.ntMode !== 'none' && E.held >= E.nb) {   // bip al afinar y, si se elige, repetidos
      playPip(E.T, S.pipLen, true);
      E.nb = S.ntMode === 'all' ? E.held + Math.max(S.interval * 1000, S.pipLen * 1000 + 500) : Infinity;
    }
    if (E.held >= E.hold * 1000) {
      const quick = now - E.t0 <= E.hold * 1000 * 1.8 + 2000;   // salió sin dar muchas vueltas
      addPoints(E.hold * o.rate, o.ex);
      statNote(E.T, E.held);
      if (o.record && recNote(E.T, E.held)) { toast('🏆 Nueva mejor marca en ' + fullName(E.w)); }
      if (o.onItem) o.onItem({ ok: quick ? 1 : 0, miss: quick ? 0 : 1, w: E.w });
      E.phase = 'rest'; E.restUntil = now + (o.restMs || 3000);
    }
  };
  const zone = o.low ? o.tol : null;   // pedales: la zona verde del medidor es tan ancha como lo que se acepta
  E.view = now => {
    const base = { tip: o.tip, note: { w: E.w }, noteKey: E.key, fing: fingTxt(E.w), zone };
    if (E.phase === 'rest') return Object.assign(base, { stat: { t: `✔ ${E.hold} s afinada`, c: 'ok' }, cents: null,
      prog: { p: 1, ok: true, l: 'Respirar', r: 'sigue en ' + Math.ceil((E.restUntil - now) / 1000) + ' s' } });
    const c = E.c, other = c != null && Math.abs(c) > 50;
    const stat = c == null ? { t: 'Sostener la nota', c: '' } : Math.abs(c) <= o.tol ? { t: '✔ Afinada', c: 'ok' }
      : other ? { t: 'Sonó ' + fullName(writ(E.cur)), c: 'bad' } : { t: '', c: '' };   // alta o baja ya lo dicen la aguja, los cents y el color
    return Object.assign(base, { stat, cents: near(c), raw: c, centsTxt: centsView(near(c), zone || ENTER), zone,
      prog: { p: E.held / (E.hold * 1000), l: o.record ? 'Mejor: ' + fmtS(RECORDS[E.T] || 0) : 'Afinada', r: fmtS(E.held) + ' / ' + E.hold + ' s' } });
  };
  return E;
}

// ---------- Ataques: suena la nota y hay que atacarla afinada (cuenta lo primero que suena) ----------
function Attack(o) {
  const E = { phase: 'quiet', w: null, T: 0, got: 0, samples: [], silentAt: null, last: null, restUntil: 0, key: 0, ok: 0, miss: 0, f: null };
  function nextNote() {
    E.w = o.next(); E.T = real(E.w); E.got = 0; E.last = null; E.phase = 'quiet'; E.samples = []; E.key++; E.ok = E.miss = 0;
    if (S.atkRef) playPip(E.T, refLen(0.8), true);
  }
  E.start = nextNote;
  E.stop = () => {};
  E.targets = () => [E.T];
  E.replay = () => { if (E.phase !== 'rest') { playPip(E.T, refLen(0.8), true); E.phase = 'quiet'; } };
  E.feed = (f, now, muted) => {
    E.f = muted ? null : f;
    if (E.phase === 'rest') { if (now >= E.restUntil) nextNote(); return; }
    if (muted) { E.phase = 'quiet'; E.samples = []; E.silentAt = null; return; }
    if (!f) {
      if (E.silentAt == null) E.silentAt = now;
      if (now - E.silentAt >= ATK_SILENCE) E.phase = 'wait';
      return;
    }
    E.silentAt = null;
    if (E.phase === 'quiet') return;                  // hay sonido sin corte previo: esperar silencio
    if (E.phase === 'wait') { E.phase = 'onset'; E.samples = []; }
    E.samples.push(f);
    if (E.samples.length < ATK_FRAMES) return;
    const c = centsTo(median(E.samples.slice(1)), E.T), ok = Math.abs(c) <= o.tol;   // sin el primer golpe
    E.last = { c, ok, m: Math.round(E.T + c / 100) };
    if (ok) { E.got++; E.ok++; addPoints(o.rate, o.ex); E.credit = (E.credit || 0) + 2; if (S.atkHit && E.got < o.need) hitPip(E.T); }
    else { E.miss++; if (o.strict) E.got = 0; if (S.replay && E.miss % S.replay === 0) playPip(E.T, refLen(0.8), true); }
    statTry('note', ok, c);
    E.phase = 'quiet';
    if (E.got >= o.need) {
      if (o.onItem) o.onItem({ ok: E.ok, miss: E.miss, w: E.w });
      E.phase = 'rest'; E.restUntil = now + 2500;
    }
  };
  E.view = now => {
    const r = E.last, c = E.f ? near(centsTo(E.f, E.T)) : null;
    let stat;
    if (E.phase === 'rest') stat = { t: `✔ ${o.need} afinados`, c: 'ok' };
    else if (!r) stat = { t: 'Atacar la nota', c: '' };
    else if (r.ok) stat = { t: `✔ Afinado (${sgn(r.c)}) · ${E.got}/${o.need}`, c: 'ok' };
    else if (Math.abs(r.c) < 50) stat = { t: (r.c > 0 ? '♯ Alto ' : '♭ Bajo ') + sgn(r.c) + ' · otra vez', c: 'bad' };
    else stat = { t: 'Sonó ' + fullName(writ(r.m)) + ' · otra vez', c: 'bad' };
    return { tip: o.strict ? `${o.need} seguidos` : `${o.need} ataques afinados`, note: { w: E.w }, noteKey: E.key, fing: fingTxt(E.w),
      dots: { n: o.need, k: E.got }, stat, cents: c, raw: E.f ? centsTo(E.f, E.T) : null, centsTxt: centsView(c),
      prog: E.phase === 'rest' ? { p: 1, ok: true, l: 'Respirar', r: 'sigue en ' + Math.ceil((E.restUntil - now) / 1000) + ' s' } : null };
  };
  return E;
}

// ---------- Series (flexibilidad, escalas, saltos, intervalos) ----------
// spec: { notes: [escritas], cut: [true donde hay que atacar], names?, tip }
// Ligado: sin cortar el aire, desde que se deja la nota anterior hay `win` ms para llegar afinado y se sostiene `secs`.
// Con ataque: después de un corte de aire cuenta lo primero que suena.
function Seq(o) {
  const E = { spec: null, n: 0, tg: [], i: 0, phase: 'listen', st: [], miss: [], force: -1, prev: null, raw: [], samples: [], silentAt: null,
    t0: 0, h0: 0, lastGood: 0, msg: '', t1: null, misses: 0, skips: 0, done: false, key: 0, c: null, restUntil: 0 };
  function loadSpec(spec) {
    Object.assign(E, { spec, n: spec.notes.length, tg: spec.notes.map(real), i: 0, st: spec.notes.map(() => ''), miss: spec.notes.map(() => 0),
      force: -1, prev: null, raw: [], samples: [], msg: '', t1: null, misses: 0, skips: 0, done: false, c: null });
    E.key++;
    listen();
  }
  // ref: 'all' (toda la serie) · 'first' (la nota de la que se arranca) · 'none'; el 🔊 siempre la hace sonar
  function listen(manual) {
    E.phase = 'listen';
    const r = manual ? (o.refAll ? 'all' : 'first') : o.ref;
    if (r === 'all') playSeq(E.tg, o.refLen || 0.36, !E.spec.cut.slice(1).some(Boolean));
    else if (r === 'first') playPip(E.tg[Math.min(E.i, E.n - 1)], refLen(0.9), true);
  }
  const needAtk = i => E.spec.cut[i] || E.force === i;
  const nm = i => (E.spec.names && E.spec.names[i]) || fullName(E.spec.notes[i]);
  E.start = () => loadSpec(o.next());
  E.stop = () => {};
  E.targets = () => E.tg;
  E.replay = () => { if (E.phase === 'rest' || E.done) return; E.prev = null; E.force = E.i; E.raw = []; E.samples = []; listen(true); };
  function noteOk() {
    E.st[E.i] = E.miss[E.i] ? 'late' : 'ok';
    addPoints(o.rate, o.ex);
    if (o.statHit) statTry(o.statHit, true, E.c);
    if (E.force === E.i) E.force = -1;
    if (o.hit && E.i < E.n - 1) hitPip(E.tg[E.i], false);
    E.credit = (E.credit || 0) + 1;
    E.prev = E.i; E.i++; E.msg = '';
    if (E.i >= E.n) return finish(performance.now());
    E.phase = needAtk(E.i) ? 'quiet' : 'ready';
  }
  function fail(msg, now) {
    const i = E.i;
    E.miss[i]++; E.misses++; E.msg = msg;
    if (o.statHit) statTry(o.statHit, false);
    if (o.strict) { E.i = 0; E.st = E.st.map(() => ''); E.force = 0; }
    else if (E.miss[i] >= 3) {           // no sale: se sigue con la próxima
      E.st[i] = 'skip'; E.skips++; E.msg = msg + ' · sigue la próxima';
      E.i++;
      if (E.i >= E.n) return finish(now);
      E.force = E.i;
    } else if (!E.spec.cut[i] && i > 0 && E.force !== i) {   // ligado: se repite la unión, desde la nota anterior
      E.i = i - 1; E.force = i - 1; E.msg = msg + ' · desde ' + nm(i - 1);
    } else E.force = i;
    E.prev = null; E.phase = 'quiet'; E.raw = []; E.samples = []; E.silentAt = now;
    if (S.replay && E.misses % S.replay === 0) listen(true);
  }
  function finish(now) {
    E.done = true; E.phase = 'rest';
    addPoints(5 * E.n * (o.bonus || 1), o.ex);
    const res = { misses: E.misses, skips: E.skips, n: E.n, ms: E.t1 != null ? now - E.t1 : 0, st: E.st.slice() };
    if (o.stat) statDone(o.stat, res.ms, 1 + E.misses);
    if (o.onItem) o.onItem({ ok: E.misses <= 1 ? 1 : 0, miss: E.misses <= 1 ? 0 : 1 });
    if (o.repeat) { E.restUntil = now + (o.restMs || 3000); E.res = res; }
    else if (o.onDone) o.onDone(res);
  }
  E.feed = (f, now, muted) => {
    if (E.phase === 'rest') { if (o.repeat && now >= E.restUntil) loadSpec(o.next()); return; }
    if (E.done) return;
    if (muted) { E.c = null; return; }
    if (E.phase === 'listen') { E.phase = 'quiet'; E.silentAt = now; }
    if (f) { E.raw.push(f); if (E.raw.length > 3) E.raw.shift(); E.silentAt = null; }
    else { E.raw = []; if (E.silentAt == null) E.silentAt = now; }
    const fm = f ? median(E.raw) : null, T = E.tg[E.i], c = fm ? centsTo(fm, T) : null;
    E.c = c;
    if (E.phase === 'quiet') { if (!fm && now - E.silentAt >= ATK_SILENCE) E.phase = 'ready'; return; }
    if (needAtk(E.i)) {
      if (E.phase === 'ready') { if (!f) return; E.phase = 'onset'; E.samples = []; if (E.t1 == null) E.t1 = now; }
      if (!f) { E.phase = 'ready'; return; }        // un golpe suelto: esperar el ataque de verdad
      E.samples.push(f);
      if (E.samples.length < ATK_FRAMES) return;
      const oc = centsTo(median(E.samples.slice(1)), T);
      if (Math.abs(oc) <= o.tol) noteOk(); else fail(missTxt(oc, T), now);
      return;
    }
    // ligado
    if (!f && now - E.silentAt > LIG_CUT) { fail('se cortó el aire: va ligado', now); return; }
    if (E.phase === 'ready') {
      if (!fm) return;
      if (E.prev != null && Math.abs(centsTo(fm, E.tg[E.prev])) <= 50) return;   // sigue en la nota anterior
      E.phase = 'attack'; E.t0 = now;
    }
    if (E.phase === 'attack') {
      if (c != null && Math.abs(c) <= o.tol) { E.phase = 'hold'; E.h0 = now; E.lastGood = now; return; }
      if (now - E.t0 > (o.win || LIG_WINDOW)) fail(missTxt(c, T), now);
      return;
    }
    if (E.phase === 'hold') {
      if (c != null && Math.abs(c) <= Math.max(o.tol, ENTER)) E.lastGood = now;
      else if (now - E.lastGood > GRACE) { fail('se fue de la nota', now); return; }
      if (now - E.h0 >= o.secs * 1000) noteOk();
    }
  };
  E.view = now => {
    if (!E.spec) return {};
    const i = Math.min(E.i, E.n - 1), w = E.spec.notes[i];
    const chips = E.spec.notes.map((_, k) => ({ t: nm(k), s: !E.done && k === E.i ? 'cur' : E.st[k], cut: k > 0 && E.spec.cut[k] }));
    let stat;
    if (E.phase === 'rest') stat = E.res && !E.res.misses ? { t: '✔ ¡Sin errores!', c: 'ok' } : { t: '✔ Serie completa', c: 'ok' };
    else if (E.phase === 'listen') stat = { t: '🔊 Escuchar…', c: '' };
    else if (E.msg && (E.phase === 'quiet' || E.phase === 'ready')) stat = { t: '✗ ' + cap(E.msg), c: 'bad' };
    else if (needAtk(E.i)) stat = { t: 'Atacar ' + nm(E.i), c: '' };
    else if (E.phase === 'hold') stat = { t: '✔ ' + nm(E.i), c: 'ok' };
    else stat = { t: 'Ligar a ' + nm(E.i), c: '' };
    const c = E.phase === 'listen' ? null : near(E.c);
    return { tip: E.spec.tip || o.tip, note: { w }, noteKey: E.key + ':' + i, fing: fingTxt(w), chips, chipsKey: E.key + chips.map(x => x.s).join(), stat, cents: c, raw: E.phase === 'listen' ? null : E.c, centsTxt: centsView(c),
      prog: E.phase === 'rest' ? { p: 1, ok: true, l: 'Respirar', r: 'sigue en ' + Math.ceil((E.restUntil - now) / 1000) + ' s' }
        : { p: E.i / E.n, l: `Nota ${i + 1} de ${E.n}`, r: E.misses ? E.misses + (E.misses === 1 ? ' repetición' : ' repeticiones') : '' } };
  };
  return E;
}

// ---------- Bends: centro afinado → bajar con los labios → volver al centro, varias veces sin cortar ----------
function Bend(o) {
  const E = { w: null, T: 0, phase: 'listen', rep: 0, sub: 'center', settled: false, inAt: null, minC: 0, mins: [], t0: 0, raw: [], silentAt: null,
    c: null, fail: '', key: 0, ok: 0, miss: 0, restUntil: 0, good: 0 };
  function reset() { Object.assign(E, { phase: 'quiet', raw: [], silentAt: null, sub: 'center', settled: false, inAt: null, minC: 0, t0: 0 }); }
  // referencia: un bip · centro, abajo, centro · ninguna (el 🔊 siempre suena)
  function listen(manual) {
    E.phase = 'listen';
    const m = manual ? (S.bdRef === 'three' ? 'three' : 'one') : S.bdRef, L = refLen(0.6);
    if (m === 'one') playPip(E.T, L, true);
    else if (m === 'three') playSeq([E.T, E.T - o.depth / 100, E.T], L, true);
  }
  function nextNote() { E.w = o.next(); E.T = real(E.w); E.key++; E.rep = 0; E.mins = []; E.ok = E.miss = 0; E.fail = ''; E.t1 = performance.now(); reset(); listen(); }
  function fail(msg) {
    E.miss++; E.fail = msg; const r = o.strict ? 0 : E.rep, m = o.strict ? [] : E.mins; reset(); E.rep = r; E.mins = m; E.silentAt = performance.now();
    if (S.replay && E.miss % S.replay === 0) listen(true);
  }
  const reachDown = () => { E.sub = 'up'; E.inAt = null; if (S.bdHit !== 'off') hitPip(E.T - o.depth / 100); };
  E.start = nextNote;
  E.stop = () => {};
  E.targets = () => null;   // el bend se sale de la nota a propósito: no cuenta para la afinación
  E.replay = () => { if (E.phase !== 'rest') { const r = E.rep, m = E.mins; reset(); E.rep = r; E.mins = m; listen(true); } };
  E.feed = (f, now, muted) => {
    if (E.phase === 'rest') { if (now >= E.restUntil) nextNote(); return; }
    if (muted) { if (E.phase === 'run' && now - E.good < 400) E.good = now; E.c = null; return; }   // durante sus bips, el tiempo sigue
    if (E.phase === 'listen') { E.phase = 'quiet'; E.silentAt = now; }
    if (f) { E.raw.push(f); if (E.raw.length > 3) E.raw.shift(); E.silentAt = null; }
    else { E.raw = []; if (E.silentAt == null) E.silentAt = now; }
    const fm = f ? median(E.raw) : null, c = fm ? centsTo(fm, E.T) : null;
    E.c = c;
    if (E.phase === 'quiet') { if (!fm && now - E.silentAt >= ATK_SILENCE) E.phase = 'ready'; return; }
    if (E.phase === 'ready') { if (!fm) return; E.phase = 'run'; E.t0 = now; E.fail = ''; }
    if (!fm) { if (now - E.silentAt > LIG_CUT) fail('se cortó el aire: el bend va sin cortar'); return; }
    E.good = now;
    if (!E.settled) {   // primero llegar a la nota
      if (Math.abs(c) <= ENTER) { E.settled = true; if (S.bdTune !== 'off') playPip(E.T, S.pipLen * (S.bdTune === 'short' ? 0.5 : 1), true); }
      else { if (now - E.t0 > 1500) fail(Math.abs(c) < 50 ? (c > 0 ? `llegó alta (${sgn(c)})` : `llegó baja (${sgn(c)})`) : 'sonó otra nota'); return; }
    }
    if (c < -(o.depth + 45)) { fail('bajó demasiado: llegó a otra nota'); return; }
    if (c > 45) { fail('se fue arriba de la nota'); return; }
    if (E.sub !== 'center') E.minC = Math.min(E.minC, c);
    if (E.sub === 'center' || E.sub === 'up') {
      if (Math.abs(c) > ENTER) { E.inAt = null; return; }
      if (E.inAt == null) { E.inAt = now; return; }
      if (now - E.inAt < (E.sub === 'center' ? 600 : 500)) return;
      E.inAt = null;
      if (E.sub === 'up') {
        E.rep++; E.ok++; E.mins.push(E.minC); addPoints(o.rate, o.ex);
        if (S.bdHit === 'both' && E.rep < o.reps) hitPip(E.T);
        if (E.rep >= o.reps) {
          addPoints(5 * o.reps, o.ex);
          statDone('bend', now - E.t1, 1 + E.miss);
          if (o.onItem) o.onItem({ ok: E.ok, miss: E.miss, w: E.w });
          E.phase = 'rest'; E.restUntil = now + 3000;
          return;
        }
      }
      E.sub = 'down'; E.minC = 0;
      return;
    }
    if (c <= -o.depth + 15) {
      if (!o.hold) { reachDown(); return; }
      if (E.inAt == null) E.inAt = now; else if (now - E.inAt >= o.hold) reachDown();
    } else E.inAt = null;
  };
  const pos = c => { const lo = -(o.depth + 40), hi = 30; return ((clamp(c, lo, hi) - lo) / (hi - lo) * 100).toFixed(1) + '%'; };
  E.view = now => {
    let stat;
    if (E.phase === 'rest') stat = { t: `✔ ${o.reps} bends · bajó ${sgn(avg(E.mins))} cents`, c: 'ok' };
    else if (E.phase === 'listen') stat = { t: '🔊 Escuchar…', c: '' };
    else if (E.fail && E.phase !== 'run') stat = { t: '✗ ' + cap(E.fail) + ' · otra vez', c: 'bad' };
    else if (E.phase !== 'run') stat = { t: 'Atacar la nota', c: '' };
    else if (!E.settled || E.sub === 'center') stat = { t: 'Afinar en el centro', c: '' };
    else if (E.sub === 'down') stat = { t: '⬇ Bajar con los labios', c: '' };
    else stat = { t: '⬆ Volver al centro', c: '' };
    const t1 = pos(-(o.depth + 15)), t2 = pos(-o.depth + 15), c1 = pos(-10), c2 = pos(10);
    return { tip: `${o.reps} bends sin cortar el aire`, note: { w: E.w }, noteKey: E.key, fing: fingTxt(E.w), stat, cents: null, centsTxt: '',
      dots: { n: o.reps, k: E.rep }, graphKey: 'bend' + E.key,
      graph: `<div class="bgauge"><div class="bz t" style="left:${t1};width:calc(${t2} - ${t1})"></div><div class="bz c" style="left:${c1};width:calc(${c2} - ${c1})"></div>` +
        `<div class="bneedle" id="bN" style="left:${pos(0)}"></div><span class="bl" style="left:${pos(-o.depth)}">${o.depth >= 100 ? '−½ tono' : '−¼ tono'}</span>` +
        `<span class="bl" style="left:${pos(0)}">centro</span></div>`,
      paint: () => { const n = $('bN'); if (n) n.style.left = pos(E.phase === 'run' && E.c != null ? E.c : 0); },
      prog: E.phase === 'rest' ? { p: 1, ok: true, l: 'Respirar', r: 'sigue en ' + Math.ceil((E.restUntil - now) / 1000) + ' s' } : null };
  };
  return E;
}

// ---------- Messa di voce: pp → ff → pp en una sola nota, sin correrse de la afinación ----------
function Messa(o) {
  const E = { w: null, T: 0, phase: 'listen', samples: [], t0: 0, lastOn: 0, lastS: 0, tuneAt: null, raw: [], silentAt: null, c: null, fail: '',
    key: 0, restUntil: 0, res: null, again: false, tries: 0, good: 0 };
  function reset() { Object.assign(E, { phase: 'quiet', samples: [], raw: [], silentAt: performance.now(), tuneAt: null, t0: 0 }); }
  function listen(manual) { E.phase = 'listen'; if (manual || S.msRef) playPip(E.T, refLen(1.2), true); }
  function nextNote(same) { if (!same) { E.w = o.next(); E.T = real(E.w); E.tries = 0; } E.key++; E.fail = ''; E.res = null; reset(); listen(); }
  E.start = () => { softMode = true; nextNote(false); };
  E.stop = () => { softMode = false; };
  E.targets = () => [E.T];
  E.replay = () => { if (E.phase !== 'rest') { reset(); listen(true); } };
  function fail(msg) { E.fail = msg; reset(); }
  E.feed = (f, now, muted) => {
    if (E.phase === 'rest') { if (now >= E.restUntil) nextNote(E.again); return; }
    if (muted) { E.c = null; return; }
    if (E.phase === 'listen') { E.phase = 'quiet'; E.silentAt = now; }
    if (f) { E.raw.push(f); if (E.raw.length > 3) E.raw.shift(); E.silentAt = null; }
    else { E.raw = []; if (E.silentAt == null) E.silentAt = now; }
    const fm = f ? median(E.raw) : null, c = fm ? centsTo(fm, E.T) : null;
    E.c = c;
    if (E.phase === 'quiet') { if (!fm && now - E.silentAt >= ATK_SILENCE) E.phase = 'ready'; return; }
    if (E.phase === 'ready') {   // el tiempo empieza con la nota afinada (±20 cents durante 0,2 s)
      if (!fm || Math.abs(c) > 20) { E.tuneAt = null; return; }
      if (E.tuneAt == null) E.tuneAt = now;
      if (now - E.tuneAt < 200) return;
      E.phase = 'run'; E.t0 = now; E.lastOn = now; E.fail = '';
    }
    const t = now - E.t0, D = o.secs * 1000, on = fm && Math.abs(c) <= 60;
    if (on) E.lastOn = E.good = now;
    else if (now - E.lastOn > 600) { fail(fm ? 'se fue de la nota' : 'se cortó el sonido'); return; }
    if (on && now - E.lastS >= 50) { E.lastS = now; E.samples.push({ t, db: levelDb(), c }); }
    if (t >= D) done(now);
  };
  function evalM() {
    const s = E.samples, D = o.secs * 1000;
    const sm = s.map((p, i) => avg(s.slice(Math.max(0, i - 3), i + 4).map(q => q.db)));
    const cs = s.map((p, i) => avg(s.slice(Math.max(0, i - 2), i + 3).map(q => q.c)));
    const pick = (a, fn) => a.filter((_, i) => fn(s[i].t));
    const base = avg(pick(sm, t => t < 1000)), end = avg(pick(sm, t => t > D - 1000));
    let pk = 0; sm.forEach((v, i) => { if (v > sm[pk]) pk = i; });
    let dev = 0; cs.forEach(v => { if (Math.abs(v) > Math.abs(dev)) dev = v; });
    return { rise: (sm[pk] || base) - base, back: (sm[pk] || base) - end, peakT: s[pk] ? s[pk].t : 0, dev };
  }
  function done(now) {
    const e = evalM(), D = o.secs * 1000, shape = e.peakT > D * 0.25 && e.peakT < D * 0.8;
    const ok = e.rise >= o.range && e.back >= o.range * 0.6 && shape;
    E.tries++;
    if (ok) addPoints(o.rate + (Math.abs(e.dev) <= 15 ? 20 : 0), o.ex);
    statDone('messa', D, 1, ok);
    tmMessa(E.T, E.samples);
    if (o.onItem) o.onItem({ ok: ok ? 1 : 0, miss: ok ? 0 : 1, w: E.w });
    E.res = ok ? `✔ Creció ${Math.round(e.rise)} dB y volvió` : e.rise < o.range ? `Faltó crecer: ${Math.max(0, Math.round(e.rise))} de ${o.range} dB`
      : !shape ? (e.peakT <= D * 0.25 ? 'El ff llegó muy pronto' : 'El ff llegó muy tarde') : 'Faltó volver a pp';
    E.ok = ok;
    E.again = !ok && E.tries < 2;   // si no salió, una vez más en la misma nota; después, la siguiente
    E.phase = 'rest'; E.restUntil = now + 4000;
  }
  function svg() {
    const s = E.samples, b0 = s.filter(p => p.t < 1000), base = avg((b0.length ? b0 : s.slice(0, 1)).map(p => p.db));
    const W = 320, H = 110, H2 = 50, top = H + 10, D = o.secs * 1000, R = o.range, lo = -6;
    const hi = Math.max(R + 8, ...s.map(p => p.db - base + 3));   // si crece más de lo pedido, el gráfico se agranda
    const X = t => (Math.min(t, D) / D * W).toFixed(1);
    const Y = v => (H - (clamp(v, lo, hi) - lo) / (hi - lo) * H).toFixed(1);
    const Yc = c => (top + H2 / 2 - clamp(c, -40, 40) / 40 * (H2 / 2)).toFixed(1);
    let tp = '';
    for (let i = 0; i <= 40; i++) tp += (i ? 'L' : 'M') + X(D * i / 40) + ' ' + Y(R * Math.sin(Math.PI * i / 40));
    const vp = s.map((p, i) => (i ? 'L' : 'M') + X(p.t) + ' ' + Y(p.db - base)).join('');
    const cp = s.map((p, i) => (i ? 'L' : 'M') + X(p.t) + ' ' + Yc(p.c)).join('');
    const tx = (x, y, t, a) => `<text x="${x}" y="${y}" font-size="11" text-anchor="${a || 'start'}" fill="var(--muted)">${t}</text>`;
    return `<svg viewBox="0 0 ${W} ${top + H2 + 2}" aria-label="Volumen y afinación">` +
      `<rect x="0" y="0" width="${W}" height="${H}" rx="8" fill="var(--track)"/>` +
      `<path d="${tp}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 5"/>` +
      (vp ? `<path d="${vp}" fill="none" stroke="#d65c8e" stroke-width="3" stroke-linejoin="round"/>` : '') +
      tx(6, H - 6, 'pp') + tx(W / 2, 14, 'ff', 'middle') + tx(W - 6, H - 6, 'pp', 'end') +
      `<rect x="0" y="${top}" width="${W}" height="${H2}" rx="8" fill="var(--track)"/>` +
      `<rect x="0" y="${Yc(10)}" width="${W}" height="${(Yc(-10) - Yc(10)).toFixed(1)}" fill="var(--ok-bg)"/>` +
      (cp ? `<path d="${cp}" fill="none" stroke="var(--text)" stroke-width="2" stroke-linejoin="round"/>` : '') +
      tx(6, top + 12, 'afinación') + `</svg>`;
  }
  E.view = now => {
    const D = o.secs * 1000, t = E.phase === 'run' ? Math.min(D, now - E.t0) : 0, q = t / D, c = near(E.c);
    let stat;
    if (E.phase === 'rest') stat = { t: E.res, c: E.ok ? 'ok' : 'bad' };
    else if (E.phase === 'listen') stat = { t: '🔊 Escuchar…', c: '' };
    else if (E.fail && E.phase !== 'run') stat = { t: '✗ ' + cap(E.fail) + ' · otra vez', c: 'bad' };
    else if (E.phase !== 'run') stat = { t: c == null ? 'Empezar pp, afinada' : Math.abs(c) <= 20 ? '✔ Afinada' : (c > 0 ? '♯ Alta' : '♭ Baja') + ' · empieza al afinar', c: '' };
    else stat = { t: q < 0.42 ? '⬆ Crecer de a poco' : q < 0.58 ? '🔊 ff' : '⬇ Volver a pp', c: c != null && Math.abs(c) <= ENTER ? 'ok' : '' };
    return { tip: `pp → ff → pp en ${o.secs} s`, note: { w: E.w }, noteKey: E.key, fing: fingTxt(E.w), stat, cents: c, raw: E.c, centsTxt: centsView(c),
      graph: svg(), graphKey: 'messa' + E.key + ':' + E.samples.length,
      prog: E.phase === 'rest' ? { p: 1, ok: !!E.ok, l: E.again ? 'Otra vez en la misma nota' : 'Respirar', r: 'sigue en ' + Math.ceil((E.restUntil - now) / 1000) + ' s' }
        : { p: q, l: 'Tiempo', r: (t / 1000).toFixed(1).replace('.', ',') + ' / ' + o.secs + ' s' } };
  };
  return E;
}

// ---------- Afinador libre: cualquier nota, con su tiempo, su mejor marca y medallas ----------
const RECORDS = load('records', null) || (() => {
  const sc = loadOld('scores') || {}, r = {};   // primera vez: las mejores marcas de la app anterior (por nota real)
  for (const [m, s] of Object.entries(sc)) if (s && s.best >= 1000) r[m] = s.best;
  return r;
})();
// la mejor marca superada hoy (para el resumen de la rutina): solo cuenta si la nota ya tenía una marca
const RECDAY = load('recday', null) || {};
function recNote(m, ms) {
  const prev = RECORDS[m] || 0;
  if (!(ms > prev)) return false;
  RECORDS[m] = Math.round(ms); save('records', RECORDS);
  if (prev >= 1000 && (RECDAY.d !== dayStr() || ms > RECDAY.ms)) { Object.assign(RECDAY, { d: dayStr(), m: +m, ms: Math.round(ms) }); save('recday', RECDAY); }
  return true;
}
const MEDALS = [[18000, '🥉', 'bronce'], [30000, '🥈', 'plata'], [42000, '🥇', 'oro'], [60000, '💎', 'diamante']];
function Tuner() {
  const E = { tr: null, f: null, c: null, cur: null, last: null, key: 0 };
  function startTr(m, now) { E.tr = { m, start: now, good: now, prev: RECORDS[m] || 0, beat: false, med: 0 }; E.key++; }
  function endTr() {
    const t = E.tr; E.tr = null;
    const dur = t.good - t.start;
    if (dur < 1000) return;
    E.last = { m: t.m, dur, rec: dur > t.prev, at: performance.now() };
    recNote(t.m, dur);
    if (dur >= 5000) { addPoints(dur / 1000 * 2, 'notas'); statNote(t.m, dur); }
  }
  E.start = () => {};
  E.stop = () => { if (E.tr) endTr(); };
  E.targets = () => [];
  E.replay = () => { const m = E.tr ? E.tr.m : E.cur; if (m != null) playPip(m, 1, true); };
  E.feed = (f, now, muted) => {
    if (muted) { if (E.tr) E.tr.good = now; return; }
    E.f = f;
    let good = false;
    if (f) {
      const mf = freqToMidi(f);
      let m = Math.round(mf);
      if (E.tr && Math.abs(mf - E.tr.m) * 100 <= ENTER) m = E.tr.m;
      E.cur = m; E.c = (mf - m) * 100;
      good = E.tr && m === E.tr.m && Math.abs(E.c) <= ENTER;
      if (!E.tr && Math.abs(E.c) <= ENTER) startTr(m, now);
    } else { E.c = null; }
    if (E.tr) {
      if (good) E.tr.good = now; else if (now - E.tr.good > GRACE) endTr();
    }
    if (E.tr) {
      const t = E.tr, held = now - t.start, nm = fullName(writ(t.m));
      if (!t.beat && t.prev >= 5000 && held > t.prev) { t.beat = true; toast('🎉 ¡Nueva mejor marca en ' + nm + '!'); playFanfare(t.m); }
      while (t.med < MEDALS.length && held >= MEDALS[t.med][0]) { const md = MEDALS[t.med++]; toast(`${md[1]} ${cap(md[2])} en ${nm}`); playFanfare(t.m); }
    }
  };
  E.view = now => {
    const t = E.tr, m = t ? t.m : E.cur, c = near(E.c);
    const showLast = !t && E.last && now - E.last.at < 3000;
    const w = m != null ? writ(m) : null;
    let stat;
    if (t) stat = { t: '✔ En la nota', c: 'ok' };
    else if (E.f && c != null) stat = { t: c > 0 ? '♯ Alta' : '♭ Baja', c: 'bad' };
    else stat = { t: showLast ? `Última: ${fullName(writ(E.last.m))} · ${fmtS(E.last.dur)}${E.last.rec ? ' 🏆' : ''}` : 'Tocar una nota larga', c: '' };
    const best = m != null ? RECORDS[m] || 0 : 0, held = t ? now - t.start : 0;
    return { tip: '', note: w != null ? { w } : null, idle: !E.f && !t, noteKey: 't' + (w || ''), fing: w != null ? fingTxt(w) : '', stat, cents: E.f ? c : null,
      centsTxt: E.f ? centsView(c) : '',
      prog: { p: best ? Math.min(1, held / Math.max(best, 1)) : Math.min(1, held / 18000), ok: t && t.beat, l: best ? 'Mejor: ' + fmtS(best) : 'Sin marca todavía', r: fmtS(held) } };
  };
  return E;
}
