// once each morning: birthday letters, another try for any email that failed, and forgetting people after two years
const { env, rpc, route, same } = require('../lib/core');
const { letters, send, post } = require('../lib/mail');
module.exports = route(['GET'], async (req, res) => {
  if (!env('CRON_SECRET') || !same(req.headers.authorization || '', 'Bearer ' + env('CRON_SECRET'))) return res.status(401).json({ error: 'no' });
  const mailed = await post(); let gifts = 0, failed = 0;
  for (const g of await rpc('birthdays_today')) {
    try { await send(g.email, letters.birthday(g), 'gift-' + g.gift_id); await rpc('gift_done', { p_id: g.gift_id }); gifts++; }
    catch (e) { failed++; console.error('gift', e.message); await rpc('gift_done', { p_id: g.gift_id, p_error: e.message.slice(0, 200) }).catch(() => {}); }
  }
  const forgotten = await rpc('forget_old');
  return res.status(200).json({ mailed, gifts, failed, forgotten });
});
