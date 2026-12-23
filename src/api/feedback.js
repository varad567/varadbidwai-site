// how a call went: written by the guest, with the private link from their email
const { rpc, route, token, text, visitor } = require('../lib/core');
module.exports = route(['POST'], async (req, res, b) => {
  const t = token(b.t), words = text(b.words).slice(0, 600);
  if (!t || !['yes', 'partly', 'no'].includes(b.answered)) return res.status(400).json({ error: 'check' });
  if (!(await rpc('allow_try', { p_who: visitor(req), p_what: 'feedback', p_max: 20, p_hours: 24 }))) return res.status(429).json({ error: 'slow' });
  const r = await rpc('feedback_save', { p_token: t, p_answered: b.answered, p_words: words, p_quote: b.quote === true, p_version: '2026-12-23' });
  return r === 'ok' ? res.status(200).json({ ok: true }) : res.status(r === 'unknown' ? 404 : 409).json({ error: r });
});
