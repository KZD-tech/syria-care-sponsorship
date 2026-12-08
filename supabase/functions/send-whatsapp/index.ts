// System WhatsApp messages to one sponsor through Murpati (staff only: admin or staff).
//   { kind: 'consent' | 'paylink' | 'receipt', sponsor_id, data, attachment? }  -> { configured, ok, error? }
// The number comes from the database and the wording is built here from validated fields. Links must point at this app and have the right shape.
// Secrets: MURPATI_API_KEY, MURPATI_SESSION_ID. Without them the answer is { configured: false } and the browser falls back to wa.me.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { murpatiConfigured, murpatiReady, murpatiSend, murpatiSendDocument } from './murpati.ts';
import { consentText, payLinkText, receiptText } from './text.ts';
import { loadOverrides } from '../_shared/messageDefs.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YM = /^\d{4}-\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

class Invalid extends Error {}
const str = (v: unknown, max = 120) => { if (typeof v !== 'string' || !v.trim() || v.length > max || /[\r\n]/.test(v)) throw new Invalid('Data mesej tidak sah.'); return v.trim(); };
const optStr = (v: unknown, max = 120) => (v == null || v === '' ? undefined : str(v, max));
const link = (v: unknown, path: string) => {
  const text = str(v, 200);
  if (!ALLOWED_ORIGINS.some(o => text.startsWith(`${o}/${path}/`)) || !new RegExp(`/${path}/[0-9a-f]{64}$`).test(text)) throw new Invalid('Pautan tidak sah.');
  return text;
};

/** '012-345 6789' -> '60123456789'; null when it is not a plausible number. */
function normalizePhone(raw: unknown): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `6${d}`;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

Deno.serve(async req => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'Kaedah tidak dibenarkan.' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') ?? '';
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who } = await asCaller.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!who?.user) return reply({ error: 'Sila log masuk semula.' }, 401, origin);
  const { data: role } = await asCaller.rpc('staff_role');
  if (role !== 'admin' && role !== 'staff') return reply({ error: 'Anda tiada kebenaran.' }, 403, origin);
  if (!murpatiConfigured()) return reply({ configured: false, ok: false }, 200, origin);

  let payload: { kind?: string; sponsor_id?: string; data?: Record<string, unknown>; attachment?: { filename?: unknown; base64?: unknown } };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }

  try {
    if (!UUID.test(String(payload.sponsor_id))) throw new Invalid('Penaja tidak sah.');
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const { data: sponsor } = await admin.from('sponsors').select('id, name, phone').eq('id', payload.sponsor_id).maybeSingle();
    if (!sponsor) return reply({ error: 'Penaja tidak dijumpai.' }, 404, origin);
    const to = normalizePhone(sponsor.phone);
    if (!to) return reply({ configured: true, ok: false, error: 'Tiada nombor telefon yang sah.' }, 200, origin);

    const d = payload.data ?? {};
    const overrides = await loadOverrides(admin).catch(() => ({}));
    let text: string; let action: string; let pdf: string | null = null;
    if (payload.kind === 'consent') {
      const expiresOn = optStr(d.expiresOn, 10); if (expiresOn && !DATE.test(expiresOn)) throw new Invalid('Tarikh tidak sah.');
      text = consentText({ sponsorName: sponsor.name, orphanName: str(d.orphanName), link: link(d.link, 'tandatangan'), expiresOn }, overrides); action = 'consent.whatsapped';
    } else if (payload.kind === 'paylink') {
      text = payLinkText({ sponsorName: sponsor.name, link: link(d.link, 'bayar'), purpose: d.purpose === 'daftar' ? 'daftar' : 'bayar' }, overrides); action = 'paylink.whatsapped';
    } else if (payload.kind === 'receipt') {
      const month = str(d.month, 7); if (!YM.test(month)) throw new Invalid('Bulan tidak sah.');
      const paidAt = optStr(d.paidAt, 10); if (paidAt && !DATE.test(paidAt)) throw new Invalid('Tarikh tidak sah.');
      const amount = Number(d.amount); if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new Invalid('Jumlah tidak sah.');
      text = receiptText({ sponsorName: sponsor.name, receiptNo: str(d.receiptNo, 40), orphanName: str(d.orphanName), month, amount, paidAt }, overrides); action = 'receipt.whatsapped';
      if (payload.attachment != null) {
        const b64 = str(payload.attachment.base64, 2_000_000); const name = str(payload.attachment.filename, 80);
        if (!/^[\w. \-]+\.pdf$/i.test(name) || !b64.startsWith('JVBER') || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new Invalid('Lampiran resit tidak sah.');
        pdf = b64;
      }
    } else throw new Invalid('Jenis mesej tidak dikenali.');

    const problem = await murpatiReady();
    if (problem) return reply({ configured: true, ok: false, error: problem }, 200, origin);
    const sent = await (pdf ? murpatiSendDocument(to, text, pdf) : murpatiSend(to, text)).catch(e => ({ ok: false, error: String(e?.message ?? e).slice(0, 200) }));
    if (sent.ok) {
      const { data: profile } = await admin.from('staff_profiles').select('full_name').eq('user_id', who.user.id).maybeSingle();
      await admin.from('audit_events').insert({ actor: who.user.id, action, table_name: 'sponsors', row_id: String(sponsor.id), details: { channel: 'whatsapp_murpati', by: profile?.full_name ?? null } }).then(() => {}, () => {});
    }
    return reply({ configured: true, ok: sent.ok, error: sent.ok ? undefined : sent.error }, 200, origin);
  } catch (err) {
    if (err instanceof Invalid) return reply({ error: err.message }, 400, origin);
    return reply({ error: 'Ralat pelayan. Cuba sebentar lagi.' }, 500, origin);
  }
});
