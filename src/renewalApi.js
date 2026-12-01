// Renewal answers. The sponsor's page uses only renewal_view / renewal_respond (no login); staff use the other two.
import { supabase } from './supabase';

const fail = error => { throw new Error(error?.message || 'Sambungan gagal. Sila cuba lagi.'); };

export async function viewRenewal(token) {
  const { data, error } = await supabase.rpc('renewal_view', { p_token: token });
  if (error) fail(error);
  return data;
}

/** decision: 'agree' | 'decline'. Resolves to { status: 'agreed' | 'declined' | 'already_answered' | 'expired' | 'revoked' | 'invalid' | 'bad_decision' }. */
export async function respondRenewal({ token, decision, note }) {
  const { data, error } = await supabase.rpc('renewal_respond', { p_token: token, p_decision: decision, p_note: note || null, p_agent: String(globalThis.navigator?.userAgent || '').slice(0, 300) });
  if (error) fail(error);
  return data;
}

/** Staff: create the private link for a sponsor. Resolves to { id, token, expires_at }; the token is shown only now. */
export async function createRenewalRequest(sponsorId, snapshot, days = 21) {
  const { data, error } = await supabase.rpc('renewal_create', { p_sponsor: sponsorId, p_snapshot: snapshot, p_days: days });
  if (error) fail(error);
  return data;
}

/** Staff: the answer has been dealt with (sponsorship extended, or the deduction stopped). */
export async function markRenewalHandled(id, name) {
  const { error } = await supabase.rpc('renewal_mark_handled', { p_id: id, p_name: name || null });
  if (error) fail(error);
}
