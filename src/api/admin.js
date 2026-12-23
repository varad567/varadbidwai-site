// Varad's panel. Signing in: a one-time link goes to his own inbox and nowhere else; the browser then keeps a random key for 14 days. Signing out ends every session everywhere.
const crypto = require('crypto');
const { env, SITE, rpc, route, sign, same, token, text, visitor } = require('../lib/core');
const { letters, send, recall } = require('../lib/mail');
const pay = require('../lib/pay');
const DAYS = 14, COOKIE = '__Host-desk', hash = v => crypto.createHash('sha256').update(v).digest('hex');
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
const session = req => { const m = new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.cookie || ''); return m && hash(m[1]); };
const signedIn = async req => { const h = session(req); return !!h && (await rpc('admin_session_ok', { p_hash: h })); };
const withLink = c => ({ ...c, host: sign('host', c.id) });
const KIN = ['', 'single', 'in a relationship', 'engaged', 'married', 'separated', 'divorced', 'widowed'];

const act = {
  home: async () => { const h = await rpc('admin_home'); return { ...h, calls: h.calls.map(withLink), stuck: await rpc('admin_stuck') }; },
  copy: async () => ({ copy: await rpc('admin_copy') }),
  feedback: async () => ({ feedback: await rpc('admin_feedback') }),
  show: async b => { const t = token(b.id); return t ? rpc('admin_show', { p_booking: t, p_show: b.show === true }) : false; },
  readings: async () => ({ readings: await rpc('admin_readings') }),
  reading: async b => { const t = token(b.id), r = t && await rpc('reading_get', { p_booking: t }); return r ? { reading: r } : null; },
  reading_save: async b => { const t = token(b.id), c = b.content; return t && c && typeof c === 'object' && !Array.isArray(c) ? rpc('reading_save', { p_booking: t, p_content: JSON.parse(JSON.stringify(c, (k, v) => (typeof v === 'string' ? text(v).slice(0, 3000) : v))), p_sent: b.sent === true }) : false; },
  payments: async () => ({ payments: await rpc('admin_payments') }),
  refund: async b => { const t = token(b.id), ok = t && await pay.refund(t, 'asked'); return t ? { sent: !!ok } : null; },
  again: async b => { const t = token(b.id) && await rpc('admin_again', { p_booking: b.id }); if (!t) return false; const c = await rpc('booking_view', { p_token: t }); let mailed = true; try { await send(c.email, letters.again(c), `${c.id}-again-${c.starts_at}`); } catch (e) { mailed = false; console.error('again', e.message); } return { mailed }; },
  people: async () => ({ people: await rpc('admin_people') }),
  person: async b => { const p = token(b.id) && await rpc('admin_person', { p_id: b.id }); return p ? { person: { ...p, calls: p.calls.map(withLink) } } : null; },
  person_save: async b => {
    const s = String(b.siblings ?? '').trim(), p = { job: text(b.job).slice(0, 120), relationship: String(b.relationship || ''), siblings: s, about: text(b.about).slice(0, 2000) };
    if (!KIN.includes(p.relationship) || (s && !(/^\d{1,2}$/.test(s) && Number(s) <= 30))) return false;
    return token(b.id) ? rpc('admin_save_person', { p_id: b.id, p }) : null;
  },
  note: async b => (token(b.id) ? rpc('admin_save_note', { p_booking: b.id, p_notes: text(b.notes).slice(0, 5000) }) : null),
  status: async b => (token(b.id) ? rpc('admin_set_status', { p_booking: b.id, p_status: String(b.status) }) : null),
  day: async b => (/^20\d\d-\d\d-\d\d$/.test(b.day) && Number.isFinite(Date.parse(b.day)) ? rpc('admin_day', { p_day: b.day, p_off: b.off === true, p_note: text(b.note).slice(0, 80) }) : false),
  times: async b => (Array.isArray(b.times) && b.times.length && b.times.every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ? rpc('admin_times', { p_times: b.times }) : false),
  // the guest always hears about it from Varad, not from silence
  cancel: async b => {
    const c = token(b.token) && await rpc('booking_view', { p_token: b.token }); if (!c) return null;
    if (!(await rpc('cancel_booking', { p_token: c.token }))) return false;
    let mailed = false;
    try { await recall(await rpc('reset_emails', { p_booking: c.id })); await send(c.email, letters.sorry(c, text(b.message).slice(0, 500)), `${c.id}-sorry`); mailed = true; } catch (e) { console.error('sorry mail', e.message); }
    const back = c.kind === 'paid' ? await pay.owed(null, c.id, 'cancelled').catch(() => ({ ok: false })) : null;
    return { mailed, ...(back ? { refunded: back.ok } : {}) };
  },
  forget: async b => {
    const p = token(b.id) && await rpc('admin_person', { p_id: b.id }); if (!p) return null;
    if (text(b.name).toLowerCase() !== p.name.toLowerCase()) return false;
    for (const c of p.calls) if (c.status === 'confirmed' && Date.parse(c.starts_at) > Date.now() && await rpc('cancel_booking', { p_token: c.token })) await recall(await rpc('reset_emails', { p_booking: c.id }));
    const back = await pay.owed(b.id, null, 'deleted'); if (back && !back.ok) return false; // money goes back before the record of who they are does
    return rpc('admin_forget', { p_id: b.id });
  },
};

module.exports = route(['POST'], async (req, res, b) => {
  if (!req.headers.origin) return res.status(403).json({ error: 'origin' }); // browsers always say where a request came from
  if (b.do === 'link') {
    // he types his own address first, so strangers can't fill his inbox or use up the day's links; a wrong one gets the same answer
    if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'admin', p_max: 5, p_hours: 1 }))) return res.status(429).json({ error: 'slow' });
    if (!same(hash(text(b.email).toLowerCase()), hash(env('VARAD_EMAIL').toLowerCase()))) return res.status(200).json({ ok: true });
    if (!(await rpc('allow_try', { p_who: 'varad', p_what: 'admin', p_max: 30, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
    const key = crypto.randomBytes(32).toString('hex'); await rpc('admin_link_new', { p_hash: hash(key) });
    await send(env('VARAD_EMAIL'), letters.signIn(`${SITE()}/admin#${key}`), hash(key).slice(0, 40));
    return res.status(200).json({ ok: true });
  }
  if (b.do === 'enter') {
    if (!/^[0-9a-f]{64}$/.test(b.key) || !(await rpc('admin_link_use', { p_hash: hash(b.key) }))) return res.status(401).json({ error: 'link' });
    const v = crypto.randomBytes(32).toString('hex'); await rpc('admin_session_new', { p_hash: hash(v), p_days: DAYS });
    res.setHeader('set-cookie', cookie(v, DAYS * 86400)); await rpc('log_access', { p_who: 'varad', p_what: 'signed in' }); return res.status(200).json({ ok: true });
  }
  if (b.do === 'leave') { if (await signedIn(req)) await rpc('admin_sessions_end'); res.setHeader('set-cookie', cookie('', 0)); return res.status(200).json({ ok: true }); }
  if (!(await signedIn(req))) return res.status(401).json({ error: 'signin' });
  if (typeof b.do !== 'string' || !Object.hasOwn(act, b.do)) return res.status(400).json({ error: 'check' });
  // a year's record of every time client details are opened or changed
  await rpc('log_access', { p_who: 'varad', p_what: b.do, p_person: ['person', 'person_save', 'forget'].includes(b.do) ? token(b.id) : null });
  const r = await act[b.do](b);
  if (r === null) return res.status(404).json({ error: 'unknown' });
  if (r === false) return res.status(409).json({ error: 'check' });
  return res.status(200).json(r === true ? { ok: true } : { ok: true, ...r });
});
