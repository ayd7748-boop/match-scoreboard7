// POST /api/auth {code} -> {role, token, exp}
// POST /api/auth {op:'signup', site, kind:'player'|'other', player | name+rel, user, pass}   a new member account (waits for the admin)
// POST /api/auth {op:'ulogin', user, pass} -> {role:'user|<id>', token, exp, user}            a member logs in (accepted accounts only)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const pub = (a) => ({ id: a.id, kind: a.kind, name: a.kind === 'player' ? a.player : a.name, team: a.team || '', site: a.site || '', rel: a.rel || '', user: a.user });
  if (req.method === 'GET') { const r = L.roleOf(req), a = await L.userAcc(L.userOf(r)); return res.status(200).json({ role: r || null, user: a && a.st === 'ok' ? pub(a) : null }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = L.body(req);
  if (b.op === 'ai') return require('./_ai')(req, res, b);   // the assistant
  if (b.op === 'signup') {
    if (!(await L.rateLimit(req, 'signup', 6, 3600))) return res.status(429).json({ error: 'too-many' });
    const user = L.str(b.user, 40).trim().toLowerCase(), pass = String(b.pass || ''), site = L.str(b.site, 40), kind = b.kind === 'player' ? 'player' : 'other';
    if (!/^[a-z0-9_\u0621-\u064a]{3,20}$/.test(user)) return res.status(400).json({ error: 'user' });
    if (pass.length < 6 || pass.length > 60) return res.status(400).json({ error: 'pass' });
    if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
    const acc = { id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, site, user, st: 'wait', t: new Date().toISOString() };
    if (kind === 'player') {
      const M = await L.nameMap(), player = M.full(L.str(b.player, 60).trim()), cfg = await L.getCfg(site);
      const team = Object.keys(cfg.teams || {}).find((t) => !cfg.teams[t].custom && (cfg.teams[t].players || []).some((p) => p.name === player));
      if (!team) return res.status(400).json({ error: 'player' });
      if ((await L.userAccounts()).some((a) => a.kind === 'player' && a.player === player && a.st !== 'no')) return res.status(409).json({ error: 'player-taken' });
      Object.assign(acc, { player, team });
    } else {
      const name = L.str(b.name, 40).trim(), rel = L.str(b.rel, 30).trim();
      if (name.length < 3 || name.split(/\s+/).length < 2) return res.status(400).json({ error: 'name' });
      if (rel.length < 2) return res.status(400).json({ error: 'rel' });
      Object.assign(acc, { name, rel });
    }
    if (!(await L.redis(['HSETNX', 'uname', user, acc.id]))) return res.status(409).json({ error: 'user-taken' });
    acc.h = L.passHash(acc.id, pass);
    await L.redis(['HSET', 'uacc', acc.id, JSON.stringify(acc)]);
    await L.audit('visitor', 'signup', `${kind === 'player' ? acc.player + ' (' + acc.team + ')' : acc.name + ' — ' + acc.rel}`);
    await L.notifyStaff(site, { title: '👤 طلب حساب جديد', body: `${kind === 'player' ? acc.player + ' — ' + acc.team : acc.name + ' — ' + acc.rel} ينتظر موافقتك`, url: '/#' + site + '/admin' });
    return res.status(200).json({ ok: true, pending: true });
  }
  if (b.op === 'upass') {   // a member changes their password (required after a temporary one)
    const a = await L.userAcc(L.userOf(L.roleOf(req, b)));
    if (!a || a.st !== 'ok') return res.status(401).json({ error: 'need-member' });
    if (!(await L.rateLimit(req, 'upass', 10, 600))) return res.status(429).json({ error: 'too-many-attempts' });
    if (a.h !== L.passHash(a.id, String(b.old || ''))) return res.status(401).json({ error: 'wrong-pass' });
    const pass = String(b.pass || ''); if (pass.length < 6 || pass.length > 60) return res.status(400).json({ error: 'pass' });
    a.h = L.passHash(a.id, pass); delete a.tmp; await L.redis(['HSET', 'uacc', a.id, JSON.stringify(a)]);
    return res.status(200).json({ ok: true });
  }
  if (b.op === 'ulogin') {
    if (!(await L.rateLimit(req, 'ulogin', 12, 600))) return res.status(429).json({ error: 'too-many-attempts' });
    const id = await L.redis(['HGET', 'uname', L.str(b.user, 40).trim().toLowerCase()]), a = await L.userAcc(id);
    if (!a || a.h !== L.passHash(a.id, String(b.pass || ''))) return res.status(401).json({ error: 'wrong-pass' });
    if (a.st === 'wait') return res.status(403).json({ error: 'pending' });
    if (a.st !== 'ok') return res.status(403).json({ error: 'rejected' });
    const r = 'user|' + a.id, days = 60; res.ownName = true;   // the member's own full name
    return res.status(200).json({ role: r, token: L.sign(r, days * 24), exp: Date.now() + days * 864e5, user: pub(a), tmp: !!a.tmp });
  }
  if (!(await L.rateLimit(req, 'auth', 12, 600))) return res.status(429).json({ error: 'too-many-attempts' });
  const role = await L.roleForCode(b.code);
  if (!role) {
    const acc = await L.teamForCode(b.code);
    if (!acc) return res.status(401).json({ error: 'wrong-code' });
    const tr = 'team|' + acc.site + '|' + acc.team;
    await L.audit(tr, 'login', 'team account');
    return res.status(200).json({ role: tr, token: L.sign(tr, 72), exp: Date.now() + 72 * 3600e3 });
  }
  const hours = role === 'operator' ? 14 : 12;
  await L.audit(role, 'login', b.site ? 'from ' + L.str(b.site, 40) : 'log site');
  return res.status(200).json({ role, token: L.sign(role, hours), exp: Date.now() + hours * 3600e3 });
});
