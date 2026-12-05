// POST /api/item {item} or {items:[...]} saves entries; DELETE /api/item?id=... removes one.
// Saving tells the people involved by notification (if they turned notifications on).
import { putItem, putItems, delItem, getItem, getRoster } from '../lib/store.mjs';
import { notify, label, when } from '../lib/push.mjs';
import { authed, body, cleanItem } from '../lib/http.mjs';

async function tell(before, after, roster) {
  if (after.kind === 'free' || after.kind === 'busy') return;
  const name = (id) => (roster.find((p) => p.id === id) || {}).name || 'Someone';
  const by = name(after.by), title = after.title || label(after.kind);
  const newPeople = after.who.filter((w) => w !== after.by && !(before && before.who || []).includes(w));
  const moved = before && (before.date !== after.date || before.start !== after.start);
  const tasks = [];
  if (newPeople.length) tasks.push(notify(newPeople, { title: `${label(after.kind)}: ${title}`, body: `${by} added you · ${when(after)}`, tag: after.id, url: '/' }));
  const others = after.who.filter((w) => w !== after.by && !newPeople.includes(w));
  if (moved && others.length) tasks.push(notify(others, { title: `Moved: ${title}`, body: `${by} changed it to ${when(after)}`, tag: after.id, url: '/' }));
  await Promise.all(tasks);
}

export default async function handler(req, res) {
  if (!authed(req, res)) return;
  try {
    if (req.method === 'POST') {
      const b = await body(req);
      if (Array.isArray(b.items)) {
        const list = b.items.slice(0, 300).map(cleanItem).filter(Boolean);
        await putItems(list);
        const by = list[0] && list[0].by;
        if (list.length && by) {
          const roster = await getRoster();
          const nm = (roster.find((p) => p.id === by) || {}).name || 'Someone';
          await notify(roster.map((p) => p.id).filter((id) => id !== by), { title: 'Schedule updated', body: `${nm} imported ${list.length} entr${list.length === 1 ? 'y' : 'ies'} from a file`, tag: 'import', url: '/' }).catch(() => {});
        }
        return res.status(200).json({ ok: true, count: list.length });
      }
      const item = cleanItem(b.item);
      if (!item) return res.status(400).json({ error: 'bad_item' });
      const before = await getItem(item.id).catch(() => null);
      await putItem(item);
      try { await tell(before, item, await getRoster()); } catch { /* notifications are best-effort */ }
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
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'database_error', detail: String(e && e.message || e).slice(0, 200) });
  }
}
