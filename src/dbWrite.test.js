import { describe, expect, it } from 'vitest';
import { friendlyError, orphanToRow, sponsorToRow, validateProofFile } from './dbWrite';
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
    expect(sponsorToRow({ name: ' Ali ', email: '', phone: '012', monthly: '300' })).toEqual({ name: 'Ali', email: null, phone: '012', address: null, monthly_amount: 300, sponsor_type: 'individual' });
    expect(sponsorToRow({ name: 'Ali', email: 'A@Example.com' }).email).toBe('a@example.com');
    expect(sponsorToRow({ name: 'Ali', monthly: 300, selfEdit: true })).not.toHaveProperty('monthly_amount');
    expect(sponsorToRow({ name: 'Ali', monthly: 300, type: 'Berkumpulan' }).sponsor_type).toBe('group');
    expect(sponsorToRow({ name: 'Ali', type: 'Berkumpulan', selfEdit: true })).not.toHaveProperty('sponsor_type');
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
    expect(entry).toMatchObject({ action: 'removed', sponsorId: 's1', sponsorName: 'Ali', date: '2026-11-17', reason: '', effectiveDate: '' });
  });
});

import { validateReportPhotos } from './dbWrite';
import { mapReport } from './db';

describe('gambar laporan perkembangan', () => {
  const f = (name, type = 'image/jpeg', size = 1000) => ({ name, type, size });
  it('menerima sehingga 4 gambar JPG/PNG/WebP', () => {
    expect(validateReportPhotos([f('a.jpg'), f('b.png', 'image/png'), f('c.webp', 'image/webp')])).toBe('');
    expect(validateReportPhotos([f('1'), f('2'), f('3'), f('4'), f('5')])).toMatch(/Maksimum 4/);
    expect(validateReportPhotos([f('x.heic', 'image/heic')])).toMatch(/JPG, PNG atau WebP/);
    expect(validateReportPhotos([f('big.jpg', 'image/jpeg', 20 * 1024 * 1024)])).toMatch(/15 MB/);
  });
  it('memetakan laporan dengan gambar', () => {
    expect(mapReport({ id: 'r1', content: 'Baik', photos: ['reports/o/r1/1.jpg', null], report_date: '2026-11-17' }))
      .toEqual({ id: 'r1', title: 'Laporan perkembangan', content: 'Baik', photos: ['reports/o/r1/1.jpg'], date: '2026-11-17', createdAt: '' });
    expect(mapReport({ id: 'r2', photos: null, created_at: '2026-01-02T03:04:05Z' }).photos).toEqual([]);
  });
});

describe('bukti pembayaran', () => {
  const file = (name, type, size = 1000) => ({ name, type, size });
  it('menerima gambar dan PDF sahaja', () => {
    expect(validateProofFile(null)).toBe('');
    ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].forEach(type => expect(validateProofFile(file('a', type))).toBe(''));
    expect(validateProofFile(file('virus.exe', 'application/x-msdownload'))).toMatch(/hanya JPG, PNG, WebP atau PDF/);
    expect(validateProofFile(file('nota.txt', 'text/plain'))).not.toBe('');
  });
  it('had saiz: PDF 5 MB, gambar 15 MB sebelum dikecilkan', () => {
    expect(validateProofFile(file('a.pdf', 'application/pdf', 5 * 1024 * 1024 + 1))).toMatch(/5 MB/);
    expect(validateProofFile(file('a.pdf', 'application/pdf', 5 * 1024 * 1024))).toBe('');
    expect(validateProofFile(file('a.jpg', 'image/jpeg', 12 * 1024 * 1024))).toBe('');
    expect(validateProofFile(file('a.jpg', 'image/jpeg', 15 * 1024 * 1024 + 1))).toMatch(/15 MB/);
  });
});
