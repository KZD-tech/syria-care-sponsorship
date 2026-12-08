// Supabase Auth wrapper. Sessions are managed by supabase-js; no passwords are stored in this repo.
import { callFunction } from './functionsApi';
import { supabase, supabaseConfigured } from './supabase';

export const PASSWORD_PATH = '/tetapkan-kata-laluan';
const NOT_CONFIGURED = 'Sambungan Supabase belum ditetapkan (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).';

export async function login(email, password) {
  if (!supabaseConfigured) return { success: false, error: NOT_CONFIGURED };
  const { error } = await supabase.auth.signInWithPassword({ email: String(email).trim(), password });
  if (error) return { success: false, error: 'Emel atau kata laluan tidak betul.' };
  return { success: true };
}

export async function logout() {
  if (supabase) await supabase.auth.signOut();
}

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(callback) {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

export async function resetPassword(email) {
  if (!supabaseConfigured) return { success: false, error: NOT_CONFIGURED };
  const { error } = import.meta.env?.VITE_FUNCTIONS === 'supabase'
    ? await supabase.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: `${globalThis.location?.origin || ''}${PASSWORD_PATH}` })
    : await callFunction('password-reset', { email: String(email).trim() });
  return error ? { success: false, error: 'Tidak dapat menghantar pautan set semula.' } : { success: true };
}

export const MIN_PASSWORD = 10;

/** Client-side check before sending; Supabase enforces its own rules as well. Returns an error message or ''. */
export function validateNewPassword(password, confirm) {
  if (String(password).length < MIN_PASSWORD) return `Kata laluan sekurang-kurangnya ${MIN_PASSWORD} aksara.`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Gunakan gabungan huruf dan nombor.';
  if (password !== confirm) return 'Kata laluan tidak sama.';
  return '';
}

export async function setNewPassword(password) {
  if (!supabaseConfigured) return { success: false, error: NOT_CONFIGURED };
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { success: false, error: 'Kata laluan tidak dapat disimpan. Sila minta pautan baharu.' } : { success: true };
}

/** { enforced, verified } for the current session. A failure asks for the code screen: it checks with the server and lets the person straight through when OTP is not required. */
export async function otpStatus() {
  if (!supabase) return { enforced: false, verified: true };
  const { data, error } = await supabase.rpc('otp_status');
  if (error || !data) return { enforced: true, verified: false };
  return { enforced: Boolean(data.enforced), verified: Boolean(data.verified) };
}

async function otpCall(body, fallback) {
  const { data, error } = await callFunction('login-otp', body);
  if (error) {
    let message = '';
    try { message = (await error.context?.json?.())?.error || ''; } catch { /* body is not JSON */ }
    return { success: false, error: message || fallback };
  }
  return { success: true, ...data };
}

/** Email a 6-digit code to the signed-in account. Resolves { success, sent_to, minutes } or { success: false, error }. */
export const sendLoginOtp = () => otpCall({ action: 'send' }, 'Kod tidak dapat dihantar. Cuba lagi.');

/** Check the code the person typed. */
export const verifyLoginOtp = code => otpCall({ action: 'verify', code }, 'Kod tidak dapat disahkan. Cuba lagi.');
