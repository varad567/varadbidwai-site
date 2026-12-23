// each morning: birthday letters, asking how yesterday's calls went, another try for any email that failed, and forgetting people after two years.
// It runs three times so one bad moment doesn't cost anyone their birthday letter; nothing is ever sent twice.
const { env, rpc, route, same } = require('../lib/core');
const { letters, send, post } = require('../lib/mail');
const MOST = 9; // the free plan allows 50 outside calls per run; the rest go in the next run
async function morning() {
  const mailed = await post(); let gifts = 0, failed = 0;
  for (const g of (await rpc('birthdays_today')).slice(0, MOST)) {
    try { await send(g.email, letters.birthday(g), 'gift-' + g.gift_id); await rpc('gift_done', { p_id: g.gift_id }); gifts++; }
    catch (e) { failed++; console.error('gift', e.message); await rpc('gift_done', { p_id: g.gift_id, p_error: e.message.slice(0, 200) }).catch(() => {}); }
  }
  let asked = 0;
  for (const m of await rpc('after_calls', { p_limit: 5 })) {
    try { const r = await send(m.booking.email, letters.after(m.booking), m.id); await rpc('email_done', { p_id: m.id, p_provider: r.id || null }); asked++; }
    catch (e) { failed++; console.error('after', e.message); await rpc('email_done', { p_id: m.id, p_provider: null, p_error: e.message.slice(0, 200) }).catch(() => {}); }
  }
  if ((failed || !mailed) && env('VARAD_EMAIL')) await send(env('VARAD_EMAIL'), letters.trouble(), 'trouble-' + new Date().toISOString().slice(0, 10)).catch(e => console.error('trouble', e.message));
  return { mailed, gifts, asked, failed, forgotten: await rpc('forget_old'), tidied: (await rpc('tidy_privacy'), true) };
}
module.exports = route(['GET'], async (req, res) => {
  if (!env('CRON_SECRET') || !same(req.headers.authorization || '', 'Bearer ' + env('CRON_SECRET'))) return res.status(401).json({ error: 'no' });
  return res.status(200).json(await morning());
});
module.exports.morning = morning;
