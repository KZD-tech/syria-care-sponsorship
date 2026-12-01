// Sending reminders through the WhatsApp Business API. The call goes to the `send-reminders` server function, which holds the API secrets,
// looks up each sponsor's number in the database, sends the template and records the reminder. See docs/whatsapp-api.md.
import { supabase } from './supabase';
import { reminderMessages } from './reminderPayload';

/** The button is only live once the API has been connected and VITE_WHATSAPP_API=true is set for the build. */
export const whatsappApiEnabled = () => import.meta.env?.VITE_WHATSAPP_API === 'true';

/** Up to 200 sponsors per call. Resolves to { configured, results: [{ sponsorId, ok, error? }] } or throws a readable error. */
export async function sendRemindersViaApi(groups, today) {
  const messages = groups.flatMap(g => reminderMessages(g, today).map(m => ({ sponsor_id: g.sponsor.id, template: m.template, params: m.params })));
  if (!messages.length) return { configured: true, results: [] };
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { messages } });
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
    throw new Error(message || 'Peringatan tidak dapat dihantar melalui API.');
  }
  return { configured: data?.configured !== false, results: (data?.results || []).map(r => ({ sponsorId: r.sponsor_id, ok: Boolean(r.ok), error: r.error || '' })) };
}
