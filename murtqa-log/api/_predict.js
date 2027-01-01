// Audience score predictions
// GET  /api/predict?site=               members only: open fixtures (+ how people predicted), my predictions, leaderboard
// POST /api/predict {site, fixture, s1, s2}   an accepted member account: one prediction per match (can be changed until kick-off)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req), q = req.method === 'GET' ? req.query : b;
  const site = L.str(q.site, 40); if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
  const role = L.roleOf(req, b), uid = L.userOf(role), acc = uid ? await L.userAcc(uid) : null;
  if (!(await L.member(role))) return res.status(401).json({ error: 'need-member' });
  const dev = acc && acc.st === 'ok' ? 'u:' + acc.id : '-';   // the key of this person's predictions
  const fx = (await L.getJSON('fixtures', [])).filter((f) => f && f.id && (!f.site || f.site === site));
  const flat = (await L.redis(['HGETALL', 'm:' + site])) || [], ms = [];
  for (let i = 1; i < flat.length; i += 2) { try { ms.push(JSON.parse(flat[i])); } catch (e) {} }
  const played = (id) => ms.find((m) => m.fixture === id);
  const open = (f) => !played(f.id) && Date.parse(f.date) > Date.now();
  const all = async (id) => { const h = (await L.redis(['HGETALL', `pred:${site}:${id}`])) || [], o = {}; for (let i = 0; i < h.length; i += 2) { try { o[h[i]] = JSON.parse(h[i + 1]); } catch (e) {} } return o; };
  if (req.method === 'POST') {
    const f = fx.find((x) => x.id === L.str(b.fixture, 30));
    if (!f || !open(f)) return res.status(409).json({ error: 'closed' });
    if (dev === '-') return res.status(401).json({ error: 'need-account' });
    const name = acc.kind === 'player' ? acc.player : acc.name, s1 = L.num(b.s1, 30), s2 = L.num(b.s2, 30);
    if (!(await L.rateLimit(req, 'pred', 40, 86400))) return res.status(429).json({ error: 'too-many' });
    await L.redis(['HSET', `pred:${site}:${f.id}`, dev, JSON.stringify({ name, s1, s2, t: new Date().toISOString() })]);
    await L.redis(['SADD', 'predf:' + site, f.id]);
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  const ids = (await L.redis(['SMEMBERS', 'predf:' + site])) || [];
  const board = {}, mine = {}, upcoming = [];
  for (const id of ids) {
    const P = await all(id), m = played(id);
    if (P[dev]) mine[id] = P[dev];
    if (m && m.status === 'finished') {
      const r = Math.sign(m.s1 - m.s2);
      Object.entries(P).forEach(([d, p]) => { const x = board[d] || (board[d] = { name: p.name, pts: 0, exact: 0, n: 0, me: d === dev }); x.name = p.name; x.n++;
        if (p.s1 === m.s1 && p.s2 === m.s2) { x.pts += 3; x.exact++; } else if (Math.sign(p.s1 - p.s2) === r) x.pts += 1; });
    }
  }
  for (const f of fx.filter(open).sort((a, c) => String(a.date).localeCompare(String(c.date))).slice(0, 6)) {
    const P = Object.values(await all(f.id)), n = P.length;
    const w1 = P.filter((p) => p.s1 > p.s2).length, d = P.filter((p) => p.s1 === p.s2).length;
    upcoming.push({ id: f.id, t1: f.t1, t2: f.t2, date: f.date, n, w1, d, w2: n - w1 - d });
    if (!mine[f.id]) { const p = (await all(f.id))[dev]; if (p) mine[f.id] = p; }
  }
  const top = Object.values(board).sort((a, c) => c.pts - a.pts || c.exact - a.exact).slice(0, 50);
  // the best predictors of each match day (the last 4 weeks)
  const W = {};
  for (const id of ids) { const m = played(id); if (!m || m.status !== 'finished') continue; const day = L.rDay(Date.parse(m.date)), r = Math.sign(m.s1 - m.s2), P = await all(id);
    Object.entries(P).forEach(([d, p]) => { const w = W[day] || (W[day] = {}), x = w[d] || (w[d] = { name: p.name, pts: 0, exact: 0, n: 0, me: d === dev }); x.n++;
      if (p.s1 === m.s1 && p.s2 === m.s2) { x.pts += 3; x.exact++; } else if (Math.sign(p.s1 - p.s2) === r) x.pts += 1; }); }
  const weeks = Object.keys(W).sort().reverse().slice(0, 4).map((day) => ({ day, top: Object.values(W[day]).filter((x) => x.pts > 0).sort((a, c) => c.pts - a.pts || c.exact - a.exact).slice(0, 3) }));
  return res.status(200).json({ upcoming, mine, board: top, weeks });
});
