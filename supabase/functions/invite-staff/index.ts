// Staff invitations. Called from the admin app by a signed-in SUPER ADMIN only (database role 'admin').
//   { action: 'invite', email, full_name, role: 'admin' | 'staff' | 'viewer' }
//   { action: 'resend', user_id }
//   { action: 'remove', user_id }   (never yourself; a sponsor's login is kept, only the staff access goes)
// The service-role key stays on the server; the browser never sees it.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { inviteByMail, recoveryByMail } from '../_shared/authMail.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['admin', 'staff', 'viewer'];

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

  // Only a super admin may add or re-invite staff, decided by the database from the caller's own JWT.
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who } = await asCaller.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!who?.user) return reply({ error: 'Sila log masuk semula.' }, 401, origin);
  const { data: callerRole } = await asCaller.rpc('staff_role');
  if (callerRole !== 'admin') return reply({ error: 'Hanya admin utama boleh menjemput staf.' }, 403, origin);

  let payload: { action?: string; email?: string; full_name?: string; role?: string; user_id?: string };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const redirectTo = `${origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]}/tetapkan-kata-laluan`;
  const audit = (event: string, row: string) => admin.from('audit_events').insert({
    actor: who.user!.id, action: event, table_name: 'staff_profiles', row_id: row, details: { staff: true },
  }).then(() => {}, () => {});

  if (payload.action === 'invite') {
    const email = String(payload.email ?? '').trim().toLowerCase();
    const fullName = String(payload.full_name ?? '').trim();
    const role = String(payload.role ?? '');
    if (!EMAIL.test(email)) return reply({ error: 'Masukkan emel yang sah.' }, 400, origin);
    if (fullName.length < 2 || fullName.length > 80) return reply({ error: 'Nama staf diperlukan (2 hingga 80 aksara).' }, 400, origin);
    if (!ROLES.includes(role)) return reply({ error: 'Peranan tidak sah.' }, 400, origin);
    return await invite(admin, { email, fullName, role, redirectTo, audit, origin, anon: createClient(url, anon, { auth: { persistSession: false } }) });
  }

  if (payload.action === 'resend') {
    if (!UUID.test(payload.user_id ?? '')) return reply({ error: 'Permintaan tidak sah.' }, 400, origin);
    const { data: profile } = await admin.from('staff_profiles').select('user_id, full_name, role').eq('user_id', payload.user_id).maybeSingle();
    if (!profile) return reply({ error: 'Staf tidak dijumpai.' }, 404, origin);
    const { data: user } = await admin.auth.admin.getUserById(profile.user_id);
    if (!user?.user?.email) return reply({ error: 'Akaun staf tidak dijumpai.' }, 404, origin);
    const email = user.user.email.toLowerCase();
    if (!user.user.last_sign_in_at) {
      // Never accepted: replace the invitation with a fresh one (a set-password mail only works for confirmed accounts).
      const { error: removeError } = await admin.auth.admin.deleteUser(profile.user_id); // the staff profile goes with it (cascade)
      if (removeError) return reply({ error: 'Jemputan lama tidak dapat diganti. Hubungi pembangun.' }, 409, origin);
      return await invite(admin, { email, fullName: profile.full_name, role: profile.role, redirectTo, audit, origin, resent: true, anon: createClient(url, anon, { auth: { persistSession: false } }) });
    }
    const mailed = await recoveryByMail(admin, createClient(url, anon, { auth: { persistSession: false } }), email, redirectTo);
    if (!mailed.ok) return reply({ error: 'Emel tidak dapat dihantar. Cuba sebentar lagi.' }, 429, origin);
    await audit('staff.password_reset_sent', profile.user_id);
    return reply({ ok: true, status: 'reset', user_id: profile.user_id }, 200, origin);
  }

  if (payload.action === 'remove') {
    if (!UUID.test(payload.user_id ?? '')) return reply({ error: 'Permintaan tidak sah.' }, 400, origin);
    if (payload.user_id === who.user.id) return reply({ error: 'Anda tidak boleh memadam akaun sendiri.' }, 400, origin);
    const { data: profile } = await admin.from('staff_profiles').select('user_id').eq('user_id', payload.user_id).maybeSingle();
    if (!profile) return reply({ error: 'Staf tidak dijumpai.' }, 404, origin);
    const { data: sponsor } = await admin.from('sponsors').select('id').eq('user_id', payload.user_id).maybeSingle();
    if (sponsor) {
      // The login belongs to a sponsor: remove only the staff access.
      const { error } = await admin.from('staff_profiles').delete().eq('user_id', payload.user_id);
      if (error) return reply({ error: 'Staf tidak dapat dipadam.' }, 500, origin);
    } else {
      const { error } = await admin.auth.admin.deleteUser(payload.user_id); // the staff profile goes with it (cascade)
      if (error) {
        // The login cannot be deleted while it owns records (children, reports, history). Remove the staff access and block the login.
        const { error: e2 } = await admin.from('staff_profiles').delete().eq('user_id', payload.user_id);
        if (e2) return reply({ error: 'Staf tidak dapat dipadam.' }, 500, origin);
        await admin.auth.admin.updateUserById(payload.user_id, { ban_duration: '876000h' });
      }
    }
    await audit('staff.removed', payload.user_id);
    return reply({ ok: true, status: 'removed' }, 200, origin);
  }

  return reply({ error: 'Permintaan tidak sah.' }, 400, origin);
});

type Ctx = { email: string; fullName: string; role: string; redirectTo: string; audit: (e: string, r: string) => Promise<void>; origin: string | null; resent?: boolean; anon: ReturnType<typeof createClient> };

async function invite(admin: ReturnType<typeof createClient>, c: Ctx) {
  const res = await inviteByMail(admin, c.email, c.redirectTo, { full_name: c.fullName });
  if (res.error) return reply({ error: 'Jemputan gagal dihantar.' }, 500, c.origin);
  let userId: string;
  let created = true;
  if (res.existing) {
    // The email already has an account: usable only when it is neither staff already nor a sponsor's login.
    const found = await findUserByEmail(admin, c.email);
    if (!found) return reply({ error: 'Jemputan gagal dihantar.' }, 500, c.origin);
    const [{ data: staff }, { data: sponsor }] = await Promise.all([
      admin.from('staff_profiles').select('user_id').eq('user_id', found.id).maybeSingle(),
      admin.from('sponsors').select('id').eq('user_id', found.id).maybeSingle(),
    ]);
    if (staff) return reply({ error: 'Emel ini sudah ada dalam pasukan.' }, 409, c.origin);
    if (sponsor) return reply({ error: 'Emel ini milik seorang penaja. Gunakan emel lain untuk staf.' }, 409, c.origin);
    userId = found.id;
    created = false;
    if ((found as { banned_until?: string | null }).banned_until) await admin.auth.admin.updateUserById(found.id, { ban_duration: 'none' }); // removed earlier, invited again
  } else {
    userId = res.userId!;
    // Supabase's own mailer re-sends the invitation for an account that was never confirmed instead of reporting "already registered", so check again:
    // an email that is a sponsor's login must never become a staff login.
    const [{ data: staff }, { data: sponsor }] = await Promise.all([
      admin.from('staff_profiles').select('user_id').eq('user_id', userId).maybeSingle(),
      admin.from('sponsors').select('id').eq('user_id', userId).maybeSingle(),
    ]);
    if (staff) return reply({ error: 'Emel ini sudah ada dalam pasukan.' }, 409, c.origin);
    if (sponsor) return reply({ error: 'Emel ini milik seorang penaja. Gunakan emel lain untuk staf.' }, 409, c.origin);
  }

  const { error: insertError } = await admin.from('staff_profiles').insert({ user_id: userId, full_name: c.fullName, role: c.role, active: true });
  if (insertError) {
    if (created) await admin.auth.admin.deleteUser(userId); // do not leave a login without a profile
    return reply({ error: 'Staf tidak dapat didaftarkan.' }, 500, c.origin);
  }
  // An existing account received no invitation mail above, so send a set-password mail instead.
  if (!created) await recoveryByMail(admin, c.anon, c.email, c.redirectTo);
  await c.audit(c.resent ? 'staff.invite_resent' : 'staff.invited', userId);
  return reply({ ok: true, status: c.resent ? 'resent' : 'invited', user_id: userId }, 200, c.origin);
}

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
