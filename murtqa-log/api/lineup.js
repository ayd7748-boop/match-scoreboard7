// Team lineups (planning board)
// GET  /api/lineup?site=&team=                 the team account or management: the saved lineup (+ locked flag)
// GET  /api/lineup?site=&fixture=  (or &t1=&t2=)  both teams' lineups of a match — public once locked (10 min before kick-off)
// POST /api/lineup {site, team, lineup:{h1,h2,cap,note,fixture}}   team account (until lock) or management
const L = require('./_lib');
const LOCK = 10 * 60e3;
const lockAt = (f) => Date.parse(f.date) + (f.noTime ? 12 * 3600e3 : -LOCK);
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req), role = L.roleOf(req, b), me = L.teamOf(role), q = req.method === 'GET' ? req.query : b;
  const site = L.str(q.site, 40);
  if (!L.SITES.includes(site)) return res.status(400).json({ error: 'bad request' });
  const now = Date.now(), fixtures = (await L.getJSON('fixtures', [])).filter((f) => f && f.id && (!f.site || f.site === site));
  const resolve = (team, fid) => {
    const f = fid && fixtures.find((x) => x.id === fid && (x.t1 === team || x.t2 === team));
    if (f) return f;
    return fixtures.filter((x) => (x.t1 === team || x.t2 === team) && lockAt(x) > now).sort((x, y) => String(x.date).localeCompare(String(y.date)))[0] || null;
  };
  const snap = async (f, team) => {
    let s = await L.getJSON(`lux:${f.id}:${team}`, null);
    if (!s) { const cur = await L.getJSON(`lineup:${site}:${team}`, null); if (cur && cur.fixture === f.id) { s = cur; if (now >= lockAt(f)) await L.setJSON(`lux:${f.id}:${team}`, s); } }
    return s;
  };

  if (req.method === 'GET' && (q.fixture || (q.t1 && q.t2))) {
    let f = null;
    if (q.fixture) f = fixtures.find((x) => x.id === L.str(q.fixture, 30));
    else {
      const t1 = L.str(q.t1, 40), t2 = L.str(q.t2, 40);
      f = fixtures.filter((x) => ((x.t1 === t1 && x.t2 === t2) || (x.t1 === t2 && x.t2 === t1)) && Math.abs(Date.parse(x.date) - now) < 8 * 3600e3)
        .sort((x, y) => Math.abs(Date.parse(x.date) - now) - Math.abs(Date.parse(y.date) - now))[0];
    }
    if (!f) return res.status(404).json({ error: 'no-fixture' });
    if (now < lockAt(f) && !L.atLeast(role, 'operator')) return res.status(403).json({ error: 'not-yet', at: new Date(lockAt(f)).toISOString() });
    const lineups = {};
    for (const t of [f.t1, f.t2]) lineups[t] = await snap(f, t);
    return res.status(200).json({ fixture: f, lineups });
  }

  const team = L.str(q.team, 40);
  if (!team) return res.status(400).json({ error: 'bad request' });
  if (!L.atLeast(role, 'manager') && !(me && me.site === site && me.team === team)) return res.status(401).json({ error: 'need-team' });
  const key = `lineup:${site}:${team}`;
  if (req.method === 'GET') {
    const lu = await L.getJSON(key, null), f = lu && lu.fixture && fixtures.find((x) => x.id === lu.fixture);
    return res.status(200).json({ lineup: lu, locked: !!(f && now >= lockAt(f)), lockAt: f ? new Date(lockAt(f)).toISOString() : '' });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const x = b.lineup || {}, f = resolve(team, L.str(x.fixture, 30));
  if (f && now >= lockAt(f) && !L.atLeast(role, 'manager')) return res.status(409).json({ error: 'locked' });
  if (!L.atLeast(role, 'manager') && ((await L.getCfg(site)).game || {}).luStaff) return res.status(409).json({ error: 'staff-lineup' });   // the staff set the lineups themselves
  const old = await L.getJSON(key, null);
  if (old && old.fixture && (!f || old.fixture !== f.id)) { const of = fixtures.find((y) => y.id === old.fixture); if (of && now >= lockAt(of) && !(await L.getJSON(`lux:${of.id}:${team}`, null))) await L.setJSON(`lux:${of.id}:${team}`, old); }
  const half = (h) => ({ form: L.str((h || {}).form, 12), slots: (Array.isArray((h || {}).slots) ? h.slots : []).slice(0, 8).map((v) => L.str(v, 60)),
    pos: (Array.isArray((h || {}).pos) ? h.pos : []).slice(0, 8).map((v) => L.str(v, 40)),
    xy: (Array.isArray((h || {}).xy) ? h.xy : []).slice(0, 8).map((p) => Array.isArray(p) && p.length === 2 ? [Math.max(0, Math.min(100, +p[0] || 0)), Math.max(0, Math.min(100, +p[1] || 0))] : null) });
  const lu = { h1: half(x.h1), h2: half(x.h2), cap: L.str(x.cap, 60), note: L.str(x.note, 400), fixture: f ? f.id : '', t: new Date().toISOString() };
  await L.setJSON(key, lu);
  if (f && now >= lockAt(f)) await L.setJSON(`lux:${f.id}:${team}`, lu);
  return res.status(200).json({ ok: true, lineup: lu, locked: false });
});
