'use strict';
// Fiato 2 · Mundo 2: Estudios. Escalas, saltos e intervalos, cada uno en un orden de lecciones, a elección.
// Cada lección tiene 3 etapas: ligado → con ataque → más rápido. Con ★★★ (sin errores) pasa a la etapa siguiente.
// Las notas se ubican en el registro que ya se tocó afinado (se va abriendo solo con la práctica).

const ES = Object.assign({ tab: 'escalas', key: 0, les: {} }, load('estudios', {}));
const saveES = () => save('estudios', ES);
const STAGES = ['Ligado', 'Con ataque', 'Más rápido'];
const lesState = id => ES.les[id] || { s: 0, st: [0, 0, 0] };
const mastered = st => st.s >= 2 && st.st[2] >= 3;

// ---- Escalas: las 12 tonalidades (mayor y después menor) en el orden de los métodos ----
const SC_KEYS = [0, 5, 7, 10, 2, 3, 9, 8, 4, 1, 11, 6].flatMap(k => [[k, 'M'], [k, 'm']]);
const SC_STEPS = { M: [0, 2, 4, 5, 7, 9, 11, 12], m: [0, 2, 3, 5, 7, 8, 10, 12] };
const LETTERS = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], NAT = [0, 2, 4, 5, 7, 9, 11], ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
const SC_TON = { 0: [0, 0], 1: [1, -1], 2: [1, 0], 3: [2, -1], 4: [2, 0], 5: [3, 0], 6: [3, 1], 7: [4, 0], 8: [5, -1], 9: [5, 0], 10: [6, -1], 11: [6, 0] };
const scTon = (k, mode) => (mode === 'm' && { 1: [0, 1], 8: [4, 1] }[k]) || SC_TON[k];
const scTonic = (k, mode) => { const [l, a] = scTon(k, mode); return LETTERS[l] + ACC[a]; };
const scKeyName = (k, mode) => scTonic(k, mode) + (mode === 'M' ? ' mayor' : ' menor');
function scSpell(w, k, mode, deg) {   // la nota según su grado (Si♭ en Fa mayor, Sol♯ en La mayor)
  const li = (scTon(k, mode)[0] + deg) % 7;
  let a = mod(w - NAT[li], 12); if (a > 6) a -= 12;
  return LETTERS[li] + ACC[a] + (Math.floor((w - a) / 12) - 1);
}
const SC_PAT = {
  penta:    { name: 'Pentacordio', up: [0, 1, 2, 3, 4, 3, 2, 1, 0], dn: [7, 6, 5, 4, 3, 4, 5, 6, 7] },
  triada:   { name: 'Tríada', up: [0, 2, 4, 2, 0], dn: [7, 4, 2, 4, 7] },
  escala:   { name: 'Escala', up: [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0], dn: [7, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 6, 7] },
  arpegio:  { name: 'Arpegio', up: [0, 2, 4, 7, 4, 2, 0], dn: [7, 4, 2, 0, 2, 4, 7] },
  terceras: { name: 'Terceras', up: [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 5, 4, 3, 2, 1, 0], dn: [7, 5, 6, 4, 5, 3, 4, 2, 3, 1, 2, 0, 1, 2, 3, 4, 5, 6, 7] }
};
const SC_ORDER = ['penta', 'triada', 'escala', 'arpegio', 'terceras'];
// el dibujo en el registro tocado: en la octava más cómoda, mejor subiendo desde la tónica
function scPlace(k, mode, pat) {
  const st = SC_STEPS[mode], lo = REACH.lo, hi = REACH.hi + 1;
  let best = null;
  for (let B = 42; B <= 84; B++) {
    if (mod(B, 12) !== k) continue;
    for (const f of ['up', 'dn']) {
      const degs = SC_PAT[pat][f], ws = degs.map(d => B + st[d]);
      const out = Math.max(0, lo - Math.min(...ws)) + Math.max(0, Math.max(...ws) - hi);
      const sc = out * 100 + Math.abs(avg(ws) - 65) + (f === 'dn' ? 5 : 0);
      if (!best || sc < best.sc) best = { sc, ws, names: ws.map((w, i) => scSpell(w, k, mode, degs[i] % 7)) };
    }
  }
  return best;
}

// ---- Saltos (ida y vuelta, ligado) e Intervalos (de a pares, en secuencia) ----
const IV_NAMES = { 1: '2da menor', 2: '2da mayor', 3: '3ra menor', 4: '3ra mayor', 5: '4ta justa', 6: 'Tritono', 7: '5ta justa', 8: '6ta menor',
  9: '6ta mayor', 10: '7ma menor', 11: '7ma mayor', 12: 'Octava', 16: '10ma mayor' };
const SA_LIST = [[2, 'Terceras'], [3, 'Cuartas'], [4, 'Quintas'], [5, 'Sextas'], [7, 'Octavas'], [9, 'Décimas']];   // en grados de la escala
const dia = (b, g) => b + 12 * Math.floor(g / 7) + SC_STEPS.M[g % 7];
// saltos dentro de la escala mayor: en Do si entra en el registro tocado; si no, en Sol (más grave)
const saTonic = d => [60, 55].find(b => dia(b, 1 + d) <= REACH.hi + 2) || 55;
const IV_LIST = [2, 3, 4, 5, 7, 9, 8, 12, 10, 1, 6, 11];
// nota de partida: cerca de Do4, que todo entre en el registro tocado (si no entra, desde lo más grave)
function baseFor(span) {
  let best = null;
  for (let b = REACH.lo; b <= 67; b++) {
    const out = Math.max(0, b + span - (REACH.hi + 2));
    const sc = out * 100 + Math.abs(b - 60);
    if (!best || sc < best.sc) best = { b, sc };
  }
  return best.b;
}

// ---- Lecciones ----
const scLesson = (k, mode, p) => ({ id: `sc|${k}${mode}|${p}`, kind: 'sc', k, mode, p, name: SC_PAT[p].name, title: SC_PAT[p].name + ' · ' + scKeyName(k, mode) });
function lessonsOf(tab) {
  if (tab === 'escalas') {
    const [k, mode] = SC_KEYS[ES.key % SC_KEYS.length];
    return SC_ORDER.map(p => scLesson(k, mode, p));
  }
  if (tab === 'saltos') return SA_LIST.map(([d, n]) => ({ id: 'sa|' + d, kind: 'sa', d, name: n, title: 'Saltos de ' + n.toLowerCase() }));
  return IV_LIST.map(d => ({ id: 'iv|' + d, kind: 'iv', d, name: IV_NAMES[d], title: 'Intervalos · ' + IV_NAMES[d] }));
}
function specOf(L, stage) {
  let notes, names = null, cut;
  if (L.kind === 'sc') {
    const pl = scPlace(L.k, L.mode, L.p);
    notes = pl.ws; names = pl.names; cut = notes.map((_, i) => i === 0);
  } else if (L.kind === 'sa') {
    const b = saTonic(L.d), lo = dia(b, 0), hi = dia(b, L.d), lo2 = dia(b, 1), hi2 = dia(b, 1 + L.d);
    notes = [lo, hi, lo, hi, lo, lo2, hi2, lo2, hi2, lo2];
    cut = notes.map((_, i) => i === 0 || i === 5);
  } else {
    const b = baseFor(4 + L.d), t = b + 4 + L.d;
    notes = [b, b + L.d, b + 2, b + 2 + L.d, b + 4, b + 4 + L.d, t, t - L.d, t - 2, t - 2 - L.d, t - 4, t - 4 - L.d];
    cut = notes.map((_, i) => i % 2 === 0);
  }
  if (stage === 1) cut = notes.map(() => true);
  return { notes, names, cut, tip: STAGES[stage] };
}
const RATE = { sc: 12, sa: 20, iv: 20 };
function nextLesson(tab) {
  const ls = lessonsOf(tab);
  return ls.find(L => { const s = lesState(L.id); return !mastered(s) && s.st[s.s] < 3; }) || ls.find(L => !mastered(lesState(L.id))) || ls[0];
}
// lo sugerido según cómo viene: en Escalas, la primera tonalidad sin terminar (ligado en sus 5 dibujos), en orden
function suggestLesson(tab) {
  if (tab !== 'escalas') return nextLesson(tab);
  const ids = i => { const [k, m] = SC_KEYS[i]; return SC_ORDER.map(p => `sc|${k}${m}|${p}`); };
  let i = SC_KEYS.findIndex((_, j) => ids(j).some(id => lesState(id).st[0] < 3));
  if (i < 0) i = SC_KEYS.findIndex((_, j) => ids(j).some(id => !mastered(lesState(id))));
  if (i < 0) i = 0;
  const [k, mode] = SC_KEYS[i], ls = SC_ORDER.map(p => scLesson(k, mode, p));
  const L = ls.find(L => { const s = lesState(L.id); return !mastered(s) && s.st[s.s] < 3; }) || ls.find(L => !mastered(lesState(L.id))) || ls[0];
  return Object.assign({}, L, { keyIdx: i });
}
const starsHTML = n => '★'.repeat(n) + `<span class="off">${'★'.repeat(3 - n)}</span>`;
const previewOf = L => { const sp = specOf(L, 0); return (sp.names || sp.notes.map(fullName)).slice(0, 6).join(' · ') + (sp.notes.length > 6 ? ' …' : ''); };

// ---- Pantalla de Estudios ----
function renderEstudios() {
  document.querySelectorAll('#esTabs button').forEach(b => b.classList.toggle('sel', b.dataset.t === ES.tab));
  const tab = ES.tab, ls = lessonsOf(tab), nx = nextLesson(tab), sg = suggestLesson(tab), ss = lesState(sg.id);
  let h = `<div class="essug"><div><small>Sugerida</small><b>${esc(sg.title)}</b><em>${mastered(ss) ? 'Repaso' : STAGES[ss.s]}</em></div>` +
    `<button class="gbtn" id="esGo">Comenzar</button></div>`;
  if (tab === 'escalas') {
    h += `<div class="keys" id="esKeys">` + SC_KEYS.map(([k, mode], i) => {
      const n = SC_ORDER.filter(p => lesState(`sc|${k}${mode}|${p}`).st[0] >= 3).length;
      return `<button data-k="${i}" class="${i === ES.key ? 'sel' : ''}${n === 5 ? ' done' : ''}"><b>${scTonic(k, mode)}${mode === 'm' ? 'm' : ''}</b><small>${n ? n + '/5' : mode === 'M' ? 'mayor' : 'menor'}</small></button>`;
    }).join('') + `</div>`;
    const [k, mode] = SC_KEYS[ES.key % SC_KEYS.length];
    h += `<div class="eshead"><b>${scKeyName(k, mode)}</b></div>`;
  }
  h += ls.map(L => {
    const s = lesState(L.id), m = mastered(s);
    return `<button class="les${L.id === nx.id ? ' next' : ''}" data-id="${L.id}"><span><b>${L.name}</b><small>${esc(previewOf(L))}</small></span>` +
      `<div class="stars">${m ? '👑' : starsHTML(s.st[s.s])}<em>${m ? 'Dominada' : STAGES[s.s]}</em></div></button>`;
  }).join('');
  $('esBody').innerHTML = h;
  const kb = $('esKeys');
  if (kb) {
    kb.onclick = e => { const b = e.target.closest('button'); if (b) { ES.key = +b.dataset.k; saveES(); renderEstudios(); } };
    const sel = kb.querySelector('.sel'); if (sel) kb.scrollLeft = sel.offsetLeft - kb.clientWidth / 2 + sel.offsetWidth / 2;
  }
  $('esGo').onclick = () => { if (sg.keyIdx != null) { ES.key = sg.keyIdx; saveES(); } openLesson(sg); };
  $('esBody').querySelectorAll('.les').forEach(b => b.onclick = () => openLesson(ls.find(L => L.id === b.dataset.id)));
}
function openEstudios(tab) {
  if (tab) { ES.tab = tab; saveES(); }
  $('esScreen').classList.add('on'); lockScroll();
  $('esScreen').scrollTop = 0;
  renderEstudios();
}
$('esTabs').onclick = e => { const b = e.target.closest('button'); if (b) { ES.tab = b.dataset.t; saveES(); renderEstudios(); } };
$('esBack').onclick = () => { $('esScreen').classList.remove('on'); lockScroll(); renderHome(); };

// ---- Una lección en la pantalla de práctica ----
function openLesson(L) { playerOpen(EstCtl(L)); }
function EstCtl(L) {
  return {
    pause: false,
    begin() {
      const st = lesState(L.id), stage = st.s, spec = specOf(L, stage);
      const tol = S.strict ? 10 : 15, rate = RATE[L.kind] * [1, 1.2, 1.4][stage] * (S.strict ? 1.25 : 1);
      setTitle(L.title, STAGES[stage] + (S.strict ? ' · modo estricto' : ''));
      $('pSeg').innerHTML = '';
      setEngine(Seq({ ref: L.kind === 'iv' ? (S.ivRef ? 'all' : 'none') : S.jRef, refAll: true, hit: L.kind === 'iv' ? S.ivHit : S.jHit,
        refLen: (stage === 2 ? 0.26 : 0.34) * ({ slow: 1.4, fast: 0.7 }[S.jSpd] || 1), secs: stage === 2 ? 0.35 : 0.6, tol, win: 700, strict: S.strict, rate, ex: 'estudios',
        stat: { sc: 'scale', sa: 'jump' }[L.kind], statHit: L.kind === 'iv' ? 'iv' : null,
        next: () => spec, onDone: res => this.done(res, stage) }));
    },
    tick(now, dt) { addSecs(dt / 1000); },
    done(res, stage) {
      const bad = res.misses + res.skips, stars = bad === 0 ? 3 : bad <= 2 ? 2 : 1;
      const st = lesState(L.id), prev = st.st[stage];
      st.st = st.st.slice(); st.st[stage] = Math.max(prev, stars);
      let up = '';
      if (stars === 3 && stage === st.s && st.s < 2) { st.s++; up = 'Siguiente etapa: ' + STAGES[st.s].toLowerCase(); }
      else if (stars === 3 && stage === 2) up = '👑 Lección dominada';
      ES.les[L.id] = st; saveES();
      if (stars === 3) playFanfare();
      const names = res.st.map((s, i) => s === 'skip' ? (specOf(L, stage).names || [])[i] || fullName(specOf(L, stage).notes[i]) : null).filter(Boolean);
      const msg = bad === 0 ? '¡Sin errores!' : `${res.misses} ${res.misses === 1 ? 'repetición' : 'repeticiones'}` + (names.length ? `\nPara repasar: ${names.join(', ')}` : '');
      const nx = this.nextL();
      showOver(`<div class="stars">${starsHTML(stars)}</div><h3>${L.name}</h3><p>${msg}</p>` + (up ? `<div class="next">${up}</div>` : '') +
        `<div class="btns">` + (stars < 3 ? `<button class="gbtn" data-a="again">Otra vez</button><button class="gbtn alt" data-a="next">Siguiente: ${esc(nx.name)}</button>`
          : `<button class="gbtn" data-a="next">Siguiente: ${esc(nx.name)}</button><button class="gbtn alt" data-a="again">Otra vez</button>`) +
        `<button class="lbtn" data-a="close">Volver</button></div>`,
        { again: () => { hideOver(); this.begin(); },
          next: () => { hideOver(); if (nx.keyIdx != null) { ES.key = nx.keyIdx; saveES(); } PL.ctl = EstCtl(nx); PL.ctl.begin(); },
          close: () => playerClose() });
    },
    nextL() {
      if (L.kind === 'sc') {
        const i = SC_ORDER.indexOf(L.p);
        if (i < SC_ORDER.length - 1) return scLesson(L.k, L.mode, SC_ORDER[i + 1]);
        const ki = SC_KEYS.findIndex(([k, m]) => k === L.k && m === L.mode), [k, mode] = SC_KEYS[(ki + 1) % SC_KEYS.length];
        return Object.assign(scLesson(k, mode, 'penta'), { keyIdx: (ki + 1) % SC_KEYS.length });
      }
      const ls = lessonsOf(L.kind === 'sa' ? 'saltos' : 'intervalos'), i = ls.findIndex(x => x.id === L.id);
      return ls[(i + 1) % ls.length];
    },
    close() { if (ES.tab) renderEstudios(); }
  };
}
