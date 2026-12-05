// POST /api/parse {text, today, weekday, team, me} -> one entry, read by Claude.
// Needs ANTHROPIC_API_KEY in the Vercel project's environment variables. Without it the page
// falls back to its own simpler reader.
import { body } from '../lib/http.mjs';
import { viewerFrom } from '../lib/auth.mjs';

export default async function handler(req, res) {
  if (!(await viewerFrom(req).catch(() => null))) return res.status(401).json({ error: 'login_required' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'no_ai' });
  const b = await body(req);
  const text = String(b.text || '').slice(0, 1500);
  if (!text.trim()) return res.status(400).json({ error: 'empty' });
  const team = Array.isArray(b.team) ? b.team.slice(0, 12).map((n) => String(n).slice(0, 40)).join(', ') : '';
  const prompt = `Turn this spoken or typed note into ONE schedule entry for a startup team. The note may be English, Hindi or Hinglish; write fields in English (Roman script).
Today is ${String(b.weekday || '').slice(0, 12)}, ${String(b.today || '').slice(0, 10)}. Team members: ${team}. The person speaking is ${String(b.me || 'a team member').slice(0, 40)} ("me"/"main"/"mera" means them). "Paras sir" or "PM" means Paras Mani.
Kinds: "followup" (call or chase a contact), "client" (meeting with a client or organisation about business), "team" (internal meeting of a team or project like Squirrel Social, Ostaad, Chai, D2C launch), "appt" (appointment for Paras Mani with an outside person: officials, universities, directors), "free" (someone saying when they are free).
Reply with only JSON: {"kind":..., "title":"contact / client / team / person name, short", "date":"YYYY-MM-DD or empty", "start":"HH:MM 24h or empty", "end":"HH:MM or empty", "who":[exact team member names involved], "agenda":"short or empty", "notes":"phone numbers or other details or empty", "lead":"client acquisition lead name or empty", "nextDate":"YYYY-MM-DD or empty", "requirements":"or empty"}
Note: """${text}"""`;
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 600, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!r.ok) return res.status(502).json({ error: 'ai_failed', status: r.status });
    const out = await r.json();
    const t = (out.content || []).map((c) => c.text || '').join('');
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) return res.status(502).json({ error: 'ai_bad_json' });
    res.status(200).json(JSON.parse(m[0]));
  } catch (e) {
    res.status(502).json({ error: 'ai_failed' });
  }
}
