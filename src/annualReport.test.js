import { describe, expect, it } from 'vitest';
import { buildAnnualReport, parseLedgerKey } from './annualReport';
import { initialOrphans } from './data.mock';

describe('laporan tahunan', () => {
  const { rows, cumulativeMonths, cumulativeAmount } = buildAnnualReport(initialOrphans);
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
    expect(year(2025).counts).toEqual([387, 392, 400, 408, 411, 413, 413, 409, 404, 400, 409, 414]);
    expect(year(2025).average).toBe(405);
    expect(year(2026).counts.slice(0, 3)).toEqual([413, 412, 410]);
    expect(year(2027).counts.slice(0, 3)).toEqual([74, 55, 25]);
    expect(year(2025).orphanCount).toBe(426);
  });

  it('menandakan bulan tanpa rekod dan mengira kumulatif', () => {
    expect(year(2027).seen.slice(9)).toEqual([false, false, false]);
    expect(year(2027).average).toBe(20);
    expect(cumulativeMonths).toBe(8856);
    expect(cumulativeAmount).toBe(6046800);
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
