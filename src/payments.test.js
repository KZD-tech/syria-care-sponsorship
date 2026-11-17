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

import { sponsorPaymentHistory } from './payments';

describe('sejarah pembayaran penaja', () => {
  const list = [
    { id: '1', sponsorId: 's1', orphanId: 'A', orphanName: 'Ali', month: '2025-12', amount: 300, paidAt: '2025-12-05' },
    { id: '2', sponsorId: 's1', orphanId: 'B', orphanName: 'Badr', month: '2026-01', amount: 600, paidAt: '2026-01-03' },
    { id: '3', sponsorId: 's1', orphanId: 'A', orphanName: 'Ali', month: '2026-02', amount: 300, paidAt: '2026-02-01' },
    { id: '4', sponsorId: 's2', orphanId: 'C', orphanName: 'Cik', month: '2026-02', amount: 300, paidAt: '2026-02-01' },
    { id: '5', sponsorId: 's1', orphanId: 'A', orphanName: 'Ali', month: '2026-03', amount: 0, paidAt: '2026-03-01' },
  ];

  it('menyenaraikan bayaran penaja sahaja, terbaru dahulu, dengan jumlah', () => {
    const h = sponsorPaymentHistory(list, 's1', { thisYear: '2026' });
    expect(h.rows.map(p => p.id)).toEqual(['3', '2', '1']);
    expect(h).toMatchObject({ total: 1200, allTimeTotal: 1200, thisYearTotal: 900, count: 3 });
    expect(h.latest.id).toBe('3');
    expect(h.years).toEqual(['2026', '2025']);
    expect(h.children).toEqual([{ id: 'A', name: 'Ali' }, { id: 'B', name: 'Badr' }]);
  });

  it('menapis ikut tahun dan anak tanpa mengubah jumlah keseluruhan', () => {
    const h = sponsorPaymentHistory(list, 's1', { year: '2026', orphanId: 'A', thisYear: '2026' });
    expect(h.rows.map(p => p.id)).toEqual(['3']);
    expect(h.total).toBe(300);
    expect(h.allTimeTotal).toBe(1200);
  });
});

import { ledgerGrid } from './payments';

describe('grid bulanan penaja', () => {
  it('membina baris ikut anak untuk tahun dipilih, termasuk anak tanpa rekod', () => {
    const cells = [
      { orphanId: 'A', sponsorId: 's1', month: '2026-01', balance: 1800, received: 1800 },
      { orphanId: 'A', sponsorId: 's1', month: '2026-02', balance: 1500, received: 0 },
      { orphanId: 'A', sponsorId: 's1', month: '2026-03', balance: 0, received: 0 },
      { orphanId: 'A', sponsorId: 's1', month: '2025-12', balance: 300, received: 300 },
      { orphanId: 'B', sponsorId: 's2', month: '2026-01', balance: 300, received: 300 },
    ];
    const grid = ledgerGrid(cells, 's1', '2026', ['C']);
    expect(grid.map(r => r.orphanId)).toEqual(['C', 'A']);
    expect(grid[1].months.slice(0, 4)).toEqual([{ balance: 1800, received: 1800 }, { balance: 1500, received: 0 }, { balance: 0, received: 0 }, null]);
    expect(grid[0].months.every(c => c === null)).toBe(true);
  });
});

import { receiptSource } from './payments';

describe('resit bulan prabayar', () => {
  const list = [
    { id: 'a', orphanId: 'A', sponsorId: 's1', month: '2026-01', amount: 1800 },
    { id: 'b', orphanId: 'A', sponsorId: 's1', month: '2026-02', amount: 0, prepaid: true },
    { id: 'c', orphanId: 'A', sponsorId: 's1', month: '2026-07', amount: 1800 },
    { id: 'd', orphanId: 'A', sponsorId: 's1', month: '2026-08', amount: 0, prepaid: true },
    { id: 'e', orphanId: 'A', sponsorId: 's2', month: '2026-08', amount: 0, prepaid: true },
  ];
  it('bulan prabayar menunjuk kepada bayaran asal blok yang betul', () => {
    expect(receiptSource(list, list[1]).id).toBe('a');
    expect(receiptSource(list, list[3]).id).toBe('c');
    expect(receiptSource(list, list[0]).id).toBe('a');
  });
  it('tiada sumber jika penaja berbeza atau tiada bayaran terdahulu', () => {
    expect(receiptSource(list, list[4])).toBeNull();
  });
});
