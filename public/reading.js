'use strict';
// Varad's desk for the written reading. Everything typed is his; the only facts this adds are the chart and the Moon's star.
const $ = i => document.getElementById(i), id = location.hash.slice(1), F = $('f'), book = $('book');
const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v === true ? e.setAttribute(k, '') : v !== false && v != null && e.setAttribute(k, v); e.append(...kids.flat(2).filter(x => x != null && x !== false)); return e; };
const api = async (what, more = {}) => { let r, j; try { r = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...more, do: what }) }); j = await r.json(); } catch { j = { error: 'down' }; } if (j.error === 'signin') location.href = '/admin'; return j; };
const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { $('toast').hidden = true; }, 6000); };
const MON = 'January February March April May June July August September October November December'.split(' '), SG = 'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' '), NUMW = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const NAK = 'Ashwini,Bharani,Krittika,Rohini,Mrigashira,Ardra,Punarvasu,Pushya,Ashlesha,Magha,Purva Phalguni,Uttara Phalguni,Hasta,Chitra,Swati,Vishakha,Anuradha,Jyeshtha,Mula,Purva Ashadha,Uttara Ashadha,Shravana,Dhanishta,Shatabhisha,Purva Bhadrapada,Uttara Bhadrapada,Revati'.split(',');
const TITLE = ['#f4ecd9', '#f6ead0', '#2a2118', '#f7efd8', '#3a1f16', '#f2ead8', '#f3efdc', '#17332b', '#262a3c', '#f5eedd', '#2b1710', '#f2ecdc'];
const ist = d => new Date(new Date(d).getTime() + 198e5), long = d => { const x = ist(d); return `${x.getUTCDate()} ${MON[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
const nice = n => (n === n.toLowerCase() ? n.replace(/(^|\s)\S/g, c => c.toUpperCase()) : n), paras = t => (t || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
let R, C, K, timer, dirty = false, saving = null;

/* ---- the chart, drawn as the site draws it ---- */
const NUM = [[.5, .435], [.25, .2], [.2, .25], [.435, .5], [.2, .75], [.25, .8], [.5, .565], [.75, .8], [.8, .75], [.565, .5], [.8, .25], [.75, .2]];
function spots(i, n) {
  const o = [], T = n > 5 ? (i % 3 ? .66 : .8) : 1, g = .078 * T, split = n < 4 ? [n] : n < 6 ? [3, n - 3] : [5, n - 5];
  if (i % 3 === 0) { const c = [[.5, .225], [.225, .5], [.5, .775], [.775, .5]][i / 3], per = n < 3 ? n : n < 5 ? 2 : 3, rows = Math.ceil(n / per); for (let k = 0; k < n; k++) { const r = k / per | 0, m = Math.min(per, n - r * per); o.push([c[0] + (k % per - (m - 1) / 2) * .1 * T, c[1] + (r - (rows - 1) / 2) * g]); } }
  else if ([1, 11, 5, 7].includes(i)) { const x = i === 1 || i === 5 ? .25 : .75, u = i === 1 || i === 11; split.forEach((m, r) => { for (let k = 0; k < m; k++) o.push([x + (k - (m - 1) / 2) * .1 * T, u ? .062 + r * g : .938 - r * g]); }); }
  else { const y = i === 2 || i === 10 ? .25 : .75, l = i === 2 || i === 4; split.forEach((m, r) => { for (let k = 0; k < m; k++) o.push([l ? .065 + r * .092 * T : .935 - r * .092 * T, y + (k - (m - 1) / 2) * g]); }); }
  return { o, T };
}
function chart() {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), add = (t, a, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; s.append(e); };
  s.setAttribute('viewBox', '-6 -6 312 312'); s.setAttribute('class', 'kundli'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Kundli');
  for (const [d, w] of [['M0 1 300 0 299 300 1 299Z', 2.6], ['M-4 -3 303 -4 304 303 -3 304Z', .7], ['M0 1 299 300M300 0 1 299M150 0 300 150 150 300 0 150Z', 1.7]]) add('path', { d, fill: 'none', stroke: '#1c2136', 'stroke-width': w, 'stroke-linejoin': 'round' });
  K.houses.forEach((h, i) => { add('text', { class: 'n', x: NUM[i][0] * 300, y: NUM[i][1] * 300 + 4 }, String(h.sign)); const q = spots(i, h.in.length); h.in.forEach((p, k) => add('text', { class: 'p', style: `font-size:${21 * q.T}px`, x: q.o[k][0] * 300, y: q.o[k][1] * 300 + 7 }, p)); });
  return s;
}

/* ---- the pages ---- */
function draw() {
  const top = book.scrollTop, [y, m] = C.from.split('-').map(Number), n = C.months.length, at = i => (m - 1 + i) % 12, names = C.months.map((_, i) => MON[at(i)]), yEnd = y + Math.floor((m - 2 + n) / 12), sheets = [];
  const p = (t, c) => el('p', { class: c }, t), page = (c, name, ...kids) => { const s = el('section', { class: c, 'data-name': name }, ...kids); sheets.push(s); return s; };
  page('full cover', 'Cover', el('img', { src: '/pdf/cover.jpg', alt: '' }), el('div', { class: 'ct' }, p('for ' + C.name, 'hand'), el('h1', {}, `The next ${NUMW[n]} months`), p(`${names[0]}${yEnd > y ? ' ' + y : ''} to ${names[n - 1]} ${yEnd}`)), p('Varad Bidwai', 'by'));
  page('paper letter', 'Your letter', C.question && p(C.question, 'hand q'), el('h2', {}, C.name + ','), paras(C.letter).map(t => p(t)), p('Varad', 'hand sign'), p(long(Date.now()), 'small'));
  const moon = K.sid.Mo;
  page('paper', 'The chart', el('h2', {}, 'Your chart'), p(`${long(R.birth_date + 'T06:30:00Z')}, ${bornAt()}, ${R.birth_place}`, 'small'), chart(), el('dl', {}, el('dt', {}, 'Rising sign'), el('dd', {}, SG[K.houses[0].sign - 1] + '. Every house is counted from here.'), el('dt', {}, 'Moon'), el('dd', {}, `${SG[Math.floor(moon / 30)]}, in the star ${NAK[Math.floor(moon / (360 / 27))]}.`)),
    p('As rising sign, Su Sun, Mo Moon, Ma Mars, Me Mercury, Ju Jupiter, Ve Venus, Sa Saturn, Ra Rahu, Ke Ketu. Red numbers are signs, 1 Aries to 12 Pisces. Lahiri ayanamsa.', 'small key'));
  C.months.forEach((M, i) => { const h = el('h2', {}, names[i]), d = M.dates.filter(x => x[0].trim() || x[1].trim()); h.style.color = TITLE[at(i)];
    page('paper month', names[i], el('div', { class: 'band' }, el('img', { src: `/img/${String(at(i) + 1).padStart(2, '0')}.jpg`, alt: '' }), h), el('h3', {}, M.theme), paras(M.text).map(t => p(t)), d.length > 0 && el('table', {}, d.map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b)))), M.ask && p(M.ask, 'hand ask'), el('div', { class: 'write' }, el('span', {}, 'What actually happened'))); });
  const rem = C.remedies.filter(r => r.what.trim());
  if (rem.length) page('paper rems', 'Remedies', el('h2', {}, 'Remedies'), p(C.remIntro), rem.map(r => el('div', { class: 'r' }, el('span', {}, r.kind), el('div', {}, el('h3', {}, r.what), r.how && p(r.how), r.when && p(r.when, 'hand')))), p('Do only what sits well with you. None of these has to be bought from me or from anyone else, and none of them replaces a doctor, a lawyer or a bank.', 'small'));
  page('full end', 'Last page', el('img', { src: '/pdf/morning.jpg', alt: '' }), el('div', { class: 'slip' }, el('h2', {}, 'And then it’s morning.'), paras(C.close).map(t => p(t)), p('Varad', 'hand sign'), p('This is a reading of a chart, not a promise of what will happen, and not medical, legal or financial advice. varadbidwai.com', 'small')));
  sheets.forEach((s, i) => s.append(el('footer', {}, el('span', {}, 'For ' + C.name), el('span', {}, `${i + 1} of ${sheets.length}`)))); book.replaceChildren(...sheets); book.scrollTop = top; check(sheets);
}
const bornAt = () => { const [h, mi] = R.birth_time.split(':').map(Number); return `${h % 12 || 12}.${String(mi).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
// a page that is too full would be cut off in print, so say so before he prints it
function check(sheets) {
  document.querySelectorAll('.long').forEach(e => { e.textContent = ''; }); let over = 0, empty = [];
  sheets.forEach(s => { const foot = s.querySelector('footer').getBoundingClientRect(), slip = s.querySelector('.slip'), kids = [...s.children].filter(e => !e.matches('footer,.band,img,.by,.ct')), cut = slip ? s.getBoundingClientRect().top + 60 - slip.getBoundingClientRect().top : Math.max(...kids.map(e => e.getBoundingClientRect().bottom), 0) - foot.top;
    if (cut > 1) { over++; s.classList.add('over'); const box = document.querySelector(`.long[data-for="${s.dataset.name}"]`); if (box) box.textContent = 'This page is too full. Shorten it a little, or the end will be cut off.'; } });
  C.months.forEach((M, i) => { if (!M.theme.trim() || !M.text.trim()) empty.push(MON[(Number(C.from.slice(5)) - 1 + i) % 12]); }); if (!C.letter.trim()) empty.unshift('your letter'); if (!C.close.trim()) empty.push('the last page');
  check.over = over; check.empty = empty; $('pdf').disabled = false;
}

/* ---- the form ---- */
const box = (label, get, set, o = {}) => { const e = el(o.one ? 'input' : 'textarea', { maxlength: o.max || 2500, placeholder: o.ph, rows: o.rows || 3, 'aria-label': o.aria }); e.value = get() || ''; e.addEventListener('input', () => { set(e.value); touched(); }); return label ? el('label', {}, label, e) : e; };
const warn = n => el('p', { class: 'long', 'data-for': n, role: 'status' });
function form() {
  const from = el('input', { type: 'month', value: C.from, required: true, onchange: () => { if (/^\d{4}-\d\d$/.test(from.value)) { C.from = from.value; form(); touched(); } } }), count = el('select', { onchange: () => { const n = +count.value; while (C.months.length < n) C.months.push(blank()); C.months.length = n; form(); touched(); } }, [3, 6].map(n => el('option', { value: n }, `${n} months`))); count.value = C.months.length;
  F.replaceChildren(
    el('div', {}, el('h1', {}, nice(R.name)), el('p', { class: 'lead' }, `Called on ${long(R.starts_at)}. ${SG[K.houses[0].sign - 1]} rising, Moon in ${SG[Math.floor(K.sid.Mo / 30)]}.`), R.notes && el('p', { class: 'hint' }, 'Your notes: ' + R.notes)),
    el('div', { class: 'two' }, box('Name on the pages', () => C.name, v => { C.name = v; }, { one: true, max: 60 }), el('label', {}, 'First month', from), el('label', {}, 'How long', count)),
    el('fieldset', {}, el('legend', {}, 'Your letter'), box('Their question', () => C.question, v => { C.question = v; }, { rows: 1, max: 200 }), box('What you want to tell them', () => C.letter, v => { C.letter = v; }, { rows: 7, ph: 'Leave an empty line between paragraphs.' }), warn('Your letter')),
    ...C.months.map((M, i) => { const n = MON[(Number(C.from.slice(5)) - 1 + i) % 12]; while (M.dates.length < 3) M.dates.push(['', '']); return el('fieldset', {}, el('legend', {}, n), box('The month in one line', () => M.theme, v => { M.theme = v; }, { one: true, max: 90 }), box('What you see', () => M.text, v => { M.text = v; }, { rows: 6 }),
      el('p', { class: 'hint' }, 'Dates that matter, if any'), M.dates.map((d, k) => el('div', { class: 'pair' }, box('', () => d[0], v => { d[0] = v; }, { one: true, max: 24, ph: k ? '' : '10 to 14', aria: `${n}, date ${k + 1}` }), box('', () => d[1], v => { d[1] = v; }, { one: true, max: 120, aria: `${n}, what to do on date ${k + 1}` }))),
      box('A question to sit with', () => M.ask, v => { M.ask = v; }, { one: true, max: 120 }), warn(n)); }),
    el('fieldset', {}, el('legend', {}, 'Remedies'), el('p', { class: 'hint' }, 'Leave these empty and the page is left out.'), box('Opening line', () => C.remIntro, v => { C.remIntro = v; }, { rows: 2, max: 300 }), C.remedies.map((r, k) => { const s = el('select', { 'aria-label': `Remedy ${k + 1}, kind`, onchange: () => { r.kind = s.value; touched(); } }, ['Do', 'Say', 'Give', 'Leave'].map(x => el('option', {}, x))); s.value = r.kind; return el('div', { class: 'rem' }, s, box('', () => r.what, v => { r.what = v; }, { one: true, max: 70, ph: 'What', aria: `Remedy ${k + 1}, what` }), box('', () => r.how, v => { r.how = v; }, { rows: 2, max: 220, ph: 'How', aria: `Remedy ${k + 1}, how` }), box('', () => r.when, v => { r.when = v; }, { one: true, max: 60, ph: 'When', aria: `Remedy ${k + 1}, when` })); }), warn('Remedies')),
    el('fieldset', {}, el('legend', {}, 'The last page'), box('How you’d like to leave them', () => C.close, v => { C.close = v; }, { rows: 4 }), warn('Last page')));
}
const blank = () => ({ theme: '', text: '', dates: [['', ''], ['', ''], ['', '']], ask: '' });
function touched() { dirty = true; $('state').textContent = 'Not saved yet'; clearTimeout(timer); timer = setTimeout(() => { draw(); save(); }, 900); }
async function save(sent = false) {
  if (saving) await saving; clearTimeout(timer); dirty = false; $('state').textContent = 'Saving…';
  saving = api('reading_save', { id, content: C, sent }); const j = await saving; saving = null;
  if (j.error) { dirty = true; $('state').textContent = 'Not saved. Trying again.'; timer = setTimeout(save, 5000); return false; } if (!dirty) $('state').textContent = 'Saved'; return true;
}
addEventListener('beforeunload', e => { if (dirty || saving) e.preventDefault(); });
$('pdf').onclick = async () => {
  draw(); if (check.over) { book.querySelector('.over').scrollIntoView({ block: 'center' }); return toast('One page is too full. It’s outlined in red.'); }
  if (check.empty.length) return toast('Still empty: ' + check.empty.join(', ') + '.');
  if (!(await save())) return toast('It isn’t saved yet. Check your connection and try again.');
  await document.fonts.ready; await Promise.all([...book.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); document.title = `${C.name}, the next ${NUMW[C.months.length]} months, Varad Bidwai`; print(); document.title = 'Written reading'; $('mail').hidden = false;
};
$('mail').onclick = async () => { await save(true); location.href = `mailto:${encodeURIComponent(R.email)}?subject=${encodeURIComponent('Your next ' + NUMW[C.months.length] + ' months')}&body=${encodeURIComponent(`${C.name},\n\nYour reading is attached. Take it slowly, and write back if something isn’t clear.\n\nVarad`)}`; toast('Attach the PDF you just saved. It’s marked as sent.'); };
(async () => {
  const j = /^[0-9a-f-]{36}$/.test(id) ? await api('reading', { id }) : { error: 'unknown' };
  if (j.error) { F.replaceChildren(el('h1', {}, j.error === 'unknown' ? 'We can’t find that call.' : 'This page isn’t opening.'), el('p', { class: 'lead' }, el('a', { href: '/admin#readings' }, 'Back to all readings'))); return; }
  R = j.reading; const [y, m, d] = R.birth_date.split('-').map(Number), [h, mi] = R.birth_time.split(':').map(Number); K = Kundli.cast(y, m, d, h, mi, R.lat, R.lng);
  const next = ist(Math.max(Date.now(), Date.parse(R.starts_at))), f = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 1));
  C = { name: nice(R.name).split(' ')[0], question: R.question || '', from: f.toISOString().slice(0, 7), letter: '', months: [blank(), blank(), blank()], remIntro: 'Small things you can do yourself. Pick one and keep it, instead of starting all of them.', remedies: ['Do', 'Say', 'Give', 'Leave'].map(kind => ({ kind, what: '', how: '', when: '' })), close: '', ...R.content };
  form(); draw(); $('state').textContent = R.status ? 'Saved' : ''; await document.fonts.ready; draw();
})();
