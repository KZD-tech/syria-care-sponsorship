import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ConsentSignPage from './ConsentSignPage.jsx';
import { signConsent, viewConsent } from './consentApi';

vi.mock('./consentApi', () => ({ viewConsent: vi.fn(), signConsent: vi.fn() }));
vi.mock('./lazyPdf.js', () => ({ downloadProfilePDF: vi.fn(), previewProfilePDF: vi.fn(async () => 'blob:x') }));
vi.mock('./SignatureField.jsx', () => ({ default: ({ onChange }) => <button type="button" onClick={() => onChange('data:image/png;base64,iVBORw0KGgo=')}>Contoh tandatangan</button> }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const TOKEN = 'b'.repeat(64);
const snapshot = { orphan: { id: 'AY-1', scCode: 'SC-1', name: 'Danish', location: 'HAMA', startDate: '2026-10-01', endDate: '2027-09-30', monthlyAmount: 300 }, sponsor: { id: 's1', name: 'Ahmad Faizal', monthly: 300 } };
const pending = { status: 'sent', snapshot, expires_at: '2026-12-09T03:00:00Z' };

describe('halaman tandatangan penaja', () => {
  it('memaparkan ringkasan, syarat dan borang untuk pautan yang sah', async () => {
    viewConsent.mockResolvedValue(pending);
    render(<ConsentSignPage token={TOKEN} />);
    expect(await screen.findByText('Persetujuan Penaja')).toBeTruthy();
    expect(screen.getByText('Danish (SC-1)')).toBeTruthy();
    expect(screen.getByText(/25hb setiap bulan/)).toBeTruthy();
    expect(screen.getByText(/RM300/)).toBeTruthy();
    expect(screen.getByLabelText('Nama penuh penaja').value).toBe('Ahmad Faizal');
    expect(viewConsent).toHaveBeenCalledWith(TOKEN);
  });

  it('tidak menghantar tanpa persetujuan dan tandatangan', async () => {
    viewConsent.mockResolvedValue(pending);
    render(<ConsentSignPage token={TOKEN} />);
    fireEvent.click(await screen.findByRole('button', { name: /Setuju & Tandatangan/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/kotak persetujuan/);
    fireEvent.click(screen.getByLabelText('Saya bersetuju'));
    fireEvent.click(screen.getByRole('button', { name: /Setuju & Tandatangan/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/tandatangan/);
    expect(signConsent).not.toHaveBeenCalled();
  });

  it('menghantar nama dan tandatangan, kemudian menunjukkan ucapan terima kasih', async () => {
    viewConsent.mockResolvedValueOnce(pending).mockResolvedValueOnce({ status: 'signed', snapshot, signer_name: 'Ahmad Faizal', signed_at: '2026-11-25T03:00:00Z', signature: 'data:image/png;base64,iVBORw0KGgo=' });
    signConsent.mockResolvedValue({ status: 'signed' });
    render(<ConsentSignPage token={TOKEN} />);
    await screen.findByText('Persetujuan Penaja');
    fireEvent.click(screen.getByLabelText('Saya bersetuju'));
    fireEvent.click(screen.getByText('Contoh tandatangan'));
    fireEvent.click(screen.getByRole('button', { name: /Setuju & Tandatangan/ }));
    await waitFor(() => expect(signConsent).toHaveBeenCalledWith({ token: TOKEN, name: 'Ahmad Faizal', signature: 'data:image/png;base64,iVBORw0KGgo=' }));
    expect(await screen.findByText(/persetujuan diterima/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Muat turun salinan bertandatangan/ })).toBeTruthy();
  });

  it.each([['invalid', /Pautan tidak sah/], ['expired', /tamat tempoh/], ['revoked', /dibatalkan/]])('pautan %s menunjukkan mesej mesra dan tiada borang', async (status, text) => {
    viewConsent.mockResolvedValue({ status });
    render(<ConsentSignPage token={TOKEN} />);
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByLabelText('Nama penuh penaja')).toBeNull();
  });

  it('token rosak tidak memanggil pelayan', () => {
    render(<ConsentSignPage token="" />);
    expect(screen.getByText(/Pautan tidak sah/)).toBeTruthy();
    expect(viewConsent).not.toHaveBeenCalled();
  });

  it('jika pautan tamat semasa menghantar, mesej tamat tempoh dipaparkan', async () => {
    viewConsent.mockResolvedValue(pending);
    signConsent.mockResolvedValue({ status: 'expired' });
    render(<ConsentSignPage token={TOKEN} />);
    await screen.findByText('Persetujuan Penaja');
    fireEvent.click(screen.getByLabelText('Saya bersetuju'));
    fireEvent.click(screen.getByText('Contoh tandatangan'));
    fireEvent.click(screen.getByRole('button', { name: /Setuju & Tandatangan/ }));
    expect(await screen.findByText(/tamat tempoh/)).toBeTruthy();
  });
});
