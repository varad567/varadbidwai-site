// a booking starts as a hold; it becomes real when they tap the link in their email (see manage.js)
const crypto = require('crypto');
const { rpc, route, visitor, wide, text, EMAIL, person } = require('../lib/core');
const { letters, send } = require('../lib/mail');
const Kundli = require('../../public/kundli.js'), PLACES = require('../../public/places.js');
const TERMS = '2026-12-23'; // the date at the foot of /terms; change both together
const PRIVACY = '2026-12-23'; // the date at the foot of /privacy, in all three languages
const AT = new Map(PLACES.map(p => [`${p[0]}, ${p[1]}`, p]));

// {"As":{"s":12,"h":1}, ...}: sign and house, which is what newsletters are matched on
const placements = k => Object.fromEntries(k.houses.flatMap((h, i) => h.in.map(p => [p, { s: h.sign, h: i + 1 }])));

module.exports = route(['POST'], async (req, res, b) => {
  const bad = f => res.status(400).json({ error: 'check', field: f });
  const name = text(b.name), email = text(b.email).toLowerCase(), question = text(b.question).slice(0, 200).toWellFormed();
  if (b.website) return res.status(200).json({ ok: true }); // a box people can't see; only robots fill it
  if (!name || name.length > 80 || /https?:|www\.|[a-z0-9]\.[a-z]{2,}\b/i.test(name)) return bad('name');
  if (email.length > 200 || !EMAIL.test(email)) return bad('email');
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(b.birth_date || ''), t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(b.birth_time || ''), place = AT.get(b.birth_place), at = Date.parse(b.starts_at);
  const real = d && new Date(Date.UTC(+d[1], d[2] - 1, +d[3]));
  if (!d || +d[1] < 1946 || real.getUTCMonth() !== d[2] - 1 || real > Date.now()) return bad('birth_date');
  const adult = new Date(Date.now() + 198e5); adult.setUTCFullYear(adult.getUTCFullYear() - 18);
  if (real > adult) return res.status(409).json({ error: 'young' });
  if (b.terms !== TERMS) return res.status(409).json({ error: 'terms' });
  if (b.privacy !== PRIVACY) return res.status(409).json({ error: 'privacy' });
  if (!t) return bad('birth_time');
  if (!place) return bad('birth_place');
  if (!Number.isFinite(at)) return bad('starts_at');
  if (!(await person(req, b.robot))) return res.status(403).json({ error: 'robot' });
  if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'book', p_max: 6, p_hours: 24 })) || (wide(req) && !(await rpc('allow_try', { p_who: wide(req), p_what: 'book', p_max: 40, p_hours: 24 })))
    || !(await rpc('allow_try', { p_who: crypto.createHash('sha256').update(email).digest('hex').slice(0, 32), p_what: 'confirm', p_max: 4, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
  const chart = placements(Kundli.cast(+d[1], +d[2], +d[3], +t[1], +t[2], place[2], place[3]));
  const r = await rpc('book_call', { p: { name, email, question, starts_at: new Date(at).toISOString(), birth_date: b.birth_date, birth_time: b.birth_time, birth_place: b.birth_place, lat: place[2], lng: place[3], chart, offers: b.offers === true, letters: b.letters === true, terms: TERMS, privacy: PRIVACY } });
  if (r.error) return res.status(409).json({ error: r.error });
  // nothing is booked yet. Whoever owns this address gets one email; the reply is the same whether or not we know them
  let mailed = true;
  try {
    if (r.existing) { const b = await rpc('booking_view', { p_token: r.existing }); await send(email, letters.already(b), 'already-' + b.id + '-' + new Date().toISOString().slice(0, 13)); }
    else await send(email, letters.confirm(r), 'confirm-' + r.confirm);
  } catch (e) { mailed = false; console.error('confirm mail', e.message); }
  return res.status(200).json({ ok: true, starts_at: r.starts_at, mailed });
});
