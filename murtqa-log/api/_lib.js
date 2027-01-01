// Shared helpers for the murtqa-log API (files starting with _ are not routes on Vercel)
const crypto = require('crypto');

const SITES = ['match-scoreboard6', 'match-scoreboard7', 'match-scoreboard8', 'match-scoreboard9'];
const ROLES = { operator: 1, manager: 2, admin: 3 };
const ORIGIN_RE = /^https:\/\/(murtqa-[a-z0-9-]+|match-scoreboard\d*(-[a-z0-9]+)?)\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const SECRET = 'murtqa|' + (TOKEN || 'dev') + '|' + (process.env.DELETE_PIN || '');

async function redis(cmd) {
  if (!URL_ || !TOKEN) throw Object.assign(new Error('database not connected'), { code: 503 });
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
async function getJSON(key, def) { const v = await redis(['GET', key]); if (!v) return def; try { return JSON.parse(v); } catch (e) { return def; } }
async function setJSON(key, val) { return redis(['SET', key, JSON.stringify(val)]); }

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type,x-pin,authorization');
  }
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  return false;
}
function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  return b || {};
}

/* ---------- codes & tokens ---------- */
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function salt() {
  let s = await redis(['GET', 'sec:salt']);
  if (!s) { s = crypto.randomBytes(16).toString('hex'); await redis(['SET', 'sec:salt', s, 'NX']); s = await redis(['GET', 'sec:salt']); }
  return s;
}
async function roleForCode(code) {
  code = String(code || '').trim();
  if (!code) return null;
  if (process.env.DELETE_PIN && code === process.env.DELETE_PIN) return 'admin'; // master code (never locks you out)
  const s = await salt();
  const h = sha(s + '|' + code);
  const codes = await allCodes();
  for (const r of ['admin', 'manager', 'operator']) if (codes[r] && codes[r] === h) return r;
  return null;
}
async function allCodes() {
  const legacy = await getJSON('sec:codes', {});
  const flat = (await redis(['HGETALL', 'sec:codes2'])) || [];
  const out = Object.assign({}, legacy);
  for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1]; // a saved (or cleared) new-style value always wins
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}
async function setCode(role, code) {
  const s = await salt();
  code = String(code || '').trim();
  if (code) {
    const h = sha(s + '|' + code);
    if (process.env.DELETE_PIN && code === process.env.DELETE_PIN) throw Object.assign(new Error('code-in-use'), { code: 409 });
    const flat = (await redis(['HGETALL', 'sec:codes2'])) || [];
    for (let i = 0; i < flat.length; i += 2) if (flat[i] !== role && flat[i + 1] === h) throw Object.assign(new Error('code-in-use'), { code: 409 });
    if ((await teamAccounts()).some((a) => a.h === h)) throw Object.assign(new Error('code-in-use'), { code: 409 });
    await redis(['HSET', 'sec:codes2', role, h]);
  } else {
    await redis(['HSET', 'sec:codes2', role, '']);
  }
  // retire the old single-JSON storage field for this role
  const legacy = await getJSON('sec:codes', {});
  if (legacy[role]) { delete legacy[role]; await setJSON('sec:codes', legacy); }
  return Object.keys(await allCodes());
}
/* ---------- team accounts (a team logs in with its own code and can bid in auctions) ---------- */
async function teamAccounts() {
  const flat = (await redis(['HGETALL', 'tacc'])) || [], out = [];
  for (let i = 1; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i])); } catch (e) {} }
  return out.sort((a, b) => String(a.t).localeCompare(String(b.t)));
}
async function teamForCode(code) {
  code = String(code || '').trim(); if (!code) return null;
  const h = sha((await salt()) + '|' + code);
  return (await teamAccounts()).find((a) => a.h === h) || null;
}
async function codeTaken(code) {
  code = String(code || '').trim();
  if (process.env.DELETE_PIN && code === process.env.DELETE_PIN) return true;
  return !!(await roleForCode(code)) || !!(await teamForCode(code));
}
// role string of a team token: "team|<site>|<team>"
const teamOf = (role) => { if (typeof role !== 'string' || !role.startsWith('team|')) return null; const p = role.split('|'); return { site: p[1], team: p.slice(2).join('|') }; };
function sign(role, hours) {
  const p = Buffer.from(JSON.stringify({ r: role, e: Date.now() + hours * 3600e3 })).toString('base64url');
  return p + '.' + crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
}
function verify(tok) {
  if (!tok || typeof tok !== 'string' || !tok.includes('.')) return null;
  const [p, s] = tok.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  if (s.length !== good.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good))) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.e > Date.now() ? d.r : null; } catch (e) { return null; }
}
function roleOf(req, b) {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : (b && b.token) || req.query.token || '';
  return verify(tok);
}
const atLeast = (role, need) => !!role && (ROLES[role] || 0) >= ROLES[need];
async function rateLimit(req, key, max, secs) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const k = `rl:${key}:${ip}`;
  const n = await redis(['INCR', k]);
  if (n === 1) await redis(['EXPIRE', k, secs]);
  return n <= max;
}
async function audit(role, action, detail) {
  try {
    await redis(['LPUSH', 'audit', JSON.stringify({ t: new Date().toISOString(), role, action, detail: String(detail || '').slice(0, 200) })]);
    await redis(['LTRIM', 'audit', 0, 499]);
  } catch (e) {}
}

/* ---------- roster config ---------- */
const SEED = require('./_seed.json');
const DEFAULT_CFG = { points: { w: 1, d: 1, l: 0 }, showPhotos: true, best: null, free: [], teams: SEED.teams, order: Object.keys(SEED.teams) };
/* one-time update of the juniors-with-joker link: its four 2026 teams (logos + players) are added in front of the saved teams */
const NEW7 = require('./_teams7.json');
async function addTeams7(site, c) {
  if (site !== 'match-scoreboard7' || (c && c.rev >= 2)) return c;
  const next = Object.assign({}, DEFAULT_CFG, c || {}, { rev: 2 });
  next.teams = Object.assign({}, next.teams, JSON.parse(JSON.stringify(NEW7.teams)));
  next.order = NEW7.order.concat((next.order || []).filter((n) => next.teams[n] && !NEW7.order.includes(n)));
  for (const id of Object.keys(NEW7.photos)) await redis(['SET', 'ph:' + id, NEW7.photos[id]]);
  await setJSON('cfg:' + site, next);
  await audit('admin', 'edit-config', site + ': add the 2026 teams');
  return next;
}
/* one-time: results of 2026-12-10 given by the owner. The flag makes sure later edits or deletions are never undone */
const RES7 = require('./_results7.json');
async function addResults7() {
  if (!(await redis(['SET', 'mig:results7-1', new Date().toISOString(), 'NX']))) return;
  try {
    for (const m of RES7) {
      const old = await redis(['HGET', 'm:match-scoreboard7', m.id]);
      const p = old ? JSON.parse(old) : {};
      await redis(['HSET', 'm:match-scoreboard7', m.id, JSON.stringify(cleanMatch(Object.assign({}, m, { log: p.log || [], manual: !old })))]);
      await audit('admin', old ? 'edit-match' : 'add-match', `match-scoreboard7: ${m.t1} ${m.s1}-${m.s2} ${m.t2}`);
    }
  } catch (e) { await redis(['DEL', 'mig:results7-1']); throw e; }
}
/* one-time: round 2 sent by the owner (2026-12-17, 4:00 and 4:30 pm Riyadh), group duties and the man of the matches */
async function addRound7() {
  if (!(await redis(['SET', 'mig:round7-2', new Date().toISOString(), 'NX']))) return false;
  try {
    const L = 'دوري مرتقى الاحترافي', base = { site: 'match-scoreboard7', noTime: false, tournament: L, program: '', venue: '' };
    const add = [
      Object.assign({ id: 'f1797512400000', date: '2026-12-17T13:00:00.000Z', t1: 'الأجيال', t2: 'الوطن', note: 'المباراة الأولى • المهام: الأجيال الضيافة، الوطن العشاء' }, base),
      Object.assign({ id: 'f1797514200000', date: '2026-12-17T13:30:00.000Z', t1: 'العميد', t2: 'المحترف', note: 'المباراة الثانية • المهام: العميد المصلى، المحترف الجلسة' }, base),
    ];
    const fx = (await getJSON('fixtures', [])).filter((f) => !add.some((a) => a.id === f.id));
    await setJSON('fixtures', fx.concat(add));
    const c = await getJSON('cfg:match-scoreboard7', null);
    if (c && !(c.best && c.best.name)) { c.best = { name: 'معتز سعيد آل سلطان', team: 'المحترف', note: 'رجل المباريات' }; await setJSON('cfg:match-scoreboard7', c); }
    await audit('admin', 'edit-fixtures', 'match-scoreboard7: round 2 + duties + man of the matches');
    return true;
  } catch (e) { await redis(['DEL', 'mig:round7-2']); throw e; }
}
// money + match settings of a link (juniors-with-joker starts with the balances on and the helper cards off)
const defEco = (site) => ({ on: site === 'match-scoreboard7', start: 100000, win: 20000, draw: 5000, loss: 1000, yellow: 100, red: 300, blue: 500, goal: 0, clean: 0, duty: 2000 });
const defGame = (site) => ({ half: 12, cards: site !== 'match-scoreboard7', blue: site === 'match-scoreboard7', var: true, pens: true, suspY: 2, suspR: 1 });
async function getCfg(site) {
  // each link has its own teams/players/points; falls back to the shared seed
  let c = (SITES.includes(site) && await getJSON('cfg:' + site, null)) || await getJSON('cfg:global', null);
  c = await addTeams7(site, c);
  if (site === 'match-scoreboard7' && c && (await addRound7())) c = await getJSON('cfg:' + site, c);
  const out = JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_CFG, c || {})));
  out.eco = Object.assign(defEco(site), out.eco || {});
  out.game = Object.assign(defGame(site), out.game || {});
  out.transfers = (Array.isArray(out.transfers) ? out.transfers : []).map((t) => Object.assign({}, t, { back: +t.back || 0 }));   // older transfers: no share
  out.adj = Array.isArray(out.adj) ? out.adj : [];
  out.auctions = Array.isArray(out.auctions) ? out.auctions : [];
  if (out.vote && !(out.vote.match && Date.parse(out.vote.until) > Date.now() - 864e5)) out.vote = null;
  return out;
}

const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const renameLeague = (s) => String(s || '').split('دوري مرتقى التكتيكي الاحترافي').join('دوري مرتقى الاحترافي').split('دوري مرتقى التكتيكي').join('دوري مرتقى الاحترافي');
const num = (v, max) => (Number.isFinite(+v) ? Math.max(0, Math.min(max || 999, Math.round(+v))) : 0);

function cleanMatch(m) {
  const ev = Array.isArray(m.events) ? m.events.slice(0, 300).map((e) => ({
    type: str(e.type, 12), team: num(e.team, 2), teamName: str(e.teamName, 40), player: str(e.player, 60),
    label: str(e.label, 80), min: num(e.min, 200), half: num(e.half, 3) || 1, pts: num(e.pts, 3), star: !!e.star, og: str(e.og, 60),
  })) : [];
  return {
    id: str(m.id, 40), date: str(m.date, 30), updated: new Date().toISOString(),
    status: m.status === 'finished' ? 'finished' : 'live',
    tournament: str(m.tournament, 80), program: str(m.program, 40),
    t1: str(m.t1, 40), t2: str(m.t2, 40), s1: num(m.s1), s2: num(m.s2), half: num(m.half, 3) || 1,
    pens: Array.isArray(m.pens) && m.pens.length === 2 ? [num(m.pens[0]), num(m.pens[1])] : null,
    events: ev, log: Array.isArray(m.log) ? m.log.slice(-500).map((l) => str(l, 240)) : [],
    edited: !!m.edited, manual: !!m.manual, fixture: str(m.fixture, 30),
    present: m.present && typeof m.present === 'object' ? { t1: (Array.isArray(m.present.t1) ? m.present.t1 : []).slice(0, 40).map((x) => str(x, 60)), t2: (Array.isArray(m.present.t2) ? m.present.t2 : []).slice(0, 40).map((x) => str(x, 60)) } : null,
  };
}

function wrap(fn) {
  return async (req, res) => {
    if (cors(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (!(await member(roleOf(req, body(req))))) { const M = await nameMap(), send = res.json.bind(res); res.json = (o) => send(o && typeof o === 'object' && !res.ownName ? M.short(o) : o); }   // visitors: short names everywhere
      await fn(req, res);
    }
    catch (e) { res.status(e.code || 500).json({ error: String(e.message || e) }); }
  };
}

/* players who must sit out their team's next match: N yellows in a row of matches, or a red card */
async function suspensions(site, cfg) {
  const flat = (await redis(['HGETALL', 'm:' + site])) || [], ms = [];
  for (let i = 1; i < flat.length; i += 2) { try { const m = JSON.parse(flat[i]); if (m.status === 'finished') ms.push(m); } catch (e) {} }
  ms.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const g = cfg.game || {}, NY = +g.suspY || 0, NR = +g.suspR || 0, home = {};
  Object.entries(cfg.teams || {}).forEach(([t, v]) => { if (!v.custom) (v.players || []).forEach((p) => { if (!home[p.name]) home[p.name] = t; }); });
  const y = {}, pend = {}, why = {};
  for (const m of ms) {
    const inM = (p) => { const t = home[p]; return t ? (m.t1 === t || m.t2 === t) : (m.events || []).some((e) => e.player === p); };
    for (const p of Object.keys(pend)) if (pend[p] > 0 && inM(p)) pend[p]--;
    for (const e of m.events || []) {
      if (!e.player) continue;
      if (e.type === 'yellow' && NY > 0) { y[e.player] = (y[e.player] || 0) + 1; if (y[e.player] >= NY) { y[e.player] = 0; pend[e.player] = (pend[e.player] || 0) + 1; why[e.player] = NY + ' بطاقات صفراء'; } }
      if (e.type === 'red' && NR > 0) { pend[e.player] = (pend[e.player] || 0) + NR; why[e.player] = 'بطاقة حمراء'; }
    }
  }
  return Object.keys(pend).filter((p) => pend[p] > 0).map((p) => ({ name: p, team: home[p] || '', left: pend[p], why: why[p] || '' }))
    .concat(Object.keys(y).filter((p) => y[p] > 0 && !(pend[p] > 0)).map((p) => ({ name: p, team: home[p] || '', warn: y[p] })));
}

// ---- finished matches + team balances (same rules as the log app's ledger) ----
async function finishedMatches(site) {
  const flat = (await redis(['HGETALL', 'm:' + site])) || [], ms = [];
  for (let i = 1; i < flat.length; i += 2) { try { const m = JSON.parse(flat[i]); if (m.status === 'finished') ms.push(m); } catch (e) {} }
  return ms;
}
// 25% of a transfer's price goes to the team that gave the player, the rest to management
const sellCut = (price, from) => (from ? Math.round((+price || 0) * 0.25) : 0);
// a team that keeps its own player after the bidding (a.keep): it pays the whole price, but if it loses
// the match it pays only 30%, which goes to the investment fund. Until the match ends the whole price is held.
// (the same rule is in app.js)
const LOSS_SHARE = 0.3;
function keepMatch(a, ms) {
  if (a.fixture) return ms.find((m) => m.fixture === a.fixture || m.id === a.fixture) || null;
  const day = Math.floor((Date.parse(a.t) + 108e5) / 864e5) * 864e5 - 108e5;   // the start of that day in Riyadh
  return ms.filter((m) => (m.t1 === a.team || m.t2 === a.team) && (m.manual ? Date.parse(m.date) >= day : String(m.date) > String(a.t))).sort((x, y) => String(x.date).localeCompare(String(y.date)))[0] || null;
}
function adjAmount(a, ms) {
  if (!a.keep) return +a.amount || 0;
  const m = keepMatch(a, ms); if (!m) return a.amount;
  const lost = m.t1 === a.team ? m.s1 < m.s2 : m.t2 === a.team ? m.s2 < m.s1 : false;
  return lost ? -Math.round(-a.amount * LOSS_SHARE) : a.amount;
}
function balances(cfg, ms) {
  const e = cfg.eco || {}, B = {}, add = (n, a) => { if (n in B) B[n] += +a || 0; };
  (cfg.order || Object.keys(cfg.teams || {})).forEach((n) => { B[n] = +e.start || 0; });
  ms.forEach((m) => [1, 2].forEach((me) => {
    const t = me === 1 ? m.t1 : m.t2, a = me === 1 ? m.s1 : m.s2, b = me === 1 ? m.s2 : m.s1;
    add(t, a > b ? +e.win : a < b ? -e.loss : +e.draw);
    const mine = (m.events || []).filter((x) => (x.team === 2 ? 2 : 1) === me);
    ['yellow', 'red', 'blue'].forEach((k) => mine.filter((x) => x.type === k).forEach(() => { if (+e[k]) add(t, -e[k]); }));
    const gl = mine.filter((x) => x.type === 'goal').reduce((s, x) => s + (x.pts > 1 ? x.pts : 1), 0);
    if (+e.goal && gl) add(t, +e.goal * gl);
    if (+e.clean && !mine.some((x) => ['yellow', 'red', 'blue'].includes(x.type))) add(t, +e.clean);
  }));
  (cfg.transfers || []).forEach((t) => { if (!t.price) return; add(t.to, -t.price); if (t.back && t.from) add(t.from, t.back); });
  (cfg.adj || []).forEach((a) => add(a.team, adjAmount(a, ms)));
  return B;
}

// ---- web push (VAPID + aes128gcm, RFC 8291/8292) ----
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
async function vapid() {
  let v = await getJSON('vapid', null);
  if (!v) {
    const ec = crypto.createECDH('prime256v1'); ec.generateKeys();
    const nv = { pub: b64u(ec.getPublicKey()), priv: b64u(ec.getPrivateKey()) };
    await redis(['SET', 'vapid', JSON.stringify(nv), 'NX']);
    v = await getJSON('vapid', nv);
  }
  return v;
}
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
function encryptPush(sub, payload) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const ec = crypto.createECDH('prime256v1'); ec.generateKeys();
  const as = ec.getPublicKey(), shared = ec.computeSecret(ua), salt = crypto.randomBytes(16);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = 65;
  return Buffer.concat([head, as, body]);
}
function vapidAuth(v, endpoint) {
  const pub = unb64u(v.pub), key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: v.priv, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
  const data = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://murtqa-log.vercel.app' }));
  const sig = crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${data}.${b64u(sig)}, k=${v.pub}`;
}
async function pushOne(v, sub, payload) {
  const r = await fetch(sub.endpoint, { method: 'POST', headers: { TTL: '7200', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: vapidAuth(v, sub.endpoint) }, body: encryptPush(sub, JSON.stringify(payload)) });
  return r.status;
}
// send to everyone following this site; drops dead subscriptions; never takes longer than ~5 s
// pushes that reach anyone (not only members) carry the short names
async function shortPush(p) { try { const nm = await nameMap(); return Object.assign({}, p, { title: nm.text(p.title), body: nm.text(p.body) }); } catch (e) { return p; } }
async function notify(site, payload) { return notifyKey('push:' + site, await shortPush(payload)); }
// people who follow one player (a parent following their son)
async function notifyFollow(site, player, payload) { return notifyKey(`fpush:${site}:${player}`, await shortPush(payload)); }
async function pushStats(site) {
  const cfg = await getCfg(site), n = async (k) => Number(await redis(['HLEN', k])) || 0, teams = {};
  for (const t of cfg.order || Object.keys(cfg.teams || {})) teams[t] = await n(`tpush:${site}:${t}`);
  return { all: await n('push:' + site), staff: await n('spush:' + site), teams };
}
// alerts only for a team account's phones / for management's phones
async function notifyTeams(site, teams, payload) { let n = 0; for (const t of [...new Set(teams.filter(Boolean))]) n += await notifyKey(`tpush:${site}:${t}`, payload); return n; }
async function notifyStaff(site, payload) { return notifyKey('spush:' + site, payload); }
const aucParties = (a) => a.by ? [a.by, a.from] : [a.from, ...(a.bids || []).map((x) => x.team)];
const fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');
// light "cron": runs at most once a minute per link while people use the site
// - one hour left on an auction -> alert both teams
// - deadline passed on an auto auction -> award it to the highest bid (25% to the player's team, the rest to management; all of it to management when his team keeps him)
// - Tuesday with no upcoming matches -> remind management
async function tick(site) {
  if (!SITES.includes(site)) return;
  const ok = await redis(['SET', 'tick:' + site, '1', 'NX', 'EX', '60']); if (!ok) return;
  const now = Date.now(), cfg = await getJSON('cfg:' + site, null);
  if (cfg && Array.isArray(cfg.auctions)) {
    let changed = false; const fx = await getJSON('fixtures', []), url = '/#' + site + '/transfers';
    for (const a of cfg.auctions) {
      if (!a.open || !a.until) continue;
      const end = Date.parse(a.until);
      if (!a.warned && end > now && end - now <= 3600e3) { a.warned = true; changed = true; await notifyTeams(site, aucParties(a), { title: '⏰ باقي أقل من ساعة', body: `مزاد ${a.player} يخلص قريب — آخر فرصة للمزايدة`, url }); }
      if (a.auto && end <= now) {
        const top = (a.bids || []).slice().sort((x, y) => y.amount - x.amount)[0];
        a.open = false; changed = true;
        if (top) {
          a.winner = top.team; a.price = top.amount; a.kept = top.team === a.from;
          if (a.kept) (cfg.adj = cfg.adj || []).push({ id: 'j' + now, t: new Date(now).toISOString(), team: a.from, amount: -top.amount, note: `🔨 احتفاظ بـ ${a.player} في المزاد`, keep: true, player: a.player, fixture: fx.some((q) => q.id === a.fixture && (q.t1 === a.from || q.t2 === a.from)) ? a.fixture : '' });
          else { const f = fx.find((q) => q.id === a.fixture); (cfg.transfers = cfg.transfers || []).push({ id: 't' + now, t: new Date(now).toISOString(), player: a.player, from: a.from, to: top.team, price: top.amount, back: sellCut(top.amount, a.from), fixture: f && (f.t1 === top.team || f.t2 === top.team) ? a.fixture : '', league: true }); }
          await notifyTeams(site, aucParties(a), { title: '🏁 انتهى المزاد', body: a.kept ? `${a.player} بقي مع ${a.from} بـ ${fmt(top.amount)}` : `${a.player} رسى على ${top.team} بـ ${fmt(top.amount)}`, url });
        } else { a.winner = ''; a.price = 0; await notifyTeams(site, aucParties(a), { title: '🔨 انتهى المزاد بدون عروض', body: `مزاد ${a.player} انتهى ولا أحد زاود`, url }); }
        await audit('auto', 'auction-auto ' + a.player, site);
      }
    }
    if (changed) await setJSON('cfg:' + site, cfg);
  }
  const r = new Date(now + 3 * 3600e3);
  try { await reminders(site, cfg, now, r); } catch (e) {}
  try { await weeklySnap(now); } catch (e) {}
  if (r.getUTCDay() === 2 && r.getUTCHours() >= 12) {
    const up = (await getJSON('fixtures', [])).some((f) => f && (!f.site || f.site === site) && Date.parse(f.date) > now);
    if (!up && (await finishedMatches(site)).length && await redis(['SET', `remind:${site}:${Math.floor(now / 6048e5)}`, '1', 'NX', 'EX', String(8 * 86400)]))
      await notifyStaff(site, { title: '📅 مباريات الخميس', body: 'ما انضافت مباريات الخميس الجاي — جهّزها من تبويب المباريات', url: '/#' + site + '/matches' });
  }
}
// Riyadh date of a time
const rDay = (ms) => new Date(ms + 108e5).toISOString().slice(0, 10);
// fixtures of the last 60 days whose time passed without a recorded result
async function missedFixtures(site, now) {
  now = now || Date.now();
  const ms = await finishedMatches(site), fx = await getJSON('fixtures', []);
  return fx.filter((f) => f && f.id && (!f.site || f.site === site)).filter((f) => { const t = Date.parse(f.date), end = t + (f.noTime ? 864e5 : 3 * 3600e3); return end < now && t > now - 60 * 864e5; })
    .filter((f) => !ms.some((m) => m.fixture === f.id || (rDay(Date.parse(m.date)) === rDay(Date.parse(f.date)) && [m.t1, m.t2].includes(f.t1) && [m.t1, m.t2].includes(f.t2))));
}
// phone reminders: Tuesday auction window, lineups on match day, matches that were missed
async function reminders(site, cfg, now, r) {
  cfg = cfg || {}; const once = async (k, days) => !!(await redis(['SET', k, '1', 'NX', 'EX', String(days * 86400)]));
  const teams = cfg.order || Object.keys(cfg.teams || {});
  if (cfg.eco && cfg.eco.on && r.getUTCDay() === 2 && r.getUTCHours() >= 21 && await once(`remind-auc:${site}:${aucWeek(now)}`, 8))
    await notifyTeams(site, teams, { title: '🔨 طلبات المزاد مفتوحة', body: 'من الحين لين الساعة 12 بالليل — كل فريق له لاعب واحد في الأسبوع', url: '/#' + site + '/transfers', tag: 'auc-open' });
  if (r.getUTCHours() >= 8) {
    const today = (await getJSON('fixtures', [])).filter((f) => f && (!f.site || f.site === site) && rDay(Date.parse(f.date)) === rDay(now) && Date.parse(f.date) > now);
    if (today.length && await once(`remind-lu:${site}:${rDay(now)}`, 2)) {
      const playing = [...new Set(today.flatMap((f) => [f.t1, f.t2]))];
      if (cfg.game && cfg.game.luStaff) await notifyStaff(site, { title: '🧩 تشكيلات اليوم', body: `نزّلوا تشكيلة ${playing.join(' و')} قبل المباريات`, url: '/#' + site + '/lineup', tag: 'lu-day' });
      else await notifyTeams(site, playing, { title: '🧩 نزّل تشكيلة فريقك', body: 'عندكم مباراة اليوم — نزّل التشكيلة قبل ما تنقفل', url: '/#' + site + '/lineup', tag: 'lu-day' });
    }
  }
  // a match day is over: the results to everyone, and the staff get the results design ready to post
  const day = rDay(now), todays = (await getJSON('fixtures', [])).filter((f) => f && (!f.site || f.site === site) && rDay(Date.parse(f.date)) === day);
  if (todays.length) {
    const ms = await finishedMatches(site), res = todays.sort((a, b) => String(a.date).localeCompare(String(b.date))).map((f) => ms.find((m) => m.fixture === f.id || (rDay(Date.parse(m.date)) === day && [m.t1, m.t2].includes(f.t1) && [m.t1, m.t2].includes(f.t2))));
    if (res.every(Boolean) && await once(`round:${site}:${day}`, 3)) {
      const body = res.map((m) => `${m.t1} ${m.s1}-${m.s2} ${m.t2}`).join(' • ');
      await notify(site, { title: '🏁 نتائج الجولة', body, url: '/#' + site + '/matches', tag: 'round-' + day });
      await notifyStaff(site, { title: '🎨 تصميم نتائج الجولة جاهز', body: 'افتحه وانشره — ' + body, url: '/#' + site + '/designs/results', tag: 'round-d-' + day });
    }
  }
  for (const f of await missedFixtures(site, now))
    if (await once(`missed:${f.id}:${f.date}`, 70)) await notifyStaff(site, { title: '⚠️ مباراة فات موعدها', body: `${f.t1} × ${f.t2} ما انسجلت لها نتيجة — أجّلها أو سجّل نتيجتها`, url: '/#' + site + '/admin' });
}
// ---- backups: a copy of all league data kept on the server (last 8), made every week and before a restore ----
const SNAP_H = ['uacc', 'uname', 'tacc'];
async function snapshotData() {
  const out = { v: 3, at: new Date().toISOString(), cfgs: {}, fixtures: await getJSON('fixtures', []), matches: {}, hashes: {} };
  for (const s of SITES) out.cfgs[s] = await getJSON('cfg:' + s, null);
  for (const s of SITES) { const flat = (await redis(['HGETALL', 'm:' + s])) || []; out.matches[s] = []; for (let i = 1; i < flat.length; i += 2) { try { out.matches[s].push(JSON.parse(flat[i])); } catch (e) {} } }
  for (const h of SNAP_H) out.hashes[h] = (await redis(['HGETALL', h])) || [];
  return out;
}
async function saveSnap(why) {
  const d = await snapshotData(); d.why = why || '';
  await redis(['LPUSH', 'snaps', JSON.stringify(d)]); await redis(['LTRIM', 'snaps', 0, 7]);
  return d;
}
async function weeklySnap(now) { if (await redis(['SET', 'snapwk:' + aucWeek(now), '1', 'NX', 'EX', String(9 * 86400)])) await saveSnap('أسبوعية تلقائية'); }
async function restoreSnap(d) {
  for (const s of SITES) if (d.cfgs && d.cfgs[s]) await setJSON('cfg:' + s, d.cfgs[s]);
  if (Array.isArray(d.fixtures)) await setJSON('fixtures', d.fixtures);
  let n = 0;
  for (const s of SITES) if (d.matches && Array.isArray(d.matches[s])) { await redis(['DEL', 'm:' + s]); for (const m of d.matches[s]) if (m && m.id) { await redis(['HSET', 'm:' + s, m.id, JSON.stringify(m)]); n++; } }
  for (const h of SNAP_H) if (d.hashes && Array.isArray(d.hashes[h])) { await redis(['DEL', h]); const f = d.hashes[h]; for (let i = 0; i + 1 < f.length; i += 2) await redis(['HSET', h, f[i], f[i + 1]]); }
  return n;
}
// close a season: the champion (highest balance) and the final table are kept, the season is archived, a new one starts
async function endSeason(site, name) {
  const cfg = await getCfg(site), ms = await finishedMatches(site), P = cfg.points || { w: 3, d: 1, l: 0 }, on = !!(cfg.eco && cfg.eco.on), now = Date.now();
  const B = on ? balances(cfg, ms) : {}, T = {};
  (cfg.order || Object.keys(cfg.teams || {})).forEach((n) => { T[n] = { team: n, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, bal: on ? B[n] || 0 : null }; });
  ms.forEach((m) => { const a = T[m.t1], b = T[m.t2]; if (!a || !b) return; a.p++; b.p++; a.gf += m.s1; a.ga += m.s2; b.gf += m.s2; b.ga += m.s1;
    if (m.s1 > m.s2) { a.w++; b.l++; a.pts += +P.w || 0; b.pts += +P.l || 0; } else if (m.s2 > m.s1) { b.w++; a.l++; b.pts += +P.w || 0; a.pts += +P.l || 0; } else { a.d++; b.d++; a.pts += +P.d || 0; b.pts += +P.d || 0; } });
  const table = Object.values(T).sort((x, y) => (on ? y.bal - x.bal : 0) || y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
  const all = [], flat = (await redis(['HGETALL', 'm:' + site])) || []; for (let i = 1; i < flat.length; i += 2) { try { all.push(JSON.parse(flat[i])); } catch (e) {} }
  const fx = await getJSON('fixtures', []), mine = (f) => f && (!f.site || f.site === site);
  const seasons = Array.isArray(cfg.seasons) ? cfg.seasons : [], i = seasons.length, old = cfg.seasonName || '2026', at = new Date(now).toISOString();
  const champion = table[0] && table[0].p ? table[0].team : '';
  await setJSON(`season:${site}:${i}`, { name: old, at, champion, table, matches: all, fixtures: fx.filter(mine), transfers: cfg.transfers, adj: cfg.adj, auctions: cfg.auctions, duties: cfg.duties || {}, best: cfg.best || null, eco: cfg.eco });
  const raw = (await getJSON('cfg:' + site, null)) || cfg;
  const next = Object.assign({}, raw, { seasons: seasons.concat({ i, name: old, at, champion, table: table.map(({ team, p, w, d, l, gf, ga, pts, bal }) => ({ team, p, w, d, l, gf, ga, pts, bal })) }), seasonName: String(name || '').slice(0, 30) || String(+old + 1 || ''), transfers: [], adj: [], auctions: [], duties: {}, best: null, vote: null });
  await setJSON('cfg:' + site, next);
  for (const k of ['m:', 'predf:', 'live:', 'del:']) await redis(['DEL', k + site]);
  await setJSON('fixtures', fx.filter((f) => !mine(f) || Date.parse(f.date) > now));
  return { champion, name: old, matches: all.length, next: next.seasonName };
}
// system check for the admin: each line is ok / warn with a short explanation
async function health(site) {
  const out = [], add = (ok, t, d) => out.push({ ok, t, d: d || '' });
  const cfg = await getCfg(site), teams = cfg.order || Object.keys(cfg.teams || {});
  try { await redis(['SET', 'health:ping', '1', 'EX', '60']); add(true, 'قاعدة البيانات', 'شغالة'); } catch (e) { add(false, 'قاعدة البيانات', 'ما ترد: ' + e.message); }
  try { await vapid(); const s = await pushStats(site), none = teams.filter((t) => !s.teams[t]);
    add(s.all > 0, 'التنبيهات', s.all ? `${s.all} جهاز مفعّل` : 'ولا جهاز مفعّل — التذكيرات ما توصل لأحد');
    add(s.staff > 0, 'تنبيهات الإدارة', s.staff ? `${s.staff} جهاز` : 'ولا جهاز إداري — تنبيهات المباريات الفائتة والطلبات ما توصلكم');
    if (cfg.eco && cfg.eco.on) add(!none.length, 'تنبيهات الفرق', none.length ? 'بدون تنبيهات: ' + none.join('، ') : 'كل الفرق عندها جهاز على الأقل');
  } catch (e) { add(false, 'التنبيهات', 'مفاتيح التنبيهات فيها مشكلة: ' + e.message); }
  const snap = ((await redis(['LRANGE', 'snaps', 0, 0])) || [])[0]; let at = 0; try { at = Date.parse(JSON.parse(snap).at); } catch (e) {}
  add(at && Date.now() - at < 8 * 864e5, 'النسخ الاحتياطية', at ? 'آخر نسخة قبل ' + Math.max(0, Math.round((Date.now() - at) / 864e5)) + ' يوم' : 'ما فيه نسخة محفوظة');
  const paid = !!String(process.env.ANTHROPIC_API_KEY || '').trim(), free = !!String(process.env.GROQ_API_KEY || '').trim();
  add(paid || free, 'المساعد الذكي', paid ? 'شغال (Claude)' : free ? 'شغال (المجاني)' : 'ما فيه مفتاح — يرد بالردود الجاهزة فقط');
  const c = await allCodes(); add(!!(c.manager && c.operator), 'رموز الدخول', c.manager && c.operator ? 'رمز الإدارة ورمز المشغّل مضبوطة' : 'ناقص: ' + [!c.manager && 'رمز إدارة الدوري', !c.operator && 'رمز مشغّل المباريات'].filter(Boolean).join(' و'));
  const acc = (await teamAccounts()).filter((a) => a.site === site), noAcc = teams.filter((t) => !acc.some((a) => a.team === t));
  if (cfg.eco && cfg.eco.on) add(!noAcc.length, 'حسابات الفرق', noAcc.length ? 'بدون حساب: ' + noAcc.join('، ') : 'كل فريق له حساب');
  const wait = (await userAccounts()).filter((a) => a.st === 'wait').length; add(!wait, 'طلبات الحسابات', wait ? `${wait} ينتظر موافقتك` : 'ما فيه طلبات معلّقة');
  const missed = await missedFixtures(site); add(!missed.length, 'المباريات الفائتة', missed.length ? missed.map((f) => `${f.t1} × ${f.t2} (${rDay(Date.parse(f.date))})`).join('، ') : 'كل المباريات اللي فات موعدها لها نتيجة');
  const fx = (await getJSON('fixtures', [])).filter((f) => f && (!f.site || f.site === site)), up = fx.filter((f) => Date.parse(f.date) > Date.now());
  add(up.length > 0, 'المباريات القادمة', up.length ? `${up.length} مباراة قادمة، أقربها ${rDay(Math.min(...up.map((f) => Date.parse(f.date))))}` : 'ما فيه مباريات قادمة مضافة');
  const badT = [...new Set(fx.flatMap((f) => [f.t1, f.t2]).filter((t) => t && !cfg.teams[t]))]; add(!badT.length, 'أسماء الفرق في المواعيد', badT.length ? 'فرق غير موجودة: ' + badT.join('، ') : 'سليمة');
  const roster = new Set(); Object.values(cfg.teams || {}).forEach((t) => (t.players || []).forEach((p) => roster.add(p.name))); (cfg.free || []).forEach((p) => roster.add(p.name)); (cfg.transfers || []).forEach((t) => roster.add(t.player));
  const ms = await finishedMatches(site), lost = [...new Set(ms.flatMap((m) => (m.events || []).map((e) => e.player)).filter((n) => n && !roster.has(n)))];
  add(!lost.length, 'أسماء اللاعبين في المباريات', lost.length ? 'أسماء ما لها لاعب في الفرق (إحصائياتها ما تنحسب صح): ' + lost.join('، ') : 'كل الأسماء مطابقة');
  const dup = fx.filter((f, i) => fx.some((g, j) => j < i && g.date === f.date && g.t1 === f.t1 && g.t2 === f.t2)); add(!dup.length, 'مواعيد مكررة', dup.length ? dup.map((f) => `${f.t1} × ${f.t2}`).join('، ') : 'ما فيه');
  add(!!process.env.DELETE_PIN, 'الرمز الرئيسي', process.env.DELETE_PIN ? 'مضبوط في إعدادات الاستضافة' : 'غير مضبوط — لو نسيت رمز المسؤول ما فيه طريقة رجوع');
  return out;
}
async function notifyKey(hash, payload) {
  try {
    const site = hash;
    const flat = (await redis(['HGETALL', hash])) || [];
    if (!flat.length) return 0;
    const v = await vapid(); let ok = 0;
    const jobs = [];
    for (let i = 0; i < flat.length; i += 2) {
      let sub = null; try { sub = JSON.parse(flat[i + 1]); } catch (e) {}
      if (!sub || !sub.endpoint) continue;
      const k = flat[i];
      jobs.push(pushOne(v, sub, payload).then((st) => { if (st === 404 || st === 410) return redis(['HDEL', hash, k]); if (st < 300) ok++; }).catch(() => {}));
    }
    await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 5000))]);
    return ok;
  } catch (e) { return 0; }
}

/* ---------- member accounts: students and others sign up, the admin accepts them ---------- */
const userOf = (role) => (typeof role === 'string' && role.startsWith('user|') ? role.slice(5) : null);
async function userAcc(id) { if (!id) return null; const v = await redis(['HGET', 'uacc', id]); try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }
async function userAccounts() { const flat = (await redis(['HGETALL', 'uacc'])) || [], out = []; for (let i = 1; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i])); } catch (e) {} } return out.sort((a, b) => String(b.t).localeCompare(String(a.t))); }
const passHash = (id, pass) => crypto.scryptSync(String(pass), 'murtqa-user|' + id, 32).toString('hex');
// staff, team accounts and accepted member accounts see everything meant for members
async function member(role) { if (atLeast(role, 'operator') || teamOf(role)) return true; const a = await userAcc(userOf(role)); return !!(a && a.st === 'ok'); }

/* ---------- visitors see a short name (first name, longer only when two players share it) ---------- */
let NM = null;
async function nameMap() {
  if (NM && Date.now() - NM.at < 60e3) return NM;
  const all = new Set(), add = (n) => { n = String(n || '').trim(); if (/\s/.test(n)) all.add(n); };
  for (const s of SITES) {
    const c = (await getJSON('cfg:' + s, null)) || {};
    Object.values(c.teams || {}).forEach((t) => (t.players || []).forEach((p) => add(p.name)));
    (c.free || []).forEach((p) => add(p.name)); (c.transfers || []).forEach((t) => add(t.player)); (c.auctions || []).forEach((a) => add(a.player));
    const flat = (await redis(['HGETALL', 'm:' + s])) || [];
    for (let i = 1; i < flat.length; i += 2) { try { (JSON.parse(flat[i]).events || []).forEach((e) => { add(e.player); add(e.og); }); } catch (e) {} }
  }
  const list = [...all], W = list.map((n) => n.split(/\s+/)), toS = {}, toF = {};
  list.forEach((n, i) => { const w = W[i]; let k = 1; while (k < w.length && W.some((v, j) => j !== i && v.slice(0, k).join(' ') === w.slice(0, k).join(' '))) k++; const sh = w.slice(0, k).join(' '); if (sh !== n) { toS[n] = sh; toF[sh] = n; } });
  const keys = Object.keys(toS).sort((a, b) => b.length - a.length);
  const RE = keys.length ? new RegExp(keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') : null;
  const txt = (v) => (typeof v === 'string' && RE && v.length > 3 ? v.replace(RE, (m) => toS[m] || m) : v);
  const walk = (o) => (Array.isArray(o) ? o.map(walk) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [txt(k), walk(v)])) : txt(o));
  NM = { at: Date.now(), short: walk, text: txt, full: (v) => toF[String(v || '').trim()] || v };
  return NM;
}
// a device that read the short names (the match sites read the roster without logging in) sends them back: store the full name
async function fullNames(m) {
  const M = await nameMap();
  (m.events || []).forEach((e) => { if (e.player) e.player = M.full(e.player); if (e.og) e.og = M.full(e.og); });
  if (m.present) ['t1', 't2'].forEach((k) => { m.present[k] = (m.present[k] || []).map(M.full); });
  return m;
}
// what visitors may not see: money (balances, transfers, auctions, prices)
function publicCfg(cfg) {
  // visitors see the order by balance (the champion is the richest team) but never the amounts
  if (cfg.eco && cfg.eco.on && cfg.balances) { const B = cfg.balances; cfg.balRank = Object.keys(B).sort((a, b) => B[b] - B[a]); }
  if (Array.isArray(cfg.seasons)) cfg.seasons = cfg.seasons.map((s) => Object.assign({}, s, { table: (s.table || []).map(({ bal, ...r }) => r) }));
  cfg.eco = Object.assign({}, cfg.eco, { on: false }); delete cfg.balances; delete cfg.fund;
  cfg.transfers = []; cfg.adj = []; cfg.auctions = [];
  Object.values(cfg.teams || {}).forEach((t) => (t.players || []).forEach((p) => { delete p.price; delete p.from; }));
  (cfg.free || []).forEach((p) => { delete p.price; });
  return cfg;
}
// auction requests: Tuesday 9 pm to midnight, Riyadh time
// the week of an auction starts on Tuesday (Riyadh date of that Tuesday)
const aucWeek = (ms) => { const r = new Date((ms || Date.now()) + 3 * 3600e3); r.setUTCDate(r.getUTCDate() - ((r.getUTCDay() + 5) % 7)); return r.toISOString().slice(0, 10); };
// a team goes after one player of another team a week (request or bid), won or lost; defending its own player is free
async function aucClaim(site, team, player, ms) {
  const k = `aucwk:${site}:${team}:${aucWeek(ms)}`;
  if (await redis(['SET', k, player, 'NX', 'EX', 15 * 86400])) return true;
  return (await redis(['GET', k])) === player;
}
const aucReqOpen = (d) => { const r = new Date((d || Date.now()) + 3 * 3600e3); return r.getUTCDay() === 2 && r.getUTCHours() >= 21; };

module.exports = { health, rDay, notifyFollow, pushStats, endSeason, missedFixtures, reminders, saveSnap, restoreSnap, aucWeek, aucClaim, userOf, userAcc, userAccounts, passHash, member, nameMap, fullNames, publicCfg, aucReqOpen, notifyTeams, notifyStaff, aucParties, tick, teamAccounts, teamForCode, codeTaken, teamOf, sha, salt, finishedMatches, balances, sellCut, adjAmount, vapid, encryptPush, vapidAuth, notify, b64u, suspensions, renameLeague, SITES, ROLES, redis, getJSON, setJSON, body, roleForCode, setCode, allCodes, sign, verify, roleOf, atLeast, rateLimit, audit, getCfg, addResults7, cleanMatch, str, num, wrap };
