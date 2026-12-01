import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SponsorManage, { usageText } from './SponsorManage.jsx';
import { buildSponsorRows, filterSponsorRows } from './sponsorRows';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const sponsor = { id: 's1', name: 'Ahmad', active: true };
const setup = (usage, props = {}) => {
  const onSetActive = vi.fn().mockResolvedValue();
  const onDelete = vi.fn().mockResolvedValue();
  render(<SponsorManage sponsor={sponsor} canDelete onSetActive={onSetActive} onDelete={onDelete} loadUsage={vi.fn().mockResolvedValue(usage)} {...props} />);
  return { onSetActive, onDelete };
};

describe('usageText', () => {
  it('lists only what exists', () => {
    expect(usageText({ children: 2, payments: 0, history: 1, consents: 0 })).toBe('2 anak tajaan, 1 rekod sejarah tajaan');
    expect(usageText({ children: 0, payments: 0, history: 0, consents: 0 })).toBe('');
  });
});

describe('SponsorManage', () => {
  it('lets a sponsor without records be deleted', async () => {
    const { onDelete } = setup({ children: 0, payments: 0, history: 0, consents: 0 });
    const del = await screen.findByRole('button', { name: /Padam penaja/ });
    await waitFor(() => expect(del.disabled).toBe(false));
    fireEvent.click(del);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Padam penaja' }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(sponsor));
  });

  it('asks first and does nothing when the confirmation is cancelled', async () => {
    const { onDelete } = setup({ children: 0, payments: 0, history: 0, consents: 0 });
    const del = await screen.findByRole('button', { name: /Padam penaja/ });
    await waitFor(() => expect(del.disabled).toBe(false));
    fireEvent.click(del);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Batal' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('keeps delete off when records exist and offers disable instead', async () => {
    const { onSetActive } = setup({ children: 1, payments: 12, history: 1, consents: 0 });
    await screen.findByText(/1 anak tajaan, 12 rekod bayaran/);
    expect(screen.getByRole('button', { name: /Padam penaja/ }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Nyahaktifkan penaja/ }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Nyahaktifkan' }));
    await waitFor(() => expect(onSetActive).toHaveBeenCalledWith(sponsor, false));
  });

  it('offers re-enable for a disabled sponsor, and hides delete from non super admins', async () => {
    setup({ children: 0, payments: 1, history: 0, consents: 0 }, { sponsor: { ...sponsor, active: false }, canDelete: false });
    expect(await screen.findByRole('button', { name: /Aktifkan semula/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Padam penaja/ })).toBeNull();
  });

  it('shows the server message when the action is refused', async () => {
    setup({ children: 0, payments: 0, history: 0, consents: 0 }, { onDelete: vi.fn().mockRejectedValue(new Error('Hanya admin utama boleh memadam penaja.')) });
    const del = await screen.findByRole('button', { name: /Padam penaja/ });
    await waitFor(() => expect(del.disabled).toBe(false));
    fireEvent.click(del);
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Padam penaja' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/admin utama/));
  });
});

describe('sponsor list', () => {
  it('hides disabled sponsors unless asked', () => {
    const rows = buildSponsorRows([{ id: 'a', name: 'A', email: '', phone: '', address: '' }, { id: 'b', name: 'B', active: false, email: '', phone: '', address: '' }], []);
    const base = { search: '', status: 'all', children: 'all', ngo: 'all', mode: 'all', contact: 'all' };
    expect(filterSponsorRows(rows, { ...base, archived: false }).map(r => r.sponsor.id)).toEqual(['a']);
    expect(filterSponsorRows(rows, { ...base, archived: true }).map(r => r.sponsor.id)).toEqual(['a', 'b']);
  });
});

describe('jenis penaja dan saiz halaman', () => {
  it('filters sponsors by individual or group', () => {
    const rows = buildSponsorRows([{ id: 'a', name: 'A', type: 'Individu', email: '', phone: '', address: '' }, { id: 'b', name: 'B', type: 'Berkumpulan', email: '', phone: '', address: '' }, { id: 'c', name: 'C', email: '', phone: '', address: '' }], []);
    const base = { search: '', status: 'all', children: 'all', ngo: 'all', mode: 'all', contact: 'all', archived: false };
    expect(filterSponsorRows(rows, { ...base, type: 'Berkumpulan' }).map(r => r.sponsor.id)).toEqual(['b']);
    expect(filterSponsorRows(rows, { ...base, type: 'Individu' }).map(r => r.sponsor.id)).toEqual(['a', 'c']); // no type = individual
    expect(filterSponsorRows(rows, { ...base, type: 'all' })).toHaveLength(3);
  });
});

import { sponsorStanding } from './sponsorRows';

describe('status penaja', () => {
  const T = '2026-11-15';
  const kid = (extra = {}) => ({ sponsorId: 1, startDate: '2026-06-10', endDate: '2027-06-09', ...extra });
  it('reports active sponsors with their payment state this month', () => {
    const s = sponsorStanding({ id: 1 }, [kid({ lastPaymentDate: '2026-11-02' }), kid()], T);
    expect(s).toMatchObject({ key: 'active', label: 'Aktif', nextEnd: '2027-06-09' });
    expect(s.payment.label).toBe('1 belum dibayar bulan ini');
    expect(sponsorStanding({ id: 1 }, [kid({ lastPaymentDate: '2026-11-02' })], T).payment.label).toBe('Bayaran bulan ini lengkap');
  });
  it('distinguishes about-to-end, no running sponsorship, no children and a disabled account', () => {
    expect(sponsorStanding({ id: 1 }, [kid({ endDate: '2027-01-10' })], T).key).toBe('expiring');
    expect(sponsorStanding({ id: 1 }, [kid({ endDate: '2026-01-10' })], T).key).toBe('inactive');
    expect(sponsorStanding({ id: 1 }, [], T).key).toBe('none');
    expect(sponsorStanding({ id: 1, active: false }, [kid()], T)).toMatchObject({ key: 'disabled', label: 'Dinyahaktifkan' });
  });
});

import { sortSponsorRows } from './sponsorRows';
import { mapNote } from './sponsorNotes';

describe('senarai penaja: bayaran bulan ini dan susulan', () => {
  const T = '2026-12-01';
  const kid = (sponsorId, extra = {}) => ({ id: `AY-${sponsorId}${extra.n || ''}`, sponsorId, startDate: '2026-06-10', endDate: '2027-06-09', ...extra });
  const sponsors = ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase(), email: '', phone: '', address: '' }));
  const orphans = [kid('a'), kid('a', { n: 2 }), kid('b', { lastPaymentDate: '2026-12-01' }), kid('c', { lastPaymentDate: '2026-12-01' })];
  const notes = [mapNote({ id: 'n1', sponsor_id: 'c', kind: 'call', body: 'x', follow_up_on: '2026-11-28', created_at: '2026-11-25T00:00:00Z' })];
  const rows = buildSponsorRows(sponsors, orphans, notes, T);
  const base = { search: '', status: 'all', children: 'all', ngo: 'all', mode: 'all', contact: 'all', type: 'all', paid: 'all', followUp: 'all', archived: false };

  it('counts unpaid children and open follow-ups per sponsor', () => {
    const byId = Object.fromEntries(rows.map(r => [r.sponsor.id, r]));
    expect(byId.a.unpaid).toBe(2);
    expect(byId.b.unpaid).toBe(0);
    expect(byId.c).toMatchObject({ followUps: 1, followUpsLate: 1 });
    expect(byId.a.standing.payment.label).toBe('2 belum dibayar bulan ini');
  });
  it('filters and sorts on them', () => {
    expect(filterSponsorRows(rows, { ...base, paid: 'unpaid' }).map(r => r.sponsor.id)).toEqual(['a']);
    expect(filterSponsorRows(rows, { ...base, paid: 'complete' }).map(r => r.sponsor.id)).toEqual(['b', 'c']);
    expect(filterSponsorRows(rows, { ...base, followUp: 'open' }).map(r => r.sponsor.id)).toEqual(['c']);
    expect(sortSponsorRows(rows, 'unpaid', 'desc').map(r => r.sponsor.id)[0]).toBe('a');
  });
});
