import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import RenewalPage from './RenewalPage.jsx';

vi.mock('./renewalApi', () => ({ viewRenewal: vi.fn(), respondRenewal: vi.fn() }));
import { respondRenewal, viewRenewal } from './renewalApi';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const token = 'a'.repeat(64);
const open = (extra = {}) => ({ status: 'sent', snapshot: { sponsor: { name: 'Ahmad Faizal' }, children: [{ code: 'AY-1', name: 'Danish', end_date: '2099-01-10', auto_debit: true }] }, ...extra });

describe('RenewalPage', () => {
  it('asks the question, shows the children and the automatic-deduction note', async () => {
    viewRenewal.mockResolvedValue(open());
    render(<RenewalPage token={token} />);
    expect(await screen.findByText('Sambung tajaan anak yatim?')).toBeTruthy();
    expect(screen.getByText('Danish')).toBeTruthy();
    expect(screen.getByText(/Potongan automatik/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hantar jawapan' })).toBeNull(); // nothing to send until a choice is made
  });

  it('records "sambung" with the note and thanks the sponsor', async () => {
    viewRenewal.mockResolvedValue(open());
    respondRenewal.mockResolvedValue({ status: 'agreed', responded_at: '2026-12-20T00:00:00Z' });
    render(<RenewalPage token={token} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Ya, saya mahu menyambung' }));
    fireEvent.change(screen.getByLabelText('Catatan'), { target: { value: 'sambung 12 bulan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hantar jawapan' }));
    await waitFor(() => expect(respondRenewal).toHaveBeenCalledWith({ token, decision: 'agree', note: 'sambung 12 bulan' }));
    expect(await screen.findByText('Jawapan anda telah diterima')).toBeTruthy();
    expect(screen.getByText(/Pasukan Syria Care akan menghubungi/)).toBeTruthy();
  });

  it('explains what happens to an automatic deduction when the sponsor declines', async () => {
    viewRenewal.mockResolvedValue(open());
    respondRenewal.mockResolvedValue({ status: 'declined', responded_at: '2026-12-20T00:00:00Z' });
    render(<RenewalPage token={token} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Tidak, saya tidak menyambung' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hantar jawapan' }));
    expect(await screen.findByText(/tiada potongan dibuat selepas tempoh tajaan tamat/)).toBeTruthy();
  });

  it('shows the earlier answer when the link was already used, and clear messages for bad links', async () => {
    viewRenewal.mockResolvedValue(open({ status: 'agreed', responded_at: '2026-12-10T00:00:00Z' }));
    const first = render(<RenewalPage token={token} />);
    expect(await first.findByText('Jawapan anda telah direkodkan')).toBeTruthy();
    first.unmount();
    viewRenewal.mockResolvedValue({ status: 'expired' });
    const second = render(<RenewalPage token={token} />);
    expect(await second.findByText('Pautan telah tamat tempoh')).toBeTruthy();
    second.unmount();
    render(<RenewalPage token="" />);
    expect(screen.getByText('Pautan tidak sah')).toBeTruthy();
    expect(viewRenewal).toHaveBeenCalledTimes(2); // a malformed link never reaches the server
  });

  it('shows an error without losing the choice when sending fails', async () => {
    viewRenewal.mockResolvedValue(open());
    respondRenewal.mockRejectedValue(new Error('Sambungan gagal.'));
    render(<RenewalPage token={token} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Ya, saya mahu menyambung' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hantar jawapan' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Sambungan gagal/);
    expect(screen.getByRole('button', { name: 'Hantar jawapan' })).toBeTruthy();
  });
});
