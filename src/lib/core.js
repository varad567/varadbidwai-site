// shared by every function in /api
const crypto = require('crypto');
const env = k => process.env[k] || '';
const SITE = () => (env('SITE_URL') || 'https://varadbidwai.com').replace(/\/$/, '');

async function rpc(name, args = {}) {
  const key = env('SUPABASE_SECRET_KEY'), headers = { apikey: key, 'content-type': 'application/json' };
  if (key.startsWith('eyJ')) headers.authorization = 'Bearer ' + key; // older style of key
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(9000) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${name} ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token = v => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null);
const sign = (what, id) => crypto.createHmac('sha256', env('CRON_SECRET')).update(what + ':' + id).digest('hex').slice(0, 40);
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const visitor = req => crypto.createHmac('sha256', env('CRON_SECRET')).update(String(req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown')).digest('hex').slice(0, 32);

// wraps a function: right method, same site only, small bodies, no stack traces to the public
const route = (methods, fn) => async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (!methods.includes(req.method)) { res.setHeader('allow', methods.join(', ')); return res.status(405).json({ error: 'method' }); }
  try {
    if (req.method === 'POST' && req.headers.origin && !req.oneClick) {
      const host = new URL(req.headers.origin).host;
      if (host !== req.headers.host) return res.status(403).json({ error: 'origin' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    return await fn(req, res, body);
  } catch (e) {
    console.error(req.url && req.url.split('?')[0], e.message);
    return res.status(503).json({ error: 'down' });
  }
};
module.exports = { env, SITE, rpc, token, sign, same, visitor, route };
