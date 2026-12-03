// Online payments through Bayarcash. Public function (verify_jwt = false) because Bayarcash calls it and sponsors without an account use it;
// every action authenticates itself:
//   create : { mode:'create', via:'portal'|'link', token?, items:[{orphan_id, ym}], channel }  -> { url, order_number }
//            portal = the sponsor's own login (Authorization header), link = the private pay link token.
//   status : { mode:'status', order }                                                          -> { status, amount }
//   callback: Bayarcash POSTs the transaction here.
// Safety: the amount comes from the database (pay_prepare), never from the browser. A payment is recorded only after Bayarcash's own API
// confirms a successful transaction for that order with exactly that amount, so neither the return URL nor the callback body can be trusted
// to say "paid". The callback checksum is checked and logged, but it is not what the decision rests on.
// Secrets: BAYARCASH_TOKEN (personal access token), BAYARCASH_SECRET (API secret key), BAYARCASH_PORTAL_KEY, BAYARCASH_ENV ('sandbox' | 'production', default sandbox),
// APP_ORIGIN (optional). Without the token the function answers { configured: false }.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { CHANNELS, ENVIRONMENTS, ORDER, TOKEN, buildIntent, callbackChecksumOk, klToIso, orderState, pickSuccess, type Tx } from './core.ts';

const APP_ORIGIN = Deno.env.get('APP_ORIGIN') ?? 'https://syria-care-sponsorship.vercel.app';
const ALLOWED_ORIGINS = [APP_ORIGIN, 'http://localhost:5173', 'http://localhost:4173'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

class Refuse extends Error { constructor(message: string, public status = 400) { super(message); } }

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const bcToken = () => Deno.env.get('BAYARCASH_TOKEN') ?? '';
const bcSecret = () => Deno.env.get('BAYARCASH_SECRET') ?? '';
const bcPortal = () => Deno.env.get('BAYARCASH_PORTAL_KEY') ?? '';
const bcBase = () => (Deno.env.get('BAYARCASH_ENV') === 'production' ? ENVIRONMENTS.production : ENVIRONMENTS.sandbox);
const configured = () => Boolean(bcToken() && bcSecret() && bcPortal());

async function bayarcash(path: string, init: RequestInit = {}) {
  const res = await fetch(`${bcBase()}${path}`, { ...init, headers: { Authorization: `Bearer ${bcToken()}`, Accept: 'application/json', ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body: body as Record<string, unknown> };
}

/** How many characters two strings share from the start (used only to tell a typo from a wrong value; never shows any character). */
const commonLen = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };

async function transactionsFor(order: string): Promise<Tx[]> {
  const r = await bayarcash(`/transactions?order_number=${encodeURIComponent(order)}`);
  if (!r.ok) throw new Error(`Bayarcash ${r.status}`);
  const data = (r.body.data ?? r.body) as unknown;
  return Array.isArray(data) ? (data as Tx[]) : [];
}

type Answer = { status: 'paid' | 'pending' | 'failed' | 'cancelled' | 'review' | 'unknown'; amount?: number };

/** Ask Bayarcash what happened to an order and record the result. Safe to call any number of times. */
async function confirm(order: string): Promise<Answer> {
  const { data: row } = await admin.from('online_payments').select('status, amount').eq('order_number', order).maybeSingle();
  if (!row) return { status: 'unknown' };
  const amount = Number(row.amount);
  if (row.status === 'paid' || row.status === 'review') return { status: row.status, amount };
  const list = await transactionsFor(order);
  const state = orderState(list, order, amount);
  if (state === 'paid') {
    const t = pickSuccess(list, order, amount)!;
    const { data, error } = await admin.rpc('online_payment_settle', {
      p_order: order, p_amount: amount, p_transaction: String(t.id ?? t.exchange_transaction_id ?? ''), p_exchange_ref: t.exchange_reference_number ? String(t.exchange_reference_number) : null,
      p_bank: t.payer_bank_name ? String(t.payer_bank_name) : null, p_paid_at: klToIso(t.datetime ?? t.paid_at ?? t.created_at),
    });
    if (error) throw new Error('settle failed');
    return { status: (data?.status ?? 'paid') as Answer['status'], amount };
  }
  if (state === 'failed' || state === 'cancelled') {
    await admin.rpc('online_payment_mark', { p_order: order, p_status: state });
    return { status: state, amount };
  }
  return { status: 'pending', amount };
}

async function create(body: Record<string, unknown>, authHeader: string) {
  if (!configured()) return { configured: false };
  const channel = Number(body.channel);
  if (!(CHANNELS as readonly number[]).includes(channel)) throw new Refuse('Kaedah bayaran tidak sah.');
  const rawItems = body.items;
  if (!Array.isArray(rawItems) || !rawItems.length || rawItems.length > 40) throw new Refuse('Pilih sekurang-kurangnya satu bulan.');
  const items = rawItems.map(i => ({ orphan_id: String((i as Record<string, unknown>)?.orphan_id), ym: String((i as Record<string, unknown>)?.ym) }));
  if (items.some(i => !UUID.test(i.orphan_id) || !YM.test(i.ym))) throw new Refuse('Senarai bayaran tidak sah.');

  let sponsorId: string | null = null;
  let userId: string | null = null;
  const via = body.via === 'portal' ? 'portal' : 'link';
  if (via === 'link') {
    const token = String(body.token ?? '');
    if (!TOKEN.test(token)) throw new Refuse('Pautan bayaran tidak sah atau telah tamat.', 403);
    const { data } = await admin.rpc('pay_link_resolve', { p_token: token });
    sponsorId = (data as string | null) ?? null;
  } else {
    const jwt = authHeader.replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(jwt);
    if (!who?.user) throw new Refuse('Sila log masuk semula.', 401);
    userId = who.user.id;
    const { data } = await admin.from('sponsors').select('id, status').eq('user_id', who.user.id).maybeSingle();
    sponsorId = data && (data.status ?? 'active') === 'active' ? (data.id as string) : null;
  }
  if (!sponsorId) throw new Refuse('Pautan bayaran tidak sah atau telah tamat.', 403);

  const { data: sponsor } = await admin.from('sponsors').select('name, email, phone').eq('id', sponsorId).maybeSingle();
  if (!sponsor?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(sponsor.email).trim())) throw new Refuse('Tiada emel penaja yang sah. Sila hubungi Syria Care untuk melengkapkan maklumat anda.', 422);

  const { data: prepared, error: prepErr } = await admin.rpc('pay_prepare', { p_sponsor: sponsorId, p_items: items, p_channel: channel, p_via: via, p_user: userId });
  if (prepErr) {
    const msg = String(prepErr.message || '');
    if (prepErr.code === 'P0001') throw new Refuse(msg, 409);
    if (prepErr.code === '54000') throw new Refuse(msg, 429);
    throw new Refuse('Bayaran tidak dapat disediakan. Cuba lagi.', 400);
  }
  const order = String(prepared.order_number);
  const intent = await buildIntent({ portalKey: bcPortal(), channel, orderNumber: order, amount: Number(prepared.amount), payerName: String(sponsor.name), payerEmail: String(sponsor.email).trim(), payerPhone: sponsor.phone, returnUrl: `${APP_ORIGIN}/bayar/selesai?order=${order}`, callbackUrl: `${url}/functions/v1/bayarcash` }, bcSecret());

  let res;
  try { res = await bayarcash('/payment-intents', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': order }, body: JSON.stringify(intent) }); }
  catch { res = null; }
  const checkout = res?.ok ? String(res.body.url ?? '') : '';
  if (!res?.ok || !checkout.startsWith('https://')) {
    // Laravel style: { message, errors: { field: [text] } }. Keep every field's reason (never the values we sent) so the cause is visible in online_payments.last_error.
    const fieldErrors = res && res.body.errors && typeof res.body.errors === 'object' ? Object.entries(res.body.errors as Record<string, unknown>).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(' ') : String(v)}`).join(' | ') : '';
    const reason = (res ? `${String(res.body.message ?? `Ralat ${res.status}`)}${fieldErrors ? ` [${fieldErrors}]` : ''}` : 'Tiada sambungan').slice(0, 600);
    // A refused portal key is the commonest set-up mistake: say which portals this token can see and which channels each has, without revealing any key.
    let hint = '';
    if (/portal/i.test(reason)) {
      try {
        const list = await bayarcash('/portals');
        const rows = ((list.body.data ?? []) as Record<string, unknown>[]);
        const mine = bcPortal();
        hint = ` {env=${Deno.env.get('BAYARCASH_ENV') ?? 'sandbox'}; key length=${mine.length}${mine !== mine.trim() ? ' (has spaces)' : ''}; portals seen=${list.ok ? rows.length : `error ${list.status}`}: ${rows.map(r => `${String(r.portal_name ?? r.name ?? r.id)}[match=${String(r.portal_key) === mine.trim()}; len=${String(r.portal_key ?? '').length}; channels=${((r.payment_channels ?? []) as { id: number }[]).map(c => c.id).join(',')}; sameAsSecret=${String(r.portal_key) === bcSecret().trim()}; sameAsToken=${String(r.portal_key) === bcToken().trim()}; commonPrefix=${commonLen(String(r.portal_key ?? ''), mine.trim())}; commonSuffix=${commonLen([...String(r.portal_key ?? '')].reverse().join(''), [...mine.trim()].reverse().join(''))}]`).join(' ')}; secretLen=${bcSecret().length}; tokenLen=${bcToken().length}}`;
      } catch { hint = ' {portal lookup failed}'; }
    }
    console.error('bayarcash create failed', order, res?.status, reason);
    await admin.rpc('online_payment_mark', { p_order: order, p_status: 'failed', p_error: (reason + hint).slice(0, 900) });
    throw new Refuse('Pintu bayaran tidak dapat dihubungi sekarang. Cuba sebentar lagi.', 502);
  }
  await admin.rpc('online_payment_mark', { p_order: order, p_status: 'pending', p_intent: String(res.body.id ?? ''), p_url: checkout });
  return { configured: true, url: checkout, order_number: order };
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get('content-type') ?? '';
  if (type.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(await req.text()));
  return await req.json();
}

Deno.serve(async req => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'Kaedah tidak dibenarkan.' }, 405, origin);

  let body: Record<string, unknown>;
  try { body = await readBody(req); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }

  try {
    // Bayarcash's server-to-server notification. Always answer 200 once handled, otherwise it retries.
    if (typeof body.record_type === 'string') {
      const order = String(body.order_number ?? '');
      if (!configured() || !ORDER.test(order)) return reply({ ok: true }, 200, origin);
      const signed = await callbackChecksumOk(body, bcSecret());
      if (!signed) console.warn('bayarcash callback checksum mismatch', order);
      if (body.record_type !== 'transaction') return reply({ ok: true }, 200, origin);
      await confirm(order);
      return reply({ ok: true }, 200, origin);
    }
    if (body.mode === 'create') {
      return reply(await create(body, req.headers.get('Authorization') ?? ''), 200, origin);
    }
    if (body.mode === 'status') {
      const order = String(body.order ?? '');
      if (!ORDER.test(order)) return reply({ status: 'unknown' }, 200, origin);
      if (!configured()) return reply({ configured: false }, 200, origin);
      return reply(await confirm(order), 200, origin);
    }
    return reply({ error: 'Permintaan tidak sah.' }, 400, origin);
  } catch (err) {
    if (err instanceof Refuse) return reply({ error: err.message }, err.status, origin);
    console.error('bayarcash error', err instanceof Error ? err.message : err);
    return reply({ error: 'Ralat pelayan. Cuba sebentar lagi.' }, 500, origin);
  }
});
