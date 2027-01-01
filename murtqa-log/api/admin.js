// GET  /api/admin?what=audit|backup|codes    admin
// POST /api/admin {op:'code', role, code}    admin  (set/clear a role code)
// POST /api/admin {op:'restore', data}       admin  (restore a backup)
// GET  /api/admin?what=snaps|missed          admin  server copies (weekly) / matches that were missed
// POST /api/admin {op:'snap-now'|'snap-restore', index}   admin  make a server copy / go back to one (the current state is saved first)
// GET  /api/admin?what=uaccs                 admin  member accounts (students and others)
// POST /api/admin {op:'uacc', id, st:'ok'|'no'|'del'}   admin  accept, reject or delete a member account
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  const b = L.body(req);
  const role = L.roleOf(req, b);
  const teamOp = (req.method === 'GET' && ['taccs', 'missed'].includes(req.query.what)) || (req.method === 'POST' && ['tacc-add', 'tacc-del'].includes(b.op));
  if (!L.atLeast(role, teamOp ? 'manager' : 'admin')) return res.status(401).json({ error: teamOp ? 'need-code' : 'need-admin' });
  if (req.method === 'GET') {
    const what = req.query.what;
    if (what === 'audit') return res.status(200).json({ audit: ((await L.redis(['LRANGE', 'audit', 0, 199])) || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean) });
    if (what === 'codes') { const c = await L.allCodes(); return res.status(200).json({ set: { admin: !!c.admin, manager: !!c.manager, operator: !!c.operator }, master: !!process.env.DELETE_PIN }); }
    if (what === 'taccs') return res.status(200).json({ accounts: (await L.teamAccounts()).filter((a) => !req.query.site || a.site === req.query.site).map(({ h, ...a }) => a) });
    if (what === 'uaccs') return res.status(200).json({ accounts: (await L.userAccounts()).map(({ h, ...a }) => a) });
    if (what === 'trash') return res.status(200).json({ trash: ((await L.redis(['LRANGE', 'trash', 0, 99])) || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean) });
    if (what === 'health') return res.status(200).json({ checks: await L.health(L.str(req.query.site, 40)) });
    if (what === 'snaps') return res.status(200).json({ snaps: ((await L.redis(['LRANGE', 'snaps', 0, 7])) || []).map((x, i) => { try { const d = JSON.parse(x); return { i, at: d.at, why: d.why || '', matches: Object.values(d.matches || {}).reduce((s, l) => s + l.length, 0), fixtures: (d.fixtures || []).length, accounts: ((d.hashes || {}).uacc || []).length / 2 }; } catch (e) { return null; } }).filter(Boolean) });
    if (what === 'missed') return res.status(200).json({ missed: await L.missedFixtures(L.str(req.query.site, 40)) });
    if (what === 'backup') {
      const out = { v: 2, at: new Date().toISOString(), cfgs: {}, fixtures: await L.getJSON('fixtures', []), matches: {} };
      for (const s of L.SITES) out.cfgs[s] = await L.getCfg(s);
      for (const s of L.SITES) { const flat = (await L.redis(['HGETALL', 'm:' + s])) || []; out.matches[s] = []; for (let i = 1; i < flat.length; i += 2) { try { out.matches[s].push(JSON.parse(flat[i])); } catch (e) {} } }
      await L.audit(role, 'backup', '');
      return res.status(200).json(out);
    }
    return res.status(400).json({ error: 'what?' });
  }
  if (req.method === 'POST') {
    if (b.op === 'code') {
      if (!['admin', 'manager', 'operator'].includes(b.role)) return res.status(400).json({ error: 'role' });
      const code = String(b.code || '').trim();
      if (code && code.length < 3) return res.status(400).json({ error: 'code-too-short' });
      const set = await L.setCode(b.role, code);
      await L.audit(role, 'set-code', b.role + (code ? '' : ' (cleared)'));
      return res.status(200).json({ ok: true, set });
    }
    if (b.op === 'tacc-add') {
      const site = L.str(b.site, 40), team = L.str(b.team, 40), code = String(b.code || '').trim();
      if (!L.SITES.includes(site) || !team) return res.status(400).json({ error: 'bad request' });
      if (code.length < 4) return res.status(400).json({ error: 'code-too-short' });
      if (await L.codeTaken(code)) return res.status(409).json({ error: 'code-in-use' });
      const acc = { id: 'k' + Date.now().toString(36), site, team, label: L.str(b.label, 40), t: new Date().toISOString(), h: L.sha((await L.salt()) + '|' + code) };
      await L.redis(['HSET', 'tacc', acc.id, JSON.stringify(acc)]);
      await L.audit(role, 'team-account', 'add ' + site + ': ' + team);
      return res.status(200).json({ ok: true, id: acc.id });
    }
    if (b.op === 'tacc-del') {
      await L.redis(['HDEL', 'tacc', L.str(b.id, 40)]);
      await L.audit(role, 'team-account', 'delete ' + L.str(b.id, 40));
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'uacc') {
      const a = await L.userAcc(L.str(b.id, 40)); if (!a) return res.status(404).json({ error: 'not found' });
      const who = a.kind === 'player' ? a.player : a.name;
      if (b.st === 'del') { await L.redis(['HDEL', 'uacc', a.id]); await L.redis(['HDEL', 'uname', a.user]); await L.audit(role, 'member-account', 'delete ' + who); return res.status(200).json({ ok: true }); }
      if (b.st === 'reset') {   // a temporary password the admin gives the student; they change it at the next login
        const temp = L.sha(Math.random() + '|' + Date.now() + '|' + (await L.salt())).replace(/[^a-z0-9]/g, '').slice(0, 8);
        a.h = L.passHash(a.id, temp); a.tmp = true; await L.redis(['HSET', 'uacc', a.id, JSON.stringify(a)]);
        await L.audit(role, 'member-account', 'temporary password ' + who);
        return res.status(200).json({ ok: true, temp, user: a.user });
      }
      if (!['ok', 'no'].includes(b.st)) return res.status(400).json({ error: 'st' });
      a.st = b.st; a.at = new Date().toISOString();
      await L.redis(['HSET', 'uacc', a.id, JSON.stringify(a)]);
      await L.audit(role, 'member-account', (b.st === 'ok' ? 'accept ' : 'reject ') + who);
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'restore') {
      const d = b.data || {};
      let n = 0;
      if (d.cfg) await L.setJSON('cfg:global', d.cfg);
      for (const s of L.SITES) if (d.cfgs && d.cfgs[s]) await L.setJSON('cfg:' + s, d.cfgs[s]);
      if (Array.isArray(d.fixtures)) await L.setJSON('fixtures', d.fixtures);
      for (const s of L.SITES) for (const m of ((d.matches || {})[s] || [])) { if (m && m.id) { await L.redis(['HSET', 'm:' + s, m.id, JSON.stringify(m)]); n++; } }
      await L.audit(role, 'restore', n + ' matches');
      return res.status(200).json({ ok: true, matches: n });
    }
    if (b.op === 'season-end') {
      const site = L.str(b.site, 40); if (!L.SITES.includes(site)) return res.status(400).json({ error: 'site' });
      await L.saveSnap('قبل إنهاء الموسم');   // can be undone from the server copies
      const r = await L.endSeason(site, L.str(b.name, 30));
      await L.audit(role, 'season-end', `${site}: ${r.name} → ${r.next} (champion ${r.champion || '-'})`);
      return res.status(200).json(Object.assign({ ok: true }, r));
    }
    if (b.op === 'snap-now') { const d = await L.saveSnap('يدوية'); await L.audit(role, 'backup', 'server copy'); return res.status(200).json({ ok: true, at: d.at }); }
    if (b.op === 'snap-restore') {
      const list = (await L.redis(['LRANGE', 'snaps', 0, 7])) || [], x = list[Number(b.index)];
      if (!x) return res.status(404).json({ error: 'not found' });
      const d = JSON.parse(x);
      await L.saveSnap('قبل الاسترجاع');   // the restore itself can be undone
      const n = await L.restoreSnap(d);
      await L.audit(role, 'restore', 'server copy of ' + d.at + ' (' + n + ' matches)');
      return res.status(200).json({ ok: true, matches: n, at: d.at });
    }
    if (b.op === 'untrash') {
      const list = (await L.redis(['LRANGE', 'trash', 0, 99])) || [];
      const i = Number(b.index); const x = list[i] && JSON.parse(list[i]);
      if (!x) return res.status(404).json({ error: 'not found' });
      await L.redis(['HSET', 'm:' + x.site, x.m.id, JSON.stringify(x.m)]);
      await L.redis(['SREM', 'del:' + x.site, x.m.id]);
      await L.redis(['LREM', 'trash', 1, list[i]]);
      await L.audit(role, 'restore-match', x.site + ': ' + x.m.id);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'op?' });
  }
  return res.status(405).json({ error: 'method' });
});
