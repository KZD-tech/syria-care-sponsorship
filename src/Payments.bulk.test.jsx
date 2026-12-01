import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import Payments from './Payments.jsx';
import { removeProof, uploadProof } from './dbWrite';

// The page defaults to the current month, so pin "today" or these tests break when the calendar month changes.
vi.mock('./domain', async importOriginal => ({ ...(await importOriginal()), TODAY: '2026-11-18' }));

vi.mock('./dbWrite', () => ({
  uploadProof: vi.fn(async () => 'proofs/11111111-2222-4333-8444-555555555555.jpg'),
  removeProof: vi.fn(async () => {}),
  validateProofFile: () => '',
  signedProofUrl: vi.fn(async () => 'https://example.test/signed'),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const sponsors = [{ id: 1, name: 'Ahmad', monthly: 300 }, { id: 2, name: 'Baitulmal', monthly: 250 }];
const orphans = [
  { id: 'AY-001', name: 'Danish', sponsorId: 1, sponsorName: 'Ahmad', startDate: '2026-01-15', endDate: '2027-01-15', durationMonths: 12, monthlyAmount: 300 },
  { id: 'AY-002', name: 'Aisyah', sponsorId: 1, sponsorName: 'Ahmad', startDate: '2026-01-15', endDate: '2027-01-15', durationMonths: 12, monthlyAmount: 300 },
  { id: 'AY-003', name: 'Yusuf', sponsorId: 2, sponsorName: 'Baitulmal', startDate: '2026-01-20', endDate: '2027-01-20', durationMonths: 12, monthlyAmount: 250 },
];

const setup = (payments = [], save = async payment => payment) => {
  const onAdd = vi.fn(save);
  render(<Payments orphans={orphans} sponsors={sponsors} payments={payments} onAdd={onAdd} actor="Admin" />);
  return { onAdd };
};

describe('rekod bayaran pukal', () => {
  it('pilih semua, edit jumlah, rekod sekali gus dengan satu tarikh dan rujukan', async () => {
    const { onAdd } = setup();
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    expect(screen.getByText('3 dipilih')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Jumlah bayaran Aisyah'), { target: { value: '325' } });
    fireEvent.change(within(dialog).getByLabelText('Tarikh bayaran pukal'), { target: { value: '2026-11-18' } });
    fireEvent.change(within(dialog).getByLabelText('Rujukan bayaran pukal'), { target: { value: 'BA-77' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Rekod 3 Bayaran/i }));

    expect(onAdd).toHaveBeenCalledTimes(3);
    const created = onAdd.mock.calls.map(([payment]) => payment);
    expect(created.map(p => p.orphanId)).toEqual(['AY-001', 'AY-002', 'AY-003']);
    expect(created.find(p => p.orphanId === 'AY-002')).toMatchObject({ amount: 325, paidAt: '2026-11-18', reference: 'BA-77', month: '2026-11', actor: 'Admin' });
    expect(created.every(p => p.id.startsWith('PAY-'))).toBe(true);
    expect(new Set(created.map(p => p.id)).size).toBe(3);
    expect((await screen.findByRole('status')).textContent).toContain('3 bayaran direkod');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('skip tajaan yang sudah ada bayaran bulan itu dan tunjuk amaran', async () => {
    const existing = { id: 'PAY-1', orphanId: 'AY-001', orphanName: 'Danish', sponsorId: 1, sponsorName: 'Ahmad', month: '2026-11', amount: 300, paidAt: '2026-11-10', reference: 'INV-1', method: 'Pindahan Bank', actor: 'Admin', createdAt: '2026-11-10T00:00:00.000Z' };
    const { onAdd } = setup([existing]);
    fireEvent.click(screen.getByLabelText('Pilih bayaran Danish'));
    fireEvent.click(screen.getByLabelText('Pilih bayaran Aisyah'));
    expect(screen.getByText('2 dipilih')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Jumlah bayaran Danish').disabled).toBe(true);
    expect(within(dialog).getByText(/sudah dibayar RM 300/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Rekod 1 Bayaran/i }));

    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0][0].orphanId).toBe('AY-002');
    expect((await screen.findByRole('status')).textContent).toContain('1 dilangkau');
  });

  it('kekalkan borang dan tunjuk ralat jika sebahagian bayaran gagal disimpan', async () => {
    setup([], async payment => (payment.orphanId === 'AY-002' ? null : payment));
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Rekod 3 Bayaran/i }));
    expect((await screen.findByRole('alert')).textContent).toContain('2 daripada 3 bayaran disimpan');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('satu bukti dikongsi oleh semua bayaran dalam kumpulan', async () => {
    const { onAdd } = setup();
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    const dialog = screen.getByRole('dialog');
    const file = new File(['x'], 'slip.pdf', { type: 'application/pdf' });
    fireEvent.change(within(dialog).getByLabelText('Fail bukti pembayaran'), { target: { files: [file] } });
    expect(within(dialog).getByText('slip.pdf')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Rekod 3 Bayaran/i }));
    await screen.findByRole('status');
    expect(uploadProof).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledTimes(3);
    expect(new Set(onAdd.mock.calls.map(([p]) => p.proofPath))).toEqual(new Set(['proofs/11111111-2222-4333-8444-555555555555.jpg']));
    expect(removeProof).not.toHaveBeenCalled();
  });

  it('tanpa bukti: bayaran tetap direkod dan tiada muat naik', async () => {
    const { onAdd } = setup();
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Rekod 3 Bayaran/i }));
    await screen.findByRole('status');
    expect(uploadProof).not.toHaveBeenCalled();
    expect(onAdd.mock.calls.every(([p]) => !p.proofPath)).toBe(true);
  });

  it('fail bukti dibuang semula jika tiada bayaran berjaya disimpan', async () => {
    setup([], async () => null);
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    fireEvent.click(screen.getByRole('button', { name: /Rekod Bayaran Pukal/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Fail bukti pembayaran'), { target: { files: [new File(['x'], 'slip.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Rekod 3 Bayaran/i }));
    await screen.findByRole('alert');
    expect(removeProof).toHaveBeenCalledWith('proofs/11111111-2222-4333-8444-555555555555.jpg');
  });

  it('bar pilihan hilang bila kotak dikosongkan', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Pilih Semua'));
    fireEvent.click(screen.getByRole('button', { name: 'Kosongkan' }));
    expect(screen.queryByRole('button', { name: /Rekod Bayaran Pukal/i })).toBeNull();
  });
});
