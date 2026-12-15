'use strict';
// Fiato 2 · pantalla de práctica (una sola para todo), inicio, nivel, configuración y explicaciones.

// ---------- Pantalla de práctica ----------
// ctl = { begin(), tick?(now, dt), pause: bool, close?() } · el ejercicio en curso es PL.E
const PL = { ctl: null, E: null, paused: false, pauseOver: false, autoPaused: false, over: false, lastNow: 0, lastSound: 0, cache: {}, restT: 0 };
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
  Object.assign(PL, { ctl, E: null, paused: false, pauseOver: false, autoPaused: false, lastNow: 0, lastSound: performance.now(), cache: {} });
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
  PL.ctl = null; PL.E = null; frameHook = null; lowMode = false;
  hideOver();
  micStop();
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
  put('pMeter', 'className', 'meter' + (v.cents == null ? ' off' : ''));
  $('pMeter').style.display = meter ? '' : 'none';
  if (meter) $('pNeedle').style.left = (50 + clamp(v.cents || 0, -50, 50)) + '%';
  put('pCents', 'textContent', meter ? v.centsTxt || '' : '');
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
  showOver(`<p>${esc(title)}</p><div class="count">${n}</div><div class="next">Sigue: ${esc(nextName)}</div>` +
    `<div class="btns"><button class="gbtn" data-a="go">Seguir ya</button></div>`, { go });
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
function openSettings() {
  const seg = (k, opts) => `<div class="seg" data-k="${k}">` + opts.map(([v, n]) => `<button data-v="${v}" class="${String(S[k]) === v ? 'sel' : ''}">${n}</button>`).join('') + `</div>`;
  openSheet(`<h3><span>Configuración</span></h3>` +
    `<div class="set"><div class="top"><span>Trompeta</span></div>${seg('instr', [['bb', 'Si♭'], ['c', 'Do'], ['eb', 'Mi♭']])}</div>` +
    `<div class="set"><div class="top"><span>La de referencia</span><b id="a4v">${S.a4} Hz</b></div><input type="range" id="a4" min="430" max="450" step="1" value="${S.a4}"></div>` +
    `<div class="set"><div class="top"><span>Volumen de las notas guía</span><b id="volv">${Math.round(S.volume * 100)} %</b></div><input type="range" id="vol" min="0" max="1" step="0.05" value="${S.volume}"></div>` +
    `<div class="set"><div class="top"><span>Sonido de las notas guía</span></div>${seg('timbre', [['campana', 'Campana'], ['puro', 'Puro'], ['organo', 'Órgano']])}</div>` +
    `<div class="set"><div class="top"><span>Modo estricto</span><button class="ibtn" data-info="estricto" aria-label="Información">i</button><button class="sw${S.strict ? ' on' : ''}" id="strictSw" aria-label="Modo estricto"></button></div></div>` +
    `<div class="set"><div class="top"><span>Tema</span></div>${seg('theme', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']])}</div>` +
    `<button class="gbtn alt" data-close>Cerrar</button>` +
    `<div class="ver">Fiato · versión ${APP_VERSION}</div>`, renderHome);
  const box = $('sheetIn');
  box.querySelectorAll('.seg[data-k]').forEach(sg => sg.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const k = sg.dataset.k; S[k] = b.dataset.v; saveS();
    sg.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
    if (k === 'theme') applyTheme();
    if (k === 'timbre') playPip(real(67), 0.6, true);
  });
  $('a4').oninput = e => { S.a4 = +e.target.value; $('a4v').textContent = S.a4 + ' Hz'; saveS(); };
  $('vol').oninput = e => { S.volume = +e.target.value; $('volv').textContent = Math.round(S.volume * 100) + ' %'; setVolume(); saveS(); };
  $('vol').onchange = () => playPip(real(67), 0.6, true);
  $('strictSw').onclick = e => { S.strict = !S.strict; saveS(); e.currentTarget.classList.toggle('on', S.strict); };
}

// ---------- Explicaciones (ⓘ) ----------
INFO.rutina = () => ['Rutina', `<p>Lo de todos los días, en orden: <b>notas largas</b>, <b>notas pedales</b>, <b>ataques</b>, <b>flexibilidad</b> y <b>bends</b> o <b>messa di voce</b> (un día cada uno; con 16 minutos o más, los dos).</p>` +
  `<p>El reto es el tiempo: <b>${R.min} minutos</b> repartidos entre los bloques. Al completarla bien, al día siguiente dura un minuto más (hasta 30). Si queda muy a medias, uno menos (nunca menos de 10).</p>` +
  `<p>Cada bloque tiene su nivel: sube cuando sale bien 8 de cada 10 veces y baja si cuesta mucho. Fallar no resta nada.</p>` +
  `<p>Con 30 segundos sin sonido el tiempo se frena solo y vuelve a correr al tocar. Entre bloques hay 10 segundos de descanso.</p>`];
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
setTab(S.tab);
if (!load('stats', null)) lgSilent();   // primera vez
save('tm', TM); saveX();
if (P.imported && !P.importShown) {
  P.importShown = true; savePoints();
  setTimeout(() => toast(`Se trajeron ${fmtN(P.imported)} puntos de la app anterior`), 600);
}
