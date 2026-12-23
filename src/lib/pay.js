// Razorpay. The browser saying "paid" counts for nothing: every answer comes from asking Razorpay about the order itself.
const { env, rpc } = require('./core');
const { letters, send, post, tellVarad } = require('./mail');
const KEY = () => env('RAZORPAY_KEY_ID'), TEST = () => KEY().startsWith('rzp_test_');
// Test keys work for Varad's own address only, or anyone could "pay" with a pretend card. Real keys also need PAYMENTS=on.
const openFor = email => !!KEY() && !!env('RAZORPAY_KEY_SECRET') && (TEST() ? email === env('VARAD_EMAIL').toLowerCase() : KEY().startsWith('rzp_live_') && env('PAYMENTS') === 'on');
async function rz(path, body) {
  const r = await fetch('https://api.razorpay.com/v1' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Basic ' + Buffer.from(KEY() + ':' + env('RAZORPAY_KEY_SECRET')).toString('base64'), 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('razorpay ' + r.status + ' ' + ((j.error && j.error.description) || '').slice(0, 150)); return j;
}
const order = (id, paise, what) => rz('/orders', { amount: paise, currency: 'INR', receipt: id, notes: { what } });

async function settle(orderId) {
  const list = (await rz(`/orders/${encodeURIComponent(orderId)}/payments`)).items || [];
  let p = list.find(x => x.status === 'captured');
  if (!p && (p = list.find(x => x.status === 'authorized'))) p = await rz(`/payments/${p.id}/capture`, { amount: p.amount, currency: 'INR' });
  if (!p || p.status !== 'captured' || p.currency !== 'INR') return { waiting: true };
  const r = await rpc('pay_settle', { p_order: orderId, p_payment: p.id, p_paise: p.amount });
  if (!r) return { waiting: true };
  if (r.error) { console.error('settle', r.error, r.id || ''); return { waiting: true }; }
  if (r.already) return r;
  try {
    if (r.outcome === 'call') { r.mailed = await post(r.booking); await tellVarad(await rpc('booking_view', { p_token: r.token }), 'paid'); }
    else if (r.outcome === 'reading') await tell(r.id);
    else await refund(r.id, r.outcome);
  } catch (e) { r.mailed = false; console.error('after paying', e.message); }
  return r;
}
// the letter about a reading or a refund; the same one is never sent twice
async function tell(id) {
  const y = await rpc('pay_letter', { p_id: id }); if (!y) return;
  await send(y.email, y.say === 'refunded' ? letters.refunded(y) : letters.bought(y), `${id}-${y.say}`);
  if (env('VARAD_EMAIL')) await send(env('VARAD_EMAIL'), letters.money(y), `${id}-${y.say}-v`).catch(e => console.error('varad', e.message));
  await rpc('pay_told', { p_id: id, p_say: y.say });
}
// always the full amount, the way they paid. Razorpay is asked first, so a retry can't pay twice
async function refund(id, why) {
  const y = await rpc('refund_start', { p_id: id, p_why: why }); if (!y) return false;
  try {
    const p = await rz('/payments/' + y.payment); let done = p.amount_refunded >= y.paise ? 'earlier' : null;
    if (!done) done = (await rz(`/payments/${y.payment}/refund`, { amount: y.paise, notes: { why } })).id;
    await rpc('refund_done', { p_id: id, p_refund: done === 'earlier' ? null : done });
  } catch (e) { console.error('refund', e.message); await rpc('refund_done', { p_id: id, p_refund: null, p_error: e.message.slice(0, 200) }); return false; }
  await tell(id).catch(e => console.error('refund letter', e.message)); return true;
}
// everything someone is owed for one call, or for all of it; true when nothing is left waiting
async function owed(person, booking, why) { let ok = true, n = 0; for (const id of await rpc('refund_owed', { p_person: person, p_booking: booking })) { n++; ok = (await refund(id, why)) && ok; } return n ? { ok } : null; }
// every five minutes: people who paid and closed the page, refunds and letters that didn't go
async function sweep() {
  if (!KEY() || !env('RAZORPAY_KEY_SECRET')) return null;
  const w = await rpc('pay_sweep'), safe = async (n, f) => { try { await f(); } catch (e) { console.error('sweep', n, e.message); } };
  for (const o of w.check) await safe('check', () => settle(o));
  for (const id of w.refund) await safe('refund', () => refund(id, 'retry'));
  for (const id of w.tell) await safe('tell', () => tell(id));
  if (w.mail) await safe('mail', () => post());
  return { checked: w.check.length, refunds: w.refund.length, letters: w.tell.length };
}
module.exports = { KEY, TEST, openFor, order, settle, refund, owed, sweep };
