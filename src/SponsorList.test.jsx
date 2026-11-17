import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import SponsorList from './SponsorList.jsx';
import { buildSponsorRows, filterSponsorRows, sortSponsorRows } from './sponsorRows';

afterEach(cleanup);

// Synthetic data only.
const sponsors = [
  { id: 's1', name: 'Zahra', email: 'z@example.com', phone: '011', address: '', type: 'Individu', monthly: 300 },
  { id: 's2', name: 'Ali', email: '', phone: '012', address: '', type: 'Individu', monthly: 300 },
  { id: 's3', name: 'Baitulmal', email: 'b@example.com', phone: '', address: '', type: 'Individu', monthly: 300 },
];
const orphans = [
  { id: 'A1', name: 'Anak Satu', sponsorId: 's1', ngo: 'ULFAH', modeOfPayment: 'MONTHLY', monthlyAmount: 300, endDate: '2099-01-01' },
  { id: 'A2', name: 'Anak Dua', sponsorId: 's1', ngo: 'EMAAR', modeOfPayment: '6 MONTHS', monthlyAmount: 300, endDate: '2099-06-01' },
  { id: 'A3', name: 'Anak Tiga', sponsorId: 's2', ngo: 'ULFAH', modeOfPayment: 'MONTHLY', monthlyAmount: 300, endDate: '2000-01-01' },
];
const none = { search: '', status: 'all', children: 'all', ngo: 'all', mode: 'all', contact: 'all' };

describe('penapis dan susunan penaja', () => {
  const rows = buildSponsorRows(sponsors, orphans);
  const names = list => list.map(r => r.sponsor.name);

  it('mengira ringkasan setiap penaja', () => {
    const zahra = rows.find(r => r.sponsor.id === 's1');
    expect(zahra).toMatchObject({ status: 'active', commitment: 600, nextEnd: '2099-01-01' });
    expect(zahra.ngos.sort()).toEqual(['EMAAR', 'ULFAH']);
    expect(rows.find(r => r.sponsor.id === 's2').status).toBe('inactive');
  });

  it('menapis ikut status, bilangan anak, NGO, mod dan hubungan', () => {
    expect(names(filterSponsorRows(rows, { ...none, status: 'active' }))).toEqual(['Zahra']);
    expect(names(filterSponsorRows(rows, { ...none, children: 'none' }))).toEqual(['Baitulmal']);
    expect(names(filterSponsorRows(rows, { ...none, children: '2' }))).toEqual(['Zahra']);
    expect(names(filterSponsorRows(rows, { ...none, ngo: 'EMAAR' }))).toEqual(['Zahra']);
    expect(names(filterSponsorRows(rows, { ...none, mode: '6 MONTHS' }))).toEqual(['Zahra']);
    expect(names(filterSponsorRows(rows, { ...none, contact: 'no-email' }))).toEqual(['Ali']);
    expect(names(filterSponsorRows(rows, { ...none, contact: 'no-phone' }))).toEqual(['Baitulmal']);
  });

  it('mencari nama anak ditaja', () => {
    expect(names(filterSponsorRows(rows, { ...none, search: 'anak tiga' }))).toEqual(['Ali']);
  });

  it('menyusun dan meletakkan tiada tarikh tamat di hujung', () => {
    expect(names(sortSponsorRows(rows, 'name', 'asc'))).toEqual(['Ali', 'Baitulmal', 'Zahra']);
    expect(names(sortSponsorRows(rows, 'commitment', 'desc'))[0]).toBe('Zahra');
    expect(names(sortSponsorRows(rows, 'nextEnd', 'asc'))[0]).toBe('Zahra');
  });
});

describe('SponsorList', () => {
  it('memaparkan jadual dan menapis melalui UI', () => {
    const onHistory = vi.fn();
    render(<SponsorList sponsors={sponsors} orphans={orphans} onAdd={() => {}} onEdit={() => {}} onHistory={onHistory} />);
    expect(screen.getAllByRole('row')).toHaveLength(4); // tajuk + 3 penaja
    fireEvent.click(screen.getByRole('button', { name: /^Aktif/ }));
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('Menunjukkan 1 daripada 3 penaja')).toBeTruthy();
    fireEvent.click(screen.getByText('Set semula penapis'));
    fireEvent.change(screen.getByLabelText('Tapis maklumat hubungan'), { target: { value: 'no-email' } });
    const row = screen.getAllByRole('row')[1];
    expect(within(row).getByText('Ali')).toBeTruthy();
    fireEvent.click(within(row).getByLabelText('Lihat profil Ali'));
    expect(onHistory).toHaveBeenCalledWith(sponsors[1]);
  });
});
