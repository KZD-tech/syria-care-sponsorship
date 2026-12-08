// WhatsApp wording for system messages (other than reminders). Built here from validated fields, never taken from the browser as free text.
import { bodyFor, fill } from '../_shared/messageDefs.ts';
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const longDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

type Overrides = Record<string, string>;

export const consentText = (p: { sponsorName: string; orphanName: string; link: string; expiresOn?: string }, o: Overrides = {}) => fill(bodyFor('consent', o), {
  sponsor: p.sponsorName, anak: p.orphanName, pautan: p.link,
  ayat_sah: p.expiresOn ? `Pautan ini sah sehingga ${longDate(p.expiresOn)} dan hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.` : 'Pautan ini hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.',
});

export const payLinkText = (p: { sponsorName: string; link: string; purpose: 'bayar' | 'daftar' }, o: Overrides = {}) =>
  fill(bodyFor(p.purpose === 'daftar' ? 'pay_link_daftar' : 'pay_link_bayar', o), { sponsor: p.sponsorName, pautan: p.link });

export const receiptText = (p: { sponsorName: string; receiptNo: string; orphanName: string; month: string; amount: number; paidAt?: string }, o: Overrides = {}) => fill(bodyFor('receipt', o), {
  sponsor: p.sponsorName, anak: p.orphanName, bulan: monthName(p.month), resit: p.receiptNo,
  jumlah: `RM ${p.amount.toLocaleString('ms-MY', { minimumFractionDigits: 2 })}`, tarikh_ayat: p.paidAt ? ` pada ${longDate(p.paidAt)}` : '',
});
