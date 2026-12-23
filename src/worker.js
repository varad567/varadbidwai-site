// Cloudflare runs this for /api/* and /said only; everything in /public is served directly
import slots from './api/slots.js';
import book from './api/book.js';
import manage from './api/manage.js';
import room from './api/room.js';
import unsubscribe from './api/unsubscribe.js';
import cron from './api/cron.js';
import admin from './api/admin.js';
import details from './api/details.js';
import pay from './api/pay.js';
import money from './lib/pay.js';
import feedback from './api/feedback.js';
import said from './said.js';
import saidList from './api/said.js';
import Kundli from '../public/kundli.js';
import mail from './lib/mail.js';
// The free plan gives each request 10 ms of thinking. The first chart and the first letter are the slow ones,
// so do one of each while the worker is starting, before anyone is waiting.
Kundli.cast(2000, 1, 1, 12, 0, 19, 76.75);
{ const b = { id: 'x', token: 'x', name: 'x', email: 'x', starts_at: '2026-12-24T12:30:00Z', birth_date: '2000-01-01', birth_time: '12:00', birth_place: 'x', question: 'x' }; mail.letters.confirmed(b); mail.letters.reminder(b); }
const API = { slots, book, manage, room, unsubscribe, cron, admin, details, feedback, pay, said: saidList };
const no = (status, error) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), name = url.pathname.replace(/^\/api\//, '');
    if (url.pathname === '/said' && (request.method === 'GET' || request.method === 'HEAD')) return said();
    if (!url.pathname.startsWith('/api/') || !Object.hasOwn(API, name)) return no(404, 'unknown');
    const most = name === 'admin' ? 90000 : 20000; // Varad's own desk sends whole readings
    if (Number(request.headers.get('content-length')) > most) return no(413, 'big');
    const text = request.method === 'POST' ? await request.text() : '';
    if (text.length > most) return no(413, 'big');
    let body = {}; try { body = JSON.parse(text || '{}'); } catch { /* mail apps send a form here, not JSON */ }

    const headers = Object.fromEntries(request.headers);
    headers.host = url.host;
    // only Cloudflare's own word for who is calling; visitors can type the other headers themselves
    headers['x-real-ip'] = request.headers.get('cf-connecting-ip') || ''; delete headers['x-forwarded-for'];
    const req = { method: request.method, url: url.pathname, headers, query: Object.fromEntries(url.searchParams), body, later: p => ctx.waitUntil(p) };

    const out = new Headers({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); let status = 200, answer = null;
    const res = { setHeader(k, v) { out.set(k, v); }, status(s) { status = s; return res; }, json(j) { out.set('content-type', 'application/json; charset=utf-8'); answer = JSON.stringify(j); return res; } };
    await API[name](req, res);
    return new Response(answer, { status, headers: out });
  },
  // the times are in wrangler.jsonc: every five minutes for payments, three times a morning for letters
  async scheduled(event) { if (event.cron === '*/5 * * * *') { const r = await money.sweep(); if (r && (r.checked || r.refunds || r.letters)) console.log(JSON.stringify(r)); } else console.log(JSON.stringify(await cron.morning())); },
};
