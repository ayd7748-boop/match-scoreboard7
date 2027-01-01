// Man-of-the-match vote by the audience
// GET  /api/vote?site=...[&match=id]   current vote + counts (public)
// POST /api/vote {site, player, dev}   one vote per device (and at most 20 per network) while the vote is open
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const site = L.str(req.method === 'GET' ? req.query.site : b.site, 40);
  if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
  const cfg = await L.getCfg(site), v = cfg.vote;
  const count = async (id) => { const f = (await L.redis(['HGETALL', `votes:${site}:${id}`])) || [], c = {}; let total = 0; for (let i = 0; i < f.length; i += 2) { c[f[i]] = +f[i + 1] || 0; total += c[f[i]]; } return { counts: c, total }; };
  if (req.method === 'GET') {
    const id = L.str(req.query.match, 40) || (v && v.match);
    const open = !!(v && Date.parse(v.until) > Date.now());
    return res.status(200).json(Object.assign({ vote: v || null, open }, id ? await count(id) : { counts: {}, total: 0 }));
  }
  if (req.method === 'POST') {
    if (!v || !(Date.parse(v.until) > Date.now())) return res.status(409).json({ error: 'closed' });
    const player = (await L.nameMap()).full(L.str(b.player, 60).trim());
    const ok = [v.t1, v.t2].some((t) => ((cfg.teams[t] || {}).players || []).some((p) => p.name === player));
    if (!player || !ok) return res.status(400).json({ error: 'player' });
    const dev = L.str(b.dev, 40).replace(/[^a-z0-9]/gi, '');
    if (dev.length < 8) return res.status(400).json({ error: 'device' });
    if (!(await L.rateLimit(req, 'vote:' + v.match, 20, 3 * 86400))) return res.status(429).json({ error: 'too-many' });
    const first = await L.redis(['SET', `vt:${site}:${v.match}:${dev}`, player, 'NX', 'EX', 7 * 86400]);
    if (!first) return res.status(409).json(Object.assign({ error: 'already', mine: await L.redis(['GET', `vt:${site}:${v.match}:${dev}`]) }, await count(v.match)));
    await L.redis(['HINCRBY', `votes:${site}:${v.match}`, player, 1]);
    return res.status(200).json(Object.assign({ ok: true, mine: player }, await count(v.match)));
  }
  return res.status(405).json({ error: 'method' });
});
