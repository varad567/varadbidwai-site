// opens the video room ten minutes before the call; the guest link and Varad's link lead to the same room
const { env, rpc, route, token, sign, same } = require('../lib/core');
const { nice } = require('../lib/mail');
const daily = async (path, body) => {
  const r = await fetch('https://api.daily.co/v1' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + env('DAILY_API_KEY'), 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error('video ' + r.status + ' ' + (j.info || j.error || '')); e.status = r.status; e.info = String(j.info || ''); throw e; } return j;
};
module.exports = route(['POST'], async (req, res, body) => {
  const t = token(body.t), b = t && (await rpc('booking_view', { p_token: t }));
  if (!b) return res.status(404).json({ error: 'unknown' });
  if (b.status === 'cancelled') return res.status(409).json({ error: 'cancelled' });
  if (b.status === 'held') return res.status(409).json({ error: 'held' });
  const host = !!body.h && same(body.h, sign('host', b.id)), start = Date.parse(b.starts_at), end = Date.parse(b.ends_at), now = Date.now();
  const info = { name: nice(b.name), starts_at: b.starts_at, ends_at: b.ends_at, question: b.question, host, ...(host ? { chart: b.chart } : {}) };
  if (now < start - (host ? 30 : 10) * 60e3) return res.status(200).json({ ...info, early: true });
  if (now > end + 60 * 60e3) return res.status(200).json({ ...info, over: true });
  const name = `call-${b.id}-${Math.floor(start / 60e3)}`, // a moved call gets a fresh room, so an old closing time can't end it
     exp = Math.floor(end / 1000) + 3600; // an hour spare: nobody is cut off mid-sentence
  let room;
  try { room = await daily('/rooms', { name, privacy: 'private', properties: { exp, max_participants: 2, enable_chat: false, enable_screenshare: false, enable_knocking: false, enable_prejoin_ui: true, start_video_off: false, enable_people_ui: false, enable_pip_ui: true, enable_noise_cancellation_ui: true, geo: 'ap-south-1', eject_at_room_exp: true } }); }
  catch (e) { if (e.status === 400 && /exists/i.test(e.info)) room = await daily('/rooms/' + name); else throw e; }
  const k = await daily('/meeting-tokens', { properties: { room_name: name, exp, is_owner: host, user_name: host ? 'Varad' : nice(b.name) } });
  if (b.room !== name) await rpc('set_room', { p_id: b.id, p_room: name });
  return res.status(200).json({ ...info, chart: b.chart, url: room.url, key: k.token });
});
