// Paras circle only. GET -> who has signed in. POST {action:'reset', person} -> signs that person
// out on every phone (they tap their name again; circle members re-enter the circle code).
import { getAuthIds, delAuth, failCount } from '../lib/store.mjs';
import { login } from '../lib/auth.mjs';
import { body, ID_RE } from '../lib/http.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const v = await login(req, res); if (!v) return;
    if (!v.circle) return res.status(403).json({ error: 'circle_only' });
    if (req.method === 'GET') return res.status(200).json({ hasPin: await getAuthIds(), circleCodeSet: Boolean(process.env.CIRCLE_CODE) });
    const b = await body(req);
    if (req.method === 'POST' && b.action === 'reset' && ID_RE.test(String(b.person))) {
      await delAuth(String(b.person)); await failCount(String(b.person), 'clear');
      return res.status(200).json({ ok: true });
    }
    res.status(400).json({ error: 'bad_request' });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'access_failed' });
  }
}
