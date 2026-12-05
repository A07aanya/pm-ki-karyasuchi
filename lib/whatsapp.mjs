// WhatsApp reminders through Meta's WhatsApp Cloud API (official). Optional: only used when
// WHATSAPP_TOKEN and WHATSAPP_PHONE_ID are set. Business-started messages must use an approved
// template; see README for the one to create.
export const waEnabled = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

export function cleanPhone(v) {
  let d = String(v || '').replace(/[^\d]/g, '');
  if (d.length === 10) d = '91' + d;            // Indian mobile without country code
  if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  return d.length >= 11 && d.length <= 15 ? d : '';
}

export async function sendWhatsApp(phone, params) {
  if (!waEnabled() || !phone) return false;
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: phone, type: 'template',
      template: {
        name: process.env.WHATSAPP_TEMPLATE || 'meeting_reminder',
        language: { code: process.env.WHATSAPP_LANG || 'en' },
        components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t).slice(0, 200) })) }],
      },
    }),
  });
  return r.ok;
}
