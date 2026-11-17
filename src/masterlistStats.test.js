import { describe, expect, it } from 'vitest';
import { filterMasterlist, paginate, summarize, topWithOther } from './masterlistStats';

// Synthetic rows only.
const rows = [
  { id: 'A1', name: 'Anak Satu', gender: 'Lelaki', status: 'active', ngo: 'ULFAH', location: 'IDLIB', typeOfPayment: 'MANUAL', sponsorId: 's1', sponsorName: 'Ali' },
  { id: 'A2', name: 'Anak Dua', gender: 'Perempuan', status: 'active', ngo: 'ULFAH', location: 'IDLIB', typeOfPayment: 'ONPAY', sponsorId: 's1', sponsorName: 'Ali' },
  { id: 'A3', name: 'Anak Tiga', gender: 'Perempuan', status: 'tabung_yatim', ngo: 'EMAAR', location: 'HALAB', typeOfPayment: 'MANUAL', sponsorId: 's2', sponsorName: 'Siti' },
  { id: 'A4', name: 'Anak Empat', gender: '', status: 'inactive', ngo: '', location: '', typeOfPayment: '', sponsorName: '' },
];
const none = { search: '', ngo: 'all', status: 'all', payment: 'all' };

describe('penapis masterlist', () => {
  it('menapis ikut NGO termasuk N/A, status dan jenis pembayaran', () => {
    expect(filterMasterlist(rows, { ...none, ngo: 'ULFAH' }).map(o => o.id)).toEqual(['A1', 'A2']);
    expect(filterMasterlist(rows, { ...none, ngo: 'N/A' }).map(o => o.id)).toEqual(['A4']);
    expect(filterMasterlist(rows, { ...none, status: 'tabung_yatim' }).map(o => o.id)).toEqual(['A3']);
    expect(filterMasterlist(rows, { ...none, payment: 'MANUAL' }).map(o => o.id)).toEqual(['A1', 'A3']);
  });
  it('mencari merentas nama, kod, lokasi dan penaja', () => {
    expect(filterMasterlist(rows, { ...none, search: 'siti' }).map(o => o.id)).toEqual(['A3']);
    expect(filterMasterlist(rows, { ...none, search: 'idlib' }).map(o => o.id)).toEqual(['A1', 'A2']);
  });
});

describe('ringkasan', () => {
  const s = summarize(rows);
  it('mengira kad KPI', () => {
    expect(s).toMatchObject({ total: 4, active: 2, ngoCount: 2, donorCount: 2, locationCount: 2 });
  });
  it('mengira pecahan dan menyusun dari terbesar', () => {
    expect(s.byNgo).toEqual([{ label: 'ULFAH', count: 2 }, { label: 'EMAAR', count: 1 }, { label: 'N/A', count: 1 }]);
    expect(s.byGender.map(g => g.count)).toEqual([1, 2, 1]);
    expect(s.byStatus.map(g => g.label)).toEqual(['Aktif', 'Tabung Yatim', 'Tidak aktif']);
  });
  it('melipat lokasi berlebihan ke Lain-lain', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ label: `L${i}`, count: 5 - i }));
    expect(topWithOther(many, 3)).toEqual([...many.slice(0, 3), { label: 'Lain-lain', count: 3 }]);
    expect(topWithOther(many, 5)).toEqual(many);
  });
});

describe('halaman', () => {
  const list = Array.from({ length: 60 }, (_, i) => i);
  it('memberi 25 rekod setiap halaman dengan julat betul', () => {
    expect(paginate(list, 1)).toMatchObject({ from: 1, to: 25, pages: 3 });
    expect(paginate(list, 3)).toMatchObject({ from: 51, to: 60 });
    expect(paginate(list, 99).page).toBe(3);
    expect(paginate([], 1)).toMatchObject({ from: 0, to: 0, pages: 1 });
  });
});
