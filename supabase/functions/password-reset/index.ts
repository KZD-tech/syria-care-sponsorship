// "Forgot password" from the sign-in page (no login). Always answers { ok: true } so nobody can learn which emails have an account.
// Sends the Syria Care set-password email through Resend (falls back to Supabase's mailer without RESEND_API_KEY).
// Throttled: at most 3 mails per email address per hour (counted in audit_events).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { recoveryByMail } from '../_shared/authMail.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'Kaedah tidak dibenarkan.' }, 405, origin);
  let payload: { email?: string };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }
  const email = String(payload.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return reply({ error: 'Masukkan emel yang sah.' }, 400, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const redirectTo = `${origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]}/tetapkan-kata-laluan`;

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from('audit_events').select('id', { count: 'exact', head: true }).eq('action', 'auth.password_reset_requested').eq('row_id', email).gte('at', since);
  if ((count ?? 0) < 3) {
    await admin.from('audit_events').insert({ action: 'auth.password_reset_requested', table_name: 'auth', row_id: email, details: {} }).then(() => {}, () => {});
    const { data: isSponsor } = await admin.from('sponsors').select('id').ilike('email', email).limit(1);
    await recoveryByMail(admin, anon, email, redirectTo, Boolean(isSponsor?.length)).catch(() => {}); // unknown emails simply get no link
  }
  return reply({ ok: true }, 200, origin);
});
