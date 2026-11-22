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

import { interpretLedger } from './db';

describe('tafsiran ledger masterlist (baki prabayar)', () => {
  const row = (month, amount, extra = {}) => ({ year: 2025, month, amount, status: amount === 0 ? 'cancelled' : 'paid', payment_date: null, legacy_reference: `ORPHANAID-2027:T:${month}`, ...extra });
  const money = rows => interpretLedger(rows, 300).map(r => r.received);

  it('bulanan biasa: setiap 300 ialah bayaran', () => {
    expect(money([row(1, 300), row(2, 300), row(3, 300)])).toEqual([300, 300, 300]);
  });
  it('bayar 2 bulan sekaligus: 600 kemudian baki 300', () => {
    expect(money([row(1, 300), row(2, 600), row(3, 300)])).toEqual([300, 600, 0]);
  });
  it('prabayar 6 bulan: hanya bulan pertama ialah wang diterima, kemudian blok baharu', () => {
    expect(money([1800, 1500, 1200, 900, 600, 300, 1800, 1500].map((v, i) => row(i + 1, v)))).toEqual([1800, 0, 0, 0, 0, 0, 1800, 0]);
  });
  it('0 ialah bulan belum dibayar dan memutuskan rantaian baki', () => {
    const r = interpretLedger([row(1, 0), row(2, 0), row(3, 300), row(4, 300)], 300);
    expect(r.map(x => [x.balance, x.received])).toEqual([[0, 0], [0, 0], [300, 300], [300, 300]]);
  });
  it('tambah nilai semasa baki masih ada: hanya beza dikira', () => {
    expect(money([row(1, 600), row(2, 1800), row(3, 1500)])).toEqual([600, 1500, 0]);
  });
  it('bayaran direkod dalam app sentiasa wang sebenar', () => {
    expect(money([row(1, 1800), row(2, 300, { payment_date: '2025-02-05', legacy_reference: 'APP:x' })])).toEqual([1800, 300]);
  });
});

import { expandLedger } from './db';

describe('format padat payment_ledger()', () => {
  it('mengembangkan sel import, sel belum bayar dan bayaran app', () => {
    const rows = expandLedger([['o1', 's1', 'MANUAL', [[24300, 1800, 1], [24301, 0, 0], [24302, 300, 1, 'ONPAY'], [24303, 300, 2, 'p-uuid', '2025-04-05', 'Pindahan Bank', 'REF9']]]]);
    expect(rows).toEqual([
      { id: 'o1:s1:24300', orphan_id: 'o1', sponsor_id: 's1', year: 2025, month: 1, amount: 1800, status: 'paid', payment_date: null, payment_method: 'MANUAL', reference_number: null, legacy_reference: 'ORPHANAID' },
      { id: 'o1:s1:24301', orphan_id: 'o1', sponsor_id: 's1', year: 2025, month: 2, amount: 0, status: 'cancelled', payment_date: null, payment_method: 'MANUAL', reference_number: null, legacy_reference: 'ORPHANAID' },
      { id: 'o1:s1:24302', orphan_id: 'o1', sponsor_id: 's1', year: 2025, month: 3, amount: 300, status: 'paid', payment_date: null, payment_method: 'ONPAY', reference_number: null, legacy_reference: 'ORPHANAID' },
      { id: 'p-uuid', orphan_id: 'o1', sponsor_id: 's1', year: 2025, month: 4, amount: 300, status: 'paid', payment_date: '2025-04-05', payment_method: 'Pindahan Bank', reference_number: 'REF9', legacy_reference: 'APP' },
    ]);
    expect(expandLedger(null)).toEqual([]);
  });
});

describe('rekod peringatan terakhir', () => {
  it('ambil peringatan terbaru bagi setiap penaja', async () => {
    const { latestReminders } = await import('./db');
    const rows = [
      { at: '2026-11-20T03:00:00Z', row_id: 's1', details: { channel: 'whatsapp', by: 'Aminah' } },
      { at: '2026-10-02T03:00:00Z', row_id: 's1', details: { channel: 'email', by: 'Ali' } },
      { at: '2026-10-05T03:00:00Z', row_id: 's2', details: null },
    ];
    expect(latestReminders(rows)).toEqual({
      s1: { at: '2026-11-20T03:00:00Z', channel: 'whatsapp', by: 'Aminah' },
      s2: { at: '2026-10-05T03:00:00Z', channel: 'whatsapp', by: '' },
    });
  });
});
