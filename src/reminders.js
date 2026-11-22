import { getSponsorshipStatus, TODAY, addMonths } from './domain';

export { addMonths };

export function getPaymentStatus(orphan, today = TODAY) {
  if (!orphan.sponsorId || getSponsorshipStatus(orphan, today) === 'inactive') return 'none';
  if (orphan.lastPaymentDate?.slice(0, 7) === today.slice(0, 7)) return 'paid';
  const dueDay = orphan.startDate ? Number(orphan.startDate.slice(8, 10)) : 1;
  return Number(today.slice(8, 10)) > dueDay + 7 ? 'overdue' : 'due';
}

export function getReminders(orphans, sponsors, today = TODAY) {
  return orphans.filter(o => o.sponsorId).map(orphan => {
    const sponsor = sponsors.find(s => s.id === orphan.sponsorId);
    const payment = getPaymentStatus(orphan, today);
    const expiry = getSponsorshipStatus(orphan, today) === 'expiring';
    return { orphan, sponsor, payment, expiry, amount: orphan.monthlyAmount || sponsor?.monthly };
  }).filter(r => r.payment !== 'paid' && r.payment !== 'none' || r.expiry)
    .sort((a, b) => Number(b.payment === 'overdue') - Number(a.payment === 'overdue'));
}

export function reminderMessage({ orphan, sponsor, amount }) {
  return `Assalamualaikum ${sponsor.name}, peringatan mesra untuk bayaran tajaan bulanan ${orphan.name} sebanyak RM ${amount}. Komitmen tajaan ${orphan.durationMonths} bulan ini dibayar secara bulanan. Terima kasih atas sokongan anda.`;
}

const MONTHS_MS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = d => (d ? `${Number(d.slice(8, 10))} ${MONTHS_MS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '');
const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
export const REMINDER_CONTACT = { whatsapp: '011-210 04807', email: 'orphan@syriacare.org.my' };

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

/** Ready-to-send message for one sponsor, covering unpaid months and sponsorships about to end. */
export function sponsorReminderMessage(group, today = TODAY) {
  const month = `${MONTHS_MS[Number(today.slice(5, 7)) - 1]} ${today.slice(0, 4)}`;
  const unpaid = group.items.filter(r => r.payment === 'due' || r.payment === 'overdue');
  const ending = group.items.filter(r => r.expiry);
  const lines = [`Assalamualaikum ${group.sponsor.name},`, '', 'Terima kasih atas sokongan berterusan tuan/puan kepada anak yatim Syria melalui Syria Care.'];
  if (unpaid.length) {
    lines.push('', `Ini peringatan mesra untuk sumbangan tajaan bulan ${month}:`);
    unpaid.forEach(r => lines.push(`• ${r.orphan.name} (${r.orphan.id}): ${rm(r.amount)}`));
    if (unpaid.length > 1) lines.push(`Jumlah: ${rm(unpaid.reduce((s, r) => s + Number(r.amount || 0), 0))}`);
    lines.push('', `Jika sudah membuat pembayaran, mohon kongsikan bukti pembayaran melalui WhatsApp ${REMINDER_CONTACT.whatsapp} atau emel ${REMINDER_CONTACT.email}. Abaikan mesej ini jika bayaran telah dimaklumkan.`);
  }
  if (ending.length) {
    lines.push('', ending.length === 1 ? 'Tempoh tajaan berikut akan tamat tidak lama lagi:' : 'Tempoh tajaan berikut akan tamat tidak lama lagi:');
    ending.forEach(r => lines.push(`• ${r.orphan.name} (${r.orphan.id}): tamat ${longDate(r.orphan.endDate)}`));
    lines.push('Kami amat berharap tuan/puan dapat meneruskan tajaan ini. Sila maklumkan kepada kami jika ingin memperbaharui.');
  }
  lines.push('', 'Jazakallahu khairan.', 'Syria Care Malaysia');
  return lines.join('\n');
}

export function reminderSubject(group, today = TODAY) {
  const month = `${MONTHS_MS[Number(today.slice(5, 7)) - 1]} ${today.slice(0, 4)}`;
  return group.due || group.overdue ? `Peringatan sumbangan tajaan ${month} - Syria Care` : 'Tempoh tajaan anak yatim hampir tamat - Syria Care';
}
