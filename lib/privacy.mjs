// What each person may see. Private entries are visible to the Paras circle and to the people
// added to them. Everyone else gets only an anonymous "Busy" block per attendee: no title,
// notes, agenda, other attendees or real id ever leave the server.
import crypto from 'node:crypto';

export const canSee = (it, v) => !it.private || v.circle || (it.who || []).includes(v.person);

export function viewFor(items, v) {
  const out = [];
  for (const it of items) {
    if (canSee(it, v)) { out.push(it); continue; }
    if (!it.date || !Number.isInteger(it.start) || it.status === 'Cancelled') continue;
    for (const pid of it.who || []) {
      const id = 'x' + crypto.createHash('sha256').update(it.id + ':' + pid).digest('hex').slice(0, 20);
      out.push({ id, kind: 'busy', title: 'Busy', locked: true, private: true, date: it.date, start: it.start, end: Number.isInteger(it.end) ? it.end : it.start + 60, who: [pid], status: '' });
    }
  }
  return out;
}
