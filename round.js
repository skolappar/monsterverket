'use strict';
// The round the three thinking apps share (Mönsterverket, Formlabbet, Minnesvalvet): a station is an example
// first, then a round of tasks that climbs from level 1 (åk 3–4) to level 2 (åk 5–6) and Kluring. Hints come
// in three steps, a missed task comes back later in the round, and every answer gets its "why".
// Same rules as Bevislabbet's round. core.js (Skolappar's engine) stays as it is; this file sits on top of it.
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const N = (x) => fmt(x).replace('-', '−');
// pick from a pool, avoiding what this round has already used when possible
const fresh = (S, pool, key = (x) => x) => { const left = pool.filter((x) => !S.seen.has(key(x))); const c = pick(left.length ? left : pool); S.seen.add(key(c)); return c; };
const LV = { 1: ['Nivå 1', 'åk 3–4'], 2: ['Nivå 2', 'åk 5–6'], 3: ['Kluring', 'för dig som vill mer'] };
const HINT_NAMES = ['Knuff', 'Metod', 'Ett steg på vägen'];

// stations: [{ id, glyph, name, sub, n, intro (html), demo?(host), make(level, S), learned }]
// A task: { level, why, hints: [..3], render(host, ctx), check?() -> result, checkLabel?, done?(ok), auto?(ok) }
// A result: { ok: true|false, msg? } – or { msg } alone for "not an answer yet".
function thinkingApp({ id, stations, mixed }) {
  const all = mixed ? [...stations, mixed] : stations;
  const home = $('stations');
  for (const s of all) {
    home.append(el('button', 'station', `<span class="glyph" aria-hidden="true">${s.glyph}</span><b>${s.name}</b><small>${s.sub}</small><em id="lvl-${s.id}"></em><i id="star-${s.id}"></i>`));
    Object.assign(home.lastChild, { type: 'button' }); home.lastChild.dataset.go = s.id;
    const sec = el('section', 'screen', `<h2>${s.name} <span class="count" id="${s.id}-count"></span></h2>
      <div class="intro" id="${s.id}-intro"><div class="card info">${s.intro}</div><div class="demo" id="${s.id}-demo"></div><button class="primary" type="button" id="${s.id}-go">Starta</button></div>
      <div class="play" id="${s.id}-play" hidden><div class="ladder" id="${s.id}-ladder"></div><div class="task-host" id="${s.id}-task"></div>
        <div class="hints" id="${s.id}-hints" aria-live="polite"></div><p class="feedback" id="${s.id}-fb" aria-live="assertive"></p>
        <div class="row actions"><button class="secondary" id="${s.id}-hint" type="button">Ledtråd</button><button class="primary" id="${s.id}-check" type="button">Svara</button><button class="primary" id="${s.id}-next" type="button" hidden>Nästa</button></div></div>
      <div id="${s.id}-result"></div>`);
    sec.id = s.id; sec.hidden = true; $('app').append(sec);
  }
  const AGAIN = {};
  const G = game({ id, stations: all.map((s) => ({ id: s.id, max: s.n * 2, start: () => open(s) })) });
  const { feedback, finish, store } = G;
  const levels = store.get('levels', {});
  const showLevels = () => { for (const sid of Object.keys(levels)) { const e = $('lvl-' + sid); if (e) e.textContent = `Nådde: ${LV[levels[sid]][0]}`; } };
  showLevels();

  function open(s) {
    const intro = $(s.id + '-intro'); const play = $(s.id + '-play'); $(s.id + '-result').innerHTML = '';
    const begin = () => { intro.hidden = true; play.hidden = false; round(s); };
    if (AGAIN[s.id]) { AGAIN[s.id] = false; begin(); return; }
    intro.hidden = false; play.hidden = true; $(s.id + '-count').textContent = '';
    const demo = $(s.id + '-demo'); demo.innerHTML = ''; s.demo?.(demo);
    $(s.id + '-go').onclick = () => { G.audio(); begin(); };
  }

  function round(s) {
    const sid = s.id;
    const S = { level: levels[sid] === 3 ? 2 : 1, i: 0, got: 0, streak: 0, reached: 0, retries: [], marks: [], seen: new Set() };
    const host = $(sid + '-task'); const fb = $(sid + '-fb'); const hintBtn = $(sid + '-hint'); const checkBtn = $(sid + '-check'); const nextBtn = $(sid + '-next'); const hintsBox = $(sid + '-hints');
    let task; let misses; let hints; let closed;
    const ladder = () => {
      const rung = (l) => `<span class="rung${l === S.level ? ' on' : ''}${l === 3 ? ' k' : ''}" aria-hidden="true">${l === 3 ? 'K' : l}</span>`;
      const dots = Array.from({ length: s.n }, (_, k) => (S.marks[k] === 'ok' ? '✓' : S.marks[k] === 'late' ? '◐' : S.marks[k] === 'miss' ? '✗' : k === S.i ? '●' : '○')).join(' ');
      $(sid + '-ladder').innerHTML = `${rung(1)}${rung(2)}${rung(3)}<b>${LV[S.level][0]} · ${LV[S.level][1]}</b><span class="dots" aria-label="Uppgift ${S.i + 1} av ${s.n}">${dots}</span>`;
    };
    const setHintBtn = () => { const k = task.hints.length; hintBtn.textContent = hints < k ? `Ledtråd ${hints + 1}/${k}` : 'Inga fler ledtrådar'; hintBtn.disabled = hints >= k; };
    const ctx = {
      submit, check: () => checkBtn.click(), tone: G.tone, cleanups: G.cleanups,
      // a task's own help (show it once more, …) counts as a hint: no extra star
      helped() { if (!closed) { hints = Math.max(hints, 1); sk('hint'); } },
      ready(on) { checkBtn.disabled = !on; },
    };
    function show() {
      const due = S.retries.findIndex((r) => r.at <= S.i);
      if (due >= 0) { task = S.retries.splice(due, 1)[0].task; task.again = true; } else task = s.make(S.level, S);
      window.__task = task; // read by the automated play-through
      misses = 0; hints = 0; closed = false;
      host.innerHTML = task.again ? '<p class="tag">Igen – en uppgift du missade tidigare i omgången</p>' : '';
      fb.className = 'feedback'; fb.innerHTML = ''; hintsBox.innerHTML = '';
      checkBtn.hidden = !task.check; checkBtn.disabled = false; checkBtn.textContent = task.checkLabel || 'Svara';
      nextBtn.hidden = true; hintBtn.hidden = false; setHintBtn(); ladder();
      task.render(host, ctx);
      $(sid + '-count').textContent = `${S.i + 1}/${s.n}`;
    }
    function submit(res) {
      if (closed || !res) return;
      if (res.ok === undefined) { fb.className = 'feedback'; fb.innerHTML = res.msg; return; }
      if (res.ok) {
        closed = true; const first = misses === 0; const pts = (first ? 1 : 0) + (hints === 0 ? 1 : 0);
        S.got += pts; S.reached = Math.max(S.reached, task.level); S.marks[S.i] = first ? 'ok' : 'late';
        let up = '';
        if (first) { S.streak++; if (S.streak >= 2 && S.level < 3) { S.level++; S.streak = 0; up = `<br><b class="up">▲ Nivå upp: ${LV[S.level][0]} (${LV[S.level][1]})</b>`; } } else S.streak = 0;
        const stars = pts ? ` <span class="pts">${'⭐'.repeat(pts)}</span>` : '';
        feedback(fb, true, `<b>✓ Rätt!</b>${stars} ${res.msg || ''} <span class="why">${task.why}</span>${up}`);
        task.done?.(true); end();
      } else {
        misses++; sk('hint'); S.streak = 0;
        if (misses < 2) { feedback(fb, false, `<b>✗ Nästan.</b> ${res.msg || ''} Prova igen – eller ta en ledtråd.`); task.retry?.(); } else {
          closed = true; S.marks[S.i] = 'miss'; let down = '';
          if (S.level > 1) { S.level--; down = `<br><b>▼ Vi tar ett steg ner: ${LV[S.level][0]}.</b>`; }
          const back = !task.again && S.i < s.n - 1; if (back) S.retries.push({ task, at: Math.min(S.i + 2, s.n - 1) });
          feedback(fb, false, `<b>✗ ${res.msg || 'Inte riktigt.'}</b><br><b>Så här:</b> <span class="why">${task.why}</span>${down}${back ? '<br><i>Uppgiften kommer tillbaka senare i omgången.</i>' : ''}`);
          task.done?.(false); end();
        }
      }
      (closed ? nextBtn : fb).scrollIntoView?.({ block: 'nearest' });
    }
    function end() { checkBtn.hidden = true; hintBtn.hidden = true; nextBtn.hidden = false; nextBtn.textContent = S.i < s.n - 1 ? 'Nästa' : 'Se resultatet'; ladder(); }
    checkBtn.onclick = () => { if (!closed && task.check) submit(task.check()); };
    hintBtn.onclick = () => {
      if (closed || hints >= task.hints.length) return; hints++; sk('hint');
      hintsBox.insertAdjacentHTML('beforeend', `<p class="hint"><b>${HINT_NAMES[hints - 1]}:</b> ${task.hints[hints - 1]}</p>`);
      setHintBtn(); task.onHint?.(hints);
    };
    nextBtn.onclick = () => {
      while (G.cleanups.length) G.cleanups.pop()();
      S.i++; if (S.i < s.n) { show(); window.scrollTo(0, 0); return; }
      $(sid + '-play').hidden = true; $(sid + '-count').textContent = '';
      if (S.reached && S.reached > (levels[sid] || 0)) { levels[sid] = S.reached; store.set('levels', levels); showLevels(); }
      AGAIN[sid] = true; const max = s.n * 2;
      const lv = S.reached ? `Högsta nivå du klarade: <b>${LV[S.reached][0]}</b> (${LV[S.reached][1]}).` : 'Kör igen – ledtrådarna hjälper dig in.';
      const kotten = S.got >= max * 0.7 ? '<img class="result-kotten" src="kotten-jublar.svg" alt="">' : '';
      finish(sid, S.got, max, $(sid + '-result'), `stjärnor. ${lv}${kotten}<p class="learned"><b>Det här kan du nu:</b> ${s.learned}</p>`);
      window.scrollTo(0, 0);
    };
    show();
  }
  return G;
}

// ---- answer widgets ----
// Choice buttons. options: [{ html, ok?, why? }] – exactly one ok; why says what is wrong with a wrong one.
function choiceTask(host, options, submit, cls = 'choices') {
  const box = el('div', cls); const all = shuffle(options);
  for (const o of all) {
    const b = el('button', '', o.html); b.type = 'button'; o.b = b;
    b.onclick = () => { if (b.classList.contains('wrong') || box.classList.contains('locked')) return;
      if (o.ok) { b.classList.add('right'); submit({ ok: true }); } else { b.classList.add('wrong'); submit({ ok: false, msg: o.why || '' }); } };
    box.append(b);
  }
  host.append(box);
  return { box, lock() { box.classList.add('locked'); all.find((o) => o.ok).b.classList.add('right'); },
    auto(ok) { (ok ? all.find((o) => o.ok) : all.find((o) => !o.ok && !o.b.classList.contains('wrong'))).b.click(); } };
}
// A number pad: the child builds the answer. Returns { value(), set(v), lock() }.
function numPad(host, { label = 'Ditt svar:', max = 6, minus = false } = {}) {
  let v = '';
  const wrap = el('div', 'answer'); const out = el('output', 'display empty', '?');
  wrap.append(el('div', 'readout', `<span class="lbl">${label}</span>`)); wrap.firstChild.append(out);
  const keys = el('div', 'keys');
  const show = () => { out.textContent = v === '' ? '?' : v.replace('-', '−'); out.classList.toggle('empty', v === ''); };
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ...(minus ? ['−'] : []), '⌫']) {
    const b = el('button', k === '⌫' ? 'k-fn' : '', k); b.type = 'button'; if (k === '⌫') b.setAttribute('aria-label', 'Sudda');
    b.onclick = () => { if (wrap.classList.contains('locked')) return;
      if (k === '⌫') v = v.slice(0, -1); else if (k === '−') v = v.startsWith('-') ? v.slice(1) : '-' + v; else if (v.replace('-', '').length < max) v += k;
      show(); };
    keys.append(b);
  }
  wrap.append(keys); host.append(wrap); show();
  return { value: () => (v === '' || v === '-' ? null : Number(v)), text: () => v, set(x) { v = String(x); show(); }, lock() { wrap.classList.add('locked'); } };
}

// ---- small drawings ----
// One palette for all three apps, chosen to be told apart with any colour vision; every colour has a name.
const COLORS = { blå: '#0072b2', orange: '#e69f00', grön: '#009e73', lila: '#b35c9e', röd: '#d55e00' };
const INK = '#1d2433';
// A shape in a 100×100 box: cirkel, kvadrat, triangel, stjärna, romb, sexhörning
function shapePath(kind) {
  const poly = (pts) => 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z';
  const ring = (n, r, rot = -90, r2) => Array.from({ length: r2 ? n * 2 : n }, (_, i) => { const a = (rot + i * 360 / (r2 ? n * 2 : n)) * Math.PI / 180; const rr = r2 && i % 2 ? r2 : r; return [50 + rr * Math.cos(a), 50 + rr * Math.sin(a)]; });
  if (kind === 'cirkel') return 'M50 12a38 38 0 1 0 .01 0Z';
  if (kind === 'kvadrat') return 'M16 16H84V84H16Z';
  if (kind === 'triangel') return poly([[50, 12], [90, 84], [10, 84]]);
  if (kind === 'stjärna') return poly(ring(5, 42, -90, 18));
  if (kind === 'romb') return poly([[50, 8], [86, 50], [50, 92], [14, 50]]);
  return poly(ring(6, 42, 0));
}
function shapeSVG({ kind, color = 'blå', size = 1, turn = 0, hollow = false, dots = 0 }, cls = 'shape') {
  const s = size; const c = COLORS[color] || color;
  const pips = Array.from({ length: dots }, (_, i) => `<circle cx="${50 + (i - (dots - 1) / 2) * 16}" cy="52" r="5.5" fill="${hollow ? c : '#fff'}"/>`).join('');
  return `<svg class="${cls}" viewBox="0 0 100 100" role="img" aria-label="${hollow ? 'tom ' : ''}${color} ${kind}${dots ? ' med ' + dots + ' prickar' : ''}"><g transform="rotate(${turn} 50 50) translate(${50 - 50 * s} ${50 - 50 * s}) scale(${s})"><path d="${shapePath(kind)}" fill="${hollow ? '#fff' : c}" stroke="${hollow ? c : INK}" stroke-width="${hollow ? 7 : 4}" stroke-linejoin="round"/></g>${pips}</svg>`;
}
// A grid of cells: cells[r][c] is 0 (empty) or a colour name / 1. opts: { cell, line: 'v'|'h'|null, cls }
function gridSVG(cells, { cls = 'gridfig', mark = null, axis = null, label = 'figur' } = {}) {
  const R = cells.length; const C = cells[0].length; const u = 20; let out = '';
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const v = cells[r][c]; const fill = !v ? '#fff' : v === 1 ? COLORS.blå : (COLORS[v] || v);
    out += `<rect x="${c * u + 1}" y="${r * u + 1}" width="${u - 2}" height="${u - 2}" rx="3" fill="${fill}" stroke="${v ? INK : '#c9cfdb'}" stroke-width="${v ? 1.6 : 1}"/>`;
  }
  if (mark) out += `<circle cx="${mark[1] * u + u / 2}" cy="${mark[0] * u + u / 2}" r="3.2" fill="#fff" stroke="${INK}" stroke-width="1"/>`;
  if (axis === 'v') out += `<line x1="${C * u / 2}" y1="-3" x2="${C * u / 2}" y2="${R * u + 3}" stroke="${COLORS.röd}" stroke-width="2.4" stroke-dasharray="5 3"/>`;
  if (axis === 'h') out += `<line x1="-3" y1="${R * u / 2}" x2="${C * u + 3}" y2="${R * u / 2}" stroke="${COLORS.röd}" stroke-width="2.4" stroke-dasharray="5 3"/>`;
  return `<svg class="${cls}" viewBox="-4 -4 ${C * u + 8} ${R * u + 8}" role="img" aria-label="${label}">${out}</svg>`;
}
