// Online payments. The sponsor's pages use pay_view / pay_due_mine and the `bayarcash` function; staff create pay links.
import { callFunction } from './functionsApi';
import { supabase } from './supabase';

/** The portal button and the pay link in reminders appear only once Bayarcash is connected on the server and VITE_ONLINE_PAYMENTS=true is set for the build. */
export const onlinePaymentsEnabled = () => import.meta.env?.VITE_ONLINE_PAYMENTS === 'true';

/** One-off FPX payment is offered next to Direct Debit. Set VITE_ONE_OFF_PAYMENTS=false to hide it (Direct Debit only). */
export const oneOffEnabled = () => import.meta.env?.VITE_ONE_OFF_PAYMENTS !== 'false';

const fail = (error, fallback = 'Sambungan gagal. Sila cuba lagi.') => { throw new Error(error?.message || fallback); };

async function invoke(body) {
  const { data, error } = await callFunction('bayarcash', body);
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body not JSON */ }
    throw new Error(message || 'Pintu bayaran tidak dapat dihubungi. Sila cuba lagi.');
  }
  return data;
}

/** Public pay page: { status: 'ok' | 'invalid' | 'expired' | 'revoked', sponsor: { name }, due: [...] }. */
export async function viewPay(token) {
  const { data, error } = await supabase.rpc('pay_view', { p_token: token });
  if (error) fail(error);
  return data;
}

/** Signed-in sponsor: { status: 'ok' | 'invalid', sponsor_id, sponsor, due }. */
export async function loadMyDue() {
  const { data, error } = await supabase.rpc('pay_due_mine');
  if (error) fail(error);
  return data;
}

/** Create the order and get Bayarcash's checkout address. via 'link' needs the token; via 'portal' uses the sponsor's login. Resolves to { url } or { configured: false }. */
export const startPayment = ({ via, token, items, channel }) => invoke({ mode: 'create', via, token, items, channel });

/** After the bank sends the payer back: asks Bayarcash what happened. Resolves to { status: 'paid' | 'pending' | 'failed' | 'cancelled' | 'review' | 'unknown', amount }. */
export const paymentStatus = order => invoke({ mode: 'status', order });

/** Monthly Direct Debit: start the mandate enrolment. idType 1 = IC, 3 = passport; only needed when no ID is on file. Resolves to { url } or { configured: false }. */
export const startDebit = ({ via, token, idType, idNumber }) => invoke({ mode: 'dd_create', via, token, id_type: idType, id_number: idNumber });

/** After the bank sends the payer back from the mandate: { status: 'created' | 'waiting' | 'active' | 'failed' | 'ended' | 'unknown', amount }. */
export const debitStatus = order => invoke({ mode: 'dd_status', order });

/** Staff: the sponsor's latest Direct Debit mandate (or null). */
export async function latestMandate(sponsorId) {
  const { data, error } = await supabase.from('direct_debits').select('status, amount, bank_status, last_error, created_at').eq('sponsor_id', sponsorId).order('created_at', { ascending: false }).limit(1);
  if (error) return null;
  return data?.[0] ?? null;
}

/** Staff: private pay link for a sponsor. Resolves to { token, expires_at }; the token is shown only now. */
export async function createPayLink(sponsorId, days = 30) {
  const { data, error } = await supabase.rpc('pay_link_create', { p_sponsor: sponsorId, p_days: days });
  if (error) fail(error);
  return data;
}
