// anyone can see, correct or delete what we hold about them. The way in is a one-hour link sent to the address we already have.
const crypto = require('crypto');
const { SITE, rpc, route, text, visitor, EMAIL } = require('../lib/core');
const { letters, send, recall } = require('../lib/mail');
const pay = require('../lib/pay');
const hash = v => crypto.createHash('sha256').update(v).digest('hex');
module.exports = route(['POST'], async (req, res, b) => {
  if (b.do === 'link' || b.do === 'review') {
    const email = text(b.email).toLowerCase(); if (email.length > 200 || !EMAIL.test(email)) return res.status(400).json({ error: 'check' });
    if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'details', p_max: 5, p_hours: 24 })) || !(await rpc('allow_try', { p_who: hash(email).slice(0, 32), p_what: 'details', p_max: 3, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
    // answer first, look them up after: the same words at the same speed, so nobody can test who is a client
    if (b.do === 'review') {
      req.later((async () => { const c = await rpc('last_call', { p_email: email }); if (c) await send(c.email, letters.after(c), 'review-' + c.id + '-' + new Date().toISOString().slice(0, 13)); })().catch(e => console.error('review link', e.message)));
      return res.status(200).json({ ok: true });
    }
    req.later((async () => {
      const key = crypto.randomBytes(32).toString('hex'), p = await rpc('person_link_new', { p_email: email, p_hash: hash(key) });
      if (p) await send(p.email, letters.details(p, `${SITE()}/details#${key}`), hash(key).slice(0, 40));
    })().catch(e => console.error('details link', e.message)));
    return res.status(200).json({ ok: true });
  }
  const p = typeof b.key === 'string' && /^[0-9a-f]{64}$/.test(b.key) ? await rpc('person_by_link', { p_hash: hash(b.key) }) : null;
  if (!p) return res.status(401).json({ error: 'link' });
  const log = what => rpc('log_access', { p_who: 'person', p_what: what, p_person: p.id });
  if (b.do === 'see') { await log('saw own details'); const { id, stop, calls, ...rest } = p; return res.status(200).json({ ok: true, details: { ...rest, said: await rpc('feedback_of', { p_person: p.id }), reading: await rpc('has_reading', { p_person: p.id }), calls: calls.map(({ id: _i, token: _t, ...c }) => c) } }); }
  if (b.do === 'stop') { await rpc('unsubscribe', { p_token: p.stop }); await log('stopped letters'); return res.status(200).json({ ok: true }); }
  if (b.do === 'unquote') { await rpc('feedback_hide', { p_person: p.id }); await log('took back their words'); return res.status(200).json({ ok: true }); }
  if (b.do === 'name') { const n = text(b.name); if (!n || n.length > 80 || /https?:|www\./i.test(n)) return res.status(400).json({ error: 'check' }); await rpc('person_fix', { p_id: p.id, p_name: n }); await log('corrected name'); return res.status(200).json({ ok: true }); }
  if (b.do === 'delete') {
    const back = await pay.owed(p.id, null, 'deleted'); if (back && !back.ok) return res.status(503).json({ error: 'refund' }); // money first: once they're gone there is nobody to tell
    for (const c of p.calls) if (c.status === 'confirmed' && Date.parse(c.when) > Date.now() && await rpc('cancel_booking', { p_token: c.token })) await recall(await rpc('reset_emails', { p_booking: c.id }));
    await rpc('admin_forget', { p_id: p.id }); await log('deleted own details');
    await send(process.env.VARAD_EMAIL, letters.gone(p), 'gone-' + p.id).catch(e => console.error('varad', e.message)); return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'check' });
});
