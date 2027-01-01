// GET /api/config?site=...        public roster + points + best player + fixtures of that link
// PUT /api/config {site, cfg}     manager+ (points & showPhotos: admin only)
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  if (req.method === 'GET') {
    const site = L.str(req.query.site, 40);
    try { await L.tick(site); } catch (e) {}
    const cfg = await L.getCfg(site);
    if (L.SITES.includes(site)) { try { const s = await L.suspensions(site, cfg); cfg.suspended = s.filter((x) => x.left); cfg.cardWarn = s.filter((x) => x.warn); } catch (e) {} try { cfg.balances = cfg.eco && cfg.eco.on ? L.balances(cfg, await L.finishedMatches(site)) : null; } catch (e) {} }
    const fixtures = (await L.getJSON('fixtures', [])).filter(f => f && f.id).map(f => Object.assign(f, { tournament: L.renameLeague(f.tournament) }));
    if (!L.atLeast(role, 'manager')) { delete cfg.duties; fixtures.forEach(f => { f.note = String(f.note || '').replace(/\s*(?:•\s*)?المهام:.*$/, '').trim(); }); }   // group duties are for the staff only
    if (!L.atLeast(role, 'manager')) { const me = L.teamOf(role); cfg.auctions = me && me.site === site ? (cfg.auctions || []).filter((a) => !a.by || a.by === me.team || a.from === me.team) : []; }
    const mem = await L.member(role); if (!mem) L.publicCfg(cfg);   // money is for members only
    if (!cfg.showPhotos && !L.atLeast(role, 'manager')) {
      for (const t of Object.values(cfg.teams)) (t.players || []).forEach(p => { delete p.photo; });
      (cfg.free || []).forEach(p => { delete p.photo; });
    }
    return res.status(200).json({ cfg, fixtures, role: role || null, member: mem });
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
      back: !t.from ? 0 : t.back === undefined ? L.sellCut(L.num(t.price, 1e9), t.from) : Math.min(L.num(t.back, 1e9), L.num(t.price, 1e9)),   // the giving team's share
    })).filter(t => t.player && t.to && t.to !== t.from);
    if (Array.isArray(n.adj)) next.adj = n.adj.slice(-500).map(a => ({ id: L.str(a.id || ('j' + Date.now()), 30), t: L.str(a.t, 30) || new Date().toISOString(), team: L.str(a.team, 40), amount: signed(a.amount), note: L.str(a.note, 80),
      ...(a.keep && signed(a.amount) < 0 ? { keep: true, player: L.str(a.player, 60), fixture: L.str(a.fixture, 60) } : {}) })).filter(a => a.team && a.amount);
    if (Array.isArray(n.auctions)) next.auctions = n.auctions.slice(-100).map(a => ({
      id: L.str(a.id || ('u' + Date.now()), 30), t: L.str(a.t, 30) || new Date().toISOString(), player: L.str(a.player, 60).trim(), from: L.str(a.from, 40), fixture: L.str(a.fixture, 30),
      min: L.num(a.min, 1e9), open: !!a.open, winner: L.str(a.winner, 40), price: L.num(a.price, 1e9),
      by: L.str(a.by, 40), until: L.str(a.until, 30), req: !!a.req && !a.open, kept: !!a.kept, auto: !!a.auto, warned: !!a.warned,
      bids: (Array.isArray(a.bids) ? a.bids : []).slice(-60).map(x => ({ team: L.str(x.team, 40), amount: L.num(x.amount, 1e9), t: L.str(x.t, 30) })).filter(x => x.team && x.amount),
    })).filter(a => a.player);
    if (n.duties && typeof n.duties === 'object') {
      const o = {};
      for (const [d, m] of Object.entries(n.duties).filter(([d]) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(-200)) {
        const r = {}; for (const [t, v] of Object.entries(m || {}).slice(0, 20)) { const a = L.str(t, 40).trim(), b2 = L.str(v, 20).trim(); if (a && b2) r[a] = b2; }
        if (Object.keys(r).length) o[d] = r;
      }
      next.duties = o;
    } else if (n.duties === null) delete next.duties;
    if (n.vote !== undefined) next.vote = n.vote && n.vote.match ? { match: L.str(n.vote.match, 40), t1: L.str(n.vote.t1, 40), t2: L.str(n.vote.t2, 40), until: L.str(n.vote.until, 30) } : null;
    if (n.tv !== undefined) next.tv = n.tv ? { off: !!n.tv.off, ticker: L.str(n.tv.ticker, 160), sponsors: (Array.isArray(n.tv.sponsors) ? n.tv.sponsors : []).slice(0, 12).map(x => ({ id: L.str(x && x.id, 40), name: L.str(x && x.name, 40) })).filter(x => x.id) } : null;
    delete next.suspended; delete next.cardWarn; delete next.balances;
    if (L.atLeast(role, 'admin')) {
      if (n.eco) { const e = n.eco, o = { on: !!e.on }; for (const k of ['start', 'win', 'draw', 'loss', 'yellow', 'red', 'blue', 'goal', 'clean', 'duty']) o[k] = L.num(e[k], 1e9); next.eco = o; }
      if (n.game) next.game = { half: Math.max(1, L.num(n.game.half, 90)), cards: !!n.game.cards, blue: !!n.game.blue, var: !!n.game.var, pens: !!n.game.pens, suspY: L.num(n.game.suspY, 9), suspR: L.num(n.game.suspR, 9), luStaff: !!n.game.luStaff };
      if (n.points) next.points = { w: L.num(n.points.w, 10), d: L.num(n.points.d, 10), l: L.num(n.points.l, 10) };
      if (typeof n.showPhotos === 'boolean') next.showPhotos = n.showPhotos;
    }
    else if (n.game && typeof n.game.luStaff === 'boolean') next.game = Object.assign({}, cur.game, { luStaff: n.game.luStaff });   // the league management may lock the lineup board
    await L.setJSON('cfg:' + b.site, next);
    try {   // tell the two teams when management opens / awards their auction
      const was = new Map((cur.auctions || []).map((a) => [a.id, a])), url = '/#' + b.site + '/transfers', fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');
      for (const a of next.auctions || []) {
        const o = was.get(a.id);
        if (a.open && (!o || !o.open)) await L.notifyTeams(b.site, L.aucParties(a), { title: '🔨 فُتح مزاد', body: `مزاد على ${a.player}${a.until ? ' — ينتهي ' + new Date(a.until).toLocaleString('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh', weekday: 'long', hour: 'numeric', minute: '2-digit' }) : ''}`, url });
        else if (!a.open && o && o.open && a.winner) await L.notifyTeams(b.site, L.aucParties(a), { title: '🏁 تمت الترسية', body: a.kept ? `${a.player} بقي مع ${a.from} بـ ${fmt(a.price)}` : `${a.player} رسى على ${a.winner} بـ ${fmt(a.price)}`, url });
        else if (o && o.req && !a.req && !a.open) {}
      }
      for (const o of cur.auctions || []) if (o.req && !(next.auctions || []).some((a) => a.id === o.id)) await L.notifyTeams(b.site, [o.by], { title: '❌ رُفض طلب المزاد', body: `طلبكم على ${o.player} ما تمت الموافقة عليه`, url });
    } catch (e) {}
    await L.audit(role, 'edit-config', b.site + ': ' + (b.note || 'teams/players'));
    return res.status(200).json({ ok: true, cfg: next });
  }
  return res.status(405).json({ error: 'method' });
});
