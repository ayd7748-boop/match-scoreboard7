// سجل مباريات دوري مرتقى — API
// GET    /api/matches?site=match-scoreboard7         -> قائمة المباريات
// POST   /api/matches   {site, match}                 -> حفظ/تحديث مباراة (من المواقع الأربعة)
// DELETE /api/matches?site=...&id=...  (x-pin header) -> حذف مباراة (يتطلب الرمز DELETE_PIN)
const SITES = ['match-scoreboard6', 'match-scoreboard7', 'match-scoreboard8', 'match-scoreboard9'];
const ORIGIN_RE = /^https:\/\/(murtqa-[a-z0-9-]+|match-scoreboard\d*(-[a-z0-9]+)?)\.vercel\.app$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  if (!URL_ || !TOKEN) throw Object.assign(new Error('database not connected'), { code: 503 });
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const num = (v) => (Number.isFinite(+v) ? Math.max(0, Math.min(999, Math.round(+v))) : 0);

function clean(m) {
  const ev = Array.isArray(m.events) ? m.events.slice(0, 300).map((e) => ({
    type: str(e.type, 12), team: num(e.team), teamName: str(e.teamName, 40), player: str(e.player, 60),
    label: str(e.label, 80), min: num(e.min), half: num(e.half), pts: num(e.pts), star: !!e.star,
  })) : [];
  return {
    id: str(m.id, 40), date: str(m.date, 30), updated: new Date().toISOString(),
    status: m.status === 'finished' ? 'finished' : 'live',
    tournament: str(m.tournament, 80), program: str(m.program, 40),
    t1: str(m.t1, 40), t2: str(m.t2, 40), s1: num(m.s1), s2: num(m.s2), half: num(m.half) || 1,
    pens: Array.isArray(m.pens) && m.pens.length === 2 ? [num(m.pens[0]), num(m.pens[1])] : null,
    events: ev,
    log: Array.isArray(m.log) ? m.log.slice(-500).map((l) => str(l, 240)) : [],
  };
}

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  if (ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'content-type,x-pin');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  res.setHeader('Cache-Control', 'no-store');

  try {
    if (req.method === 'GET') {
      if (req.query.health) return res.status(200).json({ ok: true, db: !!(URL_ && TOKEN), pin: !!process.env.DELETE_PIN });
      const site = str(req.query.site, 40);
      if (!SITES.includes(site)) {
        const counts = {};
        for (const s of SITES) counts[s] = Number(await redis(['HLEN', 'm:' + s])) || 0;
        return res.status(200).json({ counts });
      }
      const flat = (await redis(['HGETALL', 'm:' + site])) || [];
      const list = [];
      for (let i = 1; i < flat.length; i += 2) { try { list.push(JSON.parse(flat[i])); } catch (e) {} }
      list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return res.status(200).json({ site, matches: list });
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
      if (!body || !SITES.includes(body.site) || !body.match || !body.match.id) return res.status(400).json({ error: 'bad request' });
      const m = clean(body.match);
      const raw = JSON.stringify(m);
      if (raw.length > 250000) return res.status(413).json({ error: 'too large' });
      // never downgrade a finished match back to live
      const prev = await redis(['HGET', 'm:' + body.site, m.id]);
      if (prev) { try { const p = JSON.parse(prev); if (p.status === 'finished' && m.status === 'live') m.status = 'finished'; } catch (e) {} }
      await redis(['HSET', 'm:' + body.site, m.id, JSON.stringify(m)]);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const pin = process.env.DELETE_PIN;
      if (!pin) return res.status(403).json({ error: 'no-pin-configured' });
      if (String(req.headers['x-pin'] || '') !== pin) return res.status(401).json({ error: 'wrong-pin' });
      const site = str(req.query.site, 40), id = str(req.query.id, 40);
      if (!SITES.includes(site) || !id) return res.status(400).json({ error: 'bad request' });
      await redis(['HDEL', 'm:' + site, id]);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(e.code || 500).json({ error: String(e.message || e) });
  }
};
