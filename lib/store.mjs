// Storage for PM ki Karyasuchi.
// On Vercel it uses whichever database is connected in the project's Storage tab:
//   - Upstash for Redis (REST keys like KV_REST_API_URL / UPSTASH_REDIS_REST_URL, any prefix), or
//   - Redis (a REDIS_URL connection string, any prefix).
// Locally with neither set: a JSON file (.data.json), so `node serve.mjs` just works.
import fs from 'node:fs';
import path from 'node:path';
import seed from './seed.mjs';

const env = process.env;
const findKey = (re) => Object.keys(env).filter((k) => re.test(k) && env[k]).sort((a, b) => a.length - b.length)[0];
const restUrlKey = findKey(/(KV_REST_API_URL|UPSTASH_REDIS_REST_URL)$/);
const restTokKey = restUrlKey && (findKey(new RegExp('^' + restUrlKey.replace(/URL$/, 'TOKEN') + '$')) || findKey(/(KV_REST_API_TOKEN|UPSTASH_REDIS_REST_TOKEN)$/));
const REST_URL = restUrlKey && env[restUrlKey];
const REST_TOKEN = restTokKey && env[restTokKey];
const redisUrlKey = !REST_URL ? findKey(/(^|_)(REDIS_URL|KV_URL)$/) : null;
const REDIS_URL = redisUrlKey && env[redisUrlKey];

export const storeKind = REST_URL && REST_TOKEN ? 'upstash' : REDIS_URL ? 'redis' : env.VERCEL ? 'none' : 'file';
const P = 'pmk:';

let client = null;
async function redis(cmds) {
  if (storeKind === 'upstash') {
    const r = await fetch(`${REST_URL.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${REST_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    if (!r.ok) throw new Error(`Upstash ${r.status}`);
    const out = await r.json();
    for (const x of out) if (x.error) throw new Error(x.error);
    return out.map((x) => x.result);
  }
  if (storeKind === 'redis') {
    if (!client) {
      const { createClient } = await import('redis');
      client = createClient({ url: REDIS_URL });
      client.on('error', () => {});
      await client.connect();
    }
    const res = [];
    for (const c of cmds) res.push(await client.sendCommand(c.map(String)));
    return res;
  }
  const e = new Error('no_database'); e.code = 'no_database'; throw e;
}

/* ---------- local file (only when running on your own computer) ---------- */
const FILE = path.join(process.cwd(), '.data.json');
function readFile() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; } }
function writeFile(d) { fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); }
function local() {
  let d = readFile();
  if (!d) { d = { roster: seed.roster, items: Object.fromEntries(seed.items.map((i) => [i.id, i])), rev: 1 }; writeFile(d); }
  return d;
}
const isFile = storeKind === 'file';

/* ---------- public API ---------- */
async function ensureSeeded() {
  const [seeded] = await redis([['SETNX', P + 'seeded', '1']]);
  if (Number(seeded) === 1) {
    const cmds = [['SET', P + 'roster', JSON.stringify(seed.roster)], ['SET', P + 'mig:remove-andy', '1'], ['SET', P + 'mig:privacy', '1']];
    if (seed.items.length) cmds.push(['HSET', P + 'items', ...seed.items.flatMap((i) => [i.id, JSON.stringify(i)])]);
    cmds.push(['INCR', P + 'rev']);
    await redis(cmds);
  }
}

function pairs(flat) {
  // HGETALL comes back as [k, v, k, v] (REST, sendCommand) or {k: v} (some clients)
  const vals = Array.isArray(flat) ? flat.filter((_, i) => i % 2 === 1) : Object.values(flat || {});
  const items = [];
  for (const v of vals) { try { items.push(JSON.parse(v)); } catch { /* skip */ } }
  return items;
}

// One-time clean-ups for boards created from older starting data.
const REMOVED = ['p-andy'];
async function migrate() {
  const [first] = await redis([['SETNX', P + 'mig:remove-andy', '1']]);
  if (Number(first) !== 1) return;
  const [rs, flat] = await redis([['GET', P + 'roster'], ['HGETALL', P + 'items']]);
  const cmds = [];
  try { const r = JSON.parse(rs || '[]'); const k = r.filter((p) => !REMOVED.includes(p.id)); if (k.length !== r.length) cmds.push(['SET', P + 'roster', JSON.stringify(k)]); } catch { /* keep */ }
  for (const it of pairs(flat)) {
    if ((it.who || []).some((w) => REMOVED.includes(w))) cmds.push(['HSET', P + 'items', it.id, JSON.stringify({ ...it, who: it.who.filter((w) => !REMOVED.includes(w)) })]);
  }
  if (cmds.length) { cmds.push(['INCR', P + 'rev']); await redis(cmds); }
}
// Paras circle: mark the circle and make Paras's register private, once.
const CIRCLE0 = ['p-paras', 'p-aanya', 'p-sree'], PRIVATE_KINDS = ['followup', 'client', 'appt'];
async function migratePrivacy() {
  const [first] = await redis([['SETNX', P + 'mig:privacy', '1']]);
  if (Number(first) !== 1) return;
  const [rs, flat] = await redis([['GET', P + 'roster'], ['HGETALL', P + 'items']]);
  const cmds = [];
  try { const r = JSON.parse(rs || '[]'); if (!r.some((p) => 'circle' in p)) cmds.push(['SET', P + 'roster', JSON.stringify(r.map((p) => ({ ...p, circle: CIRCLE0.includes(p.id) })))]); } catch { /* keep */ }
  for (const it of pairs(flat)) if (!('private' in it)) cmds.push(['HSET', P + 'items', it.id, JSON.stringify({ ...it, private: PRIVATE_KINDS.includes(it.kind) })]);
  if (cmds.length) { cmds.push(['INCR', P + 'rev']); await redis(cmds); }
}
function migratePrivacyFile(d) {
  if (d.mig && d.mig.privacy) return d;
  if (!(d.roster || []).some((p) => 'circle' in p)) d.roster = (d.roster || []).map((p) => ({ ...p, circle: CIRCLE0.includes(p.id) }));
  for (const it of Object.values(d.items || {})) if (!('private' in it)) it.private = PRIVATE_KINDS.includes(it.kind);
  d.mig = { ...(d.mig || {}), privacy: true }; d.rev++; writeFile(d); return d;
}
function migrateFile(d) {
  if (d.mig && d.mig.removeAndy) return d;
  d.roster = (d.roster || []).filter((p) => !REMOVED.includes(p.id));
  for (const it of Object.values(d.items || {})) it.who = (it.who || []).filter((w) => !REMOVED.includes(w));
  d.mig = { ...(d.mig || {}), removeAndy: true }; d.rev++; writeFile(d); return d;
}

export async function getAll() {
  if (isFile) { const d = migratePrivacyFile(migrateFile(local())); return { roster: d.roster, items: Object.values(d.items), rev: d.rev }; }
  await ensureSeeded();
  await migrate();
  await migratePrivacy();
  const [roster, flat, rev] = await redis([['GET', P + 'roster'], ['HGETALL', P + 'items'], ['GET', P + 'rev']]);
  return { roster: roster ? JSON.parse(roster) : [], items: pairs(flat), rev: Number(rev || 0) };
}

export async function putItem(item) {
  if (isFile) { const d = local(); d.items[item.id] = item; d.rev++; writeFile(d); return; }
  await redis([['HSET', P + 'items', item.id, JSON.stringify(item)], ['INCR', P + 'rev']]);
}

export async function delItem(id) {
  if (isFile) { const d = local(); delete d.items[id]; d.rev++; writeFile(d); return; }
  await redis([['HDEL', P + 'items', id], ['INCR', P + 'rev']]);
}

export async function putRoster(members) {
  if (isFile) { const d = local(); d.roster = members; d.rev++; writeFile(d); return; }
  await redis([['SET', P + 'roster', JSON.stringify(members)], ['INCR', P + 'rev']]);
}

export async function getItem(id) {
  if (isFile) { return local().items[id] || null; }
  const [v] = await redis([['HGET', P + 'items', id]]);
  try { return v ? JSON.parse(v) : null; } catch { return null; }
}

export async function getRoster() {
  if (isFile) return local().roster;
  const [v] = await redis([['GET', P + 'roster']]);
  try { return v ? JSON.parse(v) : []; } catch { return []; }
}

export async function putItems(list) {
  if (!list.length) return;
  if (isFile) { const d = local(); for (const i of list) d.items[i.id] = i; d.rev++; writeFile(d); return; }
  await redis([['HSET', P + 'items', ...list.flatMap((i) => [i.id, JSON.stringify(i)])], ['INCR', P + 'rev']]);
}

/* ---------- notification subscriptions ---------- */
export async function getSubs() {
  if (isFile) return Object.values(local().subs || {});
  const [flat] = await redis([['HGETALL', P + 'subs']]);
  return pairs(flat);
}
export async function putSub(rec) {
  if (isFile) { const d = local(); d.subs = d.subs || {}; d.subs[rec.endpoint] = rec; writeFile(d); return; }
  await redis([['HSET', P + 'subs', rec.endpoint, JSON.stringify(rec)]]);
}
export async function delSub(endpoint) {
  if (isFile) { const d = local(); if (d.subs) delete d.subs[endpoint]; writeFile(d); return; }
  await redis([['HDEL', P + 'subs', endpoint]]);
}
export async function vapidKeys(make) {
  if (isFile) { const d = local(); if (!d.vapid) { d.vapid = make(); writeFile(d); } return d.vapid; }
  const [v] = await redis([['GET', P + 'vapid']]);
  if (v) return JSON.parse(v);
  await redis([['SETNX', P + 'vapid', JSON.stringify(make())]]);
  const [v2] = await redis([['GET', P + 'vapid']]);
  return JSON.parse(v2);
}

/* ---------- per-person settings: reminder times, WhatsApp number ---------- */
export async function getPrefs() {
  if (isFile) return local().prefs || {};
  const [flat] = await redis([['HGETALL', P + 'prefs']]);
  const out = {};
  const arr = Array.isArray(flat) ? flat : Object.entries(flat || {}).flat();
  for (let i = 0; i + 1 < arr.length; i += 2) { try { out[arr[i]] = JSON.parse(arr[i + 1]); } catch { /* skip */ } }
  return out;
}
export async function putPref(person, pref) {
  if (isFile) { const d = local(); d.prefs = d.prefs || {}; d.prefs[person] = pref; writeFile(d); return; }
  await redis([['HSET', P + 'prefs', person, JSON.stringify(pref)]]);
}
// true the first time a key is seen (kept 3 days), so each reminder goes out once
export async function once(key) {
  if (isFile) { const d = local(); d.sent = d.sent || {}; if (d.sent[key]) return false; d.sent[key] = Date.now(); writeFile(d); return true; }
  const [r] = await redis([['SET', P + 'sent:' + key, '1', 'NX', 'EX', '259200']]);
  return r === 'OK';
}

/* ---------- logins ---------- */
export async function getAuth(person) {
  if (isFile) return (local().auth || {})[person] || null;
  const [v] = await redis([['HGET', P + 'auth', person]]);
  try { return v ? JSON.parse(v) : null; } catch { return null; }
}
export async function getAuthIds() {
  if (isFile) return Object.keys(local().auth || {});
  const [v] = await redis([['HKEYS', P + 'auth']]);
  return v || [];
}
export async function setAuth(person, a) {
  if (isFile) { const d = local(); d.auth = d.auth || {}; d.auth[person] = a; writeFile(d); return; }
  await redis([['HSET', P + 'auth', person, JSON.stringify(a)]]);
}
export async function delAuth(person) {
  if (isFile) { const d = local(); if (d.auth) delete d.auth[person]; writeFile(d); return; }
  await redis([['HDEL', P + 'auth', person]]);
}
// wrong-PIN counter: after 5 wrong tries the person waits LOCK_SECONDS (2 minutes)
export const LOCK_SECONDS = 120;
export async function failCount(person, add) {
  if (isFile) {
    const d = local(); d.fail = d.fail || {}; const f = d.fail[person];
    let n = f && Date.now() - f.t < LOCK_SECONDS * 1000 ? f.n : 0;
    if (add === 'clear') { delete d.fail[person]; writeFile(d); return 0; }
    if (add) { n++; d.fail[person] = { n, t: Date.now() }; writeFile(d); }
    return n;
  }
  if (add === 'clear') { await redis([['DEL', P + 'fail:' + person]]); return 0; }
  if (add) { const [n] = await redis([['INCR', P + 'fail:' + person], ['EXPIRE', P + 'fail:' + person, String(LOCK_SECONDS)]]); return Number(n); }
  const [n] = await redis([['GET', P + 'fail:' + person]]); return Number(n || 0);
}
export async function secret(make) {
  if (isFile) { const d = local(); if (!d.secret) { d.secret = make(); writeFile(d); } return d.secret; }
  const [v] = await redis([['GET', P + 'secret']]);
  if (v) return v;
  await redis([['SETNX', P + 'secret', make()]]);
  const [v2] = await redis([['GET', P + 'secret']]);
  return v2;
}

// seconds left before this person may try their PIN again
export async function lockLeft(person) {
  if (isFile) { const f = (local().fail || {})[person]; return f ? Math.max(0, Math.ceil((f.t + LOCK_SECONDS * 1000 - Date.now()) / 1000)) : 0; }
  const [t] = await redis([['TTL', P + 'fail:' + person]]);
  return Math.max(0, Number(t || 0));
}
