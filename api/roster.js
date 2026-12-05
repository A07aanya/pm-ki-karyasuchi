// PUT /api/roster {members} replaces the team list.
import { putRoster } from '../lib/store.mjs';
import { authed, body, cleanRoster } from '../lib/http.mjs';

export default async function handler(req, res) {
  if (!authed(req, res)) return;
  if (req.method !== 'PUT') return res.status(405).json({ error: 'method' });
  const members = cleanRoster((await body(req)).members);
  if (!members) return res.status(400).json({ error: 'bad_roster' });
  try { await putRoster(members); res.status(200).json({ ok: true, members }); }
  catch (e) { res.status(500).json({ error: 'store_failed' }); }
}
