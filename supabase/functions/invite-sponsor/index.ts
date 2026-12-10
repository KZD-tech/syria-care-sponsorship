// Sponsor portal invitations. Called from the admin app with the signed-in staff member's JWT.
//   { action: 'invite' | 'resend' | 'revoke', sponsor_id: uuid }
// Staff-only. The service-role key stays on the server; the browser never sees it.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { inviteByMail, recoveryByMail } from '../_shared/authMail.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth = req.headers.get('Authorization') ?? '';

  // 1. The caller must be Syria Care staff (admin or staff), decided by the database from their own JWT.
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who } = await asCaller.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!who?.user) return reply({ error: 'Sila log masuk semula.' }, 401, origin);
  const { data: role } = await asCaller.rpc('staff_role');
  if (role !== 'admin' && role !== 'staff') return reply({ error: 'Anda tiada kebenaran.' }, 403, origin);

  let payload: { action?: string; sponsor_id?: string };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }
  const { action, sponsor_id } = payload;
  if (!['invite', 'resend', 'revoke'].includes(action ?? '') || !UUID.test(sponsor_id ?? '')) return reply({ error: 'Permintaan tidak sah.' }, 400, origin);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const redirectTo = `${origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]}/tetapkan-kata-laluan`;

  const { data: sponsor } = await admin.from('sponsors').select('id, name, email, user_id').eq('id', sponsor_id).maybeSingle();
  if (!sponsor) return reply({ error: 'Penaja tidak dijumpai.' }, 404, origin);

  const audit = (event: string) => admin.from('audit_events').insert({
    actor: who.user!.id, action: event, table_name: 'sponsors', row_id: String(sponsor.id), details: { portal: true },
  }).then(() => {}, () => {});

  if (action === 'revoke') {
    if (!sponsor.user_id) return reply({ error: 'Penaja ini belum mempunyai akses.' }, 400, origin);
    const { error } = await admin.auth.admin.updateUserById(sponsor.user_id, { ban_duration: '876000h' });
    if (error) return reply({ error: 'Akses tidak dapat dinyahaktifkan.' }, 500, origin);
    await audit('sponsor.portal_revoked');
    return reply({ ok: true, status: 'revoked' }, 200, origin);
  }

  // invite / resend need a valid contact email on the sponsor record.
  const email = String(sponsor.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) return reply({ error: 'Penaja ini tiada emel yang sah. Kemas kini emel dahulu.' }, 400, origin);

  let userId: string | null = sponsor.user_id;
  if (userId) {
    // An invitation that was never accepted is replaced by a fresh one (a set-password mail only works for confirmed accounts).
    const { data: current } = await admin.auth.admin.getUserById(userId);
    if (current?.user && !current.user.email_confirmed_at && !current.user.last_sign_in_at) {
      await admin.from('sponsors').update({ user_id: null }).eq('id', sponsor.id);
      await admin.auth.admin.deleteUser(userId);
      userId = null;
    }
  }
  if (!userId) {
    const res = await inviteByMail(admin, email, redirectTo, { sponsor_id: sponsor.id });
    if (res.error) return reply({ error: 'Jemputan gagal dihantar.' }, 500, origin);
    if (res.existing) {
      // The email already has an account.
      const found = await findUserByEmail(admin, email);
      if (!found) return reply({ error: 'Jemputan gagal dihantar.' }, 500, origin);
      userId = found.id;
    } else {
      userId = res.userId!;
    }
    // Whichever way the account was reached (Supabase's own mailer re-sends invitations to unconfirmed accounts instead of reporting
    // "already registered"), it must be neither a staff login nor another sponsor's.
    const [{ data: staff }, { data: taken }] = await Promise.all([
      admin.from('staff_profiles').select('user_id').eq('user_id', userId).maybeSingle(),
      admin.from('sponsors').select('id').eq('user_id', userId).neq('id', sponsor.id).maybeSingle(),
    ]);
    if (staff) return reply({ error: 'Emel ini milik akaun staf. Gunakan emel lain untuk penaja.' }, 409, origin);
    if (taken) return reply({ error: 'Emel ini sudah digunakan oleh penaja lain.' }, 409, origin);
    const { error: linkError } = await admin.from('sponsors').update({ user_id: userId, portal_invited_at: new Date().toISOString() }).eq('id', sponsor.id);
    if (linkError) return reply({ error: 'Akaun tidak dapat dipautkan kepada penaja.' }, 500, origin);
    await admin.auth.admin.updateUserById(userId!, { ban_duration: 'none' });
    // An existing account got no invitation above, so send a set-password mail instead.
    if (res.existing) {
      const mailed = await recoveryByMail(admin, createClient(url, anon, { auth: { persistSession: false } }), email, redirectTo, true);
      if (!mailed.ok) return reply({ error: 'Akaun dipautkan tetapi emel tidak dapat dihantar. Tekan Hantar semula.' }, 502, origin);
    }
    await audit('sponsor.portal_invited');
    return reply({ ok: true, status: 'invited' }, 200, origin);
  }

  // Already linked: re-enable if disabled, check the stored email still belongs to the linked account, then mail a set-password link.
  const { data: linked } = await admin.auth.admin.getUserById(userId);
  if (!linked?.user) return reply({ error: 'Akaun terpaut tidak dijumpai.' }, 404, origin);
  if ((linked.user.email ?? '').toLowerCase() !== email) return reply({ error: 'Emel penaja tidak sepadan dengan akaun log masuk. Hubungi pembangun.' }, 409, origin);
  await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' });
  const mailed = await recoveryByMail(admin, createClient(url, anon, { auth: { persistSession: false } }), email, redirectTo, true);
  if (!mailed.ok) return reply({ error: 'Emel tidak dapat dihantar. Cuba sebentar lagi.' }, 429, origin);
  await admin.from('sponsors').update({ portal_invited_at: new Date().toISOString() }).eq('id', sponsor.id);
  await audit('sponsor.portal_resent');
  return reply({ ok: true, status: 'resent' }, 200, origin);
});

async function findUserByEmail(admin: ReturnType<typeof createClient>, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data.users.length) return null;
    const hit = data.users.find(u => (u.email ?? '').toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}
