const { rpc, route, token } = require('../lib/core');
const h = route(['POST'], async (req, res, body) => {
  const t = token(body.t) || token(req.query.t);
  return res.status(200).json({ ok: t ? await rpc('unsubscribe', { p_token: t }) : false });
});
// mail apps press this button from their own servers, so it can't insist on our own page
module.exports = (req, res) => { req.oneClick = true; return h(req, res); };
