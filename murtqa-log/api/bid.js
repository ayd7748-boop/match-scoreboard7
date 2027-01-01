// Team accounts and auctions
// POST /api/bid {site, auction, amount}                 bid (only the requesting team and the player's team; until the deadline)
// POST /api/bid {site, op:'request', player, from}      ask management to open an auction on a player of another team (Tuesday 9 pm - midnight, Riyadh). A team goes after one player of another team a week: request or bid, won or lost
// POST /api/bid {site, op:'cancel', auction}            withdraw your own pending request
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = L.body(req), me = L.teamOf(L.roleOf(req, b));
  if (!me) return res.status(401).json({ error: 'need-team' });
  const site = L.str(b.site, 40);
  if (site !== me.site) return res.status(403).json({ error: 'other-site' });
  if (!(await L.rateLimit(req, 'bid', 80, 3600))) return res.status(429).json({ error: 'too-many' });
  const cfg = await L.getJSON('cfg:' + site, null);
  if (!cfg) return res.status(404).json({ error: 'no-config' });
  cfg.auctions = cfg.auctions || [];
  const mine = () => cfg.auctions.filter((a) => !a.by || a.by === me.team || a.from === me.team);
  const save = async (what) => { cfg.auctions = cfg.auctions.slice(-100); await L.setJSON('cfg:' + site, cfg); await L.audit('team|' + me.team, what, site); return res.status(200).json({ ok: true, auctions: mine() }); };

  if (b.op === 'request') {
    if (!L.aucReqOpen()) return res.status(409).json({ error: 'req-time' });   // requests: Tuesday 9 pm to midnight only
    const player = L.str(b.player, 60).trim(), from = L.str(b.from, 40);
    const t = (cfg.teams || {})[from];
    if (!player || !from || from === me.team || !t || !(t.players || []).some((p) => p.name === player)) return res.status(400).json({ error: 'player' });
    if (cfg.auctions.some((a) => a.player === player && (a.open || a.req))) return res.status(409).json({ error: 'busy' });
    const got = (cfg.transfers || []).filter((t) => t.player === player && t.to === me.team).sort((x, y) => String(y.t).localeCompare(String(x.t)))[0];
    if (got) {
      const after = (await L.finishedMatches(site)).filter((m) => (m.t1 === me.team || m.t2 === me.team) && String(m.date) > String(got.t)).length;
      if (after < 2) return res.status(409).json({ error: 'cooldown' });
    }
    if (cfg.auctions.filter((a) => a.req && a.by === me.team).length >= 3) return res.status(409).json({ error: 'too-many-requests' });
    if (!(await L.aucClaim(site, me.team, player))) return res.status(409).json({ error: 'week-player' });   // one player a week, won or lost
    cfg.auctions.push({ id: 'u' + Date.now().toString(36), t: new Date().toISOString(), player, from, fixture: '', min: 0, open: false, req: true, by: me.team, until: '', winner: '', price: 0, bids: [] });
    await L.notifyStaff(site, { title: '📨 طلب مزاد جديد', body: `${me.team} يطلب مزاد على ${player} (${from})`, url: '/#' + site + '/transfers' });
    return save('auction-request ' + player);
  }
  const a = cfg.auctions.find((x) => x.id === L.str(b.auction, 30));
  if (b.op === 'cancel') {
    if (!a || !a.req || a.by !== me.team) return res.status(404).json({ error: 'not-found' });
    cfg.auctions = cfg.auctions.filter((x) => x !== a);
    return save('auction-request-cancel ' + a.player);
  }
  if (!a || !a.open) return res.status(409).json({ error: 'closed' });
  if (a.until && Date.parse(a.until) <= Date.now()) return res.status(409).json({ error: 'ended' });
  if (a.by ? ![a.by, a.from].includes(me.team) : a.from === me.team) return res.status(403).json({ error: 'not-yours' });
  if (a.from !== me.team && !(await L.aucClaim(site, me.team, a.player, Date.parse(a.t) || Date.now()))) return res.status(409).json({ error: 'week-player' });
  const amount = L.num(b.amount, 1e9), top = (a.bids || []).reduce((m, x) => Math.max(m, +x.amount || 0), 0);
  if (!amount || amount < (top ? top + 1 : (+a.min || 0))) return res.status(409).json({ error: 'low', top, min: +a.min || 0 });
  const full = await L.getCfg(site), bal = L.balances(full, await L.finishedMatches(site))[me.team];
  if (bal != null && amount > bal) return res.status(409).json({ error: 'balance', balance: bal });
  (a.bids = a.bids || []).push({ team: me.team, amount, t: new Date().toISOString() });
  a.bids = a.bids.slice(-60);
  await L.notifyTeams(site, L.aucParties(a).filter((t) => t !== me.team), { title: '🔨 عرض جديد', body: `${me.team} زاود على ${a.player} بـ ${Math.round(amount).toLocaleString('en-US')}`, url: '/#' + site + '/transfers' });
  return save(`bid ${a.player} ${amount}`);
});
