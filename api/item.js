// POST /api/item {item} saves one entry; DELETE /api/item?id=... removes it.
import { putItem, delItem } from '../lib/store.mjs';
import { authed, body, cleanItem } from '../lib/http.mjs';

export default async function handler(req, res) {
  if (!authed(req, res)) return;
  try {
    if (req.method === 'POST') {
      const item = cleanItem((await body(req)).item);
      if (!item) return res.status(400).json({ error: 'bad_item' });
      await putItem(item);
      return res.status(200).json({ ok: true, item });
    }
    if (req.method === 'DELETE') {
      const id = String((req.query && req.query.id) || '');
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(400).json({ error: 'bad_id' });
      await delItem(id);
      return res.status(200).json({ ok: true });
    }
    res.status(405).json({ error: 'method' });
  } catch (e) {
    res.status(500).json({ error: 'store_failed' });
  }
}
