// Personal logins: each person has their own PIN; the server signs a session token so it always
// knows who is asking. Private entries are filtered on the server based on that.
import crypto from 'node:crypto';
import { secret, getAuth, getRoster } from './store.mjs';

const b64u = (b) => Buffer.from(b).toString('base64url');
async function key() { return process.env.SESSION_SECRET || secret(() => crypto.randomBytes(32).toString('hex')); }

export function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pin), salt, 32).toString('hex') };
}
export function pinMatches(pin, a) {
  const h = crypto.scryptSync(String(pin), a.salt, 32);
  const want = Buffer.from(a.hash, 'hex');
  return h.length === want.length && crypto.timingSafeEqual(h, want);
}
export async function makeToken(person, ver) {
  const body = b64u(JSON.stringify({ p: person, v: ver, t: Date.now() }));
  const sig = crypto.createHmac('sha256', await key()).update(body).digest('base64url');
  return body + '.' + sig;
}
const MAX_AGE = 180 * 864e5;
export async function viewerFrom(req) {
  const tok = String(req.headers['x-session'] || '');
  const [body, sig] = tok.split('.');
  if (!body || !sig) return null;
  const want = crypto.createHmac('sha256', await key()).update(body).digest('base64url');
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  let d; try { d = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (!d || Date.now() - d.t > MAX_AGE) return null;
  const a = await getAuth(d.p);
  if (!a || a.ver !== d.v) return null;            // PIN was reset: old logins stop working
  const roster = await getRoster();
  const me = roster.find((p) => p.id === d.p);
  if (!me) return null;                            // removed from the team
  return { person: me.id, name: me.name, circle: Boolean(me.circle), roster };
}
// Use in every route: returns the viewer, or answers 401 and returns null.
export async function login(req, res) {
  const v = await viewerFrom(req).catch((e) => { if (e && e.code === 'no_database') throw e; return null; });
  if (!v) { res.status(401).json({ error: 'login_required' }); return null; }
  return v;
}
