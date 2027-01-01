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
  try {   // a played round keeps its group duties even after its fixtures are deleted
    const ids = new Set(list.map(f => f.id)), dayOf = (d) => new Date(new Date(d).getTime() + 108e5).toISOString().slice(0, 10);
    const gone = (await L.getJSON('fixtures', [])).filter(f => f && !ids.has(f.id) && L.SITES.includes(f.site) && /المهام:/.test(f.note || '') && new Date(f.date) < new Date());
    for (const site of new Set(gone.map(f => f.site))) {
      const played = new Set((await L.finishedMatches(site)).map(m => dayOf(m.date))), cfg = await L.getCfg(site), out = Object.assign({}, cfg.duties); let ch = false;
      for (const f of gone.filter(x => x.site === site && played.has(dayOf(x.date)))) for (const p of /المهام:\s*(.*)$/.exec(f.note)[1].split(/[،,]/)) {
        const t = [f.t1, f.t2].find(n => p.trim().startsWith(n + ' ')), d = dayOf(f.date);
        if (t) { out[d] = Object.assign({}, out[d], { [t]: p.trim().slice(t.length).trim() }); ch = true; }
      }
      if (ch) await L.setJSON('cfg:' + site, Object.assign({}, cfg, { duties: out }));
    }
  } catch (e) {}
  await L.setJSON('fixtures', list);
  await L.audit(role, 'edit-fixtures', list.length + ' fixtures');
  return res.status(200).json({ ok: true, fixtures: list });
});
