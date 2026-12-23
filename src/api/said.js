// the reviews shown on the home page
const { rpc, route } = require('../lib/core');
module.exports = route(['GET'], async (req, res) => { const l = await rpc('feedback_public'); res.setHeader('cache-control', 'public, max-age=300'); return res.status(200).json({ said: l.slice(0, 3), more: l.length > 3 }); });
