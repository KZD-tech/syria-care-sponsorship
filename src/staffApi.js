// Staff invitations, sent by the `invite-staff` server function (super admin only).
import { malayMessage } from './malayError';
import { callFunction } from './functionsApi';
import { supabase } from './supabase';

const ERRORS = { invite: 'Jemputan tidak dapat dihantar.', resend: 'Emel tidak dapat dihantar.', remove: 'Staf tidak dapat dipadam.' };

async function call(action, body) {
  const { data, error } = await callFunction('invite-staff', { action, ...body });
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
    throw new Error(message || ERRORS[action]);
  }
  return data;
}

const ROLE_TO_DB = { super_admin: 'admin', admin: 'staff', viewer: 'viewer' };

/** Invite a new staff member: resolves to { user_id, status }. */
export const inviteStaff = ({ name, email, role }) => call('invite', { full_name: name, email, role: ROLE_TO_DB[role] || 'viewer' });

/** Re-send the invitation (never signed in) or a set-password link (already active). */
export const resendStaffInvite = userId => call('resend', { user_id: userId });

/** Super admin: delete a staff member (their login too, unless it is a sponsor's). */
export const removeStaff = userId => call('remove', { user_id: userId });

/** { [user_id]: { email, accepted } } for the staff list. */
export async function loadStaffStatus() {
  const { data, error } = await supabase.rpc('staff_login_status');
  if (error) throw new Error(malayMessage(error));
  return Object.fromEntries((data || []).map(r => [r.user_id, { email: r.email || '', accepted: Boolean(r.accepted) }]));
}
