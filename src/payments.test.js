import { describe, expect, it } from 'vitest';
import { createPayment, getMonthPayment, getOrphanLedger, paymentSummary } from './payments';
const child = { id: 'AY-001', name: 'Danish', sponsorId: 1, startDate: '2026-01-15', endDate: '2027-01-15', durationMonths: 12, monthlyAmount: 300 };
const sponsor = { id: 1, name: 'Ahmad', monthly: 300 };
describe('bayaran bulanan', () => {
  it('merekodkan RM300 mengikut bulan tanpa menulis bulan lain', () => {
    const payment = createPayment({ orphan: child, sponsor, month: '2026-11', amount: 300, paidAt: '2026-11-15', reference: 'INV-001' });
    expect(payment.amount).toBe(300); expect(payment.month).toBe('2026-11');
    expect(getMonthPayment([payment], child.id, '2026-11').reference).toBe('INV-001');
    expect(getMonthPayment([payment], child.id, '2026-10')).toBeUndefined();
  });
  it('menolak jumlah kosong atau negatif', () => { expect(() => createPayment({ orphan: child, sponsor, month: '2026-11', amount: 0, paidAt: '2026-11-15' })).toThrow('RM0'); });
  it('menjana ledger setiap bulan dan status bayaran', () => {
    const ledger = getOrphanLedger(child, sponsor, [], '2026-11');
    expect(ledger).toHaveLength(12);
    expect(ledger[0].month).toBe('2026-12'); expect(ledger.find(x => x.month === '2026-11').amount).toBe(300);
    expect(getOrphanLedger(child, sponsor, [], '2026-11', '2026-12-01')[0].status).toBe('upcoming');
    expect(getOrphanLedger(child, sponsor, [], '2026-12', '2026-12-16').find(x => x.month === '2026-12').status).toBe('due');
  });
  it('mengira kutipan dan baki bulan semasa', () => {
    const summary = paymentSummary([child], [sponsor], [createPayment({ orphan: child, sponsor, month: '2026-11', amount: 300, paidAt: '2026-11-15' })]);
    expect(summary).toMatchObject({ expected: 300, collected: 300, outstanding: 0, paidCount: 1, unpaidCount: 0 });
  });
});
