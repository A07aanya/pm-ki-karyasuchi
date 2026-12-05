// GET /api/login -> team names for the login screen.
// POST {person, pin, create?, teamCode?, circleCode?} -> {token} for that person.
//   First time: create a 4-6 digit PIN (needs TEAM_CODE if set; Paras circle members also need CIRCLE_CODE).
import { getRoster, getAuth, getAuthIds, setAuth, failCount, lockLeft } from '../lib/store.mjs';
import { hashPin, pinMatches, makeToken } from '../lib/auth.mjs';
import { body } from '../lib/http.mjs';

// codes are compared without case, spaces or quote marks around them
const norm = (v) => String(v || '').trim().replace(/^["'`]+|["'`]+$/g, '').trim().toLowerCase();
const same = (a, b) => norm(a) !== '' && norm(a) === norm(b);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const roster = await getRoster();
    if (req.method === 'GET') {
      const has = new Set(await getAuthIds());
      return res.status(200).json({ people: roster.map((p) => ({ id: p.id, name: p.name, color: p.color, hasPin: has.has(p.id) })), teamCode: Boolean(process.env.TEAM_CODE) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = await body(req);
    const me = roster.find((p) => p.id === String(b.person || ''));
    if (!me) return res.status(400).json({ error: 'unknown_person' });
    const pin = String(b.pin || '');
    const a = await getAuth(me.id);
    if (!a) {
      if (!b.create) return res.status(409).json({ error: 'no_pin', circle: Boolean(me.circle) });
      if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: 'pin_format' });
      if (process.env.TEAM_CODE && !same(b.teamCode, process.env.TEAM_CODE)) return res.status(401).json({ error: 'team_code' });
      if (me.circle) {
        if (!process.env.CIRCLE_CODE) return res.status(403).json({ error: 'circle_code_missing' });
        if (!same(b.circleCode, process.env.CIRCLE_CODE)) return res.status(401).json({ error: 'circle_code', circle: true });
      }
      const ver = Date.now();
      await setAuth(me.id, { ...hashPin(pin), ver });
      return res.status(200).json({ token: await makeToken(me.id, ver), person: me.id });
    }
    if ((await failCount(me.id)) >= 5) return res.status(429).json({ error: 'locked', wait: Math.max(1, await lockLeft(me.id)) });
    if (!pinMatches(pin, a)) {
      const n = await failCount(me.id, true);
      if (n >= 5) return res.status(429).json({ error: 'locked', wait: Math.max(1, await lockLeft(me.id)) });
      return res.status(401).json({ error: 'wrong_pin', left: 5 - n });
    }
    await failCount(me.id, 'clear');
    res.status(200).json({ token: await makeToken(me.id, a.ver), person: me.id });
  } catch (e) {
    res.status(503).json({ error: e && e.code === 'no_database' ? 'no_database' : 'login_failed', detail: String(e && e.message || e).slice(0, 200) });
  }
}
