import { describe, expect, it } from 'vitest';
import { mapOrphan, mapSponsor } from './db';
import { getSponsorshipStatus } from './domain';

// Synthetic rows only.
const sponsor = mapSponsor({ id: 's-1', name: 'PENAJA CONTOH', phone: '012', email: 'a@b.co', address: null, monthly_amount: null });
const sponsorsById = new Map([[sponsor.id, sponsor]]);
const row = {
  id: 'uuid-1', external_id: 'T001', name: 'ANAK CONTOH', arabic_name: null, photo_id: null, status: 'active', source_status: 'ACTIVE', ngo: 'ULFAH', sc_code: 'D1',
  gender: 'Perempuan', year_of_birth: 2015, father_name: 'A', mother_name: 'B', location: 'IDLIB', sponsor_id: 's-1',
  payment_type: 'MANUAL', payment_mode: '6 MONTHS', documents_to_send: 'PROFIL', import_notes: null, sponsorship_start: null, sponsorship_end: '2026-12-31', monthly_amount: null,
};

describe('pemetaan pangkalan data', () => {
  const orphan = mapOrphan(row, sponsorsById, [
    { year: 2026, month: 1, amount: '300.00', status: 'paid' }, { year: 2025, month: 1, amount: '300.00', status: 'paid' },
    { year: 2025, month: 2, amount: '600.00', status: 'paid' }, { year: 2026, month: 2, amount: '0.00', status: 'paid' },
    { year: 2026, month: 3, amount: '300.00', status: 'cancelled' },
  ]);

  it('memetakan medan asas ke bentuk UI', () => {
    expect(orphan).toMatchObject({ id: 'T001', gender: 'Perempuan', status: 'active', sponsorId: 's-1', sponsorName: 'PENAJA CONTOH', endOfContract: 'DISEMBER', contractYear: 2026, endDate: '2026-12-31', durationMonths: 6 });
    expect(orphan.startDate).toBe('2026-07-01');
  });

  it('membina ledger tersusun, abaikan sifar dan bayaran dibatalkan', () => {
    expect(Object.entries(orphan.ledger)).toEqual([['JAN (2025)', 300], ['FEB', 600], ['Jan-26', 300]]);
    expect(orphan.monthlyAmount).toBe(300);
  });

  it('tarikh tamat kosong menjadikan tajaan tidak aktif', () => {
    const noEnd = mapOrphan({ ...row, sponsorship_end: null, sponsor_id: null }, sponsorsById);
    expect(noEnd.endDate).toBe('');
    expect(noEnd.sponsorId).toBeUndefined();
    expect(getSponsorshipStatus(noEnd)).toBe('inactive');
  });

  it('memetakan Tabung Yatim dan status tidak aktif', () => {
    expect(mapOrphan({ ...row, source_status: 'TABUNG YATIM' }, sponsorsById).status).toBe('tabung_yatim');
    expect(mapOrphan({ ...row, status: 'inactive', source_status: 'AC/NO' }, sponsorsById).status).toBe('inactive');
  });
});
