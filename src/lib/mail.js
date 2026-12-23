const { env, SITE, rpc, sign } = require('./core');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nice = n => (n === n.toLowerCase() ? n.replace(/(^|\s)\S/g, c => c.toUpperCase()) : n);
const when = iso => {
  const f = o => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...o }).format(new Date(iso));
  return { day: f({ weekday: 'long', day: 'numeric', month: 'long' }), time: f({ hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase(), month: Number(f({ month: 'numeric' })) };
};
const SERIF = "'IM Fell Double Pica','Iowan Old Style',Georgia,serif", SANS = "Mukta,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = '#221a18', NIGHT = '#0b1020', PAPER = '#f3e6c8', RED = '#96190f';
const P = t => `<p style="margin:0 0 18px;font:17px/1.6 ${SANS};color:${INK}">${t}</p>`;
const H = t => `<h2 style="margin:30px 0 8px;font:400 25px/1.2 ${SERIF};color:${INK}">${t}</h2>`;
const A = (t, u, c = RED) => `<a href="${u}" style="color:${c};text-decoration:underline">${t}</a>`;
const B = (t, u) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 14px"><tr><td align="center" bgcolor="#1c2136" style="background:#1c2136"><a href="${u}" style="display:block;padding:18px 20px;font:600 18px ${SANS};color:#fbeecb;text-decoration:none">${t}</a></td></tr></table>`;
// the ticket from the site, rebuilt so Gmail can draw it: torn-off stub line, big hour, wax seal
const T = (w, line) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border-top:1px solid #bda678;border-bottom:1px solid #bda678"><tr><td style="padding:20px 0 18px"><p style="margin:0;font:19px/1.3 ${SANS};color:${INK}">${w.day}</p><p style="margin:2px 0 4px;font:400 54px/1 ${SERIF};letter-spacing:-.01em;color:${INK}">${w.time}</p><p style="margin:0;font:16px/1.45 ${SANS};color:#4f4133">${line}</p></td><td width="92" align="right" valign="middle"><img src="${SITE()}/mail/seal.png" width="84" height="84" alt="" style="display:block"></td></tr></table>`;
const ASK = (q, who = 'you') => `<p style="margin:0 0 4px;font:600 16px/1.5 ${SANS};color:${INK}">What ${who} asked</p><p style="margin:0 0 10px;font:italic 23px/1.35 ${SERIF};color:${RED}">${esc(q)}</p>`;
const calendar = b => { const t = x => new Date(x).toISOString().replace(/[-:]|\.\d+/g, ''); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: 'Call with Varad Bidwai', dates: `${t(b.starts_at)}/${t(b.ends_at || Date.parse(b.starts_at) + 9e5)}`, details: `Open your call: ${SITE()}/call?t=${b.token}` })}`.replace(/&/g, '&amp;'); };
// art: a picture with its own headline drawn in ({ src, alt }), or nothing, when the title is set in type instead
function page({ title, art, peek, body, foot, signed = true }) {
  const top = art ? `<tr><td style="background:${NIGHT}"><img src="${SITE()}/${art.src}" width="600" alt="${esc(art.alt)}" style="display:block;width:100%;height:auto;border:0;font:400 38px/1.3 ${SERIF};color:#fff3d6"></td></tr>` : '';
  const head = title ? `<h1 style="margin:0 0 20px;font:400 38px/1.08 ${SERIF};letter-spacing:-.01em;color:${INK}">${esc(title)}</h1>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(title || art.alt)}</title><style>@import url('https://fonts.googleapis.com/css2?family=IM+Fell+Double+Pica:ital@0;1&family=Mukta:wght@400;600&display=swap');</style></head><body style="margin:0;padding:0;background:${NIGHT}">${peek ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(peek)}${'&#8199;&#847; '.repeat(40)}</div>` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${NIGHT}" style="background:${NIGHT}"><tr><td align="center" style="padding:0 0 30px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">${top}<tr><td bgcolor="${PAPER}" style="background:${PAPER};padding:32px 7% 34px">${head}${body}${signed ? `<img src="${SITE()}/mail/varad.png" width="150" height="55" alt="Varad" style="display:block;margin:22px 0 0 -4px;font:26px ${SERIF};color:#1c2136">` : ''}</td></tr><tr><td style="padding:20px 7% 0;font:14px/1.6 ${SANS};color:#aab0c4">${foot || `Stuck, or have a question? Just reply to this email, or write to ${A('hello@varadbidwai.com', 'mailto:hello@varadbidwai.com', '#e8d3a0')}.<br>Varad Bidwai, Gangakhed, Maharashtra`}</td></tr></table></td></tr></table></body></html>`;
}
const plain = html => html.replace(/<title>.*?<\/title>|<style>.*?<\/style>|<div style="display:none.*?<\/div>/gs, '').replace(/<img [^>]*alt="([^"]*)"[^>]*>/g, '$1\n\n').replace(/<\/td>/g, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs, '$2: $1').replace(/<br>/g, '\n').replace(/<\/(p|h1|h2)>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/ *&nbsp; */g, '\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();

const rupees = p => '₹' + p / 100, LONG = b => b.kind === 'paid', LINE = b => (LONG(b) ? 'India time. Thirty minutes, by video.' : 'India time. Fifteen minutes, by video, free.');
const letters = {
  // these two go to an address nobody has proved is theirs yet, so they repeat nothing that was typed
  confirm(b) {
    const w = when(b.starts_at);
    return { subject: `Tap to keep your time: ${w.day}, ${w.time}`, html: page({ title: 'One tap, and it’s yours.', peek: 'Your time is held for 30 minutes.', body:
      P('Someone, I hope you, picked this time on varadbidwai.com. I’m holding it for 30 minutes.') + T(w, 'India time. Fifteen minutes, by video, free.') + B('Yes, keep my time', `${SITE()}/manage?ok=${b.confirm}`), foot: 'Wasn’t you? Ignore this. Nothing is booked, and the details are deleted within a day.' }) };
  },
  already(b) {
    const w = when(b.starts_at), past = Date.parse(b.starts_at) < Date.now();
    return { subject: past ? 'You’ve had your free call' : `You already have a time: ${w.day}, ${w.time}`, html: page({ title: past ? 'You’ve had your free call.' : 'You already have a time.', peek: past ? 'The free one is once per person.' : 'Your link is inside.', body:
      past ? P('Someone tried to book a free call with this address. The free one is once per person, and we’ve had ours. If something is still on your mind, reply to this email.') : P('Someone tried to book a free call with this address, and you already have one. Here it is.') + T(w, 'India time.') + B('Open or move my call', `${SITE()}/manage?t=${b.token}`), foot: 'Wasn’t you? You can ignore this. Nothing has changed.' }) };
  },
  confirmed(b, moved) {
    const w = when(b.starts_at), name = nice(b.name), art = moved ? { src: 'mail/moved.jpg', alt: 'Your new time.' } : { src: 'mail/booked.jpg', alt: 'You’re booked.' };
    return { subject: `${moved ? 'Moved: we talk' : 'We talk'} on ${w.day}, ${w.time}`, html: page({ art, peek: LONG(b) ? 'Your private link is inside. Nothing to install.' : 'Your private link is inside. Nothing to install, nothing to pay.', body:
      P(moved ? `${esc(name)}, that’s done. Your old link still works, and here it is again.` : `${esc(name)}, I’ve kept this time for you.`) +
      T(w, LINE(b)) + B('Open my call', `${SITE()}/call?t=${b.token}`) +
      P(`The room opens ten minutes early, on your phone or laptop. There’s nothing to install.<br>${A('Add to calendar', calendar(b))} &nbsp; ${A('Move or cancel', `${SITE()}/manage?t=${b.token}`)}`) +
      (b.question ? ASK(b.question) + P('I’ll have read this, and your chart, before you arrive. We’ll start here.') : P('Bring whatever is on your mind. I’ll have your chart open when you arrive.')) +
      H('Before we talk') + P('Find a quiet corner and keep your camera on, mine will be too. Keep a second question ready, in case we finish the first one early.') + (b.paid ? H('Your receipt') + P(`${rupees(b.paid.paise)} for a 30-minute call, paid on ${when(b.paid.at).day}.<br>Payment number: ${esc(b.paid.ref)}<br>Cancel before it starts and all of it comes back. ${A('How refunds work', `${SITE()}/refunds`)}`) : '') }) };
  },
  reminder(b) {
    const w = when(b.starts_at);
    return { subject: `In an hour: we talk at ${w.time}`, html: page({ art: { src: 'mail/soon.jpg', alt: 'See you in an hour.' }, peek: 'The lamp is lit. Your link is inside.', body:
      P(`${esc(nice(b.name))}, I’ll have your chart open when you arrive.`) + T(w, 'India time. The room opens ten minutes early.') + B('Open my call', `${SITE()}/call?t=${b.token}`) +
      (b.question ? ASK(b.question) : '') + P(`${b.question ? '<br>' : ''}Something came up? ${A('Move or cancel it here', `${SITE()}/manage?t=${b.token}`)}.`) }) };
  },
  birthday(g) {
    const month = when(new Date().toISOString()).month;
    return { subject: `Happy birthday, ${nice(g.name)}`, html: page({ title: `Happy birthday, ${nice(g.name)}.`, art: { src: `img/${String(month).padStart(2, '0')}.jpg`, alt: '' }, peek: 'A prayer, and something from me, for today only.', body:
      P('Thank you for bringing me your question. I hope this year is a kind one.') +
      H('A prayer for you') + `<p style="margin:0 0 6px;font:italic 24px/1.45 ${SERIF};color:${RED}">Sarve bhavantu sukhinah,<br>sarve santu niramayah.</p>` + P('May everyone be happy. May everyone be free from illness. It’s an old one, and I’d like you to have it today.') +
      H('If you’d like to give something today') + P('Feed someone who’ll be glad of it. Put water out for the birds. Send a school the books you’ve finished with. Give it directly, in your own name. Nothing needs to come through me.') +
      H('And something from me') + P('Fifteen minutes with me, free. Choose a time <b>before midnight tonight, India time</b>. The call itself can be any open evening in the next seven days.') + B('Choose my time', `${SITE()}/manage?gift=${g.token}`) +
      P('If today is already full of people and cake, leave it. That’s a better use of a birthday.'), foot: `You’re getting this because you said yes to letters from varadbidwai.com. ${A('Stop them', `${SITE()}/manage?stop=${g.unsubscribe_token}`, '#e8d3a0')} any time.` }),
      unsubscribe: `${SITE()}/api/unsubscribe?t=${g.unsubscribe_token}` };
  },
  // the morning after a call, and when someone asks to write a review from the site
  after(b) {
    return { subject: 'How was our call?', html: page({ title: `Thank you for coming, ${nice(b.name)}.`, peek: 'Two questions, one minute.', body:
      P('I’d like to know whether the call answered your question. If it only half did, or didn’t, that helps me most.') + (b.question ? ASK(b.question) : '') + B('Tell me how it went', `${SITE()}/call?t=${b.token}&amp;say=1`) +
      P('Only I read it. If you’d like others to see it, there’s a box to tick, and it goes up with your first name.'), foot: `I send this once after a call. ${A('See or delete your details', `${SITE()}/details`, '#e8d3a0')}.` }) };
  },
  // when Varad has to cancel
  sorry(b, message) {
    const w = when(b.starts_at);
    return { subject: `I have to cancel our call on ${w.day}`, html: page({ title: 'I’m sorry, I have to cancel.', peek: LONG(b) ? 'Your money is on its way back.' : 'You can pick another time, and it’s still free.', body:
      P(`${esc(nice(b.name))}, I can’t make our call on <b>${w.day}, ${w.time}</b>.`) + (message ? P(esc(message).replace(/\n+/g, '<br>')) : '') +
      (LONG(b) ? P('I’m returning everything you paid, the way you paid it. A second email will confirm it. If you’d still like to talk, pick a new time here.') + B('See open times', `${SITE()}/buy?t=${b.token}`) : P('Your free call is still yours. Choose any open time and I’ll be there.') + B('Choose another time', SITE()))  }) };
  },
  // money: a reading bought, a refund sent, and a second chance at a missed call
  bought(y) { return { subject: 'Your written reading is on its way', html: page({ title: `Thank you, ${nice(y.name)}.`, peek: 'It will reach you within seven days.', body:
    P(`I’ll write your three months myself and send the PDF to this address by <b>${when(Date.parse(y.at) + 7 * 864e5).day}</b>. If it isn’t here by then, you get your money back.`) + P('Has anything about your birth details changed, or is there something you’d like me to look at? Reply to this email before I start.') +
    H('Your receipt') + P(`${rupees(y.paise)} for a three-month written reading, paid on ${when(y.at).day}.<br>Payment number: ${esc(y.ref)}<br>Change your mind before I send it and all of it comes back. ${A('How refunds work', `${SITE()}/refunds`)}`) }) }; },
  refunded(y) { const why = { gone: 'Your payment came through after that time had gone back on sale, and someone else has it now. I’m sorry about that.', double: 'You’d already paid for this reading, so the second payment is going back.' }[y.why] || '';
    return { subject: `Your ${rupees(y.paise)} is on its way back`, html: page({ title: `${rupees(y.paise)} is on its way back.`, peek: 'Banks can take a few days to show it.', body: (why ? P(why) : '') + P(`I’ve returned the full ${rupees(y.paise)}, the way you paid. Your bank may take five to seven working days to show it.<br>Payment number: ${esc(y.ref)}`) + (y.why === 'gone' && y.token ? B('Pick another time', `${SITE()}/buy?t=${y.token}`) : '') }) }; },
  again(b) { return { subject: 'Pick another time for our call', html: page({ title: 'Let’s find another time.', peek: 'There’s nothing more to pay.', body: P(`${esc(nice(b.name))}, we missed each other. Your thirty minutes are still paid for, so choose any open time.`) + B('Pick another time', `${SITE()}/manage?t=${b.token}`) }) }; },
  money(y) { const what = y.what === 'call' ? '30-minute call' : 'written reading', back = y.say === 'refunded'; return { subject: `${back ? 'Refunded' : 'Paid'}: ${rupees(y.paise)}, ${nice(y.name)}`, html: page({ title: back ? `${rupees(y.paise)} went back.` : `${rupees(y.paise)} for a written reading.`, signed: false, peek: nice(y.name), body: P(`${esc(nice(y.name))} (${esc(y.email)}), ${what}.<br>Payment number: ${esc(y.ref)}`) + (back ? '' : P(`Send it by <b>${when(Date.parse(y.at) + 7 * 864e5).day}</b>.`) + B('Write it now', `${SITE()}/reading#${y.booking}`)), foot: 'All payments are on your desk, under Payments.' }) }; },
  details(p, link) { return { subject: 'Your details', html: page({ title: 'Here’s your private link.', signed: false, peek: 'It works for one hour.', body: P(`${esc(nice(p.name))}, this opens a page with everything I hold about you. You can correct it, stop my letters or delete it all. It works for one hour.`) + B('See my details', link), foot: 'Didn’t ask for this? Ignore it. Nobody can see your details without this email.' }) }; },
  signIn(link) { return { subject: 'Your link to the admin page', html: page({ title: 'Open your desk.', signed: false, peek: 'Works once, for 15 minutes.', body: P('This link works once, for the next 15 minutes.') + B('Sign me in', link), foot: 'Didn’t ask for this? Ignore it. Nobody can get in without this email.' }) }; },
  trouble() { return { subject: 'Some emails didn’t go today', html: page({ title: 'Some emails didn’t go.', signed: false, peek: 'Your desk shows who is waiting.', body: P('We’ll try again at the next morning run. Your desk shows whose booking email is still waiting, in case you’d like to write to them yourself.') + B('Open your desk', `${SITE()}/admin`), foot: 'You get this at most once a day.' }) }; },
  gone(p) { return { subject: 'Someone deleted their details', html: page({ title: 'Please clear your mailbox.', signed: false, peek: 'Within seven days.', body: P(`<b>${esc(p.name)}</b> (${esc(p.email)}) deleted their details from the site. Search Gmail for that address, delete the booking emails and empty the bin within seven days. Then delete this one.`), foot: 'The site has already removed everything it held.' }) }; },
  // for Varad's own inbox: plain and quick to read, no artwork
  forVarad(b, kind) {
    const w = when(b.starts_at), title = { new: 'New call', paid: 'New paid call', moved: 'Call moved', cancelled: 'Call cancelled' }[kind], born = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(b.birth_date)), row = (k, v) => `<tr><td valign="top" width="84" style="padding:7px 0;font:15px/1.45 ${SANS};color:#6b5a45">${k}</td><td style="padding:7px 0;font:16px/1.45 ${SANS};color:${INK}">${v}</td></tr>`;
    return { subject: `${title}: ${nice(b.name)}, ${w.day}, ${w.time}`, html: page({ title: `${title}: ${nice(b.name)}`, peek: `${w.day}, ${w.time}`, signed: false, body:
      T(w, b.kind === 'birthday' ? 'Birthday gift call' : LONG(b) ? `Paid, thirty minutes${b.paid ? ', ' + rupees(b.paid.paise) : ''}` : 'Free fifteen minutes') + (b.question ? ASK(b.question, 'they') : '') +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 22px">${row('Born', `${born}, ${esc(String(b.birth_time).slice(0, 5))}<br>${esc(b.birth_place)}`)}${row('Email', A(esc(b.email), 'mailto:' + esc(b.email)))}</table>` +
      (kind === 'cancelled' ? '' : B('Start this call', `${SITE()}/call?t=${b.token}&amp;h=${sign('host', b.id)}`)), foot: kind === 'cancelled' ? 'The time is open again on your site.' : 'Only you should use that button. Please don’t forward this email.' }) };
  },
};

async function resend(path, body, idem) {
  const r = await fetch('https://api.resend.com' + path, { method: 'POST', headers: { authorization: 'Bearer ' + env('RESEND_API_KEY'), 'content-type': 'application/json', ...(idem ? { 'idempotency-key': idem } : {}) }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('mail ' + r.status + ' ' + (j.message || ''));
  return j;
}
const send = (to, l, idem, at) => resend('/emails', { from: env('MAIL_FROM'), to: [to], ...(env('VARAD_EMAIL') ? { reply_to: 'hello@varadbidwai.com' } : {}), subject: l.subject, html: l.html, text: plain(l.html), ...(at ? { scheduled_at: at } : {}), ...(l.unsubscribe ? { headers: { 'List-Unsubscribe': `<${l.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) }, idem);

// sends whatever is waiting for one booking (or for everyone); reminders are handed over now and held by Resend until their hour
async function post(bookingId, moved) {
  let ok = true;
  // the morning run stops at 8, to stay inside the free plan's 50 outside calls; the rest go in the next run
  for (const m of (await rpc('take_emails', { p_booking: bookingId || null })).slice(0, bookingId ? 9 : 8)) {
    try {
      const later = m.kind === 'reminder' && Date.parse(m.due_at) > Date.now() + 60e3;
      const r = await send(m.booking.email, letters[m.kind](m.booking, moved), `${m.id}`, later ? new Date(m.due_at).toISOString() : null);
      await rpc('email_done', { p_id: m.id, p_provider: r.id || null });
    } catch (e) { ok = false; console.error(m.kind, e.message); await rpc('email_done', { p_id: m.id, p_provider: null, p_error: e.message.slice(0, 200) }).catch(() => {}); }
  }
  return ok;
}
const recall = async ids => { for (const id of ids || []) await resend(`/emails/${id}/cancel`).catch(e => console.error('recall', e.message)); };
const tellVarad = (b, kind) => (env('VARAD_EMAIL') ? send(env('VARAD_EMAIL'), letters.forVarad(b, kind), `${b.id}-${kind}-${b.starts_at}`).catch(e => console.error('varad', e.message)) : null);
module.exports = { plain, letters, send, post, recall, tellVarad, when, nice };
