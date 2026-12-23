// Branded emails to sponsors through Resend. Staff only (admin or staff).
//   preview: { mode: 'preview', kind, sponsor_id, data }            -> { subject, html, text, to }   (nothing is sent)
//   send:    { mode: 'send', emails: [{ kind, sponsor_id, data, attachment? }] }   at most 60 per call
// kind: 'reminder' | 'consent' | 'receipt' | 'paylink'. The sponsor's name and address come from the database, never from the browser, and the
// email is built here from validated fields, so the browser cannot send arbitrary content in Syria Care's name.
// Secrets: RESEND_API_KEY (required to send), EMAIL_FROM, EMAIL_REPLY_TO, EMAIL_LOGO_URL (optional). Without a key, sending answers { configured: false }.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { loadOverrides } from '../_shared/messageDefs.ts';
import { BRAND, consentEmail, payLinkEmail, receiptEmail, reminderEmail, type Rendered } from './templates.ts';

import { ALLOWED_ORIGINS, APP_ORIGIN } from '../_shared/origins.ts';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const YM = /^\d{4}-\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_EMAILS = 60;

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

class Invalid extends Error {}
const str = (v: unknown, max = 120) => { if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Invalid('Data emel tidak sah.'); return v.trim(); };
const optStr = (v: unknown, max = 120) => (v == null || v === '' ? undefined : str(v, max));
const num = (v: unknown) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new Invalid('Jumlah tidak sah.'); return n; };
const list = (v: unknown, max = 30) => { if (v == null) return []; if (!Array.isArray(v) || v.length > max) throw new Invalid('Senarai tidak sah.'); return v as Record<string, unknown>[]; };

type Sponsor = { id: string; name: string; email: string | null };
type Attachment = { filename: string; content: string };

/** Validates the browser's data and renders the email. Throws Invalid on anything unexpected. */
function build(kind: string, sponsor: Sponsor, data: Record<string, unknown>, origin: string | null, attachment: unknown, copy: Record<string, string> = {}): { rendered: Rendered; attachment?: Attachment; log: Record<string, unknown> } {
  const brand = { ...BRAND, site: APP_ORIGIN, logo: Deno.env.get('EMAIL_LOGO_URL') ?? `${APP_ORIGIN}/syria-care-logo.png` };
  if (kind === 'reminder') {
    const month = str(data.month, 7); if (!YM.test(month)) throw new Invalid('Bulan tidak sah.');
    const payments = list(data.payments).map(r => ({ name: str(r.name), code: str(r.code, 30), amount: num(r.amount), state: r.state === 'overdue' ? 'overdue' as const : 'due' as const }));
    const contracts = list(data.contracts).map(c => { const endDate = str(c.endDate, 10); if (!DATE.test(endDate)) throw new Invalid('Tarikh tidak sah.'); return { name: str(c.name), code: str(c.code, 30), endDate, autoDebit: c.autoDebit === true, ended: c.ended === true }; });
    if (!payments.length && !contracts.length) throw new Invalid('Tiada apa untuk diingatkan.');
    let renewalLink: string | undefined;
    if (data.renewalLink != null) {
      renewalLink = str(data.renewalLink, 200);
      if (!ALLOWED_ORIGINS.some(o => renewalLink!.startsWith(`${o}/sambung/`)) || !/\/sambung\/[0-9a-f]{64}$/.test(renewalLink)) throw new Invalid('Pautan jawapan tidak sah.');
    }
    let payLink: string | undefined;
    if (data.payLink != null) {
      payLink = str(data.payLink, 200);
      if (!payments.length || !ALLOWED_ORIGINS.some(o => payLink!.startsWith(`${o}/bayar/`)) || !/\/bayar\/[0-9a-f]{64}$/.test(payLink)) throw new Invalid('Pautan bayaran tidak sah.');
    }
    return { rendered: reminderEmail({ sponsorName: sponsor.name, month, payments, contracts, renewalLink, payLink, copy }, brand), log: { kind, orphans: [...payments, ...contracts].map(r => r.code), kinds: [payments.length ? 'payment' : null, contracts.length ? 'contract' : null].filter(Boolean) } };
  }
  if (kind === 'consent') {
    const link = str(data.link, 200);
    const okOrigin = ALLOWED_ORIGINS.some(o => link.startsWith(`${o}/tandatangan/`));
    if (!okOrigin || !/\/tandatangan\/[0-9a-f]{64}$/.test(link)) throw new Invalid('Pautan tandatangan tidak sah.');
    const expiresOn = optStr(data.expiresOn, 10); if (expiresOn && !DATE.test(expiresOn)) throw new Invalid('Tarikh tidak sah.');
    return { rendered: consentEmail({ sponsorName: sponsor.name, orphanName: str(data.orphanName), orphanCode: str(data.orphanCode, 30), link, expiresOn, copy }, brand), log: { kind, orphan: optStr(data.orphanCode, 30) } };
  }
  if (kind === 'paylink') {
    const link = str(data.link, 200);
    if (!ALLOWED_ORIGINS.some(o => link.startsWith(`${o}/bayar/`)) || !/\/bayar\/[0-9a-f]{64}$/.test(link)) throw new Invalid('Pautan bayaran tidak sah.');
    const purpose = data.purpose === 'daftar' ? 'daftar' as const : 'bayar' as const;
    return { rendered: payLinkEmail({ sponsorName: sponsor.name, link, purpose }, brand), log: { kind, purpose } };
  }
  if (kind === 'receipt') {
    const month = str(data.month, 7); if (!YM.test(month)) throw new Invalid('Bulan tidak sah.');
    const paidAt = optStr(data.paidAt, 10); if (paidAt && !DATE.test(paidAt)) throw new Invalid('Tarikh tidak sah.');
    let file: Attachment | undefined;
    if (attachment != null) {
      const a = attachment as { filename?: unknown; base64?: unknown };
      const filename = str(a.filename, 80); const content = str(a.base64, 2_000_000);
      if (!/^[\w. \-]+\.pdf$/i.test(filename) || !content.startsWith('JVBER') || !/^[A-Za-z0-9+/=]+$/.test(content)) throw new Invalid('Lampiran resit tidak sah.');
      file = { filename, content };
    }
    return { rendered: receiptEmail({ sponsorName: sponsor.name, receiptNo: str(data.receiptNo, 40), orphanName: str(data.orphanName), month, amount: num(data.amount), paidAt, method: optStr(data.method, 60), reference: optStr(data.reference, 60), attached: Boolean(file), copy }, brand), attachment: file, log: { kind, receipt: optStr(data.receiptNo, 40) } };
  }
  throw new Invalid('Jenis emel tidak dikenali.');
}

async function resendSend(to: string, r: Rendered, attachment?: Attachment): Promise<{ ok: boolean; id?: string; error?: string }> {
  const from = Deno.env.get('EMAIL_FROM') ?? `Syria Care <${BRAND.email}>`;
  const replyTo = Deno.env.get('EMAIL_REPLY_TO') ?? BRAND.email;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], reply_to: replyTo, subject: r.subject, html: r.html, text: r.text, ...(attachment ? { attachments: [attachment] } : {}) }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: String(body?.message ?? `Ralat ${res.status}`).slice(0, 200) };
  return { ok: true, id: body?.id };
}

Deno.serve(async req => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'Kaedah tidak dibenarkan.' }, 405, origin);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth = req.headers.get('Authorization') ?? '';

  const asCaller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who } = await asCaller.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!who?.user) return reply({ error: 'Sila log masuk semula.' }, 401, origin);
  const { data: role } = await asCaller.rpc('staff_role');
  if (role !== 'admin' && role !== 'staff') return reply({ error: 'Anda tiada kebenaran.' }, 403, origin);

  let payload: { mode?: string; kind?: string; sponsor_id?: string; data?: Record<string, unknown>; attachment?: unknown; emails?: { kind?: string; sponsor_id?: string; data?: Record<string, unknown>; attachment?: unknown }[] };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const loadSponsors = async (ids: string[]) => {
    const { data } = await admin.from('sponsors').select('id, name, email').in('id', ids);
    return new Map((data ?? []).map(s => [s.id as string, s as Sponsor]));
  };

  try {
    if (payload.mode === 'preview') {
      if (!UUID.test(String(payload.sponsor_id))) throw new Invalid('Penaja tidak sah.');
      const sponsor = (await loadSponsors([String(payload.sponsor_id)])).get(String(payload.sponsor_id));
      if (!sponsor) return reply({ error: 'Penaja tidak dijumpai.' }, 404, origin);
      const { rendered, attachment } = build(String(payload.kind), sponsor, payload.data ?? {}, origin, payload.attachment, await loadOverrides(admin).catch(() => ({})));
      return reply({ subject: rendered.subject, html: rendered.html, text: rendered.text, to: sponsor.email ?? '', attachment: attachment?.filename ?? null }, 200, origin);
    }

    if (payload.mode === 'send') {
      if (!Deno.env.get('RESEND_API_KEY')) return reply({ configured: false, results: [] }, 200, origin);
      const emails = Array.isArray(payload.emails) ? payload.emails : [];
      if (!emails.length || emails.length > MAX_EMAILS) throw new Invalid(`Hantar 1 hingga ${MAX_EMAILS} emel sekali.`);
      if (emails.some(e => !UUID.test(String(e.sponsor_id)))) throw new Invalid('Penaja tidak sah.');
      const sponsors = await loadSponsors([...new Set(emails.map(e => String(e.sponsor_id)))]);
      const { data: profile } = await admin.from('staff_profiles').select('full_name').eq('user_id', who.user.id).maybeSingle();

      const copy = await loadOverrides(admin).catch(() => ({}));
      const results: { sponsor_id: string; ok: boolean; error?: string }[] = [];
      for (const e of emails) {
        const sponsorId = String(e.sponsor_id);
        const sponsor = sponsors.get(sponsorId);
        if (!sponsor) { results.push({ sponsor_id: sponsorId, ok: false, error: 'Penaja tidak dijumpai.' }); continue; }
        if (!sponsor.email || !EMAIL.test(sponsor.email.trim())) { results.push({ sponsor_id: sponsorId, ok: false, error: 'Tiada emel yang sah.' }); continue; }
        let built;
        try { built = build(String(e.kind), sponsor, e.data ?? {}, origin, e.attachment, copy); } catch (err) { results.push({ sponsor_id: sponsorId, ok: false, error: err instanceof Invalid ? err.message : 'Data tidak sah.' }); continue; }
        const sent = await resendSend(sponsor.email.trim(), built.rendered, built.attachment).catch(x => ({ ok: false, error: String(x?.message ?? x).slice(0, 200) }));
        results.push({ sponsor_id: sponsorId, ok: sent.ok, error: sent.ok ? undefined : sent.error });
        if (sent.ok) {
          const action = e.kind === 'reminder' ? 'reminder.sent' : e.kind === 'consent' ? 'consent.emailed' : e.kind === 'paylink' ? 'paylink.emailed' : 'receipt.emailed';
          await admin.from('audit_events').insert({ actor: who.user.id, action, table_name: 'sponsors', row_id: sponsorId, details: { channel: 'email_api', by: profile?.full_name ?? null, bulk: emails.length > 1, ...built.log } }).then(() => {}, () => {});
        }
        await new Promise(r => setTimeout(r, 550)); // Resend allows about 2 requests a second
      }
      return reply({ configured: true, results }, 200, origin);
    }
    throw new Invalid('Permintaan tidak sah.');
  } catch (err) {
    if (err instanceof Invalid) return reply({ error: err.message }, 400, origin);
    return reply({ error: 'Ralat pelayan. Cuba sebentar lagi.' }, 500, origin);
  }
});
