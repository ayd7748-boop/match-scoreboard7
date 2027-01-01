// One function for several endpoints, because the hosting plan allows 12 functions.
// /api/vote, /api/predict, /api/bid and /api/fixtures reach this file through vercel.json (…?fn=name).
const H = { vote: require('./_vote'), predict: require('./_predict'), bid: require('./_bid'), fixtures: require('./_fixtures') };
module.exports = async (req, res) => {
  let fn = String((req.query && req.query.fn) || '');
  if (!H[fn]) { const m = /\/api\/(vote|predict|bid|fixtures)(?:[/?]|$)/.exec(req.url || ''); fn = m ? m[1] : ''; }
  if (!H[fn]) return res.status(404).json({ error: 'fn' });
  if (req.query) delete req.query.fn;
  return H[fn](req, res);
};
