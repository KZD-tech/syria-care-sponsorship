import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SponsorPayments from './SponsorPayments.jsx';

vi.mock('./dbWrite', () => ({
  validateProofFile: () => '',
  signedProofUrl: vi.fn(async () => 'https://example.test/signed'),
}));

afterEach(cleanup);

const REAL = '0b5c7d0e-1111-4222-8333-444455556666';
const sponsor = { id: 's1', name: 'Ahmad' };
const orphans = [{ id: 'AY-1', name: 'Danish', sponsorId: 's1' }];
const pay = (id, extra = {}) => ({ id, sponsorId: 's1', orphanId: 'AY-1', orphanName: 'Danish', month: '2026-11', amount: 300, balance: 300, paidAt: '2026-11-03', dateKnown: true, method: 'Pindahan Bank', reference: 'TT1', ...extra });

describe('bukti pada sejarah pembayaran', () => {
  it('bayaran dengan bukti menunjukkan pautan Bukti', () => {
    render(<SponsorPayments sponsor={sponsor} orphans={orphans} payments={[pay(REAL, { proofPath: 'proofs/x.jpg' })]} />);
    expect(screen.getByRole('button', { name: 'Lihat bukti pembayaran' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tambah bukti/ })).toBeNull();
  });

  it('staf boleh menambah bukti pada bayaran sebenar yang belum ada, dan fail dihantar ke pengendali', () => {
    const onAttachProof = vi.fn(async () => true);
    render(<SponsorPayments sponsor={sponsor} orphans={orphans} payments={[pay(REAL)]} onAttachProof={onAttachProof} />);
    const input = screen.getByLabelText('Fail bukti pembayaran');
    const file = new File(['x'], 'slip.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onAttachProof).toHaveBeenCalledWith(REAL, file);
  });

  it('bulan diimport (id bukan baris sebenar) dan bulan prabayar tiada butang tambah', () => {
    render(<SponsorPayments sponsor={sponsor} orphans={orphans} onAttachProof={vi.fn()} payments={[pay('o1:s1:24325'), pay('0b5c7d0e-1111-4222-8333-444455557777', { prepaid: true, amount: 0, month: '2026-10' })]} />);
    expect(screen.queryByRole('button', { name: /Tambah bukti/ })).toBeNull();
  });

  it('penaja (tanpa pengendali) hanya melihat bukti, tidak boleh menambah', () => {
    render(<SponsorPayments sponsor={sponsor} orphans={orphans} payments={[pay(REAL)]} />);
    expect(screen.queryByRole('button', { name: /Tambah bukti/ })).toBeNull();
  });
});
