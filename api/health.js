// GET /api/health — quick check of the setup (no secrets shown).
import { storeKind } from '../lib/store.mjs';
import { waEnabled } from '../lib/whatsapp.mjs';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    database: storeKind,              // upstash | redis | none | file
    teamCode: Boolean(process.env.TEAM_CODE),
    circleCode: Boolean(process.env.CIRCLE_CODE),
    smartFill: Boolean(process.env.ANTHROPIC_API_KEY),
    reminderKey: Boolean(process.env.CRON_SECRET),
    whatsapp: waEnabled(),
    envKeysSeen: Object.keys(process.env).filter((k) => /REDIS|KV_|UPSTASH/.test(k)).sort(),
  });
}
