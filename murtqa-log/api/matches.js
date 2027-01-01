// GET    /api/matches?site=...                 public list (full log only for manager+)
// GET    /api/matches                          counts per site
// POST   /api/matches {site, match, token}     from the 4 sites (operator+)
// PUT    /api/matches {site, match}            admin edit / manual add (manager+)
// DELETE /api/matches?site=&id=                manager+ (or legacy x-pin)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  if (req.method === 'GET') {
    if (req.query.health) return res.status(200).json({ ok: true, db: true, pin: !!process.env.DELETE_PIN });
    const site = L.str(req.query.site, 40);
    if (!L.SITES.includes(site)) {
      const counts = {};
      for (const s of L.SITES) counts[s] = Number(await L.redis(['HLEN', 'm:' + s])) || 0;
      return res.status(200).json({ counts });
    }
    if (site === 'match-scoreboard7') await L.addResults7();
    const flat = (await L.redis(['HGETALL', 'm:' + site])) || [];
    const priv = L.atLeast(role, 'manager');
    const list = [];
    for (let i = 1; i < flat.length; i += 2) {
      try { const m = JSON.parse(flat[i]); m.tournament = L.renameLeague(m.tournament); if (!priv) { m.logCount = (m.log || []).length; delete m.log; } list.push(m); } catch (e) {}
    }
    list.sort((a, b2) => String(b2.date).localeCompare(String(a.date)));
    return res.status(200).json({ site, matches: list, private: priv });
  }
  if (req.method === 'POST' || req.method === 'PUT') {
    const admin = req.method === 'PUT';
    if (!L.atLeast(role, admin ? 'manager' : 'operator')) return res.status(401).json({ error: 'need-code' });
    if (!L.SITES.includes(b.site) || !b.match) return res.status(400).json({ error: 'bad request' });
    const m = await L.fullNames(L.cleanMatch(b.match));
    if (!m.id) m.id = 'a' + Date.now();
    const key = 'm:' + b.site;
    if (!admin && (await L.redis(['SISMEMBER', 'del:' + b.site, m.id]))) return res.status(200).json({ ok: true, deleted: true });
    if (admin) await L.redis(['SREM', 'del:' + b.site, m.id]);
    const prev = await L.redis(['HGET', key, m.id]);
    let p = null; try { p = prev ? JSON.parse(prev) : null; } catch (e) {}
    if (!admin) {
      if (p && p.edited) return res.status(200).json({ ok: true, kept: 'edited-by-admin' }); // admin edits win over late site updates
      if (p && p.status === 'finished' && m.status === 'live') m.status = 'finished';
    } else {
      m.edited = true;
      if (p && (!b.match.log || !b.match.log.length)) m.log = p.log || [];
      if (!p) m.manual = true;
    }
    const raw = JSON.stringify(m);
    if (raw.length > 250000) return res.status(413).json({ error: 'too large' });
    await L.redis(['HSET', key, m.id, raw]);
    if (!admin) {   // phone notifications for people following this link
      const vs = `${m.t1} ${m.s1} - ${m.s2} ${m.t2}`, url = '/#' + b.site + '/matches';
      let n = null;
      if (m.status === 'finished' && (!p || p.status !== 'finished')) n = { title: '🏁 انتهت المباراة', body: vs, url };
      else if (m.status === 'live' && p && m.s1 + m.s2 > (p.s1 || 0) + (p.s2 || 0)) { const g = (m.events || []).filter((e) => e.type === 'goal').pop(); n = { title: '⚽ هدف' + (g && g.teamName ? ' لـ ' + g.teamName : '') + '!', body: (g && g.player ? g.player + ' — ' : '') + vs, url }; }
      else if (m.status === 'live' && !p) n = { title: '🟢 بدأت المباراة', body: `${m.t1} × ${m.t2}`, url };
      if (n) { n.tag = m.id; await L.notify(b.site, n); }
      try {   // followers of a player: his new goals and cards
        const cnt = (x) => { const o = {}; ((x && x.events) || []).forEach((e) => { if (!e.player) return; const t = e.type === 'card' ? (e.star ? 'star' : '') : e.type; if (!['goal', 'yellow', 'red', 'blue', 'star'].includes(t)) return; const k = t + '|' + e.player; o[k] = (o[k] || 0) + 1; }); return o; };
        const A = cnt(m), Bp = cnt(p), TX = { goal: ['⚽', 'سجّل هدف!'], yellow: ['🟨', 'أخذ كرت أصفر'], red: ['🟥', 'أخذ كرت أحمر'], blue: ['🟦', 'أخذ كرت أزرق'], star: ['⭐', 'صار اللاعب المميز'] };
        for (const [k, c] of Object.entries(A)) if (c > (Bp[k] || 0)) { const t = k.split('|')[0], pl = k.slice(t.length + 1); await L.notifyFollow(b.site, pl, { title: `${TX[t][0]} ${pl} ${TX[t][1]}`, body: vs, url, tag: 'f-' + m.id + '-' + k + '-' + c }); }
      } catch (e) {}
    }
    if (m.status === 'finished') { try { await L.redis(['DEL', 'tick:' + b.site]); await L.tick(b.site); } catch (e) {} }   // the round summary goes out right after the last match
    if (admin) await L.audit(role, p ? 'edit-match' : 'add-match', `${b.site}: ${m.t1} ${m.s1}-${m.s2} ${m.t2}`);
    return res.status(200).json({ ok: true, id: m.id });
  }
  if (req.method === 'DELETE') {
    let ok = L.atLeast(role, 'manager');
    if (!ok && req.headers['x-pin']) {
      if (!(await L.rateLimit(req, 'auth', 12, 600))) return res.status(429).json({ error: 'too-many-attempts' });
      const r = await L.roleForCode(req.headers['x-pin']); ok = L.atLeast(r, 'manager');
      if (!ok) return res.status(401).json({ error: 'wrong-pin' });
    }
    if (!ok) return res.status(401).json({ error: 'need-code' });
    const site = L.str(req.query.site, 40), id = L.str(req.query.id, 40);
    if (!L.SITES.includes(site) || !id) return res.status(400).json({ error: 'bad request' });
    const prev = await L.redis(['HGET', 'm:' + site, id]);
    await L.redis(['HDEL', 'm:' + site, id]);
    await L.redis(['SADD', 'del:' + site, id]);
    const live = await L.getJSON('live:' + site, null);
    if (live && live.match === id) await L.redis(['DEL', 'live:' + site]);  // the TV goes back to waiting
    if (prev) { await L.redis(['LPUSH', 'trash', JSON.stringify({ site, t: Date.now(), m: JSON.parse(prev) })]); await L.redis(['LTRIM', 'trash', 0, 99]); }
    await L.audit(role || 'manager', 'delete-match', `${site}: ${id}`);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'method' });
});
