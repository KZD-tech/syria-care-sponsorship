import { describe, expect, it } from 'vitest';
import { mapOrphan, mapSponsor } from './db';
import { getSponsorshipStatus } from './domain';

// Synthetic rows only.
const sponsor = mapSponsor({ id: 's-1', name: 'PENAJA CONTOH', phone: '012', email: 'a@b.co', address: null });
const sponsorsById = new Map([[sponsor.id, sponsor]]);
const row = {
  id: 'uuid-1', code_no: 'T001', name: 'ANAK CONTOH', arabic_name: null, photo_ref: null, status: 'ACTIVE', ngo: 'ULFAH', sc_code: 'D1',
  gender: 'FEMALE', year_of_birth: 2015, father_name: 'A', mother_name: 'B', location: 'IDLIB', sponsor_id: 's-1',
  payment_type: 'MANUAL', payment_mode: '6 MONTHS', to_send: 'PROFIL', notes: null, contract_end_month: 12, contract_end_year: 2026,
};

describe('pemetaan pangkalan data', () => {
  const orphan = mapOrphan(row, sponsorsById, [
    { month: '2025-01-01', amount: '300.00' }, { month: '2025-02-01', amount: '600.00' },
    { month: '2026-01-01', amount: '300.00' }, { month: '2026-02-01', amount: '0.00' },
  ]);

  it('memetakan medan asas ke bentuk UI', () => {
    expect(orphan).toMatchObject({ id: 'T001', gender: 'Perempuan', status: 'active', sponsorId: 's-1', sponsorName: 'PENAJA CONTOH', endOfContract: 'DISEMBER', contractYear: 2026, endDate: '2026-12-28', durationMonths: 6 });
    expect(orphan.startDate).toBe('2026-06-01');
  });

  it('membina ledger dengan label yang sama seperti import CSV dan abaikan sifar', () => {
    expect(orphan.ledger).toEqual({ 'JAN (2025)': 300, FEB: 600, 'Jan-26': 300 });
    expect(orphan.monthlyAmount).toBe(300);
  });

  it('tarikh tamat kosong menjadikan tajaan tidak aktif', () => {
    const noEnd = mapOrphan({ ...row, contract_end_month: null, sponsor_id: null }, sponsorsById);
    expect(noEnd.endDate).toBe('');
    expect(noEnd.sponsorId).toBeUndefined();
    expect(getSponsorshipStatus(noEnd)).toBe('inactive');
  });

  it('memetakan status Tabung Yatim dan AC/NO', () => {
    expect(mapOrphan({ ...row, status: 'TABUNG YATIM' }, sponsorsById).status).toBe('tabung_yatim');
    expect(mapOrphan({ ...row, status: 'AC/NO' }, sponsorsById).status).toBe('inactive');
  });
});
