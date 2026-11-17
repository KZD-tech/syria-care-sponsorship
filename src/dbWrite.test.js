import { describe, expect, it } from 'vitest';
import { friendlyError, orphanToRow, sponsorToRow } from './dbWrite';
import { ledgerLabel, mapHistory } from './db';

// Synthetic data only.
describe('pemetaan tulisan ke Supabase', () => {
  const orphan = { id: ' T001 ', name: 'Anak Contoh', status: 'tabung_yatim', gender: 'Perempuan', ngo: 'ulfah', yearOfBirth: '2015', sponsorId: 's-uuid',
    startDate: '2026-12-01', endDate: '2027-05-31', monthlyAmount: 300, toSend: 'PROFIL', notes: '', arabicName: '' };

  it('memetakan anak yatim ke lajur jadual dan menormalkan nilai', () => {
    expect(orphanToRow(orphan)).toMatchObject({ external_id: 'T001', name: 'Anak Contoh', status: 'active', source_status: 'TABUNG YATIM', gender: 'Perempuan', ngo: 'ULFAH',
      year_of_birth: 2015, sponsor_id: 's-uuid', sponsorship_start: '2026-12-01', sponsorship_end: '2027-05-31', monthly_amount: 300, documents_to_send: 'PROFIL', import_notes: null, arabic_name: null });
  });

  it('menolak tarikh tidak sah dan mengosongkan penaja yang dibuang', () => {
    const row = orphanToRow({ ...orphan, status: 'inactive', sponsorId: null, endDate: '2027-5-1', startDate: '' });
    expect(row).toMatchObject({ status: 'inactive', source_status: 'AC/NO', sponsor_id: null, sponsorship_end: null, sponsorship_start: null });
  });

  it('memetakan penaja; emel kosong menjadi null supaya kekangan unik tidak gagal', () => {
    expect(sponsorToRow({ name: ' Ali ', email: '', phone: '012', monthly: '300' })).toEqual({ name: 'Ali', email: null, phone: '012', address: null, monthly_amount: 300 });
    expect(sponsorToRow({ name: 'Ali', email: 'A@Example.com' }).email).toBe('a@example.com');
  });

  it('menukar ralat pangkalan data kepada mesej yang jelas', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "payments_sponsor_id_orphan_id_month_year_key"' }).message).toMatch(/sudah direkodkan/);
    expect(friendlyError({ code: '23505', message: 'orphans_external_id_key' }).message).toMatch(/Kod anak yatim/);
    expect(friendlyError({ code: '42501', message: 'new row violates row-level security policy' }).message).toMatch(/kebenaran/);
  });

  it('label ledger dan sejarah tajaan', () => {
    expect(ledgerLabel('2025-01')).toBe('JAN (2025)');
    expect(ledgerLabel('2026-03')).toBe('Mac-26');
    expect(ledgerLabel('2030-01')).toBe('');
    const entry = mapHistory({ id: 'h1', sponsor_id: 's1', action: 'ended', created_at: '2026-11-17T10:00:00Z' }, { id: 'T1', name: 'A' }, new Map([['s1', { name: 'Ali' }]]));
    expect(entry).toMatchObject({ action: 'removed', sponsorId: null, sponsorName: 'Belum ditaja', date: '2026-11-17' });
  });
});
