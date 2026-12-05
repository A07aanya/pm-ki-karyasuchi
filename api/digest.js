// Morning plan, sent by Vercel Cron every day at 8:00 am India time (see vercel.json).
import { getAll } from '../lib/store.mjs';
import { notify, todayIST, fmtTime, label } from '../lib/push.mjs';
import { canSee } from '../lib/privacy.mjs';

const CLOSED = new Set(['Done', 'Closed', 'Won', 'Lost', 'Cancelled']);

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.authorization === `Bearer ${secret}` : /vercel-cron/i.test(String(req.headers['user-agent'] || ''));
  if (!ok) return res.status(401).json({ error: 'cron_only' });
  try {
    const { roster, items } = await getAll();
    const t = todayIST();
    const open = items.filter((i) => i.kind !== 'free' && !CLOSED.has(i.status));
    let sent = 0;
    for (const p of roster) {
      const v = { person: p.id, circle: Boolean(p.circle) };
      const overdueFU = open.filter((i) => canSee(i, v) && i.kind === 'followup' && i.date && i.date <= t).length;
      const mine = open.filter((i) => i.date === t && (i.who || []).includes(p.id))
        .sort((a, b) => (a.start ?? 9999) - (b.start ?? 9999));
      if (!mine.length && !overdueFU) continue;
      const lines = mine.slice(0, 4).map((i) => `${Number.isInteger(i.start) ? fmtTime(i.start) + ' ' : ''}${i.title || label(i.kind)}`);
      if (mine.length > 4) lines.push(`+${mine.length - 4} more`);
      if (overdueFU) lines.push(`${overdueFU} follow-up${overdueFU > 1 ? 's' : ''} due`);
      sent += await notify([p.id], { title: mine.length ? `Today: ${mine.length} on your plate` : 'Follow-ups waiting', body: lines.join(' · '), tag: 'digest', url: '/' });
    }
    res.status(200).json({ ok: true, sent });
  } catch (e) {
    res.status(503).json({ error: 'digest_failed' });
  }
}
