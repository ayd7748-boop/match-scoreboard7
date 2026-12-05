// GET /api/config?site=...        public roster + points + best player + fixtures of that link
// PUT /api/config {site, cfg}     manager+ (points & showPhotos: admin only)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  if (req.method === 'GET') {
    const cfg = await L.getCfg(L.str(req.query.site, 40));
    const fixtures = (await L.getJSON('fixtures', [])).filter(f => f && f.id).map(f => Object.assign(f, { tournament: L.renameLeague(f.tournament) }));
    if (!cfg.showPhotos && !L.atLeast(role, 'manager')) {
      for (const t of Object.values(cfg.teams)) (t.players || []).forEach(p => { delete p.photo; });
      (cfg.free || []).forEach(p => { delete p.photo; });
    }
    return res.status(200).json({ cfg, fixtures, role: role || null });
  }
  if (req.method === 'PUT') {
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    if (!L.SITES.includes(b.site)) return res.status(400).json({ error: 'site required' });
    const cur = await L.getCfg(b.site);
    const n = b.cfg || {};
    const teams = {};
    for (const [name, t] of Object.entries(n.teams || cur.teams)) {
      const nm = L.str(name, 40).trim(); if (!nm) continue;
      teams[nm] = {
        logo: L.str(t.logo, 40), color: L.str(t.color, 9), custom: !!t.custom,
        players: (Array.isArray(t.players) ? t.players : []).slice(0, 60).map(p => ({
          id: L.str(p.id || ('p' + Math.random().toString(36).slice(2, 9)), 20), name: L.str(p.name, 60).trim(),
          num: L.num(p.num, 99), pos: L.str(p.pos, 20), photo: L.str(p.photo, 40), from: L.str(p.from, 40),
        })).filter(p => p.name),
      };
    }
    const cleanP = (p) => ({ id: L.str(p.id || ('f' + Math.random().toString(36).slice(2, 9)), 20), name: L.str(p.name, 60).trim(), num: L.num(p.num, 99), pos: L.str(p.pos, 20), photo: L.str(p.photo, 40) });
    const free = (Array.isArray(n.free) ? n.free : (cur.free || [])).slice(0, 200).map(cleanP).filter(p => p.name);
    const next = Object.assign({}, cur, { free,
      teams, order: (Array.isArray(n.order) ? n.order : Object.keys(teams)).filter(k => teams[k]),
      best: n.best === undefined ? cur.best : (n.best ? { name: L.str(n.best.name, 60), team: L.str(n.best.team, 40), note: L.str(n.best.note, 80) } : null),
    });
    if (L.atLeast(role, 'admin')) {
      if (n.points) next.points = { w: L.num(n.points.w, 10), d: L.num(n.points.d, 10), l: L.num(n.points.l, 10) };
      if (typeof n.showPhotos === 'boolean') next.showPhotos = n.showPhotos;
    }
    await L.setJSON('cfg:' + b.site, next);
    await L.audit(role, 'edit-config', b.site + ': ' + (b.note || 'teams/players'));
    return res.status(200).json({ ok: true, cfg: next });
  }
  return res.status(405).json({ error: 'method' });
});
