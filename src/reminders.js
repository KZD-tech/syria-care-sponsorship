import { getSponsorshipStatus, TODAY } from './data.mock';

export function addMonths(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  const end = new Date(year, month - 1 + months, day);
  return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
}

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
    return { orphan, sponsor, payment, expiry, amount: orphan.monthlyAmount || sponsor.monthly };
  }).filter(r => r.payment !== 'paid' && r.payment !== 'none' || r.expiry)
    .sort((a, b) => Number(b.payment === 'overdue') - Number(a.payment === 'overdue'));
}

export function reminderMessage({ orphan, sponsor, amount }) {
  return `Assalamualaikum ${sponsor.name}, peringatan mesra untuk bayaran tajaan bulanan ${orphan.name} sebanyak RM ${amount}. Komitmen tajaan ${orphan.durationMonths} bulan ini dibayar secara bulanan. Terima kasih atas sokongan anda.`;
}
