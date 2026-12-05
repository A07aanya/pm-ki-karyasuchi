// GET /api/data — the whole board: team, entries and a revision number.
import { getAll, storeKind } from '../lib/store.mjs';
import { authed } from '../lib/http.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authed(req, res)) return;
  try {
    const d = await getAll();
    res.status(200).json({ ...d, ai: Boolean(process.env.ANTHROPIC_API_KEY), store: storeKind });
  } catch (e) {
    const reason = e && e.code === 'no_database' ? 'no_database' : 'database_error';
    res.status(503).json({ error: reason, store: storeKind, detail: String((e && e.message) || e).slice(0, 200) });
  }
}
