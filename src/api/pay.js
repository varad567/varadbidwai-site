// buying a 30-minute call or a written reading. Prices come from the database, never from the page.
const { rpc, route, token, visitor, text } = require('../lib/core');
const pay = require('../lib/pay');
module.exports = route(['POST'], async (req, res, b) => {
  const t = token(b.t), v = t && await rpc('buy_view', { p_token: t }); if (!v) return res.status(404).json({ error: 'unknown' });
  const open = pay.openFor(v.email);
  if (b.do === 'view') { const { email, status, ...rest } = v; return res.status(200).json({ ...rest, slots: rest.slots.map(s => new Date(s).toISOString()), open, test: open && pay.TEST() }); }
  if (b.do === 'check') { // they've come back from paying, or are asking again
    const y = token(b.id) && await rpc('pay_of', { p_token: t, p_id: token(b.id) }); if (!y || !y.order) return res.status(404).json({ error: 'unknown' });
    if (!(await rpc('allow_try', { p_who: 'p:' + token(b.id), p_what: 'check', p_max: 40, p_hours: 1 }))) return res.status(429).json({ error: 'slow' });
    const r = y.status === 'created' ? await pay.settle(y.order) : { outcome: y.outcome, token: y.token };
    if (r.waiting) return res.status(200).json({ waiting: true });
    return res.status(200).json({ ok: true, outcome: r.outcome, ...(r.outcome === 'call' && r.token ? { token: r.token } : {}), mailed: r.mailed !== false });
  }
  if (b.do !== 'start') return res.status(400).json({ error: 'check' });
  if (!open) return res.status(409).json({ error: 'soon' });
  const what = b.what === 'reading' ? 'reading' : b.what === 'call' ? 'call' : null, at = Date.parse(b.starts_at);
  if (!what || (what === 'call' && !Number.isFinite(at))) return res.status(400).json({ error: 'check' });
  if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'buy', p_max: 12, p_hours: 24 })) || !(await rpc('allow_try', { p_who: 'b:' + t, p_what: 'buy', p_max: 12, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
  const s = await rpc('buy_start', { p_token: t, p_what: what, p_starts: what === 'call' ? new Date(at).toISOString() : null, p_question: what === 'call' ? text(b.question).slice(0, 200).toWellFormed() : null });
  if (s.error) return res.status(409).json({ error: s.error });
  // the price on their screen must be the price they pay
  if (Number(b.rupees) * 100 !== s.paise) { await rpc('buy_drop', { p_id: s.id }); return res.status(409).json({ error: 'price' }); }
  let o; try { o = await pay.order(s.id, s.paise, what); await rpc('buy_order', { p_id: s.id, p_order: o.id }); } catch (e) { await rpc('buy_drop', { p_id: s.id }).catch(() => {}); throw e; }
  return res.status(200).json({ ok: true, id: s.id, key: pay.KEY(), order: o.id, paise: s.paise, name: s.name, email: s.email });
});
