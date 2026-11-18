import { describe, expect, it, vi } from 'vitest';
import { amountInWords, downloadReceipt, generateReceiptPDF, receiptFilename, receiptNumber, sendReceiptEmail } from './receipt';

const orphan = { id: 'TEST-001', name: 'CONTOH ANAK', scCode: 'TEST-001', gender: 'Lelaki', age: 11, location: 'CONTOH', guardian: 'CONTOH PENJAGA', monthlyAmount: 300 };
const sponsor = { id: 1, name: 'CONTOH PENAJA', email: 'sponsor@example.test', phone: '60000000000', address: 'Alamat ujian', monthly: 300 };
const payment = {
  id: 'PAY-1', orphanId: 'TEST-001', orphanName: orphan.name, sponsorId: 1, sponsorName: sponsor.name,
  month: '2026-11', amount: 300, paidAt: '2026-11-15', reference: 'INV-2026-001',
  method: 'Pindahan Bank', actor: 'Admin Syria Care', createdAt: '2026-11-15T10:00:00.000Z',
};

// jsdom tiada API muat turun; cukup untuk sahkan resit dijana & disimpan tanpa ralat.
const stubDownload = () => {
  URL.createObjectURL = vi.fn(() => 'blob:resit');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
};

describe('nombor resit', () => {
  it('mengikut format RSP-YYYYMM-XXX', () => {
    expect(receiptNumber(payment, [payment])).toBe('RSP-202611-001');
  });
  it('menambah urutan dalam bulan yang sama sahaja', () => {
    const second = { ...payment, id: 'PAY-2', paidAt: '2026-11-20' };
    const other = { ...payment, id: 'PAY-3', paidAt: '2026-12-02' };
    expect(receiptNumber(second, [payment, second, other])).toBe('RSP-202611-002');
    expect(receiptNumber(other, [payment, second, other])).toBe('RSP-202612-001');
  });
  it('memberi nombor seterusnya untuk bayaran yang belum ada dalam senarai', () => {
    expect(receiptNumber(payment, [])).toBe('RSP-202611-001');
    expect(receiptNumber({ ...payment, id: 'PAY-9' }, [payment])).toBe('RSP-202611-002');
  });
  it('menghormati nombor resit yang tersimpan', () => {
    expect(receiptNumber({ ...payment, receiptNo: 'RSP-202601-042' }, [])).toBe('RSP-202601-042');
  });
});

describe('jumlah dalam perkataan', () => {
  it('menukar ringgit dan sen ke Bahasa Melayu', () => {
    expect(amountInWords(300)).toBe('Ringgit Malaysia Tiga ratus Sahaja');
    expect(amountInWords(1250.5)).toBe('Ringgit Malaysia Seribu dua ratus lima puluh dan lima puluh sen');
    expect(amountInWords(1000000)).toBe('Ringgit Malaysia Satu juta Sahaja');
    expect(amountInWords(101)).toBe('Ringgit Malaysia Seratus satu Sahaja');
  });
});

describe('resit PDF', () => {
  it('menjana satu halaman A4 dengan kandungan', async () => {
    const doc = await generateReceiptPDF(payment, orphan, sponsor, { payments: [payment], logo: null });
    expect(typeof doc.output).toBe('function');
    expect(typeof doc.save).toBe('function');
    expect(doc.internal.getNumberOfPages()).toBe(1);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(5000);
  });
  it('kekal sah apabila alamat penaja dan penjaga kosong', async () => {
    const doc = await generateReceiptPDF(
      { ...payment, reference: '' },
      { ...orphan, guardian: '', scCode: '' },
      { ...sponsor, address: '', email: '' },
      { logo: null },
    );
    expect(doc.internal.getNumberOfPages()).toBe(1);
  });
  it('menolak rekod bayaran yang tidak lengkap', async () => {
    await expect(generateReceiptPDF(null, orphan, sponsor)).rejects.toThrow('Rekod bayaran');
    await expect(generateReceiptPDF(payment, null, sponsor)).rejects.toThrow('anak tajaan');
  });
  it('menamakan fail mengikut nombor resit dan ID anak', () => {
    expect(receiptFilename(payment, orphan)).toBe('Resit-RSP-202611-001-TEST-001.pdf');
  });
});

describe('muat turun & emel resit', () => {
  it('memuat turun PDF dan memulangkan nama fail', async () => {
    stubDownload();
    await expect(downloadReceipt(payment, orphan, sponsor, { payments: [payment], logo: null })).resolves.toBe('Resit-RSP-202611-001-TEST-001.pdf');
  });
  it('menunjukkan toast simulasi selepas resit dijana', async () => {
    stubDownload();
    const notify = vi.fn();
    const result = await sendReceiptEmail(payment, orphan, sponsor, { payments: [payment], notify, delay: 0, logo: null });
    expect(notify).toHaveBeenCalledWith('Resit dijana dan disimpan');
    expect(result).toMatchObject({ ok: true, simulated: true, receiptNo: 'RSP-202611-001', to: 'sponsor@example.test' });
  });
});

import { receiptContent } from './receipt';

describe('kandungan resit ikut templat rasmi', () => {
  const a = { id: 'p1', orphanId: 'A1', orphanName: 'ANAK SATU', sponsorId: 1, month: '2026-11', amount: 300, paidAt: '2026-11-01', dateKnown: false };
  const b = { id: 'p2', orphanId: 'A2', orphanName: 'ANAK DUA', sponsorId: 1, month: '2026-11', amount: 300, paidAt: '2026-11-01', dateKnown: false };
  const other = { id: 'p3', orphanId: 'A3', orphanName: 'LAIN', sponsorId: 2, month: '2026-11', amount: 300, paidAt: '2026-11-01', dateKnown: false };
  const kids = [{ id: 'A1', name: 'ANAK SATU', monthlyAmount: 300 }, { id: 'A2', name: 'ANAK DUA', monthlyAmount: 300 }];

  it('menggabungkan anak penaja yang sama dalam bulan yang sama', () => {
    const c = receiptContent(a, kids[0], { payments: [a, b, other], orphans: kids });
    expect(c).toMatchObject({ total: 600, children: 2, purpose: 'SUMBANGAN TAJAAN DUA ANAK YATIM SYRIA NOVEMBER 2026', names: ['ANAK SATU', 'ANAK DUA'] });
    expect(receiptContent(b, kids[1], { payments: [a, b, other], orphans: kids }).leader.id).toBe(c.leader.id);
  });

  it('bayaran pukal menyatakan tempoh yang dilindungi', () => {
    const lump = { ...a, amount: 1800, month: '2026-07' };
    expect(receiptContent(lump, kids[0], { payments: [lump], orphans: kids }).purpose).toBe('SUMBANGAN TAJAAN SATU ANAK YATIM SYRIA JULAI 2026 - DISEMBER 2026');
  });

  it('boleh dijana untuk satu bayaran sahaja', () => {
    expect(receiptContent(a, kids[0], { combine: false, payments: [a, b] })).toMatchObject({ total: 300, children: 1 });
  });
});
