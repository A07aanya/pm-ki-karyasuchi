// Shared helpers for the API routes: team code check, body parsing, cleaning input.
import crypto from 'node:crypto';

export function authed(req, res) {
  const code = process.env.TEAM_CODE;
  if (!code) return true; // no code set: anyone with the link can use it
  const got = String(req.headers['x-team-code'] || '');
  const a = Buffer.from(got.trim().toLowerCase()), b = Buffer.from(code.trim().toLowerCase());
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  res.status(401).json({ error: 'code_required' });
  return false;
}

export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

const KINDS = new Set(['followup', 'client', 'team', 'appt', 'free', 'busy']);
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const str = (v, n) => String(v ?? '').slice(0, n);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
const min = (v) => (Number.isInteger(v) && v >= 0 && v <= 1440 ? v : null);

export function cleanItem(x) {
  if (!x || !ID.test(String(x.id)) || !KINDS.has(x.kind)) return null;
  return {
    id: String(x.id), kind: x.kind, title: str(x.title, 160), date: day(x.date),
    start: min(x.start), end: min(x.end),
    who: Array.isArray(x.who) ? x.who.filter((w) => ID.test(String(w))).slice(0, 20).map(String) : [],
    agenda: str(x.agenda, 600), notes: str(x.notes, 600), lead: str(x.lead, 160), nextDate: day(x.nextDate),
    timeline: str(x.timeline, 160), reqs: str(x.reqs, 600), status: str(x.status, 40),
    by: ID.test(String(x.by || '')) ? String(x.by) : '', at: Date.now(), private: Boolean(x.private),
  };
}

export function cleanRoster(list) {
  if (!Array.isArray(list)) return null;
  const out = list.slice(0, 12).filter((p) => p && ID.test(String(p.id)) && String(p.name || '').trim())
    .map((p) => ({ id: String(p.id), name: str(p.name, 40).trim(), color: /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#f08c00', circle: Boolean(p.circle) }));
  return out.length ? out : null;
}
