// POST /api/bid {site, auction, amount}   a team account bids for its own team
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = L.body(req), me = L.teamOf(L.roleOf(req, b));
  if (!me) return res.status(401).json({ error: 'need-team' });
  const site = L.str(b.site, 40);
  if (site !== me.site) return res.status(403).json({ error: 'other-site' });
  if (!(await L.rateLimit(req, 'bid', 60, 3600))) return res.status(429).json({ error: 'too-many' });
  const cfg = await L.getJSON('cfg:' + site, null);
  if (!cfg) return res.status(404).json({ error: 'no-config' });
  const a = (cfg.auctions || []).find((x) => x.id === L.str(b.auction, 30));
  if (!a || !a.open) return res.status(409).json({ error: 'closed' });
  if (a.from === me.team) return res.status(400).json({ error: 'own-player' });
  const amount = L.num(b.amount, 1e9), top = (a.bids || []).reduce((m, x) => Math.max(m, +x.amount || 0), 0);
  if (amount < (top ? top + 1 : (+a.min || 0)) || !amount) return res.status(409).json({ error: 'low', top, min: +a.min || 0 });
  const full = await L.getCfg(site), bal = L.balances(full, await L.finishedMatches(site))[me.team];
  if (bal != null && amount > bal) return res.status(409).json({ error: 'balance', balance: bal });
  (a.bids = a.bids || []).push({ team: me.team, amount, t: new Date().toISOString() });
  a.bids = a.bids.slice(-60);
  await L.setJSON('cfg:' + site, cfg);
  await L.audit('team|' + me.team, 'bid', `${site}: ${a.player} ${amount}`);
  return res.status(200).json({ ok: true, auctions: cfg.auctions });
});
