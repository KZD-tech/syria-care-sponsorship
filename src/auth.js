// Supabase Auth wrapper. Sessions are managed by supabase-js; no passwords are stored in this repo.
import { supabase, supabaseConfigured } from './supabase';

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
  const { error } = await supabase.auth.resetPasswordForEmail(String(email).trim());
  return error ? { success: false, error: 'Tidak dapat menghantar pautan set semula.' } : { success: true };
}
