'use strict';
// Mönsterverket – the content. core.js (Skolappar's engine) and round.js (levels, hints, the round) stay as
// they are. Four stations and a mixed test; every task is made here, so no two rounds are the same.
const KINDS = ['cirkel', 'kvadrat', 'triangel', 'stjärna', 'romb', 'sexhörning'];
const COLS = ['blå', 'orange', 'grön', 'lila'];
const sample = (a, n) => shuffle(a).slice(0, n);
const say = (it) => `${it.hollow ? 'tom ' : ''}${it.color} ${it.kind}${it.dots ? ` med ${it.dots} ${it.dots === 1 ? 'prick' : 'prickar'}` : ''}${it.turn ? `, vriden ${it.turn}°` : ''}`;
const same = (a, b) => ['kind', 'color', 'hollow', 'dots', 'turn'].every((k) => (a[k] || 0) === (b[k] || 0));
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} och ${a[a.length - 1]}`);

/* ---------- 1. Vad kommer sen? – a row of figures with a gap ---------- */
function figureRow(level) {
  let len; let at; let item; let rules; let pool;
  if (level === 1) {
    // one figure follows another, round and round: AB, ABC, AAB, ABB, AABB
    const figs = sample(KINDS, 3).map((kind, i) => ({ kind, color: COLS[(i + rnd(0, 3)) % 4] }));
    figs[1].color = pick(COLS.filter((c) => c !== figs[0].color)); figs[2].color = pick(COLS.filter((c) => c !== figs[0].color && c !== figs[1].color));
    const shape = pick(['AB', 'ABC', 'AAB', 'ABB', 'AABB']); const cyc = [...shape].map((ch) => figs['ABC'.indexOf(ch)]);
    len = cyc.length <= 2 ? 7 : cyc.length === 3 ? 8 : 9; at = len - 1; item = (i) => cyc[i % cyc.length];
    rules = [`Mönstret upprepas: ${list(cyc.map(say))} – och sedan om igen.`];
    pool = [...figs, { kind: figs[0].kind, color: figs[1].color }, { kind: figs[1].kind, color: figs[0].color }];
    return finishRow();
  }
  if (level === 2) {
    // form and colour each go their own way: one repeats every third time, the other every second
    const three = Math.random() < 0.5; const kinds = sample(KINDS, three ? 3 : 2); const cols = sample(COLS, three ? 2 : 3);
    len = 9; at = rnd(4, 8); item = (i) => ({ kind: kinds[i % kinds.length], color: cols[i % cols.length] });
    rules = [`Formen: ${list(kinds)} – om och om igen.`, `Färgen: ${list(cols)} – om och om igen.`];
    pool = kinds.flatMap((kind) => cols.map((color) => ({ kind, color })));
    return finishRow();
  }
  if (Math.random() < 0.5) {
    // three things at once: form, colour and a growing number of dots
    const kinds = sample(['cirkel', 'kvadrat', 'sexhörning', 'romb'], 3); const cols = sample(COLS, 2); const top = pick([3, 4]);
    len = 10; at = rnd(5, 9); item = (i) => ({ kind: kinds[i % 3], color: cols[i % 2], dots: (i % top) + 1 });
    rules = [`Formen: ${list(kinds)} – om och om igen.`, `Färgen: ${list(cols)} – varannan gång.`, `Prickarna: 1 till ${top}, sedan börjar de om på 1.`];
    pool = kinds.flatMap((kind) => cols.flatMap((color) => Array.from({ length: top }, (_, d) => ({ kind, color, dots: d + 1 }))));
    return finishRow();
  }
  // a triangle that turns a quarter each step, while colour and filling follow their own rules
  const cols = sample(COLS, 3);
  len = 10; at = rnd(5, 9); item = (i) => ({ kind: 'triangel', color: cols[i % 3], turn: (i % 4) * 90, hollow: i % 2 === 1 });
  rules = ['Triangeln vrids ett kvarts varv åt höger för varje steg.', `Färgen: ${list(cols)} – om och om igen.`, 'Varannan är fylld, varannan tom.'];
  pool = cols.flatMap((color) => [0, 90, 180, 270].flatMap((turn) => [false, true].map((hollow) => ({ kind: 'triangel', color, turn, hollow }))));
  return finishRow();

  function finishRow() {
    const answer = item(at);
    // wrong choices are near misses: as few things wrong as the pool allows
    const dist = (o) => ['kind', 'color', 'hollow', 'dots', 'turn'].filter((k) => (o[k] || 0) !== (answer[k] || 0));
    const others = shuffle(pool.filter((o) => !same(o, answer))).sort((a, b) => dist(a).length - dist(b).length).slice(0, 3);
    const WORD = { kind: 'formen', color: 'färgen', hollow: 'fyllningen', dots: 'antalet prickar', turn: 'vridningen' };
    return { row: Array.from({ length: len }, (_, i) => item(i)), at, answer, rules, others: others.map((o) => ({ it: o, why: `Titta på ${list(dist(o).map((k) => WORD[k]))} en gång till.` })) };
  }
}
const rowHTML = (row, at, filled) => row.map((it, i) => (i === at && !filled ? '<span class="gap" aria-label="lucka">?</span>' : `<span class="${i === at ? 'slot solved' : 'slot'}">${shapeSVG(it)}</span>`)).join('');
function senTask(level) {
  const f = figureRow(level); let ch;
  const hints = level === 1
    ? ['Säg figurerna högt, en i taget. Hör du när det börjar om?', 'Hitta den minsta biten som upprepas och sätt fingret på var den börjar om.', `Raden börjar om med ${say(f.row[0])}.`]
    : ['Titta på en sak i taget. Börja med formen – strunta i allt annat.', `Här finns ${f.rules.length} regler samtidigt. ${f.rules[0]}`, f.rules.slice(0, 2).join(' ')];
  return { level, hints, why: `${f.rules.join(' ')} I luckan: <b>${say(f.answer)}</b>.`,
    render(host, ctx) {
      host.append(el('p', 'question', 'Vilken figur ska stå i luckan?'), el('div', 'stage rowfig', rowHTML(f.row, f.at)));
      ch = choiceTask(host, [{ html: shapeSVG(f.answer), ok: true }, ...f.others.map((o) => ({ html: shapeSVG(o.it), why: o.why }))], ctx.submit, 'choices pics');
      this.stage = host.querySelector('.rowfig');
    },
    done() { ch.lock(); this.stage.innerHTML = rowHTML(f.row, f.at, true); }, auto(ok) { ch.auto(ok); } };
}

/* ---------- 2. Talföljden – number sequences, answered on a number pad ---------- */
function sequence(level, S) {
  const kinds = { 1: ['add', 'sub', 'add', 'sub', 'tens'], 2: ['grow', 'mul', 'alt', 'square', 'half'], 3: ['fib', 'mulAdd', 'weave', 'double', 'mulAdd'] }[level];
  const kind = fresh(S, kinds.map((k, i) => `${k}:${i}`)).split(':')[0];
  const jumps = (t) => t.slice(1).map((x, i) => x - t[i]);
  const J = (t) => jumps(t).map((d) => (d < 0 ? `−${-d}` : `+${d}`)).join(', ');
  let t; let rule; let at = null; let hint3; const slips = new Map();
  if (kind === 'add' || kind === 'tens') { const k = kind === 'tens' ? pick([10, 20, 25]) : pick([2, 3, 4, 5, 6]); const a = rnd(1, 20); t = Array.from({ length: 6 }, (_, i) => a + k * i); rule = `Varje tal är ${k} större än talet före: +${k}.`; at = pick([5, 5, 3, 2]); hint3 = `Hoppet är alltid +${k}.`; }
  if (kind === 'sub') { const k = pick([2, 3, 4, 5, 10]); const a = rnd(5 * k + 5, 99); t = Array.from({ length: 6 }, (_, i) => a - k * i); rule = `Varje tal är ${k} mindre än talet före: −${k}.`; at = pick([5, 5, 3]); hint3 = `Hoppet är alltid −${k}.`; }
  if (kind === 'grow') { const d = rnd(1, 3); const s = pick([1, 2]); t = [rnd(1, 9)]; for (let i = 0; i < 5; i++) t.push(t[i] + d + s * i); rule = `Hoppen växer med ${s} varje gång: ${J(t)}.`; hint3 = `Hoppen är ${J(t.slice(0, 5))}. Vad blir nästa hopp?`; slips.set(t[4] + (t[4] - t[3]), 'Du tog samma hopp en gång till – men hoppen växer.'); }
  if (kind === 'mul') { const k = pick([2, 2, 3]); const a = pick(k === 2 ? [1, 2, 3, 5] : [1, 2]); t = Array.from({ length: 6 }, (_, i) => a * k ** i); rule = `Varje tal är ${k} gånger talet före: ·${k}.`; hint3 = `${t[1]} är ${k} gånger ${t[0]}, och ${t[2]} är ${k} gånger ${t[1]}.`; slips.set(t[4] + (t[4] - t[3]), 'Hoppen är inte lika stora – här gångras talen.'); }
  if (kind === 'alt') { const a = rnd(3, 9); const b = rnd(1, a - 1); const down = Math.random() < 0.6; t = [rnd(5, 20)]; for (let i = 0; i < 6; i++) t.push(t[i] + (i % 2 ? (down ? -b : b + a) : a)); rule = `Två hopp turas om: ${J(t.slice(0, 3))}, ${J(t.slice(0, 3))} …`; hint3 = `Hoppen är ${J(t.slice(0, 6))}. Vilket hopp står på tur?`; }
  if (kind === 'square') { const a = rnd(1, 4); t = Array.from({ length: 6 }, (_, i) => (a + i) ** 2); rule = `Det är kvadrattalen: ${Array.from({ length: 6 }, (_, i) => `${a + i}·${a + i}`).join(', ')}.`; hint3 = `${t[0]} = ${a}·${a} och ${t[1]} = ${a + 1}·${a + 1}.`; slips.set(t[4] + (t[4] - t[3]), 'Du tog samma hopp en gång till – men hoppen växer med 2 varje gång.'); }
  if (kind === 'half') { const e = pick([3, 5, 7, 9, 11]); t = Array.from({ length: 6 }, (_, i) => e * 2 ** (5 - i)); rule = 'Varje tal är hälften av talet före.'; hint3 = `${t[1]} är hälften av ${t[0]}.`; }
  if (kind === 'fib') { t = [rnd(1, 4), rnd(2, 6)]; for (let i = 2; i < 7; i++) t.push(t[i - 1] + t[i - 2]); rule = `Varje tal är summan av de två före: ${t[4]} + ${t[5]} = ${t[6]}.`; hint3 = `${t[0]} + ${t[1]} = ${t[2]}, och ${t[1]} + ${t[2]} = ${t[3]}.`; }
  if (kind === 'mulAdd') { const k = pick([2, 2, 3]); const b = pick([1, -1, 2, 3]); t = [rnd(2, 4)]; for (let i = 0; i < 5; i++) t.push(t[i] * k + b); rule = `Gångra med ${k} och ${b > 0 ? `lägg till ${b}` : `ta bort ${-b}`}: ${t[4]}·${k} ${b > 0 ? '+' : '−'} ${Math.abs(b)} = ${t[5]}.`; hint3 = `Varje tal är ungefär ${k} gånger talet före – men inte exakt. Hur mycket skiljer?`; slips.set(t[4] * k, `Nästan – efter gånger ${k} kommer ett litet steg till.`); }
  if (kind === 'weave') { const a = rnd(1, 9); const k = pick([2, 3, 5]); const b = pick([10, 20, 50]); const m = pick([3, 4, 6]); t = []; for (let i = 0; i < 4; i++) t.push(a + k * i, b + m * i); rule = `Två följder är flätade i varandra: ${[0, 2, 4, 6].map((i) => t[i]).join(', ')} (+${k}) och ${[1, 3, 5, 7].map((i) => t[i]).join(', ')} (+${m}).`; hint3 = `Titta bara på vartannat tal: ${t[0]}, ${t[2]}, ${t[4]} …`; at = pick([6, 7]); }
  if (kind === 'double') { t = [rnd(1, 9)]; for (let i = 0; i < 6; i++) t.push(t[i] + 2 ** i); rule = `Hoppen dubblas varje gång: ${J(t)}.`; hint3 = `Hoppen är ${J(t.slice(0, 5))}. Hur hänger de ihop?`; slips.set(t[5] + (t[5] - t[4]), 'Du tog samma hopp en gång till – men hoppen dubblas.'); }
  if (at === null) at = t.length - 1;
  return { t, at, answer: t[at], rule, hint3, slips, key: kind };
}
const seqHTML = (q, filled) => q.t.map((x, i) => (i === q.at ? (filled ? `<span class="num solved">${N(x)}</span>` : '<span class="num gap" aria-label="lucka">?</span>') : `<span class="num">${N(x)}</span>`)).join('');
function talTask(level, S) {
  const q = sequence(level, S); let pad;
  return { level, why: `${q.rule} I luckan: <b>${N(q.answer)}</b>.`,
    hints: ['Räkna ut hoppen mellan talen som står bredvid varandra. Skriv dem i huvudet: +?, +?, +? …', level === 1 ? 'Är hoppen lika stora hela vägen? Då är det bara att ta ett hopp till.' : 'Är hoppen lika stora? Om inte – hur ändras de? Eller gångras talen?', q.hint3],
    render(host, ctx) {
      host.append(el('p', 'question', 'Vilket tal ska stå i luckan?'), el('div', 'stage seq', seqHTML(q)));
      pad = numPad(host); this.stage = host.querySelector('.seq');
    },
    check() { const v = pad.value(); if (v === null) return { msg: 'Skriv ett tal med knapparna först.' }; return v === q.answer ? { ok: true } : { ok: false, msg: q.slips.get(v) || '' }; },
    done() { pad.lock(); this.stage.innerHTML = seqHTML(q, true); },
    auto(ok) { pad.set(ok ? q.answer : q.answer + 1); document.querySelector('.play:not([hidden]) [id$="-check"]').click(); } };
}

/* ---------- 3. Talmaskinen – what does the machine do to a number? ---------- */
function machine(level, S) {
  const kind = fresh(S, { 1: ['add', 'sub', 'mul', 'mul'], 2: ['mulAdd', 'mulSub', 'mulAdd'], 3: ['back', 'square', 'paren', 'back'] }[level].map((k, i) => `m${k}:${i}`)).split(':')[0].slice(1);
  let f; let rule; let ins; let ask; let back = false; let hint3; const slips = [];
  if (kind === 'add') { const k = rnd(2, 12); f = (x) => x + k; rule = `Maskinen lägger till ${k}.`; hint3 = 'Ut-talet är alltid lika mycket större än in-talet.'; }
  if (kind === 'sub') { const k = rnd(2, 9); f = (x) => x - k; rule = `Maskinen tar bort ${k}.`; ins = sample([10, 11, 12, 13, 14, 15, 18, 20], 3); ask = pick([16, 17, 19, 25, 30]); hint3 = 'Ut-talet är alltid lika mycket mindre än in-talet.'; }
  if (kind === 'mul') { const k = pick([2, 3, 4, 5, 10]); f = (x) => x * k; rule = `Maskinen gångrar med ${k}.`; hint3 = `Pröva tabellerna: vilken tabell passar på alla tre raderna?`; }
  if (kind === 'mulAdd' || kind === 'mulSub' || kind === 'back') {
    const a = rnd(2, 5); const b = kind === 'mulSub' ? -rnd(1, a - 1 || 1) : rnd(1, 9); f = (x) => x * a + b; ins = [1, 2, 3, 10];
    rule = `Maskinen gångrar med ${a} och ${b > 0 ? `lägger till ${b}` : `tar bort ${-b}`}.`; ask = rnd(5, 9);
    hint3 = `När in-talet ökar med 1 ökar ut-talet med ${a}. Då gångrar maskinen med ${a} – och gör sedan en sak till.`;
    slips.push([(x) => x * a, `Du gångrade med ${a} – rätt så långt. Men maskinen gör en sak till.`]);
    if (kind === 'back') { back = true; ask = pick([6, 7, 8, 9, 11, 12]); hint3 = `Maskinen gångrar med ${a} och ${b > 0 ? `lägger till ${b}` : `tar bort ${-b}`}. Gå baklänges: gör tvärtom, i omvänd ordning.`; }
  }
  if (kind === 'square') { const b = pick([0, 1, 2]); f = (x) => x * x + b; ins = [1, 2, 3, 4]; ask = rnd(5, 9); rule = `Maskinen gångrar talet med sig självt${b ? ` och lägger till ${b}` : ''}.`; hint3 = 'Hoppen mellan ut-talen växer: jämför med 1·1, 2·2, 3·3 …'; }
  if (kind === 'paren') { const a = rnd(1, 4); const b = pick([2, 3]); f = (x) => (x + a) * b; ins = [1, 2, 3, 5]; ask = rnd(6, 10); rule = `Maskinen lägger först till ${a} och gångrar sedan med ${b}.`; hint3 = `När in-talet ökar med 1 ökar ut-talet med ${b}. Maskinen gångrar med ${b} – men gör något annat först.`; }
  ins = ins || sample([1, 2, 3, 4, 5, 6, 7, 8, 9], 3).sort((x, y) => x - y); ask = ask ?? pick([10, 11, 12, 20].filter((x) => !ins.includes(x)));
  return { pairs: ins.map((x) => [x, f(x)]), ask, out: f(ask), back, rule, hint3, slips, answer: back ? ask : f(ask) };
}
const machineHTML = (m, filled) => `<table class="machine"><tr><th>In</th><th></th><th>Ut</th></tr>${m.pairs.map(([i, o]) => `<tr><td class="num">${N(i)}</td><td class="arrow">→ ⚙ →</td><td class="num">${N(o)}</td></tr>`).join('')}
  <tr class="asked"><td class="num${m.back ? (filled ? ' solved' : ' gap') : ''}">${m.back ? (filled ? N(m.ask) : '?') : N(m.ask)}</td><td class="arrow">→ ⚙ →</td><td class="num${m.back ? '' : (filled ? ' solved' : ' gap')}">${m.back ? N(m.out) : (filled ? N(m.out) : '?')}</td></tr></table>`;
function maskinTask(level, S) {
  const m = machine(level, S); let pad;
  return { level, why: `${m.rule} ${m.back ? `Baklänges från ${N(m.out)} kommer man till <b>${N(m.ask)}</b>.` : `${N(m.ask)} blir <b>${N(m.out)}</b>.`}`,
    hints: ['Jämför in och ut på varje rad. Blir talet större eller mindre – och hur mycket?', level === 1 ? 'Är skillnaden lika stor på alla rader? Då lägger maskinen till eller tar bort. Annars gångrar den.' : 'Se vad som händer med ut-talet när in-talet ökar med 1.', m.hint3],
    render(host) {
      host.append(el('p', 'question', m.back ? `Maskinen gav ${N(m.out)}. Vilket tal gick in?` : `Vad kommer ut när ${N(m.ask)} går in?`), el('div', 'stage', machineHTML(m)));
      pad = numPad(host, { label: m.back ? 'In:' : 'Ut:' }); this.stage = host.querySelector('.stage');
    },
    check() { const v = pad.value(); if (v === null) return { msg: 'Skriv ett tal med knapparna först.' }; if (v === m.answer) return { ok: true };
      const slip = !m.back && m.slips.find(([g]) => g(m.ask) === v); return { ok: false, msg: slip ? slip[1] : '' }; },
    done() { pad.lock(); this.stage.innerHTML = machineHTML(m, true); },
    auto(ok) { pad.set(ok ? m.answer : m.answer + 1); document.querySelector('.play:not([hidden]) [id$="-check"]').click(); } };
}

/* ---------- 4. Udda ut – four follow a rule, one does not ---------- */
const digits = (n) => String(n).split('').map(Number);
const isPrime = (n) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const PROPS = [
  { id: 'even', t: (n) => n % 2 === 0, yes: 'är jämna', no: 'är udda', lv: 2 },
  { id: 'm3', t: (n) => n % 3 === 0, yes: 'finns i treans tabell', lv: 2 },
  { id: 'm4', t: (n) => n % 4 === 0, yes: 'finns i fyrans tabell', lv: 2 },
  { id: 'm5', t: (n) => n % 5 === 0, yes: 'finns i femmans tabell (slutar på 0 eller 5)', lv: 2 },
  { id: 'm10', t: (n) => n % 10 === 0, yes: 'är hela tiotal', lv: 2 },
  { id: 'm6', t: (n) => n % 6 === 0, yes: 'finns i sexans tabell', lv: 3 },
  { id: 'm7', t: (n) => n % 7 === 0, yes: 'finns i sjuans tabell', lv: 3 },
  { id: 'm9', t: (n) => n % 9 === 0, yes: 'finns i nians tabell', lv: 3 },
  { id: 'sq', t: (n) => Number.isInteger(Math.sqrt(n)), yes: 'är kvadrattal (ett tal gånger sig självt)', lv: 3 },
  { id: 'prime', t: isPrime, yes: 'är primtal (går bara att dela med 1 och sig självt)', lv: 3 },
  { id: 'twin', t: (n) => n > 9 && new Set(digits(n)).size === 1, yes: 'har två likadana siffror', lv: 3 },
  { id: 'sum10', t: (n) => digits(n).reduce((a, b) => a + b, 0) === 10, yes: 'har siffersumman 10', lv: 3 },
  { id: 'big', t: (n) => n > 50, yes: 'är större än 50', lv: 0 },
  { id: 'teen', t: (n) => n < 20, yes: 'är mindre än 20', lv: 0 },
];
// which single number does a property point out, if any?
const pointsOut = (p, nums) => { const yes = nums.filter(p.t); return yes.length === 1 ? yes[0] : yes.length === nums.length - 1 ? nums.find((n) => !p.t(n)) : null; };
function oddNumbers(level, S) {
  for (let tries = 0; tries < 400; tries++) {
    const p = fresh({ seen: tries ? new Set() : S.seen }, PROPS.filter((x) => x.lv === level), (x) => 'p' + x.id);
    const flip = p.no && Math.random() < 0.4; const t = flip ? (n) => !p.t(n) : p.t;
    const all = Array.from({ length: 88 }, (_, i) => i + 11);
    const four = sample(all.filter(t), 4); const odd = pick(all.filter((n) => !t(n)));
    if (four.length < 4) continue; const nums = shuffle([...four, odd]);
    if (PROPS.every((q) => q.id === p.id || [null, odd].includes(pointsOut(q, nums)))) return { nums, odd, rule: `Alla utom ${odd} ${flip ? p.no : p.yes}.`, key: p.id };
  }
  return { nums: [12, 27, 20, 33, 45], odd: 20, rule: 'Alla utom 20 finns i treans tabell.' };
}
function oddFigures(level) {
  // four share one thing; everything else is split three–two, so that nothing else points one figure out
  const split = (vals) => { const [a, b] = sample(vals, 2); return shuffle([a, a, a, b, b]); };
  const what = level === 1 ? pick(['kind', 'color']) : pick(['hollow', 'dots', 'corners']);
  const kinds = what === 'corners' ? shuffle(['kvadrat', 'kvadrat', 'romb', 'romb', 'romb']) : split(what === 'dots' ? ['cirkel', 'kvadrat', 'sexhörning'] : KINDS);
  const cols = split(COLS); const k = what === 'corners' ? kinds.indexOf('romb') : rnd(0, 4);
  const figs = kinds.map((kind, i) => ({ kind, color: cols[i] })); let rule;
  if (what === 'kind') { const [a, b] = sample(KINDS, 2); figs.forEach((f, i) => { f.kind = i === k ? b : a; }); rule = `Alla utom en är en ${a}. Färgen spelar ingen roll.`; }
  if (what === 'color') { const [a, b] = sample(COLS, 2); figs.forEach((f, i) => { f.color = i === k ? b : a; }); rule = `Alla utom en är ${a === 'blå' ? 'blå' : a === 'lila' ? 'lila' : a === 'grön' ? 'gröna' : 'orange'}. Formen spelar ingen roll.`; }
  if (what === 'hollow') { const h = Math.random() < 0.5; figs.forEach((f, i) => { f.hollow = i === k ? !h : h; }); rule = `Alla utom en är ${h ? 'tomma' : 'fyllda'}.`; }
  if (what === 'dots') { const [a, b] = sample([1, 2, 3], 2); figs.forEach((f, i) => { f.dots = i === k ? b : a; });
    rule = `Alla utom en har ${a} ${a === 1 ? 'prick' : 'prickar'}.`; }
  if (what === 'corners') { figs[k].kind = pick(['triangel', 'sexhörning']); rule = `Alla utom en har fyra hörn – kvadraten och romben. Den udda har ${figs[k].kind === 'triangel' ? 'tre' : 'sex'}.`; }
  return { figs, k, rule };
}
function uddaTask(level, S) {
  const figures = level === 1 || (level === 2 && Math.random() < 0.4); let ch; let rule; let options;
  if (figures) { const o = oddFigures(level); rule = o.rule; options = o.figs.map((f, i) => ({ html: shapeSVG(f), ok: i === o.k, why: 'Den följer regeln.' })); } else {
    const o = oddNumbers(level, S); rule = o.rule; options = o.nums.map((n) => ({ html: N(n), ok: n === o.odd, why: `${n} följer regeln.` }));
  }
  return { level, why: rule,
    hints: ['Leta efter något som fyra av dem har gemensamt – den femte har det inte.', figures ? 'Titta på en sak i taget: formen, färgen, fyllningen, prickarna, hörnen.' : 'Pröva: jämnt eller udda? Någon tabell? Vad är det för sorts tal?', figures ? `Regeln handlar om ${/hörn/.test(rule) ? 'hörnen' : /prick/.test(rule) ? 'prickarna' : /tomma|fyllda/.test(rule) ? 'fyllningen' : /Färgen spelar/.test(rule) ? 'formen' : 'färgen'}.` : `Regeln handlar om ${/tabell|tiotal/.test(rule) ? 'gångertabellerna' : /jämna|udda/.test(rule) ? 'jämnt och udda' : /siff/.test(rule) ? 'siffrorna i talet' : 'vad det är för sorts tal'}.`],
    render(host, ctx) { host.append(el('p', 'question', 'Fyra följer samma regel. Vilken är udda?')); ch = choiceTask(host, options, ctx.submit, 'choices pics five'); },
    done() { ch.lock(); }, auto(ok) { ch.auto(ok); } };
}

/* ---------- the app ---------- */
const MAKERS = [senTask, talTask, maskinTask, uddaTask];
thinkingApp({ id: 'monsterverket',
  stations: [
    { id: 'sen', glyph: '● ■ ▲', name: 'Vad kommer sen?', sub: 'figurer i rad – hitta regeln', n: 6, make: senTask,
      intro: '<p><b>Exempel först.</b> Här går figurerna i ett mönster. Säg dem högt: blå cirkel, orange kvadrat, blå cirkel, orange kvadrat … Efter en orange kvadrat kommer alltid en blå cirkel.</p><p>På nivå 2 och i kluringarna följer formen och färgen <i>olika</i> regler – titta på en sak i taget.</p>',
      demo(host) { const a = { kind: 'cirkel', color: 'blå' }; const b = { kind: 'kvadrat', color: 'orange' }; host.append(el('div', 'stage', rowHTML([a, b, a, b, a, b, a], 6, true))); },
      learned: 'se vad som upprepas i ett mönster, hålla isär flera regler på en gång och säga vad som kommer sen (Lgr22: geometriska mönster).' },
    { id: 'tal', glyph: '2 4 8 ?', name: 'Talföljden', sub: 'vilket tal fattas?', n: 6, make: talTask,
      intro: '<p><b>Exempel först.</b> 3, 7, 11, 15 … Hoppen mellan talen är +4, +4, +4. Då är nästa tal 15 + 4 = <b>19</b>.</p><p>Hoppen är inte alltid lika stora. Ibland växer de, ibland gångras talen. Räkna ut hoppen först – då syns regeln.</p>',
      demo(host) { host.append(el('div', 'stage seq', [3, 7, 11, 15].map((x) => `<span class="num">${x}</span><span class="arrow">+4</span>`).join('') + '<span class="num solved">19</span>')); },
      learned: 'hitta regeln i en talföljd genom att jämföra hoppen, och använda den för att räkna ut tal som fattas (Lgr22: mönster i talföljder).' },
    { id: 'maskin', glyph: '⚙', name: 'Talmaskinen', sub: 'vad gör maskinen med talet?', n: 6, make: maskinTask,
      intro: '<p><b>Prova först.</b> Den här maskinen gör samma sak med alla tal. Mata in några tal och titta på vad som kommer ut. <b>Gissa regeln</b> innan du trycker på Visa regeln.</p>',
      demo(host) {
        const a = pick([2, 3]); const b = rnd(1, 5); const box = el('div', 'card'); const log = el('div', 'stage', '<span class="note">Tryck på ett tal …</span>'); const keys = el('div', 'row');
        for (let x = 1; x <= 6; x++) { const btn = el('button', 'icon', String(x)); btn.type = 'button'; btn.onclick = () => { if (log.querySelector('.note')) log.innerHTML = ''; log.insertAdjacentHTML('beforeend', `<span class="pair"><span class="num">${x}</span><span class="arrow">→</span><span class="num solved">${x * a + b}</span></span>`); }; keys.append(btn); }
        const show = el('button', 'secondary', 'Visa regeln'); show.type = 'button'; const out = el('p', 'note');
        show.onclick = () => { out.innerHTML = `Maskinen gångrar med ${a} och lägger till ${b}. När in-talet ökar med 1 ökar ut-talet med ${a} – så hittar man gångertalet.`; };
        keys.append(show); box.append(keys, log, out); host.append(box);
      },
      learned: 'se sambandet mellan två tal, beskriva det som en regel och använda regeln – också baklänges (Lgr22: mönster och hur de beskrivs).' },
    { id: 'udda', glyph: '≠', name: 'Udda ut', sub: 'fyra följer regeln – en gör det inte', n: 6, make: uddaTask,
      intro: '<p><b>Exempel först.</b> 12, 18, 25, 30, 6. Fyra av talen är jämna. 25 är udda – det är den som inte hör dit.</p><p>Regeln kan handla om form, färg och prickar – eller om tabeller och vad det är för sorts tal. Hitta det som fyra har gemensamt.</p>',
      demo(host) { host.append(el('div', 'stage seq', [12, 18, 25, 30, 6].map((x) => `<span class="num${x === 25 ? ' solved' : ''}">${x}</span>`).join(''))); },
      learned: 'hitta en gemensam egenskap hos tal och figurer och pröva den mot varje exempel (Lgr22: strategier för problemlösning).' },
  ],
  mixed: { id: 'prov', glyph: 'Σ', name: 'Blandat prov', sub: 'åtta uppgifter från alla stationer', n: 8, make: (level, S) => MAKERS[S.i % 4](level, S),
    intro: '<p>Åtta uppgifter, två från varje station. Nivån klättrar när du svarar rätt på första försöket – ända upp till <b>Kluring</b>.</p><p>Ta en ledtråd när du kör fast. Det är så man lär sig.</p>',
    learned: 'känna igen mönster i figurer och tal, beskriva regeln bakom dem och använda den (Lgr22: mönster i talföljder och geometriska mönster).' },
});
