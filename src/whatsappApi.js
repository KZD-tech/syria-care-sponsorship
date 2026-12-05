// System WhatsApp messages (consent link, pay link, receipt) sent through the `send-whatsapp` server function (Murpati).
// The number and the wording are decided on the server; the browser only says which kind of message and for whom.
import { supabase } from './supabase';

/** Resolves to { configured, ok, error }. Throws a readable error when the call itself fails. */
export async function sendWhatsapp({ kind, sponsorId, data, attachment }) {
  const { data: out, error } = await supabase.functions.invoke('send-whatsapp', { body: { kind, sponsor_id: sponsorId, data, ...(attachment ? { attachment } : {}) } });
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
    throw new Error(message || 'Mesej WhatsApp tidak dapat dihantar.');
  }
  return { configured: out?.configured !== false, ok: Boolean(out?.ok), error: out?.error || '' };
}

/** Plain-language result for a toast or a note. */
export const whatsappResultText = (r, phoneLabel = 'penaja') => (r.configured === false ? 'Penghantaran WhatsApp belum disambungkan di pelayan.' : r.ok ? `Mesej WhatsApp dihantar kepada ${phoneLabel}.` : `Mesej tidak dihantar: ${r.error || 'ralat tidak diketahui'}`);
