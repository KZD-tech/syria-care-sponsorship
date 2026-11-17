import { TODAY } from './data.mock';

export function monthKey(date) {
  return /^\d{4}-\d{2}/.test(date || '') ? date.slice(0, 7) : '';
}

export function monthLabel(month) {
  const [year, index] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('ms-MY', { month: 'long', year: 'numeric' }).format(new Date(year, index - 1, 1));
}

export function getMonthlyAmount(orphan, sponsor) {
  return Number(orphan.monthlyAmount || sponsor?.monthly || 0);
}

export function createPayment({ orphan, sponsor, month, amount, paidAt, reference = '', method = 'Pindahan Bank', actor = 'Admin Syria Care' }) {
  const key = monthKey(month);
  const value = Number(amount);
  if (!orphan?.id || !sponsor?.id) throw new Error('Anak dan penaja diperlukan.');
  if (!key) throw new Error('Bulan bayaran tidak sah.');
  if (!Number.isFinite(value) || value <= 0) throw new Error('Jumlah bayaran mesti lebih daripada RM0.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt || '')) throw new Error('Tarikh bayaran diperlukan.');
  return { id: `PAY-${Date.now()}`, orphanId: orphan.id, orphanName: orphan.name, sponsorId: sponsor.id, sponsorName: sponsor.name, month: key, amount: value, paidAt, reference: reference.trim(), method, actor, createdAt: new Date().toISOString() };
}

export function getMonthPayment(payments, orphanId, month) {
  const key = monthKey(month);
  return payments.find(payment => payment.orphanId === orphanId && payment.month === key);
}

export function getOrphanLedger(orphan, sponsor, payments = [], selectedMonth = '2026-11', today = TODAY) {
  if (!orphan.sponsorId || !orphan.startDate || !orphan.endDate) return [];
  const [startYear, startMonth] = orphan.startDate.split('-').map(Number);
  const months = [];
  for (let index = 0; index < Number(orphan.durationMonths || 0); index++) {
    const date = new Date(startYear, startMonth - 1 + index, 1);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const dueDay = orphan.startDate.slice(8, 10);
    const dueDate = `${month}-${dueDay}`;
    if (dueDate >= orphan.endDate) continue;
    const payment = getMonthPayment(payments, orphan.id, month);
    const todayNumber = new Date(`${today}T00:00:00`);
    const graceDate = new Date(`${dueDate}T00:00:00`);
    graceDate.setDate(graceDate.getDate() + 7);
    const status = payment ? 'paid' : month > selectedMonth ? 'upcoming' : todayNumber > graceDate ? 'overdue' : 'due';
    months.push({ month, dueDate, amount: getMonthlyAmount(orphan, sponsor), status, payment });
  }
  return months.reverse();
}

export function paymentSummary(orphans, sponsors, payments = [], month = '2026-11') {
  const active = orphans.filter(o => o.sponsorId && o.endDate && o.endDate >= `${month}-01` && (o.startDate || '').slice(0, 7) <= month);
  const expected = active.reduce((sum, o) => sum + getMonthlyAmount(o, sponsors.find(s => s.id === o.sponsorId)), 0);
  const monthPayments = payments.filter(p => p.month === month);
  const collected = monthPayments.reduce((sum, p) => sum + Number(p.amount), 0);
  const paidIds = new Set(monthPayments.map(p => p.orphanId));
  const unpaid = active.filter(o => !paidIds.has(o.id));
  return { expected, collected, outstanding: Math.max(expected - collected, 0), paidCount: paidIds.size, unpaidCount: unpaid.length, unpaid };
}
