// Sends reminder templates to sponsors through the WhatsApp Business API. Staff only (admin or staff).
//   { messages: [{ sponsor_id: uuid, template: string, params: string[] }] }   at most 200 per call
// The phone number comes from the database, never from the browser. Until a provider is connected (see provider.ts) nothing is sent
// and the answer is { configured: false }.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { configured, sendTemplate } from './provider.ts';
import { murpatiConfigured, murpatiReady, murpatiSend } from './murpati.ts';
import { LINK_PATTERN, renderText } from './text.ts';
import { loadOverrides } from '../_shared/messageDefs.ts';

const ALLOWED_ORIGINS = ['https://syria-care-sponsorship.vercel.app', 'http://localhost:5173', 'http://localhost:4173'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// template name -> number of variables (must match what was approved by Meta; see src/reminderPayload.js)
const TEMPLATES: Record<string, number> = { payment_reminder: 4, contract_renewal: 3, autodebit_renewal: 3 };
const MAX_MESSAGES = 200;
const MAX_MURPATI = 12; // sent one by one with a pause, so a call must finish within the function's time limit

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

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
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth = req.headers.get('Authorization') ?? '';

  const asCaller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who } = await asCaller.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!who?.user) return reply({ error: 'Sila log masuk semula.' }, 401, origin);
  const { data: role } = await asCaller.rpc('staff_role');
  if (role !== 'admin' && role !== 'staff') return reply({ error: 'Anda tiada kebenaran.' }, 403, origin);

  const useMurpati = murpatiConfigured();
  if (!useMurpati && !configured()) return reply({ configured: false, results: [] }, 200, origin);

  let payload: { messages?: { sponsor_id?: string; template?: string; params?: unknown; link?: unknown }[] };
  try { payload = await req.json(); } catch { return reply({ error: 'Permintaan tidak sah.' }, 400, origin); }
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const max = useMurpati ? MAX_MURPATI : MAX_MESSAGES;
  if (!messages.length || messages.length > max) return reply({ error: `Hantar 1 hingga ${max} mesej sekali.` }, 400, origin);
  for (const m of messages) {
    const count = TEMPLATES[String(m.template)];
    const params = m.params;
    if (!UUID.test(String(m.sponsor_id)) || count === undefined || !Array.isArray(params) || params.length !== count
      || params.some(p => typeof p !== 'string' || p.length > 200 || /[\r\n]/.test(p))
      || (m.link != null && !(typeof m.link === 'string' && LINK_PATTERN[String(m.template)]?.test(m.link) && ALLOWED_ORIGINS.some(o => (m.link as string).startsWith(`${o}/`))))) return reply({ error: 'Mesej tidak sah.' }, 400, origin);
  }

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const overrides = useMurpati ? await loadOverrides(admin).catch(() => ({})) : {};
  const ids = [...new Set(messages.map(m => String(m.sponsor_id)))];
  const { data: sponsors } = await admin.from('sponsors').select('id, phone').in('id', ids);
  const phoneOf = new Map((sponsors ?? []).map(s => [s.id as string, normalizePhone(s.phone)]));

  if (useMurpati) {
    const problem = await murpatiReady();
    if (problem) return reply({ error: problem }, 502, origin);
  }

  const results: { sponsor_id: string; ok: boolean; error?: string }[] = [];
  const sentTo = new Set<string>();
  for (const m of messages) {
    const sponsorId = String(m.sponsor_id);
    const to = phoneOf.get(sponsorId);
    if (!to) { results.push({ sponsor_id: sponsorId, ok: false, error: 'Tiada nombor telefon yang sah.' }); continue; }
    const sent = await (useMurpati ? murpatiSend(to, renderText(String(m.template), m.params as string[], typeof m.link === 'string' ? m.link : undefined, overrides)) : sendTemplate({ to, template: String(m.template), params: m.params as string[] })).catch(e => ({ ok: false, error: String(e?.message ?? e).slice(0, 200) }));
    results.push({ sponsor_id: sponsorId, ok: sent.ok, error: sent.ok ? undefined : sent.error });
    if (sent.ok) sentTo.add(sponsorId);
    await new Promise(r => setTimeout(r, useMurpati ? 2000 + Math.random() * 1500 : 120)); // a human-like pace on a personal number, and well under the provider's rate limit
  }

  // One audit row per sponsor that received something, so the reminder shows as done on the Peringatan page.
  if (sentTo.size) {
    const { data: profile } = await admin.from('staff_profiles').select('full_name').eq('user_id', who.user!.id).maybeSingle();
    await admin.from('audit_events').insert([...sentTo].map(id => ({
      actor: who.user!.id, action: 'reminder.sent', table_name: 'sponsors', row_id: id, details: { channel: useMurpati ? 'whatsapp_murpati' : 'whatsapp_api', bulk: true, by: profile?.full_name ?? null },
    }))).then(() => {}, () => {});
  }
  return reply({ configured: true, results }, 200, origin);
});
