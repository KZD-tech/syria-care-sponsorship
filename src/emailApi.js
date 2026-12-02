// Branded emails sent from the system through the `send-email` server function (Resend). See docs/email-resend.md.
import { supabase } from './supabase';
import { TODAY } from './domain';

/** Sending is only live once Resend is connected on the server and VITE_EMAIL_API=true is set for the build. Previews work without it. */
export const emailApiEnabled = () => import.meta.env?.VITE_EMAIL_API === 'true';

const CHUNK = 50; // the function takes at most 60 emails per call

async function call(body, fallback) {
  const { data, error } = await supabase.functions.invoke('send-email', { body });
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
    throw new Error(message || fallback);
  }
  return data;
}

/** What the reminder email for one sponsor says: unpaid months, and contracts about to end or ended (AutoInfaq / SI). */
export function reminderEmailData(group, today = TODAY, { renewalLink, payLink } = {}) {
  return {
    ...(renewalLink ? { renewalLink } : {}),
    ...(payLink ? { payLink } : {}),
    month: group.month || today.slice(0, 7),
    payments: group.items.filter(r => r.payment === 'due' || r.payment === 'overdue').map(r => ({ name: r.orphan.name, code: r.orphan.id, amount: Number(r.amount || 0), state: r.payment })),
    contracts: group.items.filter(r => r.expiry && r.orphan.endDate).map(r => ({ name: r.orphan.name, code: r.orphan.id, endDate: r.orphan.endDate, autoDebit: Boolean(r.autoDebit), ended: Boolean(r.ended) })),
  };
}

/** The email as it will be sent: { subject, html, text, to }. Nothing is sent. */
export async function previewEmail({ kind, sponsorId, data, attachment }) {
  return call({ mode: 'preview', kind, sponsor_id: sponsorId, data, attachment }, 'Pratonton emel tidak dapat dimuatkan.');
}

/** emails: [{ kind, sponsorId, data, attachment? }]. Resolves to { configured, results: [{ sponsorId, ok, error }] }. */
export async function sendEmails(emails) {
  const results = [];
  for (let i = 0; i < emails.length; i += CHUNK) {
    const part = emails.slice(i, i + CHUNK).map(e => ({ kind: e.kind, sponsor_id: e.sponsorId, data: e.data, ...(e.attachment ? { attachment: e.attachment } : {}) }));
    const data = await call({ mode: 'send', emails: part }, 'Emel tidak dapat dihantar.');
    if (data?.configured === false) return { configured: false, results: [] };
    results.push(...(data?.results || []).map(r => ({ sponsorId: r.sponsor_id, ok: Boolean(r.ok), error: r.error || '' })));
  }
  return { configured: true, results };
}
