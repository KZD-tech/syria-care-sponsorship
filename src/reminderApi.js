// Sending reminders through the WhatsApp Business API. The call goes to the `send-reminders` server function, which holds the API secrets,
// looks up each sponsor's number in the database, sends the template and records the reminder. See docs/whatsapp-api.md.
import { callFunction } from './functionsApi';
import { reminderMessages } from './reminderPayload';

/** The button is only live once the API has been connected and VITE_WHATSAPP_API=true is set for the build. */
export const whatsappApiEnabled = () => import.meta.env?.VITE_WHATSAPP_API === 'true';

const CHUNK = 12; // the server sends one message at a time with a pause (about 3.5 s each), so each call stays under the 60 s function limit

/**
 * Sends in batches. `links` (optional) maps sponsor id -> { pay, renewal }: the private pay link goes with the payment reminder and the
 * renewal answer link with the renewal messages. Resolves to { configured, results: [{ sponsorId, ok, error? }] } or throws a readable error.
 */
export async function sendRemindersViaApi(groups, today, links = {}) {
  const messages = groups.flatMap(g => reminderMessages(g, today).map(m => {
    const link = m.template === 'payment_reminder' ? links[g.sponsor.id]?.pay : links[g.sponsor.id]?.renewal;
    return { sponsor_id: g.sponsor.id, template: m.template, params: m.params, ...(link ? { link } : {}) };
  }));
  if (!messages.length) return { configured: true, results: [] };
  const results = [];
  for (let i = 0; i < messages.length; i += CHUNK) {
    const { data, error } = await callFunction('send-reminders', { messages: messages.slice(i, i + CHUNK) });
    if (error) {
      let message = '';
      try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
      throw new Error(message || 'Peringatan tidak dapat dihantar melalui API.');
    }
    if (data?.configured === false) return { configured: false, results: [] };
    results.push(...(data?.results || []).map(r => ({ sponsorId: r.sponsor_id, ok: Boolean(r.ok), error: r.error || '' })));
  }
  return { configured: true, results };
}
