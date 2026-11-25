import { TODAY } from './domain';
import { inDateRange } from './dateRange';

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

export function createPayment({ orphan, sponsor, month, amount, paidAt, reference = '', method = 'Pindahan Bank', actor = 'Admin Syria Care', proofPath = '' }) {
  const key = monthKey(month);
  const value = Number(amount);
  if (!orphan?.id || !sponsor?.id) throw new Error('Anak dan penaja diperlukan.');
  if (!key) throw new Error('Bulan bayaran tidak sah.');
  if (!Number.isFinite(value) || value <= 0) throw new Error('Jumlah bayaran mesti lebih daripada RM0.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidAt || '')) throw new Error('Tarikh bayaran diperlukan.');
  return { id: `PAY-${Date.now()}`, orphanId: orphan.id, orphanName: orphan.name, sponsorId: sponsor.id, sponsorName: sponsor.name, month: key, amount: value, paidAt, reference: reference.trim(), method, actor, proofPath, createdAt: new Date().toISOString() };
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

/** A sponsor's payments, newest month first, with totals. Includes children they no longer sponsor. */
export function sponsorPaymentHistory(payments, sponsorId, { year = 'all', orphanId = 'all', range = null, today = TODAY, thisYear = TODAY.slice(0, 4) } = {}) {
  // Covered months (prepaid ones have amount 0 and a balance); totals add up money actually received.
  const own = payments.filter(p => p.sponsorId === sponsorId && (Number(p.amount) > 0 || Number(p.balance) > 0));
  const rows = own.filter(p => (year === 'all' || String(p.month).startsWith(year)) && (orphanId === 'all' || p.orphanId === orphanId) && inDateRange(p.paidAt, range, today))
    .sort((a, b) => b.month.localeCompare(a.month) || String(b.paidAt).localeCompare(String(a.paidAt)) || String(a.orphanName).localeCompare(String(b.orphanName)));
  const sum = list => list.reduce((total, p) => total + Number(p.amount), 0);
  const latest = own.filter(p => Number(p.amount) > 0).reduce((best, p) => (!best || p.month > best.month ? p : best), null);
  return {
    rows,
    total: sum(rows),
    allTimeTotal: sum(own),
    thisYearTotal: sum(own.filter(p => String(p.month).startsWith(thisYear))),
    count: own.length,
    receivedCount: own.filter(p => Number(p.amount) > 0).length,
    latest,
    years: [...new Set(own.map(p => String(p.month).slice(0, 4)))].sort().reverse(),
    children: [...new Map(own.map(p => [p.orphanId, p.orphanName])).entries()].map(([id, name]) => ({ id, name })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ms')),
  };
}

/**
 * Masterlist-style grid for one sponsor and year: one row per child, twelve month cells.
 * Each cell is null (no record), or { balance, received } where balance 0 means unpaid.
 */
export function ledgerGrid(cells, sponsorId, year, extraChildIds = []) {
  const rows = new Map(extraChildIds.map(id => [id, Array(12).fill(null)]));
  cells.forEach(c => {
    if (c.sponsorId !== sponsorId || !String(c.month).startsWith(`${year}-`)) return;
    const row = rows.get(c.orphanId) || rows.set(c.orphanId, Array(12).fill(null)).get(c.orphanId);
    row[Number(c.month.slice(5, 7)) - 1] = { balance: Number(c.balance), received: Number(c.received) };
  });
  return [...rows].map(([orphanId, months]) => ({ orphanId, months }));
}

/**
 * The payment whose money covered `payment`: itself when money was received that month, otherwise the latest earlier
 * payment for the same child and sponsor with money received (the start of the prepaid block). null if none is known.
 */
export function receiptSource(payments, payment) {
  if (Number(payment.amount) > 0) return payment;
  return payments.filter(p => p.orphanId === payment.orphanId && p.sponsorId === payment.sponsorId && Number(p.amount) > 0 && p.month <= payment.month)
    .reduce((best, p) => (!best || p.month > best.month ? p : best), null);
}
