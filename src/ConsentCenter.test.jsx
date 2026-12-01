import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import ConsentCenter from './ConsentCenter.jsx';

afterEach(cleanup);
const NOW = new Date('2026-11-25T10:00:00Z').getTime();
const sponsors = [{ id: 's1', name: 'Ahmad', phone: '012-3456789', email: 'a@example.com' }, { id: 's2', name: 'Siti', phone: '-', email: '' }];
const req = (requestId, sponsorId, extra) => ({ requestId, sponsorId, status: 'sent', expiresAt: '2026-12-05T00:00:00Z', ...extra });
const withConsent = (o, ...list) => ({ ...o, consents: list, consent: list.find(c => c.sponsorId === o.sponsorId) });
const orphans = [
  { id: 'AY-1', name: 'Danish', sponsorId: 's1' },
  withConsent({ id: 'AY-2', name: 'Aisyah', sponsorId: 's1' }, req('r2', 's1')),
  withConsent({ id: 'AY-3', name: 'Yusuf', sponsorId: 's2' }, req('r3', 's2', { status: 'signed', signedAt: '2026-11-20T04:00:00Z', signerName: 'Siti Binti Ali', expiresAt: '2026-11-30T00:00:00Z' })),
  withConsent({ id: 'AY-4', name: 'Omar', sponsorId: 's2' }, req('r4', 's2', { expiresAt: '2026-11-01T00:00:00Z' })),
  { id: 'AY-5', name: 'Tanpa Penaja' },
  // the child changed sponsor: the old sponsor's signature must not count for the new one
  withConsent({ id: 'AY-6', name: 'Hana', sponsorId: 's1' }, req('r6', 's2', { status: 'signed', signedAt: '2026-10-01T04:00:00Z', signerName: 'Penaja Lama', expiresAt: '2026-10-15T00:00:00Z' })),
  // signed earlier, then a new link was requested
  withConsent({ id: 'AY-7', name: 'Zaid', sponsorId: 's1' }, req('r7b', 's1'), req('r7a', 's1', { status: 'signed', signedAt: '2026-09-01T04:00:00Z', signerName: 'Ahmad Lama', expiresAt: '2026-09-15T00:00:00Z' })),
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
    await vi.waitFor(() => { expect(onRevoke).toHaveBeenCalledWith(orphans[1]); expect(onViewPdf).toHaveBeenCalledWith(orphans[2], orphans[2].consent); });
  });

  it('penaja baharu: tandatangan penaja lama tidak dikira untuk penaja baharu', () => {
    setup();
    expect(within(row('Hana')).getByText('Belum dihantar')).toBeTruthy();
    expect(within(row('Hana')).getByRole('button', { name: 'Jana pautan' })).toBeTruthy();
    expect(within(row('Hana')).queryByText(/Tandatangan terdahulu/)).toBeNull();
  });

  it('pautan baharu selepas tandatangan: rekod terdahulu kekal boleh dibuka', async () => {
    const { onViewPdf } = setup();
    expect(within(row('Zaid')).getByText('Menunggu tandatangan')).toBeTruthy();
    expect(within(row('Zaid')).getByText(/Tandatangan terdahulu: Ahmad Lama/)).toBeTruthy();
    fireEvent.click(within(row('Zaid')).getByRole('button', { name: 'Lihat PDF' }));
    await vi.waitFor(() => expect(onViewPdf).toHaveBeenCalledWith(expect.objectContaining({ id: 'AY-7' }), expect.objectContaining({ requestId: 'r7a' })));
  });

  it('minta tandatangan semula perlu pengesahan, kemudian menjana pautan baharu', async () => {
    const { onCreate } = setup();
    const ask = () => fireEvent.click(within(row('Yusuf')).getByRole('button', { name: 'Minta semula' }));
    ask();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Batal' }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    ask();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Jana pautan baharu' }));
    await vi.waitFor(() => expect(onCreate).toHaveBeenCalledWith(orphans[2], sponsors[1]));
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
