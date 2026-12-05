// PUT /api/fixtures {fixtures:[...]}  manager+   (GET is part of /api/config)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  if (req.method !== 'PUT') return res.status(405).json({ error: 'method' });
  if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
  const list = (Array.isArray(b.fixtures) ? b.fixtures : []).slice(0, 200).map(f => ({
    id: L.str(f.id || ('f' + Date.now() + Math.random().toString(36).slice(2, 5)), 30), site: L.SITES.includes(f.site) ? f.site : '',
    date: L.str(f.date, 30), noTime: !!f.noTime, t1: L.str(f.t1, 40), t2: L.str(f.t2, 40), tournament: L.str(f.tournament, 80), program: L.str(f.program, 40), venue: L.str(f.venue, 60), note: L.str(f.note, 120),
  })).filter(f => f.t1 && f.t2 && f.date);
  await L.setJSON('fixtures', list);
  await L.audit(role, 'edit-fixtures', list.length + ' fixtures');
  return res.status(200).json({ ok: true, fixtures: list });
});
