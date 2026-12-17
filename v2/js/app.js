'use strict';
// Fiato 2 · pantalla de práctica (una sola para todo), inicio, nivel, configuración y explicaciones.

// ---------- Pantalla de práctica ----------
// ctl = { begin(), tick?(now, dt), pause: bool, close?() } · el ejercicio en curso es PL.E
const PL = { ctl: null, E: null, paused: false, pauseOver: false, autoPaused: false, over: false, lastNow: 0, lastSound: 0, goodAt: 0, cache: {}, restT: 0 };
function setTitle(t, sub) { $('pTitle').textContent = t; setSub(sub || ''); }
function setSub(s) { if (PL.cache.sub !== s) { PL.cache.sub = s; $('pSub').textContent = s; } }
function put(id, prop, val) { const k = id + '.' + prop; if (PL.cache[k] === val) return; PL.cache[k] = val; $(id)[prop] = val; }
function setEngine(E) {
  if (PL.E && PL.E !== E && PL.E.stop) PL.E.stop();
  const keep = PL.cache.sub;
  PL.E = E; PL.cache = { sub: keep };
  E.start();
}
async function playerOpen(ctl) {
  Object.assign(PL, { ctl, E: null, paused: false, pauseOver: false, autoPaused: false, lastNow: 0, lastSound: performance.now(), goodAt: 0, cache: {} });
  errShown = false; $('pMsg').textContent = ''; $('pMsg').classList.remove('err');
  $('pFoot').classList.toggle('hide', !ctl.pause);
  $('pSeg').innerHTML = '';
  setTitle('', '');
  ['pTip', 'pNote', 'pFing', 'pChips', 'pDots', 'pGraph', 'pCents', 'pStat'].forEach(id => { $(id).textContent = ''; });
  $('pProg').classList.add('hide');
  $('play').classList.add('on'); lockScroll();
  showOver(`<div class="big">🎤</div><p>Prendiendo el micrófono…</p>`);
  const ok = await micStart();
  if (PL.ctl !== ctl) { if (ok && !PL.ctl) micStop(); return; }   // se cerró mientras tanto
  if (!ok) {
    showOver(`<div class="big">🎤</div><h3>Sin micrófono</h3><p>${esc($('pMsg').textContent)}</p>` +
      `<div class="btns"><button class="gbtn" data-a="retry">Reintentar</button><button class="lbtn" data-a="close">Volver</button></div>`,
      { retry: () => playerOpen(ctl), close: playerClose });
    return;
  }
  hideOver();
  frameHook = onFrame;
  ctl.begin();
}
function playerClose() {
  const ctl = PL.ctl;
  if (PL.E && PL.E.stop) PL.E.stop();
  if (ctl && ctl.close) ctl.close();
  PL.ctl = null; PL.E = null; frameHook = null; lowMode = false; softMode = false;
  hideOver();
  micStop();
  ['--lo', '--hi', '--in'].forEach(k => $('play').style.setProperty(k, 0)); PL.disp = null;
  $('play').classList.remove('on'); lockScroll();
  savePoints(); tmSave();
  lgCheck(true);
  renderHome();
  showUnseen();
}
function onFrame(f, now, muted) {
  const dt = PL.lastNow ? Math.min(250, now - PL.lastNow) : 0;
  PL.lastNow = now;
  if (f || muted) PL.lastSound = now;
  if (f && !muted) trackReach(f, now);
  if (PL.ctl && !PL.paused) { try { tmFeed(f, now, muted, PL.E && PL.E.targets ? PL.E.targets() : []); } catch (e) { showErr(e); } }
  if (PL.paused || PL.over || !PL.ctl) return;
  if (PL.ctl.tick) PL.ctl.tick(now, dt);
  if (PL.over || !PL.E) return;
  PL.E.feed(f, now, muted);
  // ¿suena la nota afinada? (el tiempo de la rutina corre solo así); cada ejercicio puede decirlo él mismo con E.good
  const E = PL.E;
  if (E && (E.good != null ? E.good === now : f && !muted && (E.targets ? E.targets() || [] : []).some(t => Math.abs(centsTo(f, t)) <= 30))) PL.goodAt = now;
  if (PL.E && !PL.over) render(now);
}
function render(now) {
  const v = PL.E.view(now) || {};
  put('pTip', 'textContent', v.tip || '');
  const nk = v.note ? v.noteKey + '|' + v.note.w : '–';
  if (PL.cache.nk !== nk) {
    PL.cache.nk = nk;
    const el = $('pNote');
    el.innerHTML = v.note ? `${noteName(v.note.w)}<small>${noteOct(v.note.w)}</small>` : '–';
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }
  $('pNote').classList.toggle('idle', !!v.idle);
  put('pFing', 'textContent', v.fing || '');
  const ck = v.chips ? v.chipsKey || JSON.stringify(v.chips) : '';
  if (PL.cache.ck !== ck) { PL.cache.ck = ck; $('pChips').innerHTML = v.chips ? v.chips.map(c => `<span class="${c.s || ''}${c.cut ? ' cut' : ''}">${esc(c.t)}</span>`).join('') : ''; }
  const dk = v.dots ? v.dots.n + ':' + v.dots.k : '';
  if (PL.cache.dk !== dk) { PL.cache.dk = dk; $('pDots').innerHTML = v.dots ? Array.from({ length: v.dots.n }, (_, i) => `<span class="${i < v.dots.k ? 'on' : ''}"></span>`).join('') : ''; }
  const gk = v.graph ? v.graphKey : '';
  if (PL.cache.gk !== gk) { PL.cache.gk = gk; $('pGraph').innerHTML = v.graph || ''; }
  if (v.paint) v.paint();
  const meter = !v.graph;
  // aguja suavizada (como antes): mezcla lo nuevo con lo anterior mientras siga la misma nota
  const c = v.cents;
  PL.disp = c == null ? null : PL.disp == null || PL.dispK !== nk ? c : PL.disp * 0.55 + c * 0.45;
  PL.dispK = nk;
  const d = PL.disp;
  // muy lejos de la nota (otra nota, una quinta, una octava): aguja al borde, color a pleno y «Subir» o «Bajar»
  const far = d == null && v.raw != null && Math.abs(v.raw) > 60, e = far ? v.raw : d, Z = v.zone || ENTER;   // Z: ancho de lo afinado (más ancho en pedales)
  if (PL.cache.z !== Z) { PL.cache.z = Z; const zs = $('pMeter').querySelector('.zone').style; zs.left = (50 - Z) + '%'; zs.width = 2 * Z + '%'; }
  put('pMeter', 'className', 'meter' + (far ? ' far' : d == null ? ' off' : Math.abs(d) <= Z ? ' in' : ''));
  $('pMeter').style.display = meter ? '' : 'none';
  if (meter) $('pNeedle').style.left = (50 + clamp(e || 0, -50, 50)) + '%';
  put('pCents', 'textContent', meter ? (far ? (v.raw > 0 ? '⬇ Bajar' : '⬆ Subir') : centsView(d, Z)) : '');
  put('pCents', 'className', 'pcents' + (e == null ? '' : Math.abs(e) <= Z ? ' ok' : ' bad'));
  // rojo a la derecha si está alta, a la izquierda si está baja (más intenso cuanto más lejos); verde al centro si está afinada
  const tv = e == null || Math.abs(e) <= Z ? 0 : Math.min(1, (Math.abs(e) - Z) / 40), pl = $('play').style;
  pl.setProperty('--lo', e != null && e < 0 ? tv.toFixed(2) : 0);
  pl.setProperty('--hi', e != null && e > 0 ? tv.toFixed(2) : 0);
  pl.setProperty('--in', d != null && Math.abs(d) <= Z ? 1 : 0);
  const s = v.stat || { t: '', c: '' };
  put('pStat', 'textContent', s.t);
  put('pStat', 'className', 'pstat' + (s.c ? ' ' + s.c : ''));
  const pr = v.prog;
  put('pProg', 'className', 'pprog' + (pr ? '' : ' hide'));
  if (pr) {
    $('pFill').style.width = (clamp(pr.p, 0, 1) * 100).toFixed(1) + '%';
    put('pFill', 'className', pr.ok ? 'ok' : '');
    put('pBarL', 'textContent', pr.l || '');
    put('pBarR', 'textContent', pr.r || '');
  }
}
function showOver(html, handlers) {
  PL.over = true;
  const el = $('pOver');
  el.innerHTML = html;
  el.classList.add('on');
  el.onclick = e => { const b = e.target.closest('[data-a]'); if (b && handlers && handlers[b.dataset.a]) handlers[b.dataset.a](); };
}
function hideOver() { PL.over = false; PL.pauseOver = false; clearInterval(PL.restT); $('pOver').classList.remove('on'); $('pOver').innerHTML = ''; }
// descanso entre bloques, con cuenta atrás y «Seguir ya»
function showRest(secs, title, nextName, fn) {
  let n = secs;
  const go = () => { hideOver(); fn(); };
  showOver(`<p>${esc(title)}</p>` + (n ? `<div class="count">${n}</div>` : '') + `<div class="next">Sigue: ${esc(nextName)}</div>` +
    `<div class="btns"><button class="gbtn" data-a="go">${n ? 'Seguir ya' : 'Seguir'}</button></div>`, { go });
  if (!n) return;   // «Esperar»: sigue al tocar
  PL.restT = setInterval(() => {
    if (PL.paused) return;
    n--;
    if (n <= 0) go();
    else { const c = $('pOver').querySelector('.count'); if (c) c.textContent = n; }
  }, 1000);
}
function pause() {
  if (!PL.ctl || !PL.ctl.pause || PL.paused) return;
  PL.paused = true;
  saveR(); savePoints();
  if (PL.over) return;   // en el descanso solo se frena la cuenta
  showOver(`<div class="big">⏸</div><h3>En pausa</h3><p>Quedan ${mmss(planLeft(R.today))}</p>` +
    `<div class="btns"><button class="gbtn" data-a="go">Seguir</button><button class="lbtn" data-a="end">Terminar por hoy</button></div>`,
    { go: resume, end: playerClose });
  PL.pauseOver = true;
}
function resume() {
  if (PL.pauseOver) hideOver();
  PL.paused = false; PL.lastNow = 0; PL.lastSound = performance.now();
}
document.addEventListener('visibilitychange', () => {
  if (!PL.ctl) { if (!document.hidden) renderHome(); return; }
  if (document.hidden) { if (PL.ctl.pause) pause(); return; }
  if (PL.paused && !PL.pauseOver && micOn) resume();   // volvió durante un descanso: la cuenta sigue
});
micLostHook = () => {
  if (!PL.ctl) return;
  PL.paused = true;
  showOver(`<div class="big">🎤</div><h3>El micrófono se cortó</h3><p>Pasa a veces al salir de la app.</p>` +
    `<div class="btns"><button class="gbtn" data-a="go">Seguir</button><button class="lbtn" data-a="close">Volver al inicio</button></div>`,
    { go: async () => { if (await micStart()) { frameHook = onFrame; hideOver(); PL.paused = false; PL.lastNow = 0; PL.lastSound = performance.now(); } },
      close: playerClose });
};
$('pClose').onclick = playerClose;
$('pListen').onclick = () => { if (PL.E && !PL.over && PL.E.replay) PL.E.replay(); };
$('pPause').onclick = pause;

// registro tocado: una nota afinada 1,5 s cuenta como parte del registro
const RC = { w: null, t: 0 };
function trackReach(f, now) {
  const mf = freqToMidi(f), m = Math.round(mf);
  if (Math.abs(mf - m) * 100 > 25) { RC.w = null; return; }
  const w = writ(m);
  if (RC.w !== w) { RC.w = w; RC.t = now; return; }
  if (now - RC.t >= 1500) reachNote(w);
}

// afinador libre
const TunerCtl = {
  pause: false,
  begin() { setTitle('Afinador', 'Trompeta en ' + { bb: 'Si♭', c: 'Do', eb: 'Mi♭' }[S.instr] + ' · La ' + S.a4); setEngine(Tuner()); },
  tick(now, dt) { addSecs(dt / 1000); }
};

// ---------- Inicio ----------
function renderLevelBtn() {
  const { lvl, into, need } = levelInfo(P.total), C = 2 * Math.PI * 15;
  $('lvlBtn').innerHTML = `<span><b>${titleOf(lvl)}</b><small>${fmtK(P.total)} puntos</small></span>` +
    `<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="rbg" cx="18" cy="18" r="15" fill="none" stroke-width="4"/>` +
    `<circle class="rfg" cx="18" cy="18" r="15" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * into / need).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 18 18)"/>` +
    `<text x="18" y="23" text-anchor="middle">${lvl}</text></svg>`;
}
function renderRutCard() {
  const T = planToday(), tot = T.blocks.reduce((a, b) => a + b.secs, 0), left = planLeft(T), started = left < tot - 1;
  let h = `<div class="ctitle"><h2>Rutina</h2><span class="meta">${T.min} min</span><button class="ibtn" data-info="rutina" aria-label="Información">i</button></div>` +
    `<div class="blocks">` + T.blocks.map(b => `<i style="flex:${b.secs} 1 0;--c:${EX[b.ex].c}"><b style="--p:${T.done ? 100 : ((b.secs - b.left) / b.secs * 100).toFixed(1)}%"></b></i>`).join('') + `</div>` +
    `<div class="blabels">` + T.blocks.map(b => `<span style="--c:${EX[b.ex].c}">${EX[b.ex].name}</span>`).join('') + `</div>`;
  if (T.done) h += `<div class="rtdone">✓ Hecha hoy${T.laps ? ' · ' + (T.laps + 1) + ' vueltas' : ''}</div><button class="lbtn" id="rtGo">Otra vuelta</button>`;
  else if (T.extra) h += `<div class="rtdone">✓ Hecha hoy</div><button class="lbtn" id="rtGo">${started ? 'Seguir la otra vuelta · quedan ' + mmss(left) : 'Otra vuelta'}</button>`;
  else h += `<button class="gbtn" id="rtGo">${started ? 'Seguir · quedan ' + mmss(left) : 'Empezar'}</button>`;
  $('rtCard').innerHTML = h;
  $('rtGo').onclick = () => playerOpen(RutCtl);
}
// Fundamentos: cada ejercicio de la rutina suelto, en su nivel, cuantas veces se quiera
const FUND = ['notas', 'pedal', 'atk', 'flex', 'bend', 'messa'];
function renderFundCard() {
  $('fuCard').innerHTML = `<div class="ctitle"><h2>Fundamentos</h2><button class="ibtn" data-info="fundamentos" aria-label="Información">i</button></div><div class="fgrid">` +
    FUND.map(ex => `<button class="fbtn" data-ex="${ex}" style="--c:${EX[ex].c}"><b>${EX[ex].name}</b><small>Nivel ${R.lv[ex]}</small></button>`).join('') + `</div>`;
  $('fuCard').querySelectorAll('.fbtn').forEach(b => b.onclick = () => focusStart('f:' + b.dataset.ex));
}
const ES_ROWS = [['escalas', 'Escalas', '♫', '#2a9d8f'], ['saltos', 'Saltos', '⤴', '#3d7bd9'], ['intervalos', 'Intervalos', '⇅', '#d65c8e']];
function renderEsCard() {
  $('esCard').innerHTML = `<div class="ctitle"><h2>Estudios</h2><button class="ibtn" data-info="estudios" aria-label="Información">i</button></div>` +
    ES_ROWS.map(([t, n, ic, c]) => {
      const L = nextLesson(t), sub = t === 'escalas' ? scKeyName(L.k, L.mode) + ' · ' + L.name : L.name;
      return `<button class="erow" data-t="${t}" style="--c:${c}"><div class="ic">${ic}</div><span><b>${n}</b><small>${esc(sub)}</small></span><div class="chev">›</div></button>`;
    }).join('');
  $('esCard').querySelectorAll('.erow').forEach(b => b.onclick = () => openEstudios(b.dataset.t));
}
function renderHome() {
  renderLevelBtn();
  if (S.tab === 'progreso') return renderProgreso();
  if (S.tab === 'logros') return renderWall();
  renderRutCard();
  renderFundCard();
  renderEsCard();
  const n = streak();
  $('streak').textContent = n >= 2 ? `🔥 ${n} días seguidos` : '';
}
onPoints = renderLevelBtn;

// ---------- Nivel ----------
function openLevel() {
  const { lvl, into, need } = levelInfo(P.total);
  let wk = 0; for (let i = 0; i < 7; i++) wk += P.secs[addDays(dayStr(), -i)] || 0;
  const lvs = Object.keys(EX).map(k => `${EX[k].name} ${R.lv[k]}`).join(' · ');
  openSheet(`<h3><span>Nivel</span><button class="ibtn" data-info="puntos" aria-label="Información">i</button></h3>` +
    `<div class="lvg"><div class="lvbadge"><b>${lvl}</b><small>NIVEL</small></div><div class="lvtx"><b>${iconOf(lvl)} ${titleOf(lvl)}</b>` +
    `<span class="muted">${fmtN(into)} / ${fmtN(need)} puntos</span></div></div>` +
    `<div class="lvbar"><i style="width:${(into / need * 100).toFixed(1)}%"></i></div>` +
    `<div class="muted">Faltan ${fmtN(need - into)} para el nivel ${lvl + 1}</div>` +
    `<div class="stats3"><div><b>${streak()}</b><small>días seguidos</small></div><div><b>${Math.round(wk / 60)}</b><small>min esta semana</small></div>` +
    `<div><b>${R.min}</b><small>min de rutina</small></div></div>` +
    `<div class="muted">Niveles de la rutina: ${lvs}</div>` +
    `<button class="gbtn alt" data-close>Cerrar</button>`);
}

// ---------- Configuración ----------
const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = S.theme === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : S.theme;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0b1426' : '#f6f1e7';
}
if (darkMQ.addEventListener) darkMQ.addEventListener('change', applyTheme);
// ---------- Explicaciones (ⓘ) ----------
INFO.rutina = () => ['Rutina', `<p>Lo de todos los días, en orden: <b>notas largas</b>, <b>notas pedales</b>, <b>ataques</b>, <b>flexibilidad</b> y <b>bends</b> o <b>messa di voce</b> (un día cada uno; con 16 minutos o más, los dos).</p>` +
  `<p>El reto es el tiempo: <b>${R.min} minutos</b> repartidos entre los bloques. Al completarla bien, al día siguiente dura un minuto más (hasta 30). Si queda muy a medias, uno menos (nunca menos de 10).</p>` +
  `<p>Cada bloque tiene su nivel y se adapta en el momento: cada 5 intentos sube si salió bien 8 de cada 10 y baja si costó mucho. Las notas que más cuestan vuelven más seguido. Fallar no resta nada.</p>` +
  `<p>El tiempo corre solo mientras suena la nota afinada: escuchar, respirar o buscar la nota no lo descuentan. Cada ataque afinado suma 2 s y cada nota lograda de una serie, 1 s. Con ⏸ junto al tiempo, el reloj está quieto.</p>` +
  `<p>Cuando se termina el tiempo de un bloque, lo que quedó a medias (los ataques pedidos, la nota o la serie) se completa y recién ahí sigue el próximo («último» junto al tiempo).</p>` +
  `<p>Entre bloques hay un descanso (en ⚙ Práctica se elige cuánto, o esperar a tocar «Seguir»). «Otra vuelta» cambia el sentido de las notas y alterna bends y messa.</p>`];
INFO.fundamentos = () => ['Fundamentos', `<p>Cada ejercicio de la rutina por separado, para practicarlo todas las veces que haga falta: notas largas, notas pedales (desde Fa3 hacia abajo), ataques, flexibilidad, bends y messa di voce.</p>` +
  `<p>Es el mismo nivel de la rutina y se adapta igual: cada 5 intentos sube si salió bien 8 de cada 10 y baja si costó mucho. Lo que se avanza acá, la rutina ya lo sabe.</p>` +
  `<p>Al empezar, las notas quedan entre Do4 y La4; con el nivel el registro se abre hacia el grave y el agudo. Cada vez que se vuelve a practicar, el recorrido cambia de sentido.</p>`];
INFO.estudios = () => ['Estudios', `<p><b>Escalas</b>: las 12 tonalidades, mayor y menor, con pentacordio, tríada, escala, arpegio y terceras.</p>` +
  `<p><b>Saltos</b>: ida y vuelta entre dos notas, ligado. <b>Intervalos</b>: de a pares, subiendo y bajando, atacando la primera nota de cada par.</p>` +
  `<p>Primero suena el ejercicio y después se toca. Si una nota falla, se repite desde la anterior; si no sale en 3 intentos, se sigue con la próxima.</p>` +
  `<p>Cada lección tiene tres etapas: <b>ligado</b>, <b>con ataque</b> y <b>más rápido</b>. Con ★★★ (sin errores) pasa a la siguiente. Las notas se ubican en el registro que ya se tocó afinado, y ese registro se abre solo con la práctica.</p>`];
INFO.estricto = ['Modo estricto', `<p>Como en los métodos más exigentes: en las series, un error hace empezar de nuevo desde la primera nota, y en Ataques cuentan solo los seguidos.</p><p>Da un 25 % más de puntos.</p>`];
INFO.puntos = ['Puntos y niveles', `<p>Cada cosa lograda suma: segundos de nota afinada, ataques afinados, notas de una serie, bends y messas. Lo más difícil vale más, y el nivel de cada bloque también.</p>` +
  `<p>Completar la rutina suma 20 puntos por minuto. El nivel <i>n</i> cuesta 1.200 × <i>n</i> puntos. Los días sin práctica no restan.</p>`];

// ---------- Arranque ----------
applyTheme();
$('lvlBtn').onclick = openLevel;
$('setBtn').onclick = openSettings;
$('tunerBtn').onclick = () => playerOpen(TunerCtl);
const FIRST = load('rutina', null) == null;
setTab(S.tab);
if (FIRST) askStartLevel();
if (!load('stats', null)) lgSilent();   // primera vez
save('tm', TM); saveX();
if (P.imported && !P.importShown) {
  P.importShown = true; savePoints();
  setTimeout(() => toast(`Se trajeron ${fmtN(P.imported)} puntos de la app anterior`), 600);
}
