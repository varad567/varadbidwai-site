// the public page of people's own words. Written on the server so search engines can read it.
import core from './lib/core.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const month = d => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'long', year: 'numeric' }).format(new Date(d));
export default async () => {
  let list = null; try { list = await core.rpc('feedback_public'); } catch (e) { console.error('said', e.message); }
  const body = list === null ? '<p>This page isn’t opening. Try again in a few minutes.</p>'
    : list.length ? '<p>Written by people after their call, and shown with their yes. These are a selection, not every response, and not a rating. I don’t change a word, and nobody is paid or given anything for them.</p>' + list.map(q => `<figure><blockquote class="hand">${esc(q.words).replace(/\n+/g, '<br>')}</blockquote><figcaption>${esc(q.name)}, ${month(q.when)}</figcaption></figure>`).join('')
    : '<p>No reviews yet. I’ve only just opened. After your call, you can tell me what you thought. Nothing goes up without your yes.</p>';
  return new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${list && list.length ? '' : '<meta name="robots" content="noindex">'}
<title>What people said | Varad Bidwai</title><meta name="description" content="What people wrote after a call with Varad Bidwai, in their own words.">
<link rel="canonical" href="https://varadbidwai.com/said"><link rel="icon" href="/favicon.png"><link rel="stylesheet" href="/pages.css">
</head>
<body>
<header><a href="/">Varad Bidwai</a></header>
<main class="sheet">
<h1>What people said</h1>
${body}
<h2 id="write">Had a call with me?</h2>
<form id="rf" novalidate><label for="re">The email you booked with</label><input type="email" id="re" autocomplete="email" maxlength="200"><button>Send me the review link</button><p id="rs" class="small" role="status"></p></form>
<p><a href="/">Ask your question</a></p>
<p class="foot"><a href="/about">About</a><a href="/pricing">Prices</a><a href="/said">Reviews</a><a href="/birth-time">Birth time check</a><a href="/contact">Contact</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refunds">Refunds</a></p>
</main>
<script src="/review.js"></script>
</body>
</html>`, { status: list === null ? 503 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': list === null ? 'no-store' : 'public, max-age=300', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
};
