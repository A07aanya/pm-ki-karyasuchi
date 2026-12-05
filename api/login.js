// GET /api/login -> team names for the "Who are you?" screen.
// POST {person, circleCode?} -> {token}. No passwords: tap your name.
// Paras circle members (who see private entries) type CIRCLE_CODE once per phone.
import { getRoster, getAuth, setAuth } from '../lib/store.mjs';
import { makeToken } from '../lib/auth.mjs';
import { body } from '../lib/http.mjs';

const norm = (v) => String(v || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim().toLowerCase();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const roster = await getRoster();
    if (req.method === 'GET') return res.status(200).json({ people: roster.map((p) => ({ id: p.id, name: p.name, color: p.color })) });
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = await body(req);
    const me = roster.find((p) => p.id === String(b.person || ''));
    if (!me) return res.status(400).json({ error: 'unknown_person' });
    if (me.circle) {
      if (!process.env.CIRCLE_CODE) return res.status(403).json({ error: 'circle_code_missing' });
      if (!b.circleCode) return res.status(401).json({ error: 'circle_code_needed' });
      if (norm(b.circleCode) !== norm(process.env.CIRCLE_CODE)) return res.status(401).json({ error: 'circle_code' });
    }
    let a = await getAuth(me.id);
    if (!a || !a.ver) { a = { ver: Date.now() }; await setAuth(me.id, a); }
    res.status(200).json({ token: await makeToken(me.id, a.ver), person: me.id });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'login_failed', detail: String(e && e.message || e).slice(0, 200) });
  }
}
