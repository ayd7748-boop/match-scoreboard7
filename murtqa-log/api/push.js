// Phone notifications (Web Push)
// GET    /api/push                         -> { key }  public VAPID key
// POST   /api/push {site, sub}             follow a link (goals, kick-off, full time)
// POST   /api/push {site, sub, follow|unfollow:player}   follow one player (his goals and cards)
// GET    /api/push?stats=1&site=           manager+: devices with notifications (all, staff, per team)
// DELETE /api/push?site=&endpoint=         stop
// POST   /api/push {site, test:true}       manager+: send a test to everyone following the link
// POST   /api/push {dry:true, sub}         manager+: return the encrypted request without sending (self-check)
const L = require('./_lib');
const crypto = require('crypto');
const idOf = (ep) => crypto.createHash('sha256').update(String(ep)).digest('hex').slice(0, 32);
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req), role = L.roleOf(req, b);
  if (req.method === 'GET' && req.query.stats) {   // manager+: how many devices get the notifications
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    const site = L.str(req.query.site, 40); if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
    return res.status(200).json(await L.pushStats(site));
  }
  if (req.method === 'GET') return res.status(200).json({ key: (await L.vapid()).pub });
  if (req.method === 'DELETE') {
    const site = L.str(req.query.site, 40);
    if (L.SITES.includes(site)) { const id = idOf(req.query.endpoint), me = L.teamOf(role); await L.redis(['HDEL', 'push:' + site, id]); await L.redis(['HDEL', 'spush:' + site, id]); if (me && me.site === site) await L.redis(['HDEL', `tpush:${site}:${me.team}`, id]); }
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const sub = b.sub && typeof b.sub === 'object' ? { endpoint: L.str(b.sub.endpoint, 600), keys: { p256dh: L.str((b.sub.keys || {}).p256dh, 120), auth: L.str((b.sub.keys || {}).auth, 40) } } : null;
  if (b.dry) {
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    const v = await L.vapid();
    return res.status(200).json({ body: L.b64u(L.encryptPush(sub, JSON.stringify({ title: 'test', body: 'ok' }))), auth: L.vapidAuth(v, sub.endpoint) });
  }
  const site = L.str(b.site, 40);
  if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
  if (b.test) {
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    const n = await L.notify(site, { title: '🔔 تجربة التنبيهات', body: 'التنبيهات شغالة — دوري مرتقى', url: '/#' + site + '/matches' });
    return res.status(200).json({ ok: true, sent: n, subs: Number(await L.redis(['HLEN', 'push:' + site])) || 0 });
  }
  if (!sub || !/^https:\/\//.test(sub.endpoint) || !sub.keys.p256dh || !sub.keys.auth) return res.status(400).json({ error: 'sub' });
  if (!(await L.rateLimit(req, 'push', 30, 86400))) return res.status(429).json({ error: 'too-many' });
  if (b.follow || b.unfollow) {   // follow one player: a notification for his goals and cards
    const pl = (await L.nameMap()).full(L.str(b.follow || b.unfollow, 60).trim()); if (!pl) return res.status(400).json({ error: 'player' });
    const k = `fpush:${site}:${pl}`;
    if (b.follow) await L.redis(['HSET', k, idOf(sub.endpoint), JSON.stringify(sub)]); else await L.redis(['HDEL', k, idOf(sub.endpoint)]);
    return res.status(200).json({ ok: true });
  }
  await L.redis(['HSET', 'push:' + site, idOf(sub.endpoint), JSON.stringify(sub)]);
  const me = L.teamOf(role);
  if (me && me.site === site) await L.redis(['HSET', `tpush:${site}:${me.team}`, idOf(sub.endpoint), JSON.stringify(sub)]);
  if (L.atLeast(role, 'manager')) await L.redis(['HSET', 'spush:' + site, idOf(sub.endpoint), JSON.stringify(sub)]);
  return res.status(200).json({ ok: true });
});
