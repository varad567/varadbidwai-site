const { env, SITE, rpc, sign } = require('./core');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = n => (n === n.toLowerCase() ? n.replace(/(^|\s)\S/g, c => c.toUpperCase()) : n);
const when = iso => {
  const f = o => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...o }).format(new Date(iso));
  return { day: f({ weekday: 'long', day: 'numeric', month: 'long' }), time: f({ hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase(), month: Number(f({ month: 'numeric' })) };
};
const SERIF = "'IM Fell Double Pica',Georgia,serif", SANS = "Mukta,'Helvetica Neue',Arial,sans-serif";
const P = t => `<p style="margin:0 0 16px;font:17px/1.6 ${SANS};color:#221a18">${t}</p>`;
const H = t => `<h2 style="margin:28px 0 10px;font:400 24px/1.2 ${SERIF};color:#221a18">${t}</h2>`;
const B = (t, u) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 26px"><tr><td style="background:#1c2136"><a href="${u}" style="display:inline-block;padding:15px 28px;font:600 17px ${SANS};color:#f6ead0;text-decoration:none">${t}</a></td></tr></table>`;
const A = (t, u) => `<a href="${u}" style="color:#96190f">${t}</a>`;
function page(title, body, month, foot) {
  const art = month ? `<tr><td><img src="${SITE()}/img/${String(month).padStart(2, '0')}.jpg" width="600" alt="" style="display:block;width:100%;height:auto"></td></tr>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head><body style="margin:0;background:#e6d8ba"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#f4e8cf">${art}<tr><td style="padding:30px 7% 36px"><h1 style="margin:0 0 18px;font:400 36px/1.1 ${SERIF};color:#221a18">${esc(title)}</h1>${body}<p style="margin:26px 0 0;font:24px ${SERIF};color:#1c2136">Varad</p>${foot ? `<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #cdb993;font:13px/1.5 ${SANS};color:#5a4836">${foot}</p>` : ''}</td></tr></table></td></tr></table></body></html>`;
}
const plain = html => html.replace(/<title>.*?<\/title>/s, '').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs, '$2: $1').replace(/<br>/g, '\n').replace(/<\/(p|h1|h2)>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();

const letters = {
  confirmed(b) {
    const w = when(b.starts_at), u = `${SITE()}/call?t=${b.token}`, m = `${SITE()}/manage?t=${b.token}`;
    return { subject: `Your call is on ${w.day}, ${w.time}`, html: page(`You’re booked, ${nice(b.name)}.`,
      P(`<b>${w.day}, ${w.time} India time.</b><br>Fifteen minutes with me, by video. It’s free.`) +
      (b.question ? P(`You asked: <i>${esc(b.question)}</i><br>I’ll read it before we talk, so we can start there.`) : P('Bring whatever is on your mind. We’ll start wherever you want to.')) +
      P('When it’s time, open this link on your phone or laptop. There’s nothing to install. It opens ten minutes early.') + B('Open my call', u) +
      P(`Can’t make it? ${A('Move or cancel it here', m)}, so someone else can have the time.`), w.month) };
  },
  reminder(b) {
    const w = when(b.starts_at);
    return { subject: `In an hour: your call at ${w.time}`, html: page('See you in an hour.',
      P(`We’re talking at <b>${w.time} India time</b>. Find somewhere quiet, and keep a little water near you.`) + B('Open my call', `${SITE()}/call?t=${b.token}`) +
      P(`Something came up? ${A('Move or cancel it here', `${SITE()}/manage?t=${b.token}`)}.`)) };
  },
  birthday(g) {
    const month = when(new Date().toISOString()).month;
    return { subject: `Happy birthday, ${nice(g.name)}`, html: page(`Happy birthday, ${nice(g.name)}.`,
      P('Thank you for bringing me your question. I hope this year is a kind one.') +
      H('A prayer for you') + `<p style="margin:0 0 6px;font:21px/1.5 ${SERIF};color:#96190f">Sarve bhavantu sukhinah,<br>sarve santu niramayah.</p>` + P('May everyone be happy. May everyone be free from illness. It’s an old one, and I’d like you to have it today.') +
      H('If you’d like to give something today') + P('Feed someone who’ll be glad of it. Put water out for the birds. Send a school the books you’ve finished with. Give it directly, in your own name. Nothing needs to come through me.') +
      H('And something from me') + P('Fifteen minutes with me, free. Choose a time <b>before midnight tonight, India time</b>. The call itself can be any open evening in the next seven days.') + B('Choose my time', `${SITE()}/manage?gift=${g.token}`) +
      P('If today is already full of people and cake, leave it. That’s a better use of a birthday.'), month, `You’re getting this because you said yes to letters from varadbidwai.com. ${A('Stop them', `${SITE()}/manage?stop=${g.unsubscribe_token}`)} any time.`),
      unsubscribe: `${SITE()}/api/unsubscribe?t=${g.unsubscribe_token}` };
  },
  forVarad(b, kind) {
    const w = when(b.starts_at), title = { new: 'New call', moved: 'Call moved', cancelled: 'Call cancelled' }[kind];
    return { subject: `${title}: ${nice(b.name)}, ${w.day}, ${w.time}`, html: page(`${title}.`,
      P(`<b>${esc(nice(b.name))}</b><br>${w.day}, ${w.time}${b.kind === 'birthday' ? '<br>Birthday gift call' : ''}`) + (b.question ? P(`Asks: <i>${esc(b.question)}</i>`) : '') +
      P(`Born ${esc(b.birth_date)}, ${esc(String(b.birth_time).slice(0, 5))}, ${esc(b.birth_place)}<br>${esc(b.email)}`) +
      (kind === 'cancelled' ? '' : B('Start this call', `${SITE()}/call?t=${b.token}&h=${sign('host', b.id)}`) + P('Only you should use this button. Please don’t forward this email.'))) };
  },
};

async function resend(path, body, idem) {
  const r = await fetch('https://api.resend.com' + path, { method: 'POST', headers: { authorization: 'Bearer ' + env('RESEND_API_KEY'), 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('mail ' + r.status + ' ' + (j.message || ''));
  return j;
}
const send = (to, l, idem, at) => resend('/emails', { from: env('MAIL_FROM'), to: [to], ...(env('VARAD_EMAIL') ? { reply_to: env('VARAD_EMAIL') } : {}), subject: l.subject, html: l.html, text: plain(l.html), ...(at ? { scheduled_at: at } : {}), ...(l.unsubscribe ? { headers: { 'List-Unsubscribe': `<${l.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) }, idem);

// sends whatever is waiting for one booking (or for everyone); reminders are handed over now and held by Resend until their hour
async function post(bookingId) {
  let ok = true;
  // the morning run stops at 8, to stay inside the free plan's 50 outside calls; the rest go in the next run
  for (const m of (await rpc('take_emails', { p_booking: bookingId || null })).slice(0, bookingId ? 9 : 8)) {
    try {
      const later = m.kind === 'reminder' && Date.parse(m.due_at) > Date.now() + 60e3;
      const r = await send(m.booking.email, letters[m.kind](m.booking), `${m.id}`, later ? new Date(m.due_at).toISOString() : null);
      await rpc('email_done', { p_id: m.id, p_provider: r.id || null });
    } catch (e) { ok = false; console.error(m.kind, e.message); await rpc('email_done', { p_id: m.id, p_provider: null, p_error: e.message.slice(0, 200) }).catch(() => {}); }
  }
  return ok;
}
const recall = async ids => { for (const id of ids || []) await resend(`/emails/${id}/cancel`).catch(e => console.error('recall', e.message)); };
const tellVarad = (b, kind) => (env('VARAD_EMAIL') ? send(env('VARAD_EMAIL'), letters.forVarad(b, kind), `${b.id}-${kind}-${b.starts_at}`).catch(e => console.error('varad', e.message)) : null);
module.exports = { letters, send, post, recall, tellVarad, when, nice };
