const { rpc, route } = require('../lib/core');
module.exports = route(['GET'], async (req, res) => res.status(200).json({ slots: (await rpc('open_slots')).map(s => new Date(s.starts_at).toISOString()) }));
