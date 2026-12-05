// GET /api/health — quick check of the setup (no secrets shown).
import { storeKind } from '../lib/store.mjs';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    database: storeKind,              // upstash | redis | none | file
    teamCode: Boolean(process.env.TEAM_CODE),
    smartFill: Boolean(process.env.ANTHROPIC_API_KEY),
    envKeysSeen: Object.keys(process.env).filter((k) => /REDIS|KV_|UPSTASH/.test(k)).sort(),
  });
}
