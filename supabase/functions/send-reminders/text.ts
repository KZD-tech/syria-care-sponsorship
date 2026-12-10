// The wording of each reminder as plain WhatsApp text (for providers that send ordinary messages, such as Murpati).
// Same words as the Meta templates in src/reminderPayload.js; links (pay / renewal answer) are added on their own lines.
import { fill, validateBody } from '../_shared/messageDefs.ts';

export const BODIES: Record<string, string> = {
  payment_reminder: 'Assalamualaikum {{1}},\n\nPeringatan mesra untuk sumbangan tajaan bulan {{2}}:\n\nAnak tajaan: {{3}}\nJumlah: {{4}}\n\nJika sudah membuat bayaran, sila kongsikan bukti bayaran.\n\nTerima kasih atas sokongan anda.\nSyria Care',
  contract_renewal: 'Assalamualaikum {{1}},\n\nTempoh tajaan {{2}} akan tamat pada {{3}}.\n\nAdakah tuan/puan bersetuju untuk menyambung tajaan dengan kontrak baharu?\nSila balas SETUJU atau TIDAK.\n\nSyria Care',
  autodebit_renewal: 'Assalamualaikum {{1}},\n\nTajaan {{2}} dibayar melalui potongan automatik dan tamat pada {{3}}.\n\nBagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat, sila balas SETUJU jika ingin menyambung atau TIDAK jika tidak menyambung.\n\nSyria Care',
};

const LINK_LABEL: Record<string, string> = { payment_reminder: 'Bayar dalam talian (FPX, DuitNow atau kad):', contract_renewal: 'Jawab di sini:', autodebit_renewal: 'Jawab di sini:' };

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
  if (!link) return body;
  // The link goes before the sign-off, so the message still ends with "Syria Care".
  const signed = /\n+Syria Care\s*$/.test(body);
  return `${body.replace(/\n+Syria Care\s*$/, '')}\n\n${LINK_LABEL[template]}\n${link}${signed ? '\n\nSyria Care' : ''}`;
}
