// GET /api/prefs?person=ID -> {leads, phone, whatsapp}; PUT {person, leads, phone, whatsapp} saves them.
import { getPrefs, putPref } from '../lib/store.mjs';
import { authed, body } from '../lib/http.mjs';
import { cleanPhone, waEnabled } from '../lib/whatsapp.mjs';

const OK_LEADS = [10, 15, 30, 45, 60, 120];
export const DEFAULT_PREF = { leads: [30], phone: '', whatsapp: false };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authed(req, res)) return;
  try {
    const id = String((req.method === 'GET' ? req.query.person : (await body(req)).person) || '');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return res.status(400).json({ error: 'bad_person' });
    if (req.method === 'GET') {
      const p = (await getPrefs())[id] || DEFAULT_PREF;
      return res.status(200).json({ ...DEFAULT_PREF, ...p, waReady: waEnabled() });
    }
    if (req.method === 'PUT') {
      const b = await body(req);
      const leads = Array.isArray(b.leads) ? [...new Set(b.leads.map(Number).filter((n) => OK_LEADS.includes(n)))].sort((x, y) => y - x) : [30];
      const phone = cleanPhone(b.phone);
      if (b.phone && !phone) return res.status(400).json({ error: 'bad_phone' });
      const pref = { leads, phone, whatsapp: Boolean(b.whatsapp && phone) };
      await putPref(id, pref);
      return res.status(200).json({ ok: true, ...pref, waReady: waEnabled() });
    }
    res.status(405).json({ error: 'method' });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'prefs_failed' });
  }
}
