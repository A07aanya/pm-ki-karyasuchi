// Storage for PM ki Karyasuchi.
// On Vercel: Upstash Redis (add it from the project's Storage tab; it sets the env vars below).
// Locally with no env vars: a JSON file (.data.json) so `node serve.mjs` just works.
import fs from 'node:fs';
import path from 'node:path';
import seed from './seed.mjs';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const P = 'pmk:'; // key prefix

export const hasRedis = Boolean(URL_ && TOKEN);

async function redis(cmds) {
  const r = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  const out = await r.json();
  for (const x of out) if (x.error) throw new Error(x.error);
  return out.map((x) => x.result);
}

/* ---------- local file fallback ---------- */
const FILE = path.join(process.cwd(), '.data.json');
function readFile() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; }
}
function writeFile(d) { fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); }
function local() {
  let d = readFile();
  if (!d) { d = { roster: seed.roster, items: Object.fromEntries(seed.items.map((i) => [i.id, i])), rev: 1 }; writeFile(d); }
  return d;
}

/* ---------- public API ---------- */
async function ensureSeeded() {
  const [seeded] = await redis([['SETNX', P + 'seeded', '1']]);
  if (seeded === 1) {
    const cmds = [['SET', P + 'roster', JSON.stringify(seed.roster)]];
    if (seed.items.length) cmds.push(['HSET', P + 'items', ...seed.items.flatMap((i) => [i.id, JSON.stringify(i)])]);
    cmds.push(['INCR', P + 'rev']);
    await redis(cmds);
  }
}

export async function getAll() {
  if (!hasRedis) {
    const d = local();
    return { roster: d.roster, items: Object.values(d.items), rev: d.rev };
  }
  await ensureSeeded();
  const [roster, flat, rev] = await redis([['GET', P + 'roster'], ['HGETALL', P + 'items'], ['GET', P + 'rev']]);
  const items = [];
  for (let i = 1; i < (flat || []).length; i += 2) {
    try { items.push(JSON.parse(flat[i])); } catch { /* skip bad row */ }
  }
  return { roster: roster ? JSON.parse(roster) : [], items, rev: Number(rev || 0) };
}

export async function putItem(item) {
  if (!hasRedis) { const d = local(); d.items[item.id] = item; d.rev++; writeFile(d); return; }
  await redis([['HSET', P + 'items', item.id, JSON.stringify(item)], ['INCR', P + 'rev']]);
}

export async function delItem(id) {
  if (!hasRedis) { const d = local(); delete d.items[id]; d.rev++; writeFile(d); return; }
  await redis([['HDEL', P + 'items', id], ['INCR', P + 'rev']]);
}

export async function putRoster(members) {
  if (!hasRedis) { const d = local(); d.roster = members; d.rev++; writeFile(d); return; }
  await redis([['SET', P + 'roster', JSON.stringify(members)], ['INCR', P + 'rev']]);
}
