'use strict';
const $ = i => document.getElementById(i), main = $('main');
const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v === true ? e.setAttribute(k, '') : v !== false && v != null && e.setAttribute(k, v); e.append(...kids.flat(2).filter(x => x != null && x !== false)); return e; };
const IN = 'Asia/Kolkata', fmt = (d, o) => new Intl.DateTimeFormat('en-IN', { timeZone: IN, ...o }).format(new Date(d));
const clock = d => fmt(d, { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase(), day = d => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }), key = d => new Date(new Date(d).getTime() + 198e5).toISOString().slice(0, 10);
const nice = n => (n === n.toLowerCase() ? n.replace(/(^|\s)\S/g, c => c.toUpperCase()) : n), plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const near = k => { const n = Math.round((Date.parse(k) - Date.parse(key(Date.now()))) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : day(k + 'T06:30:00Z'); };
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const PLANETS = { As: 'Rising sign', Su: 'Sun', Mo: 'Moon', Ma: 'Mars', Me: 'Mercury', Ju: 'Jupiter', Ve: 'Venus', Sa: 'Saturn', Ra: 'Rahu', Ke: 'Ketu' };
const nth = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

let toastAt;
const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastAt); toastAt = setTimeout(() => { $('toast').hidden = true; }, 4500); };
async function api(what, more = {}) {
  let r, j; try { r = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...more, do: what }) }); j = await r.json(); } catch { j = { error: 'down' }; }
  if (r && r.status === 401 && j.error === 'signin') { door(); throw Error('signin'); }
  return j;
}
const bad = j => (j.error ? (toast(j.error === 'down' ? 'That didn’t save. Check your connection and try again.' : 'That didn’t go through. Reload the page and try again.'), true) : false);

/* the kundli: same layout as the site */
const NUM = [[.5, .435], [.25, .2], [.2, .25], [.435, .5], [.2, .75], [.25, .8], [.5, .565], [.75, .8], [.8, .75], [.565, .5], [.8, .25], [.75, .2]];
function spots(i, n) {
  const o = [], f = n > 5 ? (i % 3 ? .66 : .8) : 1, g = .078 * f, split = n < 4 ? [n] : n < 6 ? [3, n - 3] : [5, n - 5];
  if (i % 3 === 0) { const c = [[.5, .225], [.225, .5], [.5, .775], [.775, .5]][i / 3], per = n < 3 ? n : n < 5 ? 2 : 3, rows = Math.ceil(n / per); for (let k = 0; k < n; k++) { const r = k / per | 0, m = Math.min(per, n - r * per); o.push([c[0] + (k % per - (m - 1) / 2) * .1 * f, c[1] + (r - (rows - 1) / 2) * g]); } }
  else if ([1, 11, 5, 7].includes(i)) { const x = i === 1 || i === 5 ? .25 : .75, up = i === 1 || i === 11; split.forEach((m, r) => { for (let k = 0; k < m; k++) o.push([x + (k - (m - 1) / 2) * .1 * f, up ? .062 + r * g : .938 - r * g]); }); }
  else { const y = i === 2 || i === 10 ? .25 : .75, l = i === 2 || i === 4; split.forEach((m, r) => { for (let k = 0; k < m; k++) o.push([l ? .065 + r * .092 * f : .935 - r * .092 * f, y + (k - (m - 1) / 2) * g]); }); }
  return o;
}
function kundli(chart, hit) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), add = (t, a, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; s.append(e); };
  s.setAttribute('viewBox', '-1 -1 102 102'); s.setAttribute('class', 'kundli'); s.setAttribute('role', 'img');
  add('path', { d: 'M0 0H100V100H0ZM0 0L100 100M100 0L0 100M50 0L100 50L50 100L0 50Z' });
  if (!chart || !chart.As) { s.setAttribute('aria-label', 'No kundli'); return s; }
  const house = [...Array(12)].map(() => []); for (const p in PLANETS) if (chart[p]) house[chart[p].h - 1].push(p);
  house.forEach((l, i) => { add('text', { x: NUM[i][0] * 100, y: NUM[i][1] * 100, class: 'n' }, String((chart.As.s - 1 + i) % 12 + 1)); const q = spots(i, l.length); l.forEach((p, k) => add('text', { x: q[k][0] * 100, y: q[k][1] * 100, class: p === hit ? 'hit' : '' }, p)); });
  s.setAttribute('aria-label', `${SIGNS[chart.As.s - 1]} rising. ` + Object.keys(PLANETS).slice(1).filter(p => chart[p]).map(p => `${PLANETS[p]} in ${SIGNS[chart[p].s - 1]}, ${nth(chart[p].h)} house`).join('. ')); return s;
}
const rising = c => (c && c.As ? `${SIGNS[c.As.s - 1]} rising, Moon in ${SIGNS[c.Mo.s - 1]}` : '');
const born = c => `${fmt(c.birth_date + 'T06:30:00Z', { day: 'numeric', month: 'long', year: 'numeric' })}, ${clock(c.birth_date + 'T' + c.birth_time.slice(0, 5) + ':00+05:30')}`;

/* a note that saves itself */
function note(c, label) {
  const said = el('p', { class: 'saved', role: 'status' }), box = el('textarea', { rows: 3, maxlength: 5000, placeholder: 'Only you can see this' }); box.value = c.notes || ''; let t, last = box.value;
  const save = async () => { clearTimeout(t); if (box.value === last) return; const v = box.value; said.textContent = 'Saving…'; const j = await api('note', { id: c.id, notes: v }); if (j.error) { said.textContent = 'Not saved. Your text is still here, so try again.'; return; } last = c.notes = v; said.textContent = 'Saved'; };
  box.addEventListener('input', () => { said.textContent = ''; clearTimeout(t); t = setTimeout(save, 900); }); box.addEventListener('blur', save);
  return el('div', {}, el('label', {}, label, box), said);
}
function ask({ title, text, field, value, yes, go, needs }) {
  const box = field && el(needs ? 'input' : 'textarea', { maxlength: 500, autocomplete: 'off' }), err = el('p', { class: 'warn', role: 'alert' }), d = el('dialog', { 'aria-labelledby': 'dt' }, el('h2', { id: 'dt' }, title), el('p', {}, text), box && el('label', {}, field, box), err,
    el('div', { class: 'acts' }, el('button', { onclick: async e => { if (needs && box.value.trim().toLowerCase() !== needs.toLowerCase()) { err.textContent = 'That doesn’t match the name.'; return; } e.target.disabled = true; const done = await go(box ? box.value : ''); if (done) d.close(); else e.target.disabled = false; } }, yes), el('button', { class: 'plain', onclick: () => d.close() }, 'Go back')));
  if (box && value) box.value = value; d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}
const cancel = (c, after) => ask({ title: `Cancel ${nice(c.name)}’s call?`, text: `${day(c.starts_at)}, ${clock(c.starts_at)}. They’ll get an email saying you’re sorry, with a link to pick another time.${c.kind === 'paid' ? ' Everything they paid goes back to them.' : ''}`, field: 'Add a line from you, if you like', yes: 'Cancel the call', go: async m => { const j = await api('cancel', { token: c.token, message: m }); if (bad(j)) return false; toast(j.refunded === false ? 'Cancelled, but the refund hasn’t gone yet. We’ll keep trying. Check Payments in half an hour.' : j.mailed ? (j.refunded ? 'Cancelled and refunded. They’ve been told.' : 'Cancelled. They’ve been told.') : `Cancelled, but the email failed. Write to ${c.email} yourself.`); after(); return true; } });

/* ---- calls ---- */
function call(c, late) {
  const start = Date.parse(c.starts_at), soon = start - Date.now() < 30 * 6e4, link = `/call?t=${c.token}&h=${c.host}`;
  const mark = s => async e => { e.target.disabled = true; const j = await api('status', { id: c.id, status: s }); if (bad(j)) { e.target.disabled = false; return; } toast(s === 'done' ? 'Marked as done.' : 'Marked. They can book again.'); calls(); };
  return el('details', { class: 'call', open: !late && soon },
    el('summary', {}, el('span', { class: 'hour' }, clock(c.starts_at)), el('span', { class: 'who' }, nice(c.name)), c.question ? el('span', { class: 'ask' }, c.question) : el('span', { class: 'none' }, 'No question written'), el('span', { class: 'tag' }, late ? day(c.starts_at) : c.kind === 'birthday' ? 'Birthday gift' : c.kind === 'paid' ? 'Paid, 30 minutes' : '')),
    el('div', { class: 'open' }, el('div', { class: 'chart' }, kundli(c.chart)), el('div', {},
      c.mail_error && el('p', { class: 'warn' }, 'An email to this person failed. It’s tried again each morning, or write to them yourself.'),
      el('dl', { class: 'facts' }, el('dt', {}, 'Born'), el('dd', {}, born(c)), el('dt', {}, 'In'), el('dd', {}, c.birth_place), el('dt', {}, 'Chart'), el('dd', {}, rising(c.chart)), el('dt', {}, 'Email'), el('dd', {}, el('a', { href: 'mailto:' + c.email }, c.email))),
      note(c, 'Your notes'),
      late ? el('div', { class: 'acts' }, el('button', { onclick: mark('done') }, 'We talked'), el('button', { class: 'line', onclick: mark('no_show') }, 'They didn’t come'), c.kind === 'paid' && el('button', { class: 'line', onclick: async e => { e.target.disabled = true; const j = await api('again', { id: c.id }); if (bad(j)) { e.target.disabled = false; return; } toast(j.mailed ? 'They’ve been sent a link to pick another time.' : `The email failed. Write to ${c.email} yourself.`); calls(); } }, 'Give them another time'))
        : el('div', { class: 'acts' }, soon ? el('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener' }, 'Start this call') : el('span', { class: 'tag' }, `You can start it from ${clock(start - 18e5)}`), el('a', { class: 'btn line', href: '#person/' + c.person_id }, 'Everything about them'), start > Date.now() && el('button', { class: 'plain', onclick: () => cancel(c, calls) }, 'Cancel it')))));
}
async function calls() {
  const h = await api('home'); if (h.error) return failed(calls); if (!location.hash || location.hash === '#calls') {
    const now = Date.now(), late = h.calls.filter(c => Date.parse(c.ends_at) < now), next = h.calls.filter(c => Date.parse(c.ends_at) >= now), by = {}; next.forEach(c => (by[key(c.starts_at)] ??= []).push(c)); const today = key(now); by[today] ??= [];
    const t = h.totals;
    show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, next.length ? `${plural(next.length, 'call', 'calls')} coming up` : 'No calls yet'), el('p', { class: 'lead' }, `${plural(t.people, 'person has', 'people have')} booked so far. You’ve finished ${plural(t.done, 'call', 'calls')}, ${plural(t.no_show, 'person', 'people')} didn’t come, and ${t.letters} said yes to letters.`))),
      h.stuck.length > 0 && el('section', {}, el('h2', {}, 'These emails didn’t go'), el('p', { class: 'lead' }, 'We try again three times each morning. If it can’t wait, write to them yourself.'), h.stuck.map(s => el('p', {}, `${nice(s.name)}: `, el('a', { href: 'mailto:' + s.email }, s.email)))),
      late.length > 0 && el('section', {}, el('h2', {}, 'Did these happen?'), late.map(c => call(c, true))),
      Object.keys(by).sort().map(k => el('section', {}, el('h2', {}, near(k)), by[k].length ? by[k].map(c => call(c)) : el('p', { class: 'none lead' }, h.days_off.some(d => d.day === k) ? 'You’re closed today.' : 'Nobody has booked today.'))));
  }
}

/* ---- written readings ---- */
async function readings() {
  const j = await api('readings'); if (j.error) return failed(readings);
  show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'Written readings'), el('p', { class: 'lead' }, j.readings.length ? 'Pick a call. You write on the left, the pages fill on the right, then save it as a PDF.' : 'Once a call has begun it appears here, ready for a written reading.'))),
    el('ul', { class: 'people' }, j.readings.map(r => el('li', {}, el('a', { href: '/reading#' + r.id }, el('span', {}, el('span', { class: 'who' }, nice(r.name)), el('br'), el('span', { class: 'tag' }, r.question || 'No question written')), el('span', {}, `${day(r.starts_at)}`), el('span', { class: 'tag' }, r.status === 'sent' ? 'Sent' : r.paid_at ? `Paid. Send by ${day(Date.parse(r.paid_at) + 7 * 864e5)}` : r.status ? `Draft, ${day(r.updated_at)}` : 'Not started'))))));
}

/* ---- payments ---- */
async function payments() {
  const j = await api('payments'); if (j.error) return failed(payments); const L = j.payments, sum = L.filter(p => p.status === 'paid').reduce((n, p) => n + p.paise, 0) / 100;
  const WHY = { gone: 'the time had gone', double: 'they paid twice', cancelled: 'the call was cancelled', deleted: 'they deleted their details', asked: 'you sent it back' };
  const back = p => ask({ title: `Refund ${nice(p.name)}?`, text: `₹${p.paise / 100} goes back the way they paid, and they get an email. This can’t be undone.${p.what === 'call' && Date.parse(p.starts_at) > Date.now() ? ' Their call stays booked. To cancel it as well, use Calls.' : ''}`, yes: 'Refund all of it', go: async () => { const r = await api('refund', { id: p.id }); if (bad(r)) return false; toast(r.sent ? 'Refunded. They’ve been told.' : 'Razorpay didn’t take it just now. We’ll keep trying.'); payments(); return true; } });
  show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'Payments'), el('p', { class: 'lead' }, L.length ? `₹${sum.toLocaleString('en-IN')} received and kept, before Razorpay’s fee.` : 'Nothing yet. Payments appear here as soon as Razorpay confirms them.'))),
    L.map(p => el('section', {}, el('h2', {}, `₹${p.paise / 100}, ${nice(p.name)}`), el('p', { class: 'lead' }, `${p.what === 'call' ? '30-minute call' : 'Written reading'}. Paid ${day(p.paid_at)}. ` + (p.status === 'refunded' ? `Refunded ${day(p.refunded_at)}, because ${WHY[p.why] || 'it was cancelled'}.` : p.status === 'refunding' ? `Refund not through yet${p.error ? `: ${p.error}` : ''}. We try again every half hour.` : p.what === 'reading' ? (p.sent ? 'Sent.' : `Send it by ${day(Date.parse(p.paid_at) + 7 * 864e5)}.`) : p.starts_at ? `Call: ${day(p.starts_at)}, ${clock(p.starts_at)}.` : '')), el('p', { class: 'tag' }, `Payment number ${p.ref}`),
      el('div', { class: 'acts' }, p.what === 'reading' && p.status === 'paid' && p.booking && !p.sent && el('a', { class: 'btn', href: '/reading#' + p.booking }, 'Write it'), p.status === 'paid' && el('button', { class: 'line', onclick: () => back(p) }, 'Refund it')))));
}

/* ---- feedback ---- */
async function feedback() {
  const j = await api('feedback'); if (j.error) return failed(feedback); const L = j.feedback, n = k => L.filter(f => f.answered === k).length;
  const put = (f, show) => async e => { e.target.disabled = true; const r = await api('show', { id: f.id, show }); if (bad(r)) { e.target.disabled = false; return; } toast(show ? 'It’s on the site. The page can take five minutes to change.' : 'Taken off the site.'); feedback(); };
  show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, L.length ? 'What people said' : 'No feedback yet'), el('p', { class: 'lead' }, L.length ? `Did the call answer their question? Yes ${n('yes')}, partly ${n('partly')}, no ${n('no')}.` : 'People are asked when they leave a call. What they write lands here.'))),
    L.map(f => el('section', {}, el('h2', {}, nice(f.name)), el('p', { class: 'lead' }, `${day(f.when)}. Answered: ${{ yes: 'yes', partly: 'partly', no: 'no' }[f.answered]}.` + (f.question ? ` They asked: ${f.question}` : '')), f.words && el('p', {}, f.words),
      el('div', { class: 'acts' }, f.quote ? (f.shown ? el('button', { class: 'line', onclick: put(f, false) }, 'Take it off the site') : el('button', { onclick: put(f, true) }, 'Show it on the site')) : el('span', { class: 'tag' }, 'Just for you. They didn’t say yes to showing it.'), el('a', { class: 'btn line', href: '#person/' + f.person_id }, 'Everything about them')))));
}

/* ---- people ---- */
let find = { q: '', p: '', s: '', h: '' };
async function people() {
  const j = await api('people'); if (j.error) return failed(people);
  const list = el('ul', { class: 'people' }), count = el('p', { class: 'count', role: 'status' });
  const pick = (k, label, opts) => { const s = el('select', { onchange: () => { find[k] = s.value; draw(); } }, opts.map(([v, t]) => el('option', { value: v }, t))); s.value = find[k]; return el('label', {}, label, s); };
  const q = el('input', { type: 'search', oninput: () => { find.q = q.value; draw(); } }); q.value = find.q;
  const planet = pick('p', 'Planet', [['', 'Any'], ...Object.entries(PLANETS)]), sign = pick('s', 'In sign', [['', 'Any'], ...SIGNS.map((x, i) => [String(i + 1), x])]), house = pick('h', 'In house', [['', 'Any'], ...SIGNS.map((_, i) => [String(i + 1), nth(i + 1)])]);
  function draw() {
    const w = find.q.trim().toLowerCase(), on = find.p, pos = c => c && c[on];
    sign.lastChild.disabled = house.lastChild.disabled = !on; if (on === 'As') { house.lastChild.disabled = true; find.h = house.lastChild.value = ''; }
    const hit = j.people.filter(p => (!w || [p.name, p.email, p.question, p.job, p.relationship].some(x => x && x.toLowerCase().includes(w))) && (!on || (pos(p.chart) && (!find.s || pos(p.chart).s === +find.s) && (!find.h || pos(p.chart).h === +find.h))));
    count.textContent = !j.people.length ? '' : hit.length === j.people.length && !w ? plural(hit.length, 'person', 'people') : `${hit.length} of ${j.people.length}` + (on && (find.s || find.h) ? ` with ${on === 'As' ? '' : PLANETS[on] + ' in '}${[find.s && SIGNS[find.s - 1] + (on === 'As' ? ' rising' : ''), find.h && `the ${nth(+find.h)} house`].filter(Boolean).join(' and ')}, ${hit.filter(p => p.letters).length} of them get letters` : '');
    list.replaceChildren(...hit.map(p => el('li', {}, el('a', { href: '#person/' + p.id }, el('span', {}, el('span', { class: 'who' }, nice(p.name)), el('br'), el('span', { class: 'tag' }, [p.job, p.relationship].filter(Boolean).join(', ') || p.email)), el('span', {}, rising(p.chart), on && on !== 'As' && on !== 'Mo' && [el('br'), `${PLANETS[on]} in ${SIGNS[p.chart[on].s - 1]}, ${nth(p.chart[on].h)} house`]), el('span', { class: 'tag' }, p.last && !p.calls ? 'Cancelled' : p.last ? `${plural(p.calls, 'call', 'calls')}, ${Date.parse(p.last) > Date.now() ? 'next' : 'last'} ${fmt(p.last, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'No calls')))));
    if (!hit.length) list.append(el('li', { class: 'none lead' }, j.people.length ? 'Nobody matches that.' : 'People appear here once they book.'));
  }
  show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'People'), el('p', { class: 'lead' }, 'Find someone by name or question, or by where a planet sits in their chart.'))),
    el('div', { class: 'filter' }, el('label', { class: 'wide' }, 'Name, question or job', q), planet, sign, house, el('button', { class: 'plain', onclick: () => { find = { q: '', p: '', s: '', h: '' }; people(); } }, 'Clear')), count, list); draw();
}
const STATE = { confirmed: 'Booked', done: 'Done', no_show: 'Didn’t come', cancelled: 'Cancelled', held: 'Held' };
async function person(id) {
  const j = await api('person', { id }); if (j.error === 'unknown') return show(el('h1', {}, 'That person isn’t here.'), el('p', { class: 'lead' }, el('a', { href: '#people' }, 'Back to people'))); if (j.error) return failed(() => person(id));
  const p = j.person, c = p.calls[0], said = el('p', { class: 'saved wide', role: 'status' });
  const f = (n, label, box, v) => { box.name = n; box.value = v ?? ''; return el('label', { class: n === 'about' ? 'wide' : '' }, label, box); };
  const form = el('form', { onsubmit: async e => { e.preventDefault(); const r = await api('person_save', { id, ...Object.fromEntries(new FormData(form)) }); said.textContent = r.error ? 'Not saved. Check the number of siblings, then try again.' : 'Saved'; }, oninput: () => { said.textContent = ''; } },
    f('job', 'Work', el('input', { maxlength: 120 }), p.job), f('relationship', 'Relationship', el('select', {}, ['', 'single', 'in a relationship', 'engaged', 'married', 'separated', 'divorced', 'widowed'].map(x => el('option', { value: x }, x ? x[0].toUpperCase() + x.slice(1) : 'Not known'))), p.relationship),
    f('siblings', 'Brothers and sisters', el('input', { type: 'number', min: 0, max: 30, inputmode: 'numeric' }), p.siblings), f('about', 'Anything else to remember', el('textarea', { rows: 4, maxlength: 2000 }), p.about), el('div', { class: 'acts wide' }, el('button', {}, 'Save'), said));
  show(el('a', { class: 'back', href: '#people' }, 'All people'), el('div', { class: 'head' }, el('div', {}, el('h1', {}, nice(p.name)), el('p', { class: 'lead' }, el('a', { href: 'mailto:' + p.email }, p.email), `. First booked ${fmt(p.since, { day: 'numeric', month: 'long', year: 'numeric' })}. ${p.letters ? 'Gets your letters.' : 'Hasn’t asked for letters.'}`))),
    el('div', { class: 'person' }, el('div', { class: 'chart' }, kundli(c && c.chart), c && el('p', { class: 'lead' }, born(c), el('br'), c.birth_place, el('br'), rising(c.chart))),
      el('div', {}, el('section', {}, el('h2', {}, 'What you know'), form), el('section', {}, el('h2', {}, 'Calls'), p.calls.map(x => el('div', { class: 'past' }, el('h3', {}, `${day(x.starts_at)}, ${clock(x.starts_at)}`, el('span', { class: 'tag' }, STATE[x.status])), x.question && el('p', { class: 'ask' }, x.question), note(x, 'Notes')))),
        el('button', { class: 'plain', onclick: () => ask({ title: `Delete ${nice(p.name)}?`, text: 'Their details, charts, calls and your notes go for good, and any coming call is cancelled without an email. If they’ve paid you, only the payment record stays. This can’t be undone.', field: `Type ${p.name} to confirm`, needs: p.name, yes: 'Delete for good', go: async v => { const r = await api('forget', { id, name: v }); if (bad(r)) return false; toast('Deleted.'); location.hash = '#people'; return true; } }) }, 'Delete this person'))));
}

/* ---- times ---- */
async function times() {
  const h = await api('home'); if (h.error) return failed(times);
  const T = h.times.map(t => t.slice(0, 5)), say = t => clock(`2026-01-01T${t}:00+05:30`), off = Object.fromEntries(h.days_off.map(d => [d.day, d.note])), booked = {}; h.calls.filter(c => Date.parse(c.starts_at) > Date.now()).forEach(c => { booked[key(c.starts_at)] = (booked[key(c.starts_at)] || 0) + 1; });
  const put = async list => { const j = await api('times', { times: list }); if (j.error === 'check') return toast('Leave at least 15 minutes between calls.'); if (bad(j)) return; toast('Times changed. Calls already booked stay where they are.'); times(); };
  const box = el('input', { type: 'time', step: 300, required: true });
  const row = k => { const shut = k in off, n = booked[k] || 0; return el('div', { class: 'day' + (shut ? ' shut' : '') }, el('span', { class: 'd who' }, near(k)), el('span', { class: 'w tag' }, [n && plural(n, 'call booked', 'calls booked'), shut && (off[k] || 'Closed')].filter(Boolean).join('. ') || 'Open'), el('button', { class: 'line', 'aria-label': `${shut ? 'Open' : 'Close'} ${near(k)}`, onclick: async e => { e.target.disabled = true; const j = await api('day', { day: k, off: !shut }); if (bad(j)) { e.target.disabled = false; return; } toast(!shut && j.booked ? `Closed. ${plural(j.booked, 'person is', 'people are')} already booked, and will still come unless you cancel.` : shut ? 'Open again.' : 'Closed.'); times(); } }, shut ? 'Open it' : 'Close it')); };
  const days = [...Array(Math.max(14, h.days_ahead + 1))].map((_, i) => key(Date.now() + i * 864e5)), later = h.days_off.map(d => d.day).filter(d => !days.includes(d)), date = el('input', { type: 'date', min: days[0], required: true });
  show(el('div', { class: 'head' }, el('div', {}, el('h1', {}, 'Times'), el('p', { class: 'lead' }, `People can book up to ${h.days_ahead} days ahead. All times are India time.`))),
    el('section', {}, el('h2', {}, 'Every open day'), el('div', { class: 'chips' }, T.map(t => el('span', { class: 'chip' }, say(t), el('button', { 'aria-label': `Remove ${say(t)}`, onclick: () => (T.length === 1 ? toast('Keep at least one time. To stop bookings, close the days instead.') : put(T.filter(x => x !== t))) }, 'Remove')))),
      el('form', { class: 'add', onsubmit: e => { e.preventDefault(); put([...T, box.value]); } }, el('label', {}, 'Add a time', box), el('button', { class: 'line' }, 'Add'))),
    el('section', {}, el('h2', {}, 'Days'), days.map(row), later.map(row), el('form', { class: 'add', onsubmit: async e => { e.preventDefault(); const j = await api('day', { day: date.value, off: true }); if (bad(j)) return; toast('Closed.'); times(); } }, el('label', { class: 'later' }, 'Close a later day', date), el('button', { class: 'line' }, 'Close it'))),
    el('section', {}, el('h2', {}, 'Keep a copy'), el('p', { class: 'lead' }, 'Once a week, download everything in case the site ever loses it. The file holds people’s private details, so keep only the newest one, somewhere locked, and never email it.'), el('button', { class: 'line', onclick: async e => {
      const b = e.target; b.disabled = true; const j = await api('copy'); b.disabled = false; if (bad(j)) return;
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(j.copy, null, 1)], { type: 'application/json' })), download: `varadbidwai-copy-${key(Date.now())}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Saved. Delete the older copy.');
    } }, 'Download a copy')));
}

/* ---- getting in, getting around ---- */
const show = (...k) => main.replaceChildren(...k.flat().filter(Boolean));
const failed = again => show(el('h1', {}, 'This isn’t loading.'), el('p', { class: 'lead' }, 'Check your connection. Nothing has been lost.'), el('div', { class: 'acts' }, el('button', { onclick: again }, 'Try again')));
function door(msg) {
  $('top').hidden = true; const p = el('p', { role: 'status' }, msg || 'Type your own Gmail address and we’ll send it a sign-in link. There’s no password.'), box = el('input', { type: 'email', autocomplete: 'email', id: 'own' });
  const b = el('button', { onclick: async () => { b.disabled = true; const j = await api('link', { email: box.value }); if (j.ok) { p.textContent = 'Sent, if that was your address. Open the link from your Gmail within 15 minutes, on this device.'; b.textContent = 'Send another'; setTimeout(() => { b.disabled = false; }, 20000); } else { b.disabled = false; p.textContent = j.error === 'slow' ? 'That’s a lot of links. Wait an hour, then try again.' : 'The email didn’t go. Try again in a minute.'; } } }, 'Send me a link');
  show(el('div', { class: 'door' }, el('h1', {}, 'Varad’s desk'), p, el('label', {}, 'Your Gmail', box), b));
}
async function go() {
  const [page, id] = (location.hash.slice(1) || 'calls').split('/'); $('top').hidden = false;
  document.querySelectorAll('nav a').forEach(a => (a.hash === '#' + (page === 'person' ? 'people' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  scrollTo(0, 0); try { await ({ people, times, feedback, readings, payments, person: () => person(id) }[page] || calls)(); main.focus({ preventScroll: true }); } catch (e) { if (e.message !== 'signin') { console.error(e); failed(go); } }
}
$('out').onclick = async () => { await api('leave'); history.replaceState(null, '', '/admin'); door('You’re signed out.'); };
addEventListener('hashchange', go);
(async () => {
  const k = location.hash.slice(1);
  if (/^[0-9a-f]{64}$/.test(k)) { history.replaceState(null, '', '/admin'); const j = await api('enter', { key: k }); if (!j.ok) return door(j.error === 'link' ? 'That link has expired or was already used. Get a new one.' : 'We couldn’t sign you in just now. Try again in a minute.'); }
  go();
})();
