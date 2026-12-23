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
// typed text: strings only, no control characters or broken emoji, which the database refuses
const text = v => (typeof v === 'string' ? v : '').toWellFormed().replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
// one home or phone holds a whole block of the newer long addresses, so count the block (its first four groups)
const block = ip => { if (!ip.includes(':')) return ip; const [a, b] = ip.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; return [...l, ...Array(ip.includes('::') ? Math.max(0, 8 - l.length - r.length) : 0).fill('0'), ...r].slice(0, 4).map(g => parseInt(g, 16).toString(16)).join(':'); };
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/; // letters and marks a real address uses; nothing that could smuggle in a second one
const wide = req => { const ip = String(req.headers['x-real-ip'] || ''); return ip.includes(':') ? 'wide:' + crypto.createHmac('sha256', env('CRON_SECRET')).update(block(ip).split(':').slice(0, 3).join(':')).digest('hex').slice(0, 32) : null; };
// Cloudflare's check that a person, not a script, pressed the button. Off until its key is saved.
// A clear "no" stops the booking; if the check itself is down, the other limits still hold, so real people aren't shut out.
async function person(req, token) {
  const secret = env('TURNSTILE_SECRET'); if (!secret) return true;
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret, response: token, remoteip: req.headers['x-real-ip'] || undefined }), signal: AbortSignal.timeout(5000) });
    const j = await r.json(); if (!j.success && (j['error-codes'] || []).some(e => /secret|internal/.test(e))) { console.error('robot check', j['error-codes'].join()); return true; }
    return j.success === true && j.action === 'book';
  } catch (e) { console.error('robot check', e.message); return true; }
}
const visitor = req => crypto.createHmac('sha256', env('CRON_SECRET')).update(block(String(req.headers['x-real-ip'] || 'unknown'))).digest('hex').slice(0, 32);

// wraps a function: right method, same site only, small bodies, no stack traces to the public
const route = (methods, fn) => async (req, res) => {
  res.setHeader('cache-control', 'no-store');
  if (!methods.includes(req.method)) { res.setHeader('allow', methods.join(', ')); return res.status(405).json({ error: 'method' }); }
  try {
    if (req.method === 'POST' && req.headers.origin && !req.oneClick) {
      if (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host) return res.status(403).json({ error: 'origin' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    return await fn(req, res, body);
  } catch (e) {
    console.error(req.url && req.url.split('?')[0], e.message);
    return res.status(503).json({ error: 'down' });
  }
};
module.exports = { env, SITE, rpc, token, sign, same, visitor, text, block, wide, EMAIL, person, route };
