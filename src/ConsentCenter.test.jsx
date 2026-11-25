import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import ConsentCenter from './ConsentCenter.jsx';

afterEach(cleanup);
const NOW = new Date('2026-11-25T10:00:00Z').getTime();
const sponsors = [{ id: 's1', name: 'Ahmad', phone: '012-3456789', email: 'a@example.com' }, { id: 's2', name: 'Siti', phone: '-', email: '' }];
const orphans = [
  { id: 'AY-1', name: 'Danish', sponsorId: 's1' },
  { id: 'AY-2', name: 'Aisyah', sponsorId: 's1', consent: { requestId: 'r2', status: 'sent', expiresAt: '2026-12-05T00:00:00Z' } },
  { id: 'AY-3', name: 'Yusuf', sponsorId: 's2', consent: { requestId: 'r3', status: 'signed', signedAt: '2026-11-20T04:00:00Z', signerName: 'Siti Binti Ali', expiresAt: '2026-11-30T00:00:00Z' } },
  { id: 'AY-4', name: 'Omar', sponsorId: 's2', consent: { requestId: 'r4', status: 'sent', expiresAt: '2026-11-01T00:00:00Z' } },
  { id: 'AY-5', name: 'Tanpa Penaja' },
];
const setup = (props = {}) => {
  const handlers = { onCreate: vi.fn(async () => ({ id: 'new', token: 'c'.repeat(64), expires_at: '2026-12-09T03:00:00Z' })), onRevoke: vi.fn(async () => {}), onViewPdf: vi.fn(async () => {}) };
  render(<ConsentCenter orphans={orphans} sponsors={sponsors} now={NOW} {...handlers} {...props} />);
  return handlers;
};
const row = name => screen.getByText(name).closest('tr');

describe('pusat surat persetujuan', () => {
  it('menunjukkan hanya anak yang ada penaja, dengan status dan tindakan yang betul', () => {
    setup();
    expect(screen.queryByText('Tanpa Penaja')).toBeNull();
    expect(within(row('Danish')).getByText('Belum dihantar')).toBeTruthy();
    expect(within(row('Aisyah')).getByText('Menunggu tandatangan')).toBeTruthy();
    expect(within(row('Aisyah')).getByRole('button', { name: 'Batalkan' })).toBeTruthy();
    expect(within(row('Yusuf')).getByText('Ditandatangani')).toBeTruthy();
    expect(within(row('Yusuf')).getByRole('button', { name: /Lihat PDF/ })).toBeTruthy();
    expect(within(row('Yusuf')).queryByRole('button', { name: /pautan/i })).toBeNull();
    expect(within(row('Omar')).getByText('Tamat tempoh')).toBeTruthy();
  });

  it('jana pautan memaparkan pautan, mesej dan butang WhatsApp sekali sahaja', async () => {
    const { onCreate } = setup();
    fireEvent.click(within(row('Danish')).getByRole('button', { name: 'Jana pautan' }));
    const dialog = await screen.findByRole('dialog');
    expect(onCreate).toHaveBeenCalledWith(orphans[0], sponsors[0]);
    const link = within(dialog).getByLabelText('Pautan tandatangan').value;
    expect(link).toMatch(/\/tandatangan\/c{64}$/);
    expect(within(dialog).getByLabelText('Mesej kepada penaja').value).toContain(link);
    expect(within(dialog).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/60123456789\?text=/);
    expect(within(dialog).getByRole('link', { name: /Emel/ }).getAttribute('href')).toMatch(/^mailto:a@example\.com/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('penaja tanpa nombor sah: tiada WhatsApp, dan jika gagal mencipta tiada dialog', async () => {
    const onCreate = vi.fn(async () => null);
    setup({ onCreate });
    fireEvent.click(within(row('Omar')).getByRole('button', { name: 'Jana pautan' }));
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('batalkan dan lihat PDF memanggil pengendali yang betul', async () => {
    const { onRevoke, onViewPdf } = setup();
    fireEvent.click(within(row('Aisyah')).getByRole('button', { name: 'Batalkan' }));
    fireEvent.click(within(row('Yusuf')).getByRole('button', { name: /Lihat PDF/ }));
    await vi.waitFor(() => { expect(onRevoke).toHaveBeenCalledWith(orphans[1]); expect(onViewPdf).toHaveBeenCalledWith(orphans[2]); });
  });

  it('penapis status dan carian (termasuk fokus daripada profil anak)', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Ditandatangani/, pressed: false }));
    expect(screen.queryByText('Danish')).toBeNull();
    expect(screen.getByText('Yusuf')).toBeTruthy();
    cleanup();
    setup({ focusId: 'AY-1' });
    expect(screen.getByText('Danish')).toBeTruthy();
    expect(screen.queryByText('Aisyah')).toBeNull();
  });
});
