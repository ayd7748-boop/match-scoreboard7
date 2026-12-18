// Private team lineup (planning board): only the team account and league management
// GET  /api/lineup?site=&team=
// POST /api/lineup {site, team, lineup:{form, slots:[name], cap, note, fixture}}
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req), role = L.roleOf(req, b), me = L.teamOf(role), q = req.method === 'GET' ? req.query : b;
  const site = L.str(q.site, 40), team = L.str(q.team, 40);
  if (!L.SITES.includes(site) || !team) return res.status(400).json({ error: 'bad request' });
  if (!L.atLeast(role, 'manager') && !(me && me.site === site && me.team === team)) return res.status(401).json({ error: 'need-team' });
  const key = `lineup:${site}:${team}`;
  if (req.method === 'GET') return res.status(200).json({ lineup: await L.getJSON(key, null) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const x = b.lineup || {};
  const half = (h) => ({ form: L.str((h || {}).form, 12), slots: (Array.isArray((h || {}).slots) ? h.slots : []).slice(0, 8).map((v) => L.str(v, 60)), pos: (Array.isArray((h || {}).pos) ? h.pos : []).slice(0, 8).map((v) => L.str(v, 40)),
    xy: (Array.isArray((h || {}).xy) ? h.xy : []).slice(0, 8).map((p) => Array.isArray(p) && p.length === 2 ? [Math.max(0, Math.min(100, +p[0] || 0)), Math.max(0, Math.min(100, +p[1] || 0))] : null) });
  const lu = { h1: half(x.h1), h2: half(x.h2), cap: L.str(x.cap, 60), note: L.str(x.note, 400), fixture: L.str(x.fixture, 30), t: new Date().toISOString() };
  await L.setJSON(key, lu);
  return res.status(200).json({ ok: true, lineup: lu });
});
