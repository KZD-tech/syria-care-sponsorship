import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import EndSponsorshipForm from './EndSponsorship.jsx';

afterEach(cleanup);
const orphan = { id: 'AY-1', name: 'Danish', scCode: 'SC-1', startDate: '2026-01-01' };

describe('borang henti tajaan', () => {
  it('menolak jika sebab belum dipilih', async () => {
    const onSave = vi.fn(async () => true);
    render(<EndSponsorshipForm orphan={orphan} sponsorName="Ahmad" onSave={onSave} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Henti Tajaan' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/sebab/);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('menghantar tarikh, sebab dan catatan', async () => {
    const onSave = vi.fn(async () => true);
    render(<EndSponsorshipForm orphan={orphan} sponsorName="Ahmad" onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Tarikh berhenti'), { target: { value: '2026-02-01' } });
    fireEvent.change(screen.getByLabelText('Sebab berhenti'), { target: { value: 'contract_ended' } });
    fireEvent.change(screen.getByLabelText('Catatan'), { target: { value: '  Tidak mahu memperbaharui  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Henti Tajaan' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalledWith({ date: '2026-02-01', reason: 'contract_ended', note: 'Tidak mahu memperbaharui' }));
  });

  it('jika simpanan gagal, borang kekal dengan mesej ralat', async () => {
    render(<EndSponsorshipForm orphan={orphan} sponsorName="Ahmad" onSave={async () => false} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Sebab berhenti'), { target: { value: 'other' } });
    fireEvent.click(screen.getByRole('button', { name: 'Henti Tajaan' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/tidak dapat dihentikan/);
  });

  it('memberitahu apa yang kekal dan apa yang berubah', () => {
    render(<EndSponsorshipForm orphan={orphan} sponsorName="Ahmad" onSave={async () => true} onClose={() => {}} />);
    expect(screen.getByText(/Rekod bayaran, laporan dan sejarah penajaan/)).toBeTruthy();
    expect(screen.getByText(/ditaja oleh Ahmad/)).toBeTruthy();
  });
});
