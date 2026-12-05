// GET /api/data — the whole board: team, entries and a revision number.
import { getAll } from '../lib/store.mjs';
import { authed } from '../lib/http.mjs';

export default async function handler(req, res) {
  if (!authed(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  try {
    const d = await getAll();
    res.status(200).json({ ...d, ai: Boolean(process.env.ANTHROPIC_API_KEY) });
  } catch (e) {
    res.status(500).json({ error: 'store_failed' });
  }
}
