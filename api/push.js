// GET /api/push -> {publicKey}; POST {sub, person} saves this phone; DELETE {endpoint} removes it.
import { keys, notify } from '../lib/push.mjs';
import { putSub, delSub } from '../lib/store.mjs';
import { body } from '../lib/http.mjs';
import { login } from '../lib/auth.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const v = await login(req, res); if (!v) return;
    if (req.method === 'GET') return res.status(200).json({ publicKey: (await keys()).publicKey });
    const b = await body(req);
    if (req.method === 'POST') {
      const sub = b.sub, person = v.person;
      if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys || !/^[A-Za-z0-9_-]{1,64}$/.test(person))
        return res.status(400).json({ error: 'bad_sub' });
      await putSub({ endpoint: sub.endpoint, sub: { endpoint: sub.endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } }, person, at: Date.now() });
      if (b.test) await notify([person], { title: 'Notifications are on', body: 'You’ll hear about new meetings, changes and your morning plan.', tag: 'test', url: '/' });
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') { await delSub(String(b.endpoint || '')); return res.status(200).json({ ok: true }); }
    res.status(405).json({ error: 'method' });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'push_failed', detail: String(e && e.message || e).slice(0, 200) });
  }
}
