// Phone/browser notifications (Web Push). Keys are made once and kept in the database,
// so there is nothing to set up. You can override them with VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY.
import webpush from 'web-push';
import { vapidKeys, getSubs, delSub } from './store.mjs';

let ready = null;
export async function keys() {
  if (!ready) {
    ready = (async () => {
      const k = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
        ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
        : await vapidKeys(() => webpush.generateVAPIDKeys());
      webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:team@pm-ki-karyasuchi.app', k.publicKey, k.privateKey);
      return k;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// Send {title, body, tag, url} to everyone in personIds (all subscribers when personIds is null).
export async function notify(personIds, msg) {
  await keys();
  const subs = (await getSubs()).filter((s) => !personIds || personIds.includes(s.person));
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(msg), { TTL: 60 * 60 * 12 });
    } catch (e) {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await delSub(s.endpoint).catch(() => {});
    }
  }));
  return subs.length;
}

/* ---------- wording, in India time ---------- */
const KL = { followup: 'Follow-up', client: 'Client meeting', team: 'Team meeting', appt: 'Appointment', free: 'Free time' };
export const label = (k) => KL[k] || 'Entry';
export function todayIST(offsetDays = 0) {
  const d = new Date(Date.now() + 5.5 * 3600e3 + offsetDays * 864e5);
  return d.toISOString().slice(0, 10);
}
export function fmtTime(m) {
  if (!Number.isInteger(m)) return '';
  let h = Math.floor(m / 60); const mm = m % 60; const ap = h >= 12 && h < 24 ? 'pm' : 'am'; h = h % 12 || 12;
  return `${h}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${ap}`;
}
export function when(i) {
  if (!i.date) return 'no date yet';
  const t = todayIST(), tm = todayIST(1);
  const d = i.date === t ? 'today' : i.date === tm ? 'tomorrow'
    : new Date(i.date + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return Number.isInteger(i.start) ? `${d}, ${fmtTime(i.start)}` : d;
}
