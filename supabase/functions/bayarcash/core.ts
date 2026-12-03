// Pure helpers for the Bayarcash integration (v3 API). No Deno or browser APIs except WebCrypto, so vitest runs this file as it is.
// Checksum: values of the signed fields, sorted by field name, joined with "|", HMAC-SHA256 with the API secret key, lowercase hex.

export const ENVIRONMENTS = {
  sandbox: 'https://api.console.bayarcash-sandbox.com/v3',
  production: 'https://api.console.bayar.cash/v3',
} as const;

/** FPX personal banking, DuitNow online banking/wallets, cards. Anything else is refused. */
export const CHANNELS = [1, 5, 12] as const;
export const CHANNEL_NAMES: Record<number, string> = { 1: 'FPX', 5: 'DuitNow', 12: 'Kad' };

/** Bayarcash transaction status codes. */
export const TX = { new: 0, pending: 1, failed: 2, success: 3, cancelled: 4, abandoned: 5, authorized: 6, void: 7, refund: 8 } as const;

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export async function hmacSha256(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
}

/** The string that is signed: trimmed values ordered by key name (like PHP ksort), joined by "|". */
export function checksumString(fields: Record<string, unknown>): string {
  return Object.keys(fields).sort().map(k => String(fields[k] ?? '').trim()).join('|');
}

export const checksum = (secret: string, fields: Record<string, unknown>) => hmacSha256(secret, checksumString(fields));

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Amount as Bayarcash wants it, and as it is signed: two decimals, always the same text in the body and in the checksum. */
export const money = (n: number | string) => Number(n).toFixed(2);

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').trim().slice(0, max);

export type IntentInput = { portalKey: string; channel: number; orderNumber: string; amount: number | string; payerName: string; payerEmail: string; payerPhone?: string | null; returnUrl: string; callbackUrl: string };

/** Body of POST /v3/payment-intents, with its checksum (signed: payment_channel, order_number, amount, payer_name, payer_email). */
export async function buildIntent(i: IntentInput, secret: string): Promise<Record<string, unknown>> {
  const signed = { payment_channel: i.channel, order_number: i.orderNumber, amount: money(i.amount), payer_name: clean(i.payerName, 100), payer_email: clean(i.payerEmail, 120) };
  const phone = clean(i.payerPhone, 20).replace(/[^\d+]/g, '');
  return {
    ...signed,
    portal_key: i.portalKey,
    ...(phone ? { payer_telephone_number: phone } : {}),
    metadata: `order:${i.orderNumber}`,
    return_url: i.returnUrl,
    callback_url: i.callbackUrl,
    checksum: await checksum(secret, signed),
  };
}

/** Field set Bayarcash signs on its transaction callback (record_type "transaction"). */
export const CALLBACK_FIELDS = ['record_type', 'transaction_id', 'exchange_reference_number', 'exchange_transaction_id', 'order_number', 'currency', 'amount', 'payer_name', 'payer_email', 'payer_bank_name', 'status', 'status_description', 'datetime'] as const;

/** True when the callback's own checksum matches. Advisory only: the payment is always confirmed with Bayarcash's API before it is recorded. */
export async function callbackChecksumOk(body: Record<string, unknown>, secret: string): Promise<boolean> {
  const given = String(body.checksum ?? '');
  if (!given) return false;
  const fields: Record<string, unknown> = {};
  for (const k of CALLBACK_FIELDS) fields[k] = body[k] ?? '';
  return safeEqual(await checksum(secret, fields), given.toLowerCase());
}

export type Tx = { id?: unknown; status?: unknown; amount?: unknown; order_number?: unknown; exchange_reference_number?: unknown; exchange_transaction_id?: unknown; payer_bank_name?: unknown; datetime?: unknown; created_at?: unknown; paid_at?: unknown };

/** From a list of transactions for one order: the successful one with exactly the amount we asked for, if any. */
export function pickSuccess(list: Tx[], order: string, amount: number | string): Tx | null {
  return list.find(t => String(t.order_number) === order && Number(t.status) === TX.success && money(String(t.amount ?? '').replace(/[^\d.]/g, '') || 'NaN') === money(amount)) ?? null;
}

/** Coarse state of an order from its transactions: 'paid' | 'pending' | 'failed' | 'cancelled' | 'none'. */
export function orderState(list: Tx[], order: string, amount: number | string): 'paid' | 'pending' | 'failed' | 'cancelled' | 'none' {
  const mine = list.filter(t => String(t.order_number) === order);
  if (pickSuccess(mine, order, amount)) return 'paid';
  if (mine.some(t => [TX.new, TX.pending, TX.authorized].includes(Number(t.status) as 0 | 1 | 6))) return 'pending';
  if (mine.some(t => [TX.cancelled, TX.abandoned].includes(Number(t.status) as 4 | 5))) return 'cancelled';
  if (mine.some(t => Number(t.status) === TX.failed)) return 'failed';
  return 'none';
}

/** Bayarcash writes Kuala Lumpur time as "YYYY-MM-DD HH:mm:ss" without an offset. */
export function klToIso(value: unknown, fallback = new Date()): string {
  const text = String(value ?? '');
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(text);
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(text);
  const d = m ? new Date(hasOffset ? text : `${m[1]}T${m[2]}+08:00`) : fallback;
  return (Number.isNaN(d.getTime()) ? fallback : d).toISOString();
}

export const ORDER = /^SCP[0-9A-F]{14}$/;
export const TOKEN = /^[0-9a-f]{64}$/;

// ── Direct Debit (FPX e-mandate) ────────────────────────────────────────────────────────────────────────────────────────────────────

export const MANDATE_ORDER = /^SCD[0-9A-F]{14}$/;

/** Payer ID as Bayarcash wants it: 1 = new IC (12 digits), 3 = passport. Returns null when the number does not fit its type. */
export function payerId(type: unknown, value: unknown): { type: 1 | 3; id: string } | null {
  const raw = String(value ?? '').trim();
  if (Number(type) === 3) return /^[A-Za-z0-9]{6,20}$/.test(raw) ? { type: 3, id: raw.toUpperCase() } : null;
  const digits = raw.replace(/\D/g, '');
  return digits.length === 12 ? { type: 1, id: digits } : null;
}

export type MandateInput = { portalKey: string; orderNumber: string; amount: number | string; payerName: string; payerEmail: string; payerPhone: string; idType: 1 | 3; idNumber: string; effectiveDate: string; returnUrl: string };
export const MANDATE_REASON = 'Tajaan anak yatim bulanan - Syria Care';

/** Body of POST /v3/mandates (monthly), with the checksum over the fields Bayarcash's own example signs. */
export async function buildMandate(i: MandateInput, secret: string): Promise<Record<string, unknown>> {
  const signed = {
    order_number: i.orderNumber, amount: money(i.amount), payer_name: clean(i.payerName, 100), payer_email: clean(i.payerEmail, 120),
    payer_telephone_number: clean(i.payerPhone, 20).replace(/[^\d+]/g, ''), payer_id_type: i.idType, payer_id: i.idNumber, frequency_mode: 'MT', application_reason: MANDATE_REASON,
  };
  return { ...signed, portal_key: i.portalKey, max_frequency: 9, effective_date: i.effectiveDate, return_url: i.returnUrl, success_url: i.returnUrl, failed_url: i.returnUrl, metadata: `order:${i.orderNumber}`, checksum: await checksum(secret, signed) };
}

/** Tomorrow in Kuala Lumpur as YYYY-MM-DD (Bayarcash starts a mandate the day after by default). */
export function tomorrowKl(now = new Date()): string {
  const kl = new Date(now.getTime() + 8 * 3600_000 + 24 * 3600_000);
  return kl.toISOString().slice(0, 10);
}

/** Reads "is this mandate live?" from whatever status text Bayarcash gives. Unknown wording never counts as active. */
export function mandateState(m: Record<string, unknown> | null | undefined): 'active' | 'ended' | 'unknown' {
  const text = [m?.status_description, m?.status, m?.approval_status].map(v => String(v ?? '')).join(' ').toLowerCase();
  if (/inactive|terminat|reject|declin|cancel|unsuccess|fail|ended|expired/.test(text)) return 'ended';
  if (/\b(active|approved|success(ful)?)\b/.test(text)) return 'active';
  return 'unknown';
}

export type MandateTx = { id?: unknown; status?: unknown; amount?: unknown; datetime?: unknown; created_at?: unknown; exchange_reference_number?: unknown; payer_bank_name?: unknown; mandate?: unknown; mandate_id?: unknown };

/** Which mandate a transaction object says it belongs to (id string, nested object or plain field); '' when it does not say. */
export function txMandateId(t: MandateTx): string {
  const m = t.mandate_id ?? (typeof t.mandate === 'object' && t.mandate ? (t.mandate as Record<string, unknown>).id : t.mandate);
  return m == null ? '' : String(m);
}

/** 'success' | 'failed' | 'pending' for a Bayarcash transaction status code. */
export const txOutcome = (status: unknown): 'success' | 'failed' | 'pending' => {
  const n = Number(status);
  if (n === TX.success) return 'success';
  if ([TX.failed, TX.cancelled, TX.abandoned].includes(n as 2 | 4 | 5)) return 'failed';
  return 'pending';
};
