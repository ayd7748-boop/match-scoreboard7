// GET /api/photo?id=...   image (public, cached)
// POST /api/photo {data}  manager+ ; data = data:image/webp|jpeg|png;base64,...
const L = require('./_lib');
module.exports = L.wrap(async (req, res) => {
  if (req.method === 'GET') {
    const id = L.str(req.query.id, 40).replace(/[^a-z0-9]/gi, '');
    const v = id && await L.redis(['GET', 'ph:' + id]);
    if (!v) return res.status(404).json({ error: 'not found' });
    const m = /^data:(image\/(webp|jpeg|png));base64,(.+)$/.exec(v);
    if (!m) return res.status(404).json({ error: 'bad image' });
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(Buffer.from(m[3], 'base64'));
  }
  if (req.method === 'POST') {
    const b = L.body(req);
    const role = L.roleOf(req, b);
    if (!L.atLeast(role, 'manager')) return res.status(401).json({ error: 'need-code' });
    const d = String(b.data || '');
    if (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(d)) return res.status(400).json({ error: 'bad image' });
    if (d.length > 400000) return res.status(413).json({ error: 'image too large' });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await L.redis(['SET', 'ph:' + id, d]);
    return res.status(200).json({ id });
  }
  return res.status(405).json({ error: 'method' });
});
