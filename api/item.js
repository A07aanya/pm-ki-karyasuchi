// POST /api/item {item} or {items:[...]} saves entries; DELETE /api/item?id=... removes one.
// Who is saving comes from the login, never from the page. People outside the Paras circle
// can't see, change or delete private entries they aren't part of, and can't mark entries private.
import { putItem, putItems, delItem, getItem, getRoster } from '../lib/store.mjs';
import { notify, label, when } from '../lib/push.mjs';
import { login } from '../lib/auth.mjs';
import { canSee } from '../lib/privacy.mjs';
import { body, cleanItem, ID_RE } from '../lib/http.mjs';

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

// Returns the entry to store, or null if this person may not write it.
function allowed(item, before, v) {
  item.by = v.person;
  if (before) {
    if (!canSee(before, v)) return null;
    if (!v.circle) item.private = Boolean(before.private); // only the circle can lock/unlock
  } else if (!v.circle) item.private = false;
  return item;
}

export default async function handler(req, res) {
  try {
    const v = await login(req, res); if (!v) return;
    if (req.method === 'POST') {
      const b = await body(req);
      if (Array.isArray(b.items)) {
        const list = [];
        let refused = 0;
        for (const raw of b.items.slice(0, 300)) {
          const it = cleanItem(raw); if (!it) continue;
          const ok = allowed(it, await getItem(it.id), v);
          ok ? list.push(ok) : refused++;
        }
        await putItems(list);
        if (list.length) {
          const roster = await getRoster();
          const to = roster.filter((p) => p.id !== v.person && (p.circle || !list.some((i) => i.private))).map((p) => p.id);
          await notify(to, { title: 'Schedule updated', body: `${v.name} imported ${list.length} entr${list.length === 1 ? 'y' : 'ies'} from a file`, tag: 'import', url: '/' }).catch(() => {});
        }
        return res.status(200).json({ ok: true, count: list.length, refused });
      }
      const item = cleanItem(b.item);
      if (!item) return res.status(400).json({ error: 'bad_item' });
      const before = await getItem(item.id);
      if (!allowed(item, before, v)) return res.status(403).json({ error: 'private' });
      await putItem(item);
      try { await tell(before, item, v.roster); } catch { /* notifications are best-effort */ }
      return res.status(200).json({ ok: true, item });
    }
    if (req.method === 'DELETE') {
      const id = String((req.query && req.query.id) || '');
      if (!ID_RE.test(id)) return res.status(400).json({ error: 'bad_id' });
      const before = await getItem(id);
      if (before && !canSee(before, v)) return res.status(403).json({ error: 'private' });
      await delItem(id);
      return res.status(200).json({ ok: true });
    }
    res.status(405).json({ error: 'method' });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'database_error', detail: String(e && e.message || e).slice(0, 200) });
  }
}
