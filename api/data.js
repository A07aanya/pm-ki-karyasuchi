// GET /api/data — the board as this person may see it (private entries filtered on the server).
import { getAll, storeKind } from '../lib/store.mjs';
import { login } from '../lib/auth.mjs';
import { viewFor } from '../lib/privacy.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const v = await login(req, res); if (!v) return;
    const d = await getAll();
    res.status(200).json({
      roster: d.roster.map((p) => ({ id: p.id, name: p.name, color: p.color, ...(v.circle ? { circle: Boolean(p.circle) } : {}) })),
      items: viewFor(d.items, v), rev: d.rev, ai: Boolean(process.env.ANTHROPIC_API_KEY), store: storeKind,
      me: v.person, circle: v.circle,
    });
  } catch (e) {
    const reason = e && e.code === 'no_database' ? 'no_database' : 'database_error';
    res.status(503).json({ error: reason, store: storeKind, detail: String((e && e.message) || e).slice(0, 200) });
  }
}
