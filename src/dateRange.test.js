import { describe, expect, it } from 'vitest';
import { ALL_DATES, customRangeError, inDateRange, isRangeActive, rangeLabel, resolveRange } from './dateRange';
import { sponsorPaymentHistory } from './payments';

const T = '2026-11-18';
const r = preset => resolveRange({ preset }, T);

describe('julat tarikh pantas', () => {
  it('menghitung setiap julat berdasarkan hari ini', () => {
    expect(r('all')).toBeNull();
    expect(r('today')).toEqual({ from: '2026-11-18', to: '2026-11-18' });
    expect(r('yesterday')).toEqual({ from: '2026-11-17', to: '2026-11-17' });
    expect(r('last7')).toEqual({ from: '2026-11-12', to: '2026-11-18' });
    expect(r('last30')).toEqual({ from: '2026-10-20', to: '2026-11-18' });
    expect(r('thisMonth')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(r('lastMonth')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(r('last3m')).toEqual({ from: '2026-08-19', to: '2026-11-18' });
    expect(r('thisYear')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(r('last12m')).toEqual({ from: '2025-11-19', to: '2026-11-18' });
  });

  it('betul pada hujung bulan dan awal tahun', () => {
    expect(resolveRange({ preset: 'lastMonth' }, '2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(resolveRange({ preset: 'last3m' }, '2026-05-31')).toEqual({ from: '2026-03-01', to: '2026-05-31' });
    expect(resolveRange({ preset: 'last12m' }, '2024-02-29')).toEqual({ from: '2023-03-01', to: '2024-02-29' });
    expect(resolveRange({ preset: 'yesterday' }, '2026-03-01')).toEqual({ from: '2026-02-28', to: '2026-02-28' });
  });

  it('julat sendiri boleh terbuka di satu hujung', () => {
    expect(resolveRange({ preset: 'custom', from: '2026-01-01', to: '' }, T)).toEqual({ from: '2026-01-01', to: '' });
    expect(resolveRange({ preset: 'custom', from: '', to: '' }, T)).toBeNull();
    expect(isRangeActive(ALL_DATES, T)).toBe(false);
    expect(isRangeActive({ preset: 'last7' }, T)).toBe(true);
  });

  it('inDateRange: sempadan termasuk, tarikh kosong tidak sepadan bila julat aktif', () => {
    const week = { preset: 'last7' };
    expect(inDateRange('2026-11-12', week, T)).toBe(true);
    expect(inDateRange('2026-11-18', week, T)).toBe(true);
    expect(inDateRange('2026-11-11', week, T)).toBe(false);
    expect(inDateRange('2026-11-19', week, T)).toBe(false);
    expect(inDateRange('', week, T)).toBe(false);
    expect(inDateRange('', ALL_DATES, T)).toBe(true);
    expect(inDateRange('2026-11-18T10:00:00Z', week, T)).toBe(true);
  });

  it('label dan pengesahan', () => {
    expect(rangeLabel(ALL_DATES, T)).toBe('Semua tarikh');
    expect(rangeLabel({ preset: 'last30' }, T)).toBe('30 hari lepas');
    expect(rangeLabel({ preset: 'custom', from: '2026-11-01', to: '2026-11-18' }, T)).toMatch(/1 .* 2026 – 18 .* 2026/);
    expect(rangeLabel({ preset: 'custom', from: '2026-11-01', to: '' }, T)).toMatch(/^Dari /);
    expect(customRangeError('', '')).not.toBe('');
    expect(customRangeError('2026-11-20', '2026-11-01')).toMatch(/mesti sebelum/);
    expect(customRangeError('2026-11-01', '')).toBe('');
  });
});

describe('sejarah pembayaran ditapis ikut tarikh', () => {
  const pay = (id, paidAt, amount = 300) => ({ id, sponsorId: 's1', orphanId: 'o1', orphanName: 'Anak', month: paidAt.slice(0, 7), amount, balance: amount, paidAt });
  const payments = [pay('a', '2026-11-03'), pay('b', '2026-10-02'), pay('c', '2026-05-02'), pay('d', '2025-12-02')];

  it('hanya bayaran dalam julat, dengan jumlah ditapis', () => {
    const month = sponsorPaymentHistory(payments, 's1', { range: { preset: 'thisMonth' }, today: T });
    expect(month.rows.map(p => p.id)).toEqual(['a']);
    expect(month.total).toBe(300);
    const quarter = sponsorPaymentHistory(payments, 's1', { range: { preset: 'last3m' }, today: T });
    expect(quarter.rows.map(p => p.id)).toEqual(['a', 'b']);
    const custom = sponsorPaymentHistory(payments, 's1', { range: { preset: 'custom', from: '2026-01-01', to: '2026-06-30' }, today: T });
    expect(custom.rows.map(p => p.id)).toEqual(['c']);
    expect(custom.allTimeTotal).toBe(1200); // overall totals are not affected by the filter
  });

  it('tanpa julat, semua bayaran dipaparkan', () => {
    expect(sponsorPaymentHistory(payments, 's1', { today: T }).rows).toHaveLength(4);
    expect(sponsorPaymentHistory(payments, 's1', { range: ALL_DATES, today: T }).rows).toHaveLength(4);
  });
});
