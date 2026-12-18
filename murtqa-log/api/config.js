// GET /api/config?site=...        public roster + points + best player + fixtures of that link
// PUT /api/config {site, cfg}     manager+ (points & showPhotos: admin only)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  if (req.method === 'GET') {
    const site = L.str(req.query.site, 40), cfg = await L.getCfg(site);
    if (L.SITES.includes(site)) { try { const s = await L.suspensions(site, cfg); cfg.suspended = s.filter((x) => x.left); cfg.cardWarn = s.filter((x) => x.warn); } catch (e) {} try { cfg.balances = cfg.eco && cfg.eco.on ? L.balances(cfg, await L.finishedMatches(site)) : null; } catch (e) {} }
    const fixtures = (await L.getJSON('fixtures', [])).filter(f => f && f.id).map(f => Object.assign(f, { tournament: L.renameLeague(f.tournament) }));
    if (!L.atLeast(role, 'manager')) { const me = L.teamOf(role); cfg.auctions = me && me.site === site ? (cfg.auctions || []).filter((a) => !a.by || a.by === me.team || a.from === me.team) : []; }
    if (!cfg.showPhotos && !L.atLeast(role, 'manager')) {
      for (const t of Object.values(cfg.teams)) (t.players || []).forEach(p => { delete p.photo; });
      (cfg.free || []).forEach(p => { delete p.photo; });
    }
    return res.status(200).json({ cfg, fixtures, role: role || null });
  }
  if (req.method === 'PUT') {
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    if (!L.SITES.includes(b.site)) return res.status(400).json({ error: 'site required' });
    const cur = await L.getCfg(b.site);
    const n = b.cfg || {};
    const teams = {};
    for (const [name, t] of Object.entries(n.teams || cur.teams)) {
      const nm = L.str(name, 40).trim(); if (!nm) continue;
      teams[nm] = {
        logo: L.str(t.logo, 40), color: L.str(t.color, 9), custom: !!t.custom,
        players: (Array.isArray(t.players) ? t.players : []).slice(0, 60).map(p => ({
          id: L.str(p.id || ('p' + Math.random().toString(36).slice(2, 9)), 20), name: L.str(p.name, 60).trim(),
          num: L.num(p.num, 99), pos: L.str(p.pos, 20), photo: L.str(p.photo, 40), from: L.str(p.from, 40), price: L.num(p.price, 1e9),
        })).filter(p => p.name),
      };
    }
    const cleanP = (p) => ({ id: L.str(p.id || ('f' + Math.random().toString(36).slice(2, 9)), 20), name: L.str(p.name, 60).trim(), num: L.num(p.num, 99), pos: L.str(p.pos, 20), photo: L.str(p.photo, 40), price: L.num(p.price, 1e9) });
    const free = (Array.isArray(n.free) ? n.free : (cur.free || [])).slice(0, 200).map(cleanP).filter(p => p.name);
    const next = Object.assign({}, cur, { free,
      teams, order: (Array.isArray(n.order) ? n.order : Object.keys(teams)).filter(k => teams[k]),
      best: n.best === undefined ? cur.best : (n.best ? { name: L.str(n.best.name, 60), team: L.str(n.best.team, 40), note: L.str(n.best.note, 80) } : null),
    });
    const signed = (v) => (Number.isFinite(+v) ? Math.max(-1e9, Math.min(1e9, Math.round(+v))) : 0);
    if (Array.isArray(n.transfers)) next.transfers = n.transfers.slice(-500).map(t => ({
      id: L.str(t.id || ('t' + Date.now() + Math.random().toString(36).slice(2, 5)), 30), t: L.str(t.t, 30) || new Date().toISOString(), player: L.str(t.player, 60).trim(),
      from: L.str(t.from, 40), to: L.str(t.to, 40), price: L.num(t.price, 1e9), fixture: L.str(t.fixture, 30), league: !!t.league,
    })).filter(t => t.player && t.to && t.to !== t.from);
    if (Array.isArray(n.adj)) next.adj = n.adj.slice(-500).map(a => ({ id: L.str(a.id || ('j' + Date.now()), 30), t: L.str(a.t, 30) || new Date().toISOString(), team: L.str(a.team, 40), amount: signed(a.amount), note: L.str(a.note, 80) })).filter(a => a.team && a.amount);
    if (Array.isArray(n.auctions)) next.auctions = n.auctions.slice(-100).map(a => ({
      id: L.str(a.id || ('u' + Date.now()), 30), t: L.str(a.t, 30) || new Date().toISOString(), player: L.str(a.player, 60).trim(), from: L.str(a.from, 40), fixture: L.str(a.fixture, 30),
      min: L.num(a.min, 1e9), open: !!a.open, winner: L.str(a.winner, 40), price: L.num(a.price, 1e9),
      by: L.str(a.by, 40), until: L.str(a.until, 30), req: !!a.req && !a.open, kept: !!a.kept,
      bids: (Array.isArray(a.bids) ? a.bids : []).slice(-60).map(x => ({ team: L.str(x.team, 40), amount: L.num(x.amount, 1e9), t: L.str(x.t, 30) })).filter(x => x.team && x.amount),
    })).filter(a => a.player);
    if (n.vote !== undefined) next.vote = n.vote && n.vote.match ? { match: L.str(n.vote.match, 40), t1: L.str(n.vote.t1, 40), t2: L.str(n.vote.t2, 40), until: L.str(n.vote.until, 30) } : null;
    if (n.tv !== undefined) next.tv = n.tv ? { off: !!n.tv.off, ticker: L.str(n.tv.ticker, 160), sponsors: (Array.isArray(n.tv.sponsors) ? n.tv.sponsors : []).slice(0, 12).map(x => ({ id: L.str(x && x.id, 40), name: L.str(x && x.name, 40) })).filter(x => x.id) } : null;
    delete next.suspended; delete next.cardWarn; delete next.balances;
    if (L.atLeast(role, 'admin')) {
      if (n.eco) { const e = n.eco, o = { on: !!e.on }; for (const k of ['start', 'win', 'draw', 'loss', 'yellow', 'red', 'blue', 'goal', 'clean', 'duty']) o[k] = L.num(e[k], 1e9); next.eco = o; }
      if (n.game) next.game = { half: Math.max(1, L.num(n.game.half, 90)), cards: !!n.game.cards, blue: !!n.game.blue, var: !!n.game.var, pens: !!n.game.pens, suspY: L.num(n.game.suspY, 9), suspR: L.num(n.game.suspR, 9) };
      if (n.points) next.points = { w: L.num(n.points.w, 10), d: L.num(n.points.d, 10), l: L.num(n.points.l, 10) };
      if (typeof n.showPhotos === 'boolean') next.showPhotos = n.showPhotos;
    }
    await L.setJSON('cfg:' + b.site, next);
    await L.audit(role, 'edit-config', b.site + ': ' + (b.note || 'teams/players'));
    return res.status(200).json({ ok: true, cfg: next });
  }
  return res.status(405).json({ error: 'method' });
});
