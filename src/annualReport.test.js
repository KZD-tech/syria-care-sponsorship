import { describe, expect, it } from 'vitest';
import { buildAnnualReport, parseLedgerKey } from './annualReport';

// Synthetic fixture only: real records are never used in tests.
const orphans = [
  { id: 'T1', ledger: { 'JAN (2025)': 300, FEB: 300, MAR: 300, 'Jan-26': 300, 'Feb-26': 300 } },
  { id: 'T2', ledger: { 'JAN (2025)': 300, FEB: 600, 'Jan-26': 300, 'Jan-27': 0 } },
  { id: 'T3', ledger: { FEB: 300, 'Feb-26': 300 } },
];

describe('laporan tahunan', () => {
  const { rows, cumulativeMonths, cumulativeAmount } = buildAnnualReport(orphans);
  const year = value => rows.find(row => row.year === value);

  it('membaca kunci ledger bercampur', () => {
    expect(parseLedgerKey('JAN (2025)')).toEqual({ month: 1, year: 2025 });
    expect(parseLedgerKey('Feb-26')).toEqual({ month: 2, year: 2026 });
    expect(parseLedgerKey('Mac-27')).toEqual({ month: 3, year: 2027 });
    expect(parseLedgerKey('FEB')).toEqual({ month: 2, year: null });
    expect(parseLedgerKey('TOTAL')).toBeNull();
  });

  it('mengira bilangan anak yatim ditaja setiap bulan', () => {
    expect(rows.map(row => row.year)).toEqual([2025, 2026, 2027]);
    expect(year(2025).counts.slice(0, 3)).toEqual([2, 3, 1]);
    expect(year(2026).counts.slice(0, 2)).toEqual([2, 2]);
    expect(year(2025).orphanCount).toBe(3);
  });

  it('menandakan bulan tanpa rekod dan mengira kumulatif', () => {
    expect(year(2025).seen.slice(0, 4)).toEqual([true, true, true, false]);
    expect(year(2027).counts[0]).toBe(0);
    expect(cumulativeMonths).toBe(10);
    expect(cumulativeAmount).toBe(3300);
  });

  it('hanya mengira nilai melebihi sifar sebagai tajaan', () => {
    const { rows: small } = buildAnnualReport([
      { id: 'U1', ledger: { 'JAN (2025)': 300, FEB: 0, 'Mac-26': 600 } },
      { id: 'U2', ledger: { 'JAN (2025)': 300, FEB: 300, 'Jan-27': 0 } },
    ]);
    expect(small[0].counts.slice(0, 2)).toEqual([2, 1]);
    expect(small[0].orphanCount).toBe(2);
    expect(small[1].counts[2]).toBe(1);
    expect(small[2].counts[0]).toBe(0);
    expect(small[2].seen[0]).toBe(true);
  });
});
