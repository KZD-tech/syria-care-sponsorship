import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PayLinkCard from './PayLinkCard.jsx';

const flag = vi.hoisted(() => ({ on: true, mandate: null }));
vi.mock('./payApi', () => ({ onlinePaymentsEnabled: () => flag.on, latestMandate: async () => flag.mandate }));
afterEach(() => { cleanup(); flag.on = true; flag.mandate = null; });
const sponsor = { id: 's1', name: 'Ahmad', phone: '0123456789' };

describe('PayLinkCard', () => {
  it('makes a link and offers copy and WhatsApp', async () => {
    const onCreate = vi.fn().mockResolvedValue('https://app/bayar/' + 'a'.repeat(64));
    render(<PayLinkCard sponsor={sponsor} canWrite onCreate={onCreate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    expect((await screen.findByLabelText('Pautan bayaran')).value).toContain('/bayar/');
    expect(onCreate).toHaveBeenCalledWith(sponsor);
    expect(screen.getByRole('link', { name: /WhatsApp/ }).href).toContain('wa.me');
  });

  it('says why when online payments are not switched on, and cannot be used', () => {
    flag.on = false;
    render(<PayLinkCard sponsor={sponsor} canWrite onCreate={vi.fn()} />);
    expect(screen.getByText(/VITE_ONLINE_PAYMENTS/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Jana pautan' }).disabled).toBe(true);
  });

  it('shows the error when the link cannot be made', async () => {
    render(<PayLinkCard sponsor={sponsor} canWrite onCreate={vi.fn().mockRejectedValue(new Error('Tiada kebenaran'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Tiada kebenaran'));
  });

  it('is hidden for viewers', () => {
    const { container } = render(<PayLinkCard sponsor={sponsor} canWrite={false} onCreate={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('shows the Direct Debit mandate status to staff', async () => {
    flag.mandate = { status: 'waiting', amount: 450 };
    render(<PayLinkCard sponsor={sponsor} canWrite onCreate={vi.fn()} />);
    expect((await screen.findByTestId('mandate-status')).textContent).toMatch(/menunggu kelulusan bank/);
  });

  it('sends the pay link or the Direct Debit invitation through the system when WhatsApp sending is on', async () => {
    const onCreate = vi.fn().mockResolvedValue('https://app/bayar/' + 'a'.repeat(64));
    const onWhatsapp = vi.fn().mockResolvedValue({ configured: true, ok: true });
    render(<PayLinkCard sponsor={sponsor} canWrite onCreate={onCreate} onWhatsapp={onWhatsapp} whatsappEnabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    fireEvent.click(await screen.findByRole('button', { name: /jemputan potongan bulanan/ }));
    await waitFor(() => expect(onWhatsapp).toHaveBeenCalledWith({ sponsor, link: 'https://app/bayar/' + 'a'.repeat(64), purpose: 'daftar' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/dihantar/);
  });

  it('emails the pay link or the Direct Debit invitation when email sending is on and the sponsor has an address', async () => {
    const link = 'https://app/bayar/' + 'a'.repeat(64);
    const onCreate = vi.fn().mockResolvedValue(link);
    const onEmail = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 's1', ok: true, error: '' }] });
    render(<PayLinkCard sponsor={{ ...sponsor, email: 'a@b.my' }} canWrite onCreate={onCreate} onEmail={onEmail} emailEnabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Emel jemputan potongan bulanan' }));
    await waitFor(() => expect(onEmail).toHaveBeenCalledWith({ sponsor: { ...sponsor, email: 'a@b.my' }, link, purpose: 'daftar' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Emel dihantar/);
    expect(screen.getByRole('button', { name: 'Emel pautan bayar' })).toBeTruthy();
  });

  it('shows no email buttons without an address, or when email sending is off', async () => {
    const onCreate = vi.fn().mockResolvedValue('https://app/bayar/' + 'a'.repeat(64));
    const { unmount } = render(<PayLinkCard sponsor={sponsor} canWrite onCreate={onCreate} onEmail={vi.fn()} emailEnabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    await screen.findByLabelText('Pautan bayaran');
    expect(screen.queryByRole('button', { name: /Emel/ })).toBeNull();
    unmount();
    render(<PayLinkCard sponsor={{ ...sponsor, email: 'a@b.my' }} canWrite onCreate={onCreate} onEmail={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Jana pautan' }));
    await screen.findByLabelText('Pautan bayaran');
    expect(screen.queryByRole('button', { name: /Emel/ })).toBeNull();
  });
});
