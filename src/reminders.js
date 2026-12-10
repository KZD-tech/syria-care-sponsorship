import { getSponsorshipStatus, TODAY, addMonths } from './domain';

export { addMonths };

/** Payment types where the bank/AutoInfaq deducts automatically: a contract that ends must be stopped on their side too. */
export const AUTO_DEBIT_TYPES = ['AUTOINFAQ', 'SI'];
export const isAutoDebit = orphan => AUTO_DEBIT_TYPES.includes(String(orphan?.typeOfPayment || '').trim().toUpperCase());

const RECENTLY_ENDED_DAYS = 60;
const daysBefore = (date, n) => { const [y, m, d] = date.split('-').map(Number); const x = new Date(y, m - 1, d - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

/**
 * Contract reminder flags. `expiry`: the contract ends within 60 days, or an automatic-deduction contract (AutoInfaq / SI) ended in the last 60 days
 * and was not renewed, so the deduction must still be stopped. `ended`: the second case.
 */
export function contractFlags(orphan, today = TODAY) {
  if (orphan.status === 'tabung_yatim') return { expiry: false, ended: false };
  const ended = Boolean(isAutoDebit(orphan) && orphan.endDate && orphan.endDate < today && orphan.endDate >= daysBefore(today, RECENTLY_ENDED_DAYS));
  return { expiry: getSponsorshipStatus(orphan, today) === 'expiring' || ended, ended };
}

export function getPaymentStatus(orphan, today = TODAY) {
  if (orphan.status === 'tabung_yatim') return 'none'; // paid from the Tabung Yatim fund: nobody to remind
  if (!orphan.sponsorId || getSponsorshipStatus(orphan, today) === 'inactive') return 'none';
  if (orphan.lastPaymentDate?.slice(0, 7) === today.slice(0, 7)) return 'paid';
  const dueDay = orphan.startDate ? Number(orphan.startDate.slice(8, 10)) : 1;
  return Number(today.slice(8, 10)) > dueDay + 7 ? 'overdue' : 'due';
}

export function getReminders(orphans, sponsors, today = TODAY) {
  return orphans.filter(o => o.sponsorId && o.status !== 'tabung_yatim').map(orphan => {
    const sponsor = sponsors.find(s => s.id === orphan.sponsorId);
    const payment = getPaymentStatus(orphan, today);
    const { expiry, ended } = contractFlags(orphan, today);
    return { orphan, sponsor, payment, expiry, ended, amount: orphan.monthlyAmount || sponsor?.monthly, autoDebit: isAutoDebit(orphan) };
  }).filter(r => r.payment !== 'paid' && r.payment !== 'none' || r.expiry)
    .sort((a, b) => Number(b.payment === 'overdue') - Number(a.payment === 'overdue'));
}

/**
 * Payment state of one child for a chosen month: 'paid' | 'due' | 'overdue' | 'none'
 * ('none' = not sponsored that month, a future month, or paid from the Tabung Yatim fund).
 */
export function monthPaymentState(orphan, payments, month, today = TODAY) {
  if (!orphan.sponsorId || orphan.status === 'tabung_yatim' || !orphan.startDate || !orphan.endDate) return 'none';
  if (month > today.slice(0, 7) || orphan.startDate.slice(0, 7) > month) return 'none';
  const dueDate = `${month}-${orphan.startDate.slice(8, 10)}`;
  if (dueDate >= orphan.endDate) return 'none';
  if (payments.some(p => p.orphanId === orphan.id && p.month === month && Number(p.amount) > 0)) return 'paid';
  if (month === today.slice(0, 7)) { const current = getPaymentStatus(orphan, today); return current === 'none' ? 'none' : current; }
  return 'overdue';
}

/** One entry per sponsor for the Peringatan page: children's payment state for `month`, plus contracts about to end. */
export function buildReminderGroups({ orphans, sponsors, payments = [], month, today = TODAY }) {
  const chosen = month || today.slice(0, 7);
  const byId = new Map(sponsors.map(s => [s.id, s]));
  const items = orphans.filter(o => o.sponsorId).map(orphan => {
    const sponsor = byId.get(orphan.sponsorId);
    return { orphan, sponsor, payment: monthPaymentState(orphan, payments, chosen, today), ...contractFlags(orphan, today), amount: orphan.monthlyAmount || sponsor?.monthly, autoDebit: isAutoDebit(orphan) };
  }).filter(r => r.sponsor && (r.payment !== 'none' || r.expiry));
  return groupRemindersBySponsor(items).map(g => ({ ...g, month: chosen, paid: g.items.some(r => r.payment === 'paid') }));
}

export function reminderMessage({ orphan, sponsor, amount }) {
  return `Assalamualaikum ${sponsor.name}, peringatan mesra untuk bayaran tajaan bulanan ${orphan.name} sebanyak RM ${amount}. Komitmen tajaan ${orphan.durationMonths} bulan ini dibayar secara bulanan. Terima kasih atas sokongan anda.`;
}

const MONTHS_MS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = d => (d ? `${Number(d.slice(8, 10))} ${MONTHS_MS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '');
/** Contracts end on the last day of their end month. */
export const monthEnd = d => {
  if (!d) return d;
  const last = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).getUTCDate();
  return `${d.slice(0, 7)}-${String(last).padStart(2, '0')}`;
};
const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
export const REMINDER_CONTACT = { whatsapp: '011-2100 4807', email: 'orphan@syriacare.org.my' };

/** One entry per sponsor with all their children that need a reminder, most urgent sponsors first. */
export function groupRemindersBySponsor(reminders) {
  const map = new Map();
  reminders.forEach(r => {
    if (!r.sponsor) return;
    const g = map.get(r.sponsor.id) || map.set(r.sponsor.id, { sponsor: r.sponsor, items: [] }).get(r.sponsor.id);
    g.items.push(r);
  });
  const rank = g => (g.items.some(r => r.payment === 'overdue') ? 0 : g.items.some(r => r.payment === 'due') ? 1 : 2);
  return [...map.values()].map(g => ({
    ...g,
    overdue: g.items.some(r => r.payment === 'overdue'),
    due: g.items.some(r => r.payment === 'due'),
    expiry: g.items.some(r => r.expiry),
    total: g.items.filter(r => r.payment === 'due' || r.payment === 'overdue').reduce((s, r) => s + Number(r.amount || 0), 0),
  })).sort((a, b) => rank(a) - rank(b) || String(a.sponsor.name).localeCompare(String(b.sponsor.name), 'ms'));
}

/** Ready-to-send message for one sponsor: unpaid months, and a request to confirm renewal for contracts about to end. */
export function sponsorReminderMessage(group, today = TODAY, { renewalLink = '', payLink = '' } = {}) {
  const when = group.month || today.slice(0, 7);
  const month = `${MONTHS_MS[Number(when.slice(5, 7)) - 1]} ${when.slice(0, 4)}`;
  const unpaid = group.items.filter(r => r.payment === 'due' || r.payment === 'overdue');
  const ending = group.items.filter(r => r.expiry);
  const lines = [`Assalamualaikum ${group.sponsor.name},`, '', 'Terima kasih atas sokongan berterusan tuan/puan kepada anak yatim Syria melalui Syria Care.'];
  if (unpaid.length) {
    lines.push('', `Ini peringatan mesra untuk sumbangan tajaan bulan ${month}:`);
    unpaid.forEach(r => lines.push(`• ${r.orphan.name} (${r.orphan.id}): ${rm(r.amount)}`));
    if (unpaid.length > 1) lines.push(`Jumlah: ${rm(unpaid.reduce((s, r) => s + Number(r.amount || 0), 0))}`);
    if (payLink) lines.push('', 'Bayar dalam talian (FPX, DuitNow atau kad):', payLink);
    lines.push('', `Jika sudah membuat pembayaran, mohon kongsikan bukti pembayaran melalui WhatsApp ${REMINDER_CONTACT.whatsapp} atau emel ${REMINDER_CONTACT.email}. Abaikan mesej ini jika bayaran telah dimaklumkan.`);
  }
  const upcoming = ending.filter(r => !r.ended);
  const lapsed = ending.filter(r => r.ended);
  if (upcoming.length) {
    lines.push('', 'Tempoh tajaan berikut akan tamat tidak lama lagi:');
    upcoming.forEach(r => lines.push(`• ${r.orphan.name} (${r.orphan.id}): tamat ${longDate(monthEnd(r.orphan.endDate))}`));
    if (renewalLink) lines.push('', 'Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Sila jawab melalui pautan ini (kurang dari satu minit):', renewalLink);
    else lines.push('', 'Adakah tuan/puan bersetuju untuk menyambung tajaan ini dengan kontrak baharu? Mohon maklumkan keputusan tuan/puan: SETUJU atau TIDAK.');
    const auto = upcoming.filter(r => r.autoDebit);
    if (auto.length) {
      const first = auto.map(r => r.orphan.endDate).sort()[0];
      lines.push('', `Tajaan ${auto.map(r => r.orphan.name).join(', ')} dibayar melalui potongan automatik (AutoInfaq / Arahan Tetap). Peringatan ini dihantar bagi memastikan tiada potongan automatik dibuat selepas tempoh tajaan tamat. Jika tuan/puan tidak menyambung, sila maklumkan sebelum ${longDate(monthEnd(first))} supaya potongan dapat dihentikan.`);
    }
  }
  if (lapsed.length) {
    lines.push('', 'Tempoh tajaan berikut telah tamat:');
    lapsed.forEach(r => lines.push(`• ${r.orphan.name} (${r.orphan.id}): tamat ${longDate(monthEnd(r.orphan.endDate))}`));
    lines.push('', 'Tajaan ini dibayar melalui potongan automatik (AutoInfaq / Arahan Tetap). Bagi memastikan tiada potongan automatik dibuat selepas tempoh tajaan tamat, kami akan memaklumkan pihak berkenaan untuk menghentikannya, kecuali tuan/puan ingin menyambung tajaan. Mohon maklumkan keputusan tuan/puan: SETUJU (sambung) atau TIDAK.' + (renewalLink ? ` Jawab di sini: ${renewalLink}` : ''));
  }
  lines.push('', 'Jazakallahu khairan.', 'Syria Care');
  return lines.join('\n');
}

export function reminderSubject(group, today = TODAY) {
  const when = group.month || today.slice(0, 7);
  const month = `${MONTHS_MS[Number(when.slice(5, 7)) - 1]} ${when.slice(0, 4)}`;
  return group.due || group.overdue ? `Peringatan sumbangan tajaan ${month} - Syria Care` : 'Sambungan tajaan anak yatim - Syria Care';
}
