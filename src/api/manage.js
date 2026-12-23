const { rpc, route, token, visitor, text } = require('../lib/core');
const { post, recall, tellVarad } = require('../lib/mail');
const pay = require('../lib/pay');
const show = b => ({ name: b.name, status: b.status, starts_at: b.starts_at, ends_at: b.ends_at, question: b.question, kind: b.kind, again: b.again, refund: b.paid ? b.paid.status : null, buy: pay.openFor(b.email) });

module.exports = route(['GET', 'POST'], async (req, res, body) => {
  const src = req.method === 'GET' ? req.query : body, gift = token(src.gift);
  if (gift) {
    const g = await rpc('gift_view', { p_token: gift });
    if (!g) return res.status(404).json({ error: 'unknown' });
    if (req.method === 'GET') return res.status(200).json({ gift: g });
    if (!Number.isFinite(Date.parse(body.starts_at))) return res.status(400).json({ error: 'check' });
    const r = await rpc('claim_birthday', { p_token: gift, p_starts: new Date(body.starts_at).toISOString(), p_question: text(body.question).slice(0, 200).toWellFormed() });
    if (r.error) return res.status(409).json({ error: r.error });
    let mailed = false; try { mailed = await post(r.id); await tellVarad(await rpc('booking_view', { p_token: r.token }), 'new'); } catch (e) { console.error('gift mail', e.message); }
    return res.status(200).json({ ok: true, token: r.token, starts_at: r.starts_at, mailed });
  }
  const ok = token(src.ok);
  if (ok) { // the tap in their email: now it is a booking
    if (req.method === 'GET') return res.status(405).json({ error: 'method' });
    const r = await rpc('confirm_booking', { p_confirm: ok }); if (r.error) return res.status(409).json({ error: r.error });
    let mailed = true; if (!r.already) try { mailed = await post(r.id); await tellVarad(await rpc('booking_view', { p_token: r.token }), 'new'); } catch (e) { mailed = false; console.error('after booking', e.message); }
    return res.status(200).json({ ok: true, token: r.token, starts_at: r.starts_at, mailed });
  }
  const t = token(src.t); if (!t) return res.status(404).json({ error: 'unknown' });
  const b = await rpc('booking_view', { p_token: t }); if (!b) return res.status(404).json({ error: 'unknown' });
  if (req.method === 'GET') return res.status(200).json({ booking: show(b) });
  if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'change', p_max: 20, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
  if (body.do === 'cancel') {
    if (!(await rpc('cancel_booking', { p_token: t }))) return res.status(409).json({ error: 'closed' });
    try { await recall(await rpc('reset_emails', { p_booking: b.id })); await tellVarad(b, 'cancelled'); } catch (e) { console.error('cancel mail', e.message); }
    if (b.kind === 'paid') await pay.owed(null, b.id, 'cancelled').catch(e => console.error('refund', e.message)); // the sweep keeps trying if this fails
    return res.status(200).json({ ok: true });
  }
  if (body.do === 'move') {
    if (!Number.isFinite(Date.parse(body.starts_at))) return res.status(400).json({ error: 'check' });
    if (!(await rpc('allow_try', { p_who: 'b:' + b.id, p_what: 'move', p_max: 4, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
    const r = await rpc('move_booking', { p_token: t, p_starts: new Date(body.starts_at).toISOString() });
    if (r.error) return res.status(409).json({ error: r.error });
    let mailed = true;
    if (!r.same) try { await recall(await rpc('reset_emails', { p_booking: b.id })); mailed = await post(b.id, true); await tellVarad(await rpc('booking_view', { p_token: t }), 'moved'); } catch (e) { mailed = false; console.error('move mail', e.message); }
    return res.status(200).json({ ok: true, token: t, starts_at: r.starts_at, mailed });
  }
  return res.status(400).json({ error: 'check' });
});
