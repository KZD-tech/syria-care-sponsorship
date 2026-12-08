// Email one-time code after the password. Called by the signed-in (but not yet verified) browser session.
//   { action: 'send' }              emails a 6-digit code to the account's own email
//   { action: 'verify', code }      checks it and marks THIS session verified (otp_sessions), which the database policies require
// Active only while public.otp_config.enforced is true. The code is stored hashed, lasts 10 minutes, allows 5 wrong tries and
// at most 5 mails per hour. The mail is sent through Resend, so RESEND_API_KEY is required.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendMail } from '../_shared/authMail.ts';
import { loginCodeEmail, BRAND } from '../send-email/templates.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const TTL_MIN = 10;
const MAX_TRIES = 5;
const MAX_SENDS_PER_HOUR = 5;
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hashCode(userId: string, code: string) {
  const pepper = Deno.env.get('OTP_SECRET') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${pepper}:${userId}:${code}`)));
}
const sameHash = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; };
const newCode = () => { const n = new Uint32Array(1); crypto.getRandomValues(n); return String(n[0] % 1_000_000).padStart(6, '0'); };
const sessionIdOf = (jwt: string) => { try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id as string | undefined; } catch { return undefined; } };

Deno.serve(async req => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'Kaedah tidak dibenarkan.' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: who } = await admin.auth.getUser(jwt);
  const user = who?.user;
  const sessionId = sessionIdOf(jwt);
  if (!user || !user.email || !sessionId) return reply({ error: 'Sila log masuk semula.' }, 401, origin);

  let payload: { action?: string; code?: string };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }

  const { data: cfg } = await admin.from('otp_config').select('enforced').limit(1).maybeSingle();
  if (!cfg?.enforced) return reply({ ok: true, required: false }, 200, origin);

  if (payload.action === 'send') {
    if (!Deno.env.get('RESEND_API_KEY')) return reply({ error: 'Emel kod belum disediakan. Hubungi admin.' }, 503, origin);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from('login_otps').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= MAX_SENDS_PER_HOUR) return reply({ error: 'Terlalu banyak permintaan kod. Cuba lagi dalam sejam.' }, 429, origin);
    const [name, domain] = user.email.split('@');
    const masked = `${name.slice(0, 2)}${'*'.repeat(Math.max(1, name.length - 2))}@${domain}`;
    // A page refresh or double tap must not invalidate the code that was just mailed: within 40 seconds (the screen waits 45), say it was sent and keep it.
    const { data: recent } = await admin.from('login_otps').select('id').eq('user_id', user.id).is('used_at', null).gte('created_at', new Date(Date.now() - 40_000).toISOString()).limit(1).maybeSingle();
    if (recent) return reply({ ok: true, required: true, sent_to: masked, minutes: TTL_MIN }, 200, origin);
    const code = newCode();
    await admin.from('login_otps').update({ used_at: new Date().toISOString() }).eq('user_id', user.id).is('used_at', null);
    const { data: inserted, error } = await admin.from('login_otps').insert({ user_id: user.id, code_hash: await hashCode(user.id, code), expires_at: new Date(Date.now() + TTL_MIN * 60_000).toISOString() }).select('id').single();
    if (error) return reply({ error: 'Kod tidak dapat dijana.' }, 500, origin);
    const sent = await sendMail(user.email, loginCodeEmail({ code, minutes: TTL_MIN }, { ...BRAND, logo: Deno.env.get('EMAIL_LOGO_URL') ?? BRAND.logo }));
    if (!sent.ok) {
      await admin.from('login_otps').delete().eq('id', inserted!.id); // nothing was delivered, so do not count it or block a retry
      return reply({ error: 'Emel kod tidak dapat dihantar. Cuba lagi.' }, 502, origin);
    }
    return reply({ ok: true, required: true, sent_to: masked, minutes: TTL_MIN }, 200, origin);
  }

  if (payload.action === 'verify') {
    const code = String(payload.code ?? '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) return reply({ error: 'Masukkan kod 6 digit.' }, 400, origin);
    const { data: row } = await admin.from('login_otps').select('id, code_hash, attempts, expires_at').eq('user_id', user.id).is('used_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!row || new Date(row.expires_at).getTime() < Date.now()) return reply({ error: 'Kod telah tamat tempoh. Minta kod baharu.' }, 400, origin);
    if (row.attempts >= MAX_TRIES) { await admin.from('login_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id); return reply({ error: 'Terlalu banyak percubaan. Minta kod baharu.' }, 429, origin); }
    if (!sameHash(row.code_hash, await hashCode(user.id, code))) {
      await admin.from('login_otps').update({ attempts: row.attempts + 1 }).eq('id', row.id);
      return reply({ error: 'Kod tidak betul.' }, 400, origin);
    }
    await admin.from('login_otps').update({ used_at: new Date().toISOString() }).eq('id', row.id);
    const { error } = await admin.from('otp_sessions').upsert({ session_id: sessionId, user_id: user.id, verified_at: new Date().toISOString() });
    if (error) return reply({ error: 'Kod tidak dapat disahkan.' }, 500, origin);
    await admin.from('otp_sessions').delete().lt('verified_at', new Date(Date.now() - 30 * 86400_000).toISOString()).then(() => {}, () => {});
    await admin.from('audit_events').insert({ actor: user.id, action: 'auth.otp_verified', table_name: 'auth', row_id: user.id, details: {} }).then(() => {}, () => {});
    return reply({ ok: true }, 200, origin);
  }

  return reply({ error: 'Permintaan tidak sah.' }, 400, origin);
});
