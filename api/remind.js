// GET /api/remind — sends meeting reminders that are due. Call it every 5 minutes from a free
// scheduler (cron-job.org) with ?key=CRON_SECRET or "Authorization: Bearer CRON_SECRET".
import { getAll, getPrefs, once } from '../lib/store.mjs';
import { notify, label, fmtTime } from '../lib/push.mjs';
import { sendWhatsApp, waEnabled } from '../lib/whatsapp.mjs';

const CLOSED = new Set(['Done', 'Closed', 'Won', 'Lost', 'Cancelled', 'Met']);
const DEFAULT_LEADS = [30];

function nowIST() {
  const d = new Date(Date.now() + 5.5 * 3600e3);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(500).json({ error: 'set CRON_SECRET in Vercel first' });
  const given = String(req.query.key || '') || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (given !== secret) return res.status(401).json({ error: 'wrong key' });
  try {
    const { roster, items } = await getAll();
    const prefs = await getPrefs();
    const { date, min } = nowIST();
    const name = (id) => (roster.find((p) => p.id === id) || {}).name || '';
    let push = 0, wa = 0;
    for (const it of items) {
      if (it.kind === 'free' || it.kind === 'busy' || it.date !== date || !Number.isInteger(it.start) || CLOSED.has(it.status)) continue;
      const until = it.start - min;
      if (until <= 0) continue;
      for (const pid of it.who || []) {
        const pref = prefs[pid] || {};
        const leads = Array.isArray(pref.leads) ? pref.leads : DEFAULT_LEADS;
        // the largest reminder time this meeting has reached (catches up if the timer ran late)
        const lead = leads.filter((l) => until <= l && until > l - 15).sort((a, b) => a - b)[0];
        if (!lead) continue;
        if (!(await once(`${it.id}:${it.date}:${it.start}:${pid}:${lead}`))) continue;
        const title = it.title || label(it.kind);
        const others = (it.who || []).filter((w) => w !== pid).map(name).filter(Boolean);
        const msg = { title: `In ${until} min: ${title}`, body: `${fmtTime(it.start)}${others.length ? ' with ' + others.join(', ') : ''}`, tag: 'r-' + it.id, url: '/' };
        push += await notify([pid], msg).catch(() => 0);
        if (pref.whatsapp && pref.phone && waEnabled()) {
          if (await sendWhatsApp(pref.phone, [title, fmtTime(it.start), String(until)]).catch(() => false)) wa++;
        }
      }
    }
    res.status(200).json({ ok: true, at: `${date} ${fmtTime(min)} IST`, push, whatsapp: wa });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'remind_failed' });
  }
}
