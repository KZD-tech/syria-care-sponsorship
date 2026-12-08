// The wording of each reminder as plain WhatsApp text (for providers that send ordinary messages, such as Murpati).
// Same words as the Meta templates in src/reminderPayload.js; links (pay / renewal answer) are added on their own lines.
import { fill, validateBody } from '../_shared/messageDefs.ts';

export const BODIES: Record<string, string> = {
  payment_reminder: 'Assalamualaikum {{1}}. Peringatan mesra untuk sumbangan tajaan bulan {{2}} bagi {{3}} sebanyak {{4}}. Jika sudah membuat bayaran, sila kongsikan bukti bayaran. Terima kasih atas sokongan anda. Syria Care Malaysia',
  contract_renewal: 'Assalamualaikum {{1}}. Tempoh tajaan {{2}} akan tamat pada {{3}}. Adakah tuan/puan bersetuju untuk menyambung tajaan dengan kontrak baharu? Sila balas SETUJU atau TIDAK. Syria Care Malaysia',
  autodebit_renewal: 'Assalamualaikum {{1}}. Tajaan {{2}} dibayar melalui potongan automatik dan tamat pada {{3}}. Bagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat, sila balas SETUJU jika ingin menyambung atau TIDAK jika tidak menyambung. Syria Care Malaysia',
};

const LINK_LABEL: Record<string, string> = { payment_reminder: 'Bayar dalam talian: ', contract_renewal: 'Jawab di sini: ', autodebit_renewal: 'Jawab di sini: ' };

/** Which link a template may carry, and its address shape. Anything else is refused. */
export const LINK_PATTERN: Record<string, RegExp> = {
  payment_reminder: /^https:\/\/[^\s/]+\/bayar\/[0-9a-f]{64}$/,
  contract_renewal: /^https:\/\/[^\s/]+\/sambung\/[0-9a-f]{64}$/,
  autodebit_renewal: /^https:\/\/[^\s/]+\/sambung\/[0-9a-f]{64}$/,
};

// The order of the positional values (the Meta template variables) as named placeholders.
export const PARAM_IDS: Record<string, string[]> = {
  payment_reminder: ['sponsor', 'bulan', 'anak', 'jumlah'],
  contract_renewal: ['sponsor', 'anak', 'tarikh'],
  autodebit_renewal: ['sponsor', 'anak', 'tarikh'],
};

export function renderText(template: string, params: string[], link?: string, overrides: Record<string, string> = {}): string {
  const custom = overrides[template];
  const ids = PARAM_IDS[template] ?? [];
  const body = custom && !validateBody(template, custom)
    ? fill(custom, Object.fromEntries(ids.map((id, k) => [id, params[k] ?? ''])))
    : (BODIES[template] ?? '').replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
  return link ? `${body}\n\n${LINK_LABEL[template]}${link}` : body;
}
