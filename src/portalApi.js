// Sponsor portal access, managed by Syria Care staff. The invitation itself is sent by the `invite-sponsor` server function.
import { malayMessage } from './malayError';
import { callFunction } from './functionsApi';
import { supabase } from './supabase';

const PORTAL_ERRORS = {
  invite: 'Jemputan tidak dapat dihantar.', resend: 'Jemputan tidak dapat dihantar semula.', revoke: 'Akses tidak dapat dinyahaktifkan.',
};

/** action: 'invite' | 'resend' | 'revoke'. Resolves to { ok, status } or throws an Error with a readable message. */
export async function portalAction(action, sponsorId) {
  const { data, error } = await callFunction('invite-sponsor', { action, sponsor_id: sponsorId });
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body not JSON */ }
    throw new Error(message || PORTAL_ERRORS[action]);
  }
  return data;
}

/** Portal state for one sponsor: 'none' | 'invited' | 'active' | 'disabled'. */
export function portalState({ linked, lastSignInAt, banned } = {}) {
  if (!linked) return 'none';
  if (banned) return 'disabled';
  return lastSignInAt ? 'active' : 'invited';
}

export async function loadPortalStatus(sponsorId) {
  const { data, error } = await supabase.rpc('sponsor_portal_status');
  if (error) throw new Error(malayMessage(error));
  const row = (data || []).find(r => r.sponsor_id === sponsorId);
  return row ? { linked: row.linked, invitedAt: row.invited_at, lastSignInAt: row.last_sign_in_at, banned: row.banned } : {};
}
