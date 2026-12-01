import { describe, expect, it } from 'vitest';
import { getSponsorshipStatus, sortOrphans } from './domain';

const T = '2026-11-15';

describe('status tajaan', () => {
  it('mengenal pasti tajaan aktif, hampir tamat dan tidak aktif', () => {
    expect(getSponsorshipStatus({ endDate: '2027-03-01' }, T)).toBe('active');
    expect(getSponsorshipStatus({ endDate: '2027-01-10' }, T)).toBe('expiring'); // 56 days: inside the 60-day window
    expect(getSponsorshipStatus({ endDate: '2027-01-20' }, T)).toBe('active'); // 66 days
    expect(getSponsorshipStatus({ endDate: '', status: 'tabung_yatim' }, T)).toBe('active'); // funded by Tabung Yatim
    expect(getSponsorshipStatus({ endDate: '2026-11-30' }, T)).toBe('expiring');
    expect(getSponsorshipStatus({ endDate: '2026-06-01' }, T)).toBe('inactive');
    expect(getSponsorshipStatus({ endDate: '' }, T)).toBe('inactive');
  });

  it('menyusun mengikut tarikh tamat tanpa mengubah data asal', () => {
    const rows = [{ endDate: '2027-02-15' }, { endDate: '2026-11-30' }];
    expect(sortOrphans(rows, 'endDate', 'asc', T).map(row => row.endDate)).toEqual(['2026-11-30', '2027-02-15']);
    expect(rows[0].endDate).toBe('2027-02-15');
  });

  it('meletakkan rekod tanpa tarikh tamat di hujung', () => {
    const rows = [{ endDate: '' }, { endDate: '2026-11-30' }];
    expect(sortOrphans(rows, 'endDate', 'asc', T).map(row => row.endDate)).toEqual(['2026-11-30', '']);
  });

  it('menyusun status mengikut keutamaan tindakan', () => {
    const rows = [{ endDate: '2027-03-01' }, { endDate: '2026-06-01' }, { endDate: '2026-11-30' }];
    expect(sortOrphans(rows, 'status', 'asc', T).map(row => getSponsorshipStatus(row, T))).toEqual(['expiring', 'inactive', 'active']);
    expect(sortOrphans(rows, 'status', 'desc', T).map(row => getSponsorshipStatus(row, T))).toEqual(['active', 'inactive', 'expiring']);
  });
});
