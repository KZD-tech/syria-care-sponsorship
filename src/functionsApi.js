// Calls the server functions (payments, email, WhatsApp, invitations). They run on Vercel under /api/<name> and keep every secret in Vercel's
// environment variables. Set VITE_FUNCTIONS=supabase to use the Supabase Edge copies instead (rollback during the move).
// Resolves like supabase.functions.invoke: { data, error }, where error.context is the Response so callers can read its JSON message.
import { supabase } from './supabase';

export async function callFunction(name, body) {
  if (import.meta.env?.VITE_FUNCTIONS === 'supabase') return supabase.functions.invoke(name, { body });
  let token = '';
  try { token = (await supabase.auth.getSession())?.data?.session?.access_token || ''; } catch { /* not signed in: public pay pages */ }
  try {
    const res = await fetch(`/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    if (!res.ok) return { data: null, error: Object.assign(new Error(`HTTP ${res.status}`), { context: res }) };
    return { data: await res.json().catch(() => null), error: null };
  } catch {
    return { data: null, error: Object.assign(new Error('Sambungan gagal'), { context: null }) };
  }
}
