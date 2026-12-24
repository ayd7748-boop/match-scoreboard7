// POST /api/auth {code} -> {role, token, exp}
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  if (req.method === 'GET') { const r = L.roleOf(req); return res.status(200).json({ role: r || null }); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = L.body(req);
  if (b.op === 'ai') return require('./_ai')(req, res, b);   // the assistant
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
