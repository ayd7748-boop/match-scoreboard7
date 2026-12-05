// Which device is running the live match of a program (the TV connects to it)
// GET  /api/live?site=...                      -> { peer, match, t } or { peer: null }
// POST /api/live {site, peer, match, token}    operator+ ; peer '' releases the TV
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  if (req.method === 'GET') {
    const s = L.str(req.query.site, 40);
    if (!L.SITES.includes(s)) return res.status(400).json({ error: 'site' });
    return res.status(200).json((await L.getJSON('live:' + s, null)) || { peer: null });
  }
  if (req.method === 'POST') {
    const role = L.roleOf(req, b);
    if (!L.atLeast(role, 'operator')) return res.status(401).json({ error: 'need-code' });
    if (!L.SITES.includes(b.site)) return res.status(400).json({ error: 'site' });
    const peer = L.str(b.peer, 80), match = L.str(b.match, 40);
    if (!peer) {
      // only the device that holds the TV may release it
      const cur = await L.getJSON('live:' + b.site, null);
      if (!cur || !b.match || cur.match === match) await L.redis(['DEL', 'live:' + b.site]);
      return res.status(200).json({ ok: true });
    }
    if (match && (await L.redis(['SISMEMBER', 'del:' + b.site, match]))) return res.status(200).json({ ok: true, deleted: true });
    await L.redis(['SET', 'live:' + b.site, JSON.stringify({ peer, match, t: Date.now() }), 'EX', 6 * 3600]);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'method' });
});
