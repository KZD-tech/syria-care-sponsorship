import { describe, expect, it } from 'vitest';
import { getSponsorshipStatus, sortOrphans } from './data.mock';

describe('status tajaan', () => {
  it('mengenal pasti tajaan aktif, hampir tamat dan tidak aktif', () => {
    expect(getSponsorshipStatus({ endDate: '2027-01-01' })).toBe('active');
    expect(getSponsorshipStatus({ endDate: '2026-11-30' })).toBe('expiring');
    expect(getSponsorshipStatus({ endDate: '2026-06-01' })).toBe('inactive');
    expect(getSponsorshipStatus({ endDate: '' })).toBe('inactive');
  });

  it('menyusun mengikut tarikh tamat tanpa mengubah data asal', () => {
    const rows = [{ endDate: '2027-02-15' }, { endDate: '2026-11-30' }];
    expect(sortOrphans(rows).map(row => row.endDate)).toEqual(['2026-11-30', '2027-02-15']);
    expect(rows[0].endDate).toBe('2027-02-15');
  });

  it('menyusun status mengikut keutamaan tindakan', () => {
    const rows = [{ endDate: '2027-01-01' }, { endDate: '2026-06-01' }, { endDate: '2026-11-30' }];
    expect(sortOrphans(rows, 'status').map(row => getSponsorshipStatus(row))).toEqual(['expiring', 'inactive', 'active']);
    expect(sortOrphans(rows, 'status', 'desc').map(row => getSponsorshipStatus(row))).toEqual(['active', 'inactive', 'expiring']);
  });
});
