// What the sponsor's signing page may call. These two database functions work without a login and without table access.
import { supabase } from './supabase';

const fail = error => { throw new Error(error?.message || 'Sambungan gagal. Sila cuba lagi.'); };

export async function viewConsent(token) {
  const { data, error } = await supabase.rpc('consent_view', { p_token: token });
  if (error) fail(error);
  return data;
}

/** Resolves to { status: 'signed' | 'already_signed' | 'expired' | 'revoked' | 'invalid' | 'bad_name' | 'bad_signature', signed_at? }. */
export async function signConsent({ token, name, signature }) {
  const { data, error } = await supabase.rpc('consent_sign', { p_token: token, p_name: name, p_signature: signature, p_agent: String(globalThis.navigator?.userAgent || '').slice(0, 300) });
  if (error) fail(error);
  return data;
}
