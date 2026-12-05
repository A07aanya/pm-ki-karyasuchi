// PUT /api/roster {members} replaces the team list. Paras circle only.
import { putRoster } from '../lib/store.mjs';
import { login } from '../lib/auth.mjs';
import { body, cleanRoster } from '../lib/http.mjs';

export default async function handler(req, res) {
  try {
    const v = await login(req, res); if (!v) return;
    if (!v.circle) return res.status(403).json({ error: 'circle_only' });
    if (req.method !== 'PUT') return res.status(405).json({ error: 'method' });
    const members = cleanRoster((await body(req)).members);
    if (!members) return res.status(400).json({ error: 'bad_roster' });
    if (!members.some((p) => p.id === v.person && p.circle)) return res.status(400).json({ error: 'keep_yourself_in_circle' });
    await putRoster(members);
    res.status(200).json({ ok: true, members });
  } catch (e) { res.status(503).json({ error: 'store_failed' }); }
}
