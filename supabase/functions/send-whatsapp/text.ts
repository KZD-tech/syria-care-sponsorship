// WhatsApp wording for system messages (other than reminders). Built here from validated fields, never taken from the browser as free text.
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const longDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const CONTACT = 'orphan@syriacare.org.my';

export const consentText = (p: { sponsorName: string; orphanName: string; link: string; expiresOn?: string }) => [
  `Assalamualaikum ${p.sponsorName},`, '',
  `Terima kasih kerana menaja ${p.orphanName} melalui Syria Care.`, '',
  'Sila semak profil anak tajaan dan sahkan persetujuan tuan/puan secara digital melalui pautan ini:', p.link, '',
  p.expiresOn ? `Pautan ini sah sehingga ${longDate(p.expiresOn)} dan hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.` : 'Pautan ini hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.',
  `Jika ada soalan, hubungi ${CONTACT}.`, '', 'Jazakallahu khairan.', 'Syria Care',
].join('\n');

export const payLinkText = (p: { sponsorName: string; link: string; purpose: 'bayar' | 'daftar' }) => [
  `Assalamualaikum ${p.sponsorName},`, '',
  p.purpose === 'daftar'
    ? 'Untuk memudahkan tuan/puan, kami sediakan pilihan potongan bulanan automatik daripada akaun bank bagi tajaan anak yatim. Daftar sekali sahaja melalui bank anda. Ada caj pendaftaran bank RM1.00 sekali sahaja (tidak dikembalikan), dan kelulusan bank mengambil 3 hingga 5 hari bekerja. Potongan dibuat pada awal setiap bulan dan tarikhnya tidak boleh dipilih. Ini pilihan sahaja; bayaran manual boleh diteruskan.'
    : 'Berikut pautan untuk membayar tajaan anak yatim secara dalam talian.',
  '', p.link, '', 'Pautan ini peribadi, jangan kongsikan kepada orang lain.', '', 'Jazakallahu khairan.', 'Syria Care',
].join('\n');

export const receiptText = (p: { sponsorName: string; receiptNo: string; orphanName: string; month: string; amount: number; paidAt?: string }) => [
  `Assalamualaikum ${p.sponsorName},`, '',
  `Terima kasih. Sumbangan tajaan ${p.orphanName} bagi ${monthName(p.month)} sebanyak RM ${p.amount.toLocaleString('ms-MY', { minimumFractionDigits: 2 })} telah diterima${p.paidAt ? ` pada ${longDate(p.paidAt)}` : ''}.`,
  `No. resit: ${p.receiptNo}. Resit rasmi dilampirkan.`, '', 'Jazakallahu khairan.', 'Syria Care',
].join('\n');
