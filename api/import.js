// POST /api/import {text | pdf(base64), name, today, team} -> {entries:[...]} read by Claude.
// Used for PDFs and for spreadsheets the page can't read by itself. Needs ANTHROPIC_API_KEY.
import { body } from '../lib/http.mjs';
import { viewerFrom } from '../lib/auth.mjs';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (!(await viewerFrom(req).catch(() => null))) return res.status(401).json({ error: 'login_required' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'no_ai' });
  const b = await body(req);
  const team = Array.isArray(b.team) ? b.team.slice(0, 12).map((n) => String(n).slice(0, 40)).join(', ') : '';
  const text = typeof b.text === 'string' ? b.text.slice(0, 60000) : '';
  const pdf = typeof b.pdf === 'string' && b.pdf.length < 4_000_000 ? b.pdf : '';
  if (!text && !pdf) return res.status(400).json({ error: 'empty' });
  const instr = `This is Paras Mani's schedule file ("${String(b.name || 'file').slice(0, 80)}"). Read EVERY row and turn each into one entry.
Today is ${String(b.today || '').slice(0, 10)}. Dates in the file are Indian style day/month/year (05/12/26 = 2026-12-05). Team members: ${team}. "Paras sir"/"PM" = Paras Mani.
Kinds: "followup" (sheet of follow-up contacts), "client" (client/organisation meetings), "team" (internal team or project meetings), "appt" (appointments of Paras Mani with outside people), "free" (someone's free time).
Status must be one of — followup: To call, Called, Waiting, Done · client: Scheduled, Met, Follow up, Won, Lost · team: Scheduled, Done, Closed · appt: To schedule, Confirmed, Done, Cancelled. Pick the closest; if the file has no status use the first. Put any other status wording into notes.
Skip rows that have no name/title at all, and header rows.
If the file (or part of it) is a WEEKLY TIMETABLE — a grid of weekdays and times such as a class or work timetable — do not turn its cells into entries; instead list every filled slot in "timetable.blocks" (skip breaks/lunch/free), and put whose timetable it is in "timetable.person" if the file says (else empty).
Reply with only JSON: {"timetable":{"person":"","blocks":[{"day":"Mon","start":"HH:MM","end":"HH:MM","title":"class or activity"}]},"entries":[{"kind":"...","title":"name / client / team","date":"YYYY-MM-DD or empty","start":"HH:MM 24h or empty","end":"HH:MM or empty","who":[team member names attending],"agenda":"","notes":"phone, details","lead":"","nextDate":"YYYY-MM-DD or empty","timeline":"","requirements":"","status":"..."}]}`;
  const content = pdf
    ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf } }, { type: 'text', text: instr }]
    : [{ type: 'text', text: instr + '\n\nFile contents:\n"""' + text + '"""' }];
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 12000, messages: [{ role: 'user', content }] }),
    });
    if (!r.ok) return res.status(502).json({ error: 'ai_failed', status: r.status });
    const out = await r.json();
    const t = (out.content || []).map((c) => c.text || '').join('');
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) return res.status(502).json({ error: 'ai_bad_json' });
    const j = JSON.parse(m[0]);
    const tt = j.timetable && Array.isArray(j.timetable.blocks) ? { person: String(j.timetable.person || '').slice(0, 60), blocks: j.timetable.blocks.slice(0, 200) } : null;
    res.status(200).json({ entries: Array.isArray(j.entries) ? j.entries.slice(0, 300) : [], timetable: tt });
  } catch (e) {
    res.status(502).json({ error: 'ai_failed' });
  }
}
