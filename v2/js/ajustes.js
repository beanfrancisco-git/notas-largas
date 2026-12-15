'use strict';
// Fiato 2 · Configuración: las mismas opciones de la app anterior, por categoría.
// En pantalla, solo títulos y controles; lo que explica cada cosa va en su ⓘ.

const LVL_N = { notas: 'Notas largas', pedal: 'Notas pedales', atk: 'Ataques', flex: 'Flexibilidad', messa: 'Messa di voce', bend: 'Bends' };
const getK = k => k.startsWith('lv.') ? R.lv[k.slice(3)] : S[k];
const SHOW = { volume: v => Math.round(v * 100) + ' %', a4: v => v + ' Hz', sens: v => String(v), hold: v => dec(v) + ' s', interval: v => dec(v) + ' s', pipLen: v => dec(v) + ' s' };

// ---- controles ----
const segS = (k, opts, cls) => `<div class="seg${cls ? ' ' + cls : ''}" data-sk="${k}">` +
  opts.map(([v, n]) => `<button data-v='${JSON.stringify(v)}' class="${JSON.stringify(getK(k)) === JSON.stringify(v) ? 'sel' : ''}">${n}</button>`).join('') + `</div>`;
const yesNo = (k, a = 'Sí', b = 'No') => segS(k, [[true, a], [false, b]]);
const range = (k, min, max, step) => `<input type="range" data-sk="${k}" min="${min}" max="${max}" step="${step}" value="${getK(k)}">`;
const row = (label, ctl, k) => `<div class="set"><div class="top"><span>${label}</span>${k && SHOW[k] ? `<b data-show="${k}">${SHOW[k](getK(k))}</b>` : ''}</div>${ctl}</div>`;
const lvSeg = ex => segS('lv.' + ex, Array.from({ length: LV_MAX[ex] }, (_, i) => [i + 1, String(i + 1)]), 'num');
const group = (name, body) => `<div class="sghd">${name}</div><div class="sgcard">${body}</div>`;

// dificultad de toda la rutina de una vez (como «Dificultad de todos los ejercicios» de la app anterior)
const LV_PRESET = { facil: { notas: 1, pedal: 1, atk: 1, flex: 1, bend: 1, messa: 1 }, medio: { notas: 4, pedal: 3, atk: 4, flex: 2, bend: 2, messa: 3 },
  dificil: { notas: 7, pedal: 5, atk: 7, flex: 4, bend: 4, messa: 5 } };
const LV_PN = { facil: 'Fácil', medio: 'Intermedio', dificil: 'Difícil' };
const lvPreset = () => Object.keys(LV_PRESET).find(p => Object.keys(LV_PRESET[p]).every(ex => R.lv[ex] === LV_PRESET[p][ex])) || null;
function setAllLevels(p) { Object.assign(R.lv, LV_PRESET[p]); saveR(); }
const SETGRP = { sonido: 'General', notas: 'Ejercicios', datos: 'Datos' };
const SETCATS = [
  ['sonido', '🔊', 'Sonido', () => `${TIMBRE_N[S.timbre] || S.timbre} · ${Math.round(S.volume * 100)} %${S.pipUp ? ' · una octava arriba' : ''}${S.fanfare ? '' : ' · sin festejo'}`],
  ['practica', '⏭', 'Práctica', () => (lvPreset() ? LV_PN[lvPreset()] + ' · ' : '') + (S.strict ? 'Modo estricto · ' : '') + (S.rest ? `descanso ${S.rest} s` : 'sin descanso automático') +
    ' · repetir ' + (S.replay === 1 ? 'tras cada fallo' : S.replay ? `cada ${S.replay} fallos` : 'nunca')],
  ['mic', '🎤', 'Micrófono y afinación', () => `Trompeta en ${{ bb: 'Si♭', c: 'Do', eb: 'Mi♭' }[S.instr]} · La4 = ${S.a4} Hz · sensibilidad ${S.sens}`],
  ['apariencia', '🎨', 'Apariencia', () => ({ auto: 'Tema automático', light: 'Tema claro', dark: 'Tema oscuro' })[S.theme]],
  ['notas', '🎺', 'Notas largas y pedales', () => `Nivel ${R.lv.notas} · ` + (S.ntMode === 'none' ? 'sin bips' : `primer bip a ${dec(S.hold)} s` + (S.ntMode === 'all' ? ` · cada ${dec(S.interval)} s` : ''))],
  ['ataques', '⚡', 'Ataques e Intervalos', () => `Ataques nivel ${R.lv.atk} · ` + (S.atkRef && S.ivRef ? 'con nota de referencia' : S.atkRef ? 'referencia solo en Ataques' : S.ivRef ? 'referencia solo en Intervalos' : 'sin referencia') + (S.atkHit || S.ivHit ? ' · bip al afinar' : '')],
  ['saltos', '🦘', 'Saltos, Escalas y Flexibilidad', () => `Flexibilidad nivel ${R.lv.flex} · serie ` + { all: 'completa', first: 'solo la primera nota', none: 'sin escuchar' }[S.jRef] + ', ' + { slow: 'lenta', normal: 'normal', fast: 'rápida' }[S.jSpd] + (S.jHit || S.fxHit ? ' · bip en cada nota' : '')],
  ['messa', '📈', 'Messa di voce', () => `Nivel ${R.lv.messa} · ` + (S.msRef ? 'con nota de referencia' : 'sin nota de referencia')],
  ['bends', '〽', 'Bends', () => `Nivel ${R.lv.bend} · ` + { one: 'un bip al empezar', three: 'centro, abajo, centro', none: 'sin referencia' }[S.bdRef] + ' · ' + { short: 'bip corto al afinar', normal: 'bip al afinar', off: 'sin bip al afinar' }[S.bdTune] + { off: '', down: ' · bip abajo', both: ' · bip abajo y al volver' }[S.bdHit]],
  ['datos', '💾', 'Datos', () => 'Copia de seguridad · empezar de cero']
];
const SETPAGE = {
  sonido: () => row('Sonido de las notas guía', `<div class="row2"><select data-sk="timbre">` +
      Object.entries(TIMBRE_N).map(([v, n]) => `<option value="${v}"${S.timbre === v ? ' selected' : ''}>${n}</option>`).join('') +
      `</select><button class="obtn" data-a="test">▶ Probar</button></div>`) +
    row('Volumen', range('volume', 0.05, 1, 0.05), 'volume') +
    row('Octava de la guía', segS('pipUp', [[false, 'Real'], [true, 'Una octava arriba']])) +
    row('Notas de referencia', segS('refMul', [[0.7, 'Cortas'], [1, 'Normales'], [1.4, 'Largas']])) +
    row('Festejo al completar', yesNo('fanfare')) +
    row('Vibrar con cada bip', yesNo('vib')),
  practica: () => `<div class="set"><div class="top"><span>Dificultad de toda la rutina</span></div><div class="seg" data-all>` +
      Object.keys(LV_PN).map(p => `<button data-p="${p}" class="${lvPreset() === p ? 'sel' : ''}">${LV_PN[p]}</button>`).join('') + `</div></div>` +
    `<div class="set"><div class="top"><span>Modo estricto</span><button class="sw${S.strict ? ' on' : ''}" data-sw="strict" aria-label="Modo estricto"></button></div></div>` +
    row('Descanso entre bloques', segS('rest', [[0, 'Esperar'], [5, '5 s'], [10, '10 s'], [15, '15 s']])) +
    row('Repetir el sonido cada … fallos', segS('replay', [[1, '1'], [3, '3'], [6, '6'], [12, '12'], [0, 'Nunca']], 'num')),
  mic: () => row('Sensibilidad del micrófono', range('sens', 1, 10, 1), 'sens') +
    row('Trompeta en', segS('instr', [['bb', 'Si♭'], ['c', 'Do'], ['eb', 'Mi♭']])) +
    row('Referencia (La4)', range('a4', 430, 450, 1), 'a4'),
  notas: () => group('Notas largas', row('Nivel', lvSeg('notas')) +
      row('Bips al sostener la nota', segS('ntMode', [['all', 'Primero y repetidos'], ['first', 'Solo el primero'], ['none', 'Ninguno']])) +
      row('Tiempo para el primer bip', range('hold', 1, 5, 0.5), 'hold') +
      row('Intervalo entre bips', range('interval', 1, 5, 0.5), 'interval') +
      row('Duración del bip', range('pipLen', 0.2, 2, 0.1), 'pipLen')) +
    group('Notas pedales', row('Nivel', lvSeg('pedal'))),
  ataques: () => group('Ataques', row('Nivel', lvSeg('atk')) + row('Nota de referencia', yesNo('atkRef', 'Suena', 'No suena')) + row('Bip en cada ataque afinado', yesNo('atkHit'))) +
    group('Intervalos', row('Notas de referencia', yesNo('ivRef', 'Suenan', 'No suenan')) + row('Bip en cada intervalo afinado', yesNo('ivHit'))),
  saltos: () => group('Saltos y Escalas', row('Escuchar la serie antes', segS('jRef', [['all', 'Toda'], ['first', 'Solo la primera'], ['none', 'No']])) +
      row('Velocidad de la serie', segS('jSpd', [['slow', 'Lenta'], ['normal', 'Normal'], ['fast', 'Rápida']])) + row('Bip en cada nota lograda', yesNo('jHit'))) +
    group('Flexibilidad', row('Nivel', lvSeg('flex')) + row('Nota de inicio', yesNo('fxRef', 'Suena', 'No suena')) + row('Bip en cada nota lograda', yesNo('fxHit'))),
  messa: () => row('Nivel', lvSeg('messa')) + row('Nota de referencia al empezar', yesNo('msRef', 'Suena', 'No suena')),
  bends: () => row('Nivel', lvSeg('bend')) +
    row('Referencia al empezar', segS('bdRef', [['one', 'Un bip'], ['three', 'Centro, abajo, centro'], ['none', 'Ninguna']])) +
    row('Bip al afinar el centro', segS('bdTune', [['short', 'Corto'], ['normal', 'Normal'], ['off', 'No']])) +
    row('Bip en cada bend', segS('bdHit', [['off', 'No'], ['down', 'Al llegar abajo'], ['both', 'Abajo y al volver']])),
  apariencia: () => row('Tema', segS('theme', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']])),
  datos: () => `<div class="set"><div class="top"><span>Copia de seguridad</span></div><div class="row2">` +
    `<button class="obtn" data-a="export">⬇ Exportar datos</button><button class="obtn" data-a="import">⬆ Importar datos</button></div></div>` +
    `<div class="set"><div class="top"><span>Empezar de cero</span></div><button class="obtn danger" data-a="wipe">Borrar todo lo de Fiato 2</button></div>`
};

function openSettings() {
  openSheet(`<div class="setsheet"><h3><span>Configuración</span></h3>` +
    SETCATS.map(([k, ic, n, sub]) => (SETGRP[k] ? `${k === 'sonido' ? '' : '</div>'}<span class="sglbl">${SETGRP[k]}</span><div class="setlist">` : '') + `<button class="setrow" data-cat="${k}"><span class="sic">${ic}</span><span class="stx"><b>${n}</b><small>${esc(sub())}</small></span><span class="chev">›</span></button>`).join('') +
    `</div><button class="gbtn alt" data-close>Cerrar</button><div class="ver">Fiato · versión ${APP_VERSION}</div></div>`, renderHome);
}
function openSetCat(k) {
  const [, ic, n] = SETCATS.find(c => c[0] === k);
  openSheet(`<div class="setsheet"><h3><button class="icon-btn" data-setback aria-label="Volver">‹</button><span>${ic} ${n}</span>` +
    `<button class="ibtn" data-info="set_${k}" aria-label="Más información">i</button></h3>${SETPAGE[k]()}` +
    `<button class="gbtn alt" data-setback>Listo</button></div>`, renderHome);
}
function setK(k, v) {
  if (k.startsWith('lv.')) { R.lv[k.slice(3)] = v; saveR(); return; }
  S[k] = v; saveS();
  if (k === 'theme') applyTheme();
  if (k === 'volume') setVolume();
  if (k === 'timbre' || k === 'pipUp' || k === 'refMul') playPip(real(k === 'pipUp' ? 62 : 67), refLen(0.6), true);
}
// manejo de todos los controles (también después de volver de una ⓘ, que rearma la hoja)
$('sheetIn').addEventListener('click', e => {
  if (!e.target.closest('.setsheet')) return;
  const cat = e.target.closest('[data-cat]'); if (cat) return openSetCat(cat.dataset.cat);
  if (e.target.closest('[data-setback]')) return openSettings();
  const sw = e.target.closest('[data-sw]');
  if (sw) { const k = sw.dataset.sw; S[k] = !S[k]; saveS(); sw.classList.toggle('on', S[k]); return; }
  const a = e.target.closest('[data-a]');
  if (a) return ({ test: () => playPip(real(67), 0.8, true), export: exportData, import: importData, wipe: wipeAll })[a.dataset.a]();
  const pb = e.target.closest('[data-all] button');
  if (pb) {
    setAllLevels(pb.dataset.p);
    pb.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === pb));
    toast('Dificultad: ' + LV_PN[pb.dataset.p] + ' en toda la rutina');
    return;
  }
  const b = e.target.closest('.seg[data-sk] button');
  if (b) {
    const sg = b.parentElement;
    setK(sg.dataset.sk, JSON.parse(b.dataset.v));
    sg.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
  }
});
$('sheetIn').addEventListener('input', e => {
  const el = e.target; if (!el.closest('.setsheet') || el.type !== 'range') return;
  const k = el.dataset.sk, v = +el.value;
  el.setAttribute('value', v);
  S[k] = v; saveS();
  if (k === 'volume') setVolume();
  const sh = $('sheetIn').querySelector(`[data-show="${k}"]`); if (sh) sh.textContent = SHOW[k](v);
});
$('sheetIn').addEventListener('change', e => {
  const el = e.target; if (!el.closest('.setsheet')) return;
  if (el.tagName === 'SELECT') { [...el.options].forEach(o => o.toggleAttribute('selected', o.selected)); setK(el.dataset.sk, el.value); }
  else if (el.dataset.sk === 'volume' || el.dataset.sk === 'pipLen') playPip(real(67), el.dataset.sk === 'pipLen' ? S.pipLen : 0.6, true);
});

// ---- copia de seguridad: todo lo de Fiato 2 en un archivo .json ----
const APP_KEYS = () => Object.keys(localStorage).filter(k => k.startsWith(KEY));
async function exportData() {
  savePoints(); saveS(); saveR(); saveES(); tmSave(); saveX();
  const data = {}; APP_KEYS().forEach(k => { data[k] = localStorage.getItem(k); });
  const d = new Date(), ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = `fiato2-${ymd}.json`, file = new File([JSON.stringify({ app: 'Fiato 2', v: 1, date: d.toISOString(), data })], name, { type: 'application/json' });
  // en el teléfono: menú de compartir (Archivos, Drive, un mensaje…); en la compu: descarga
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Copia de Fiato' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('⬇ Copia guardada: ' + name);
}
function importData() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let o = null;
    try { o = JSON.parse(await f.text()); } catch (e) {}
    const keys = o && o.app === 'Fiato 2' && o.data && typeof o.data === 'object' ? Object.keys(o.data).filter(k => k.startsWith(KEY) && typeof o.data[k] === 'string') : [];
    if (!keys.length) { alert('Ese archivo no es una copia de Fiato 2.'); return; }
    const when = o.date ? new Date(o.date).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    if (!confirm(`¿Reemplazar los datos de este teléfono por la copia${when ? ' del ' + when : ''}? Lo que hay ahora se pierde.`)) return;
    NOSAVE = true;
    const before = {}; APP_KEYS().forEach(k => { before[k] = localStorage.getItem(k); });
    try { APP_KEYS().forEach(k => localStorage.removeItem(k)); keys.forEach(k => localStorage.setItem(k, o.data[k])); }
    catch (e) {   // si no entra, todo vuelve a como estaba
      APP_KEYS().forEach(k => localStorage.removeItem(k));
      Object.entries(before).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (er) {} });
      NOSAVE = false; alert('No se pudo importar la copia (falta espacio en el navegador).'); return;
    }
    location.reload();
  };
  inp.click();
}

function wipeAll() {
  if (!confirm('¿Borrar todo lo de Fiato 2 (puntos, nivel, récords, afinación, rutina, estudios, logros y configuración)? No se puede deshacer. La app anterior no se toca.')) return;
  NOSAVE = true;
  APP_KEYS().forEach(k => localStorage.removeItem(k));
  localStorage.setItem(KEY + 'fresh', '1');   // empezar de cero de verdad: sin volver a traer lo de la app anterior
  location.reload();
}

// ---- al abrir por primera vez: desde qué nivel empezar ----
function askStartLevel() {
  openSheet(`<div class="setsheet"><h3><span>¿Desde qué nivel empezar?</span></h3><div class="lvpick">` +
    [['facil', '🌱 Principiante', 'registro medio, notas cortas'], ['medio', '🎺 Intermedio', 'notas más largas, más ataques'], ['dificil', '🔥 Avanzado', 'todo más largo y exigente']]
      .map(([p, n, d]) => `<button class="setrow" data-start="${p}"><span class="stx"><b>${n}</b><small>${d}</small></span></button>`).join('') +
    `</div><div class="ver">Se puede cambiar después en ⚙ Práctica.</div></div>`, renderHome);
}
$('sheetIn').addEventListener('click', e => { const b = e.target.closest('[data-start]'); if (b) { setAllLevels(b.dataset.start); closeSheet(); } });

// ---- ⓘ de cada categoría ----
INFO.set_sonido = ['Sonido', `<p>Es el mismo sonido para los bips y las notas de referencia de todos los ejercicios. Suena la nota real; la guía de una nota sola (notas largas, ataques, messa, bends) suena una octava abajo desde Do5, y las notas muy agudas salen un poco más suaves para que no saturen.</p>` +
  `<p><b>Una octava arriba:</b> la guía de una nota sola hasta Si4 suena una octava más aguda, que se escucha mejor en el parlante del teléfono.</p>` +
  `<p><b>Notas de referencia:</b> cuánto dura cada nota que suena antes de tocar (ataques, flexibilidad, messa y bends). Saltos y escalas tienen su propia velocidad.</p>` +
  `<p><b>Festejo:</b> el arpegio corto al lograr algo. <b>Vibrar:</b> solo en teléfonos que lo permiten.</p>`];
INFO.set_practica = ['Práctica', `<p><b>Dificultad de toda la rutina:</b> pone el nivel de todos los bloques de una vez. Después cada uno sube o baja solo, y se puede cambiar por separado en su categoría.</p>` +
  `<p><b>Modo estricto:</b> en las series, un error hace empezar de nuevo desde la primera nota, y en Ataques cuentan solo los seguidos. Da un 25 % más de puntos.</p>` +
  `<p><b>Descanso entre bloques:</b> la cuenta atrás entre un bloque y el siguiente de la rutina. Con <b>Esperar</b>, sigue al tocar «Seguir».</p>` +
  `<p><b>Repetir el sonido tras fallar:</b> cada cuántos fallos vuelve a sonar la referencia (ataques, series, messa y bends). El botón 🔊 siempre la hace sonar.</p>`];
INFO.set_mic = ['Micrófono y afinación', `<p><b>Sensibilidad:</b> bajarla si el afinador reacciona a ruidos de fondo; subirla si no detecta el sonido.</p>` +
  `<p><b>Trompeta en:</b> las notas se muestran como se leen en la parte.</p><p><b>Referencia:</b> la frecuencia del La4 (de concierto).</p>`];
INFO.set_notas = ['Notas largas y pedales', `<p><b>Nivel:</b> el de cada bloque de la rutina. Sube solo cuando sale bien 8 de cada 10 veces y baja si cuesta mucho; acá se puede cambiar a mano.</p>` +
  `<p><b>Bips al sostener:</b> el primero avisa que la nota quedó afinada; los repetidos acompañan mientras se sostiene. Mientras suena el bip, el tiempo sigue contando.</p>` +
  `<p><b>Duración del bip:</b> más largo es más fácil de escuchar; mientras suena, el afinador no escucha.</p>`];
INFO.set_ataques = ['Ataques e Intervalos', `<p><b>Nivel:</b> el del bloque de Ataques de la rutina (sube y baja solo; acá se cambia a mano).</p>` +
  `<p><b>Sin referencia</b> se ataca leyendo el nombre de la nota. El botón 🔊 siempre la hace sonar.</p>` +
  `<p><b>Bip en cada acierto:</b> un bip corto con cada repetición afinada. La última ya tiene su festejo.</p>`];
INFO.set_saltos = ['Saltos, Escalas y Flexibilidad', `<p><b>Escuchar la serie antes</b> (Saltos y Escalas): <b>Toda</b> suena la serie completa; <b>Solo la primera</b>, la nota de la que se arranca; <b>No</b>, se toca leyendo. El botón 🔊 siempre hace sonar la serie.</p>` +
  `<p><b>Velocidad:</b> qué tan rápido suena la serie.</p><p><b>Bip en cada nota lograda:</b> mientras suena, el afinador no escucha.</p>` +
  `<p><b>Flexibilidad:</b> nivel del bloque de la rutina y si suena la nota de inicio.</p>`];
INFO.set_messa = ['Messa di voce', `<p><b>Nivel:</b> el del bloque de la rutina (más largo y con más diferencia de volumen).</p><p>Durante la messa no suena ningún bip: el afinador escucha todo el tiempo para medir el volumen y la afinación.</p>`];
INFO.set_bends = ['Bends', `<p><b>Un bip:</b> suena solo la nota. <b>Centro, abajo, centro:</b> también se escucha cuánto bajar.</p>` +
  `<p><b>Bip al afinar el centro:</b> una vez, al llegar afinado a la nota. Corto = la mitad del bip.</p>` +
  `<p><b>Bip en cada bend:</b> con la nota bajada, al llegar a la profundidad pedida (y otro al volver, si se elige).</p>`];
INFO.set_apariencia = ['Apariencia', `<p><b>Automático</b> sigue el modo claro u oscuro del teléfono.</p>`];
INFO.set_datos = ['Datos', `<p>Guarda en un archivo todo lo de Fiato 2: puntos, nivel, récords, afinación, rutina, estudios, logros y configuración. Sirve para pasar los datos a otro teléfono o para no perderlos si se borra el navegador.</p>` +
  `<p>Al importar una copia, los datos de este teléfono se reemplazan por los de la copia.</p><p><b>Empezar de cero</b> borra todo lo de Fiato 2 (la app anterior queda igual).</p>`];
