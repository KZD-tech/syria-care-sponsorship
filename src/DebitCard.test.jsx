import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DebitCard from './DebitCard.jsx';

afterEach(cleanup);
const debit = { amount: 450, has_id: false, children: [{ name: 'Aisyah', code: 'D1', amount: 300 }, { name: 'Omar', code: 'D2', amount: 150 }], mandate: null };

describe('DebitCard', () => {
  it('shows nothing when there is nothing to debit', () => {
    const { container } = render(<DebitCard debit={{ ...debit, amount: 0 }} onStart={vi.fn()} />);
    expect(container.textContent).toBe('');
  });

  it('asks for an ID when none is on file and starts the enrolment', async () => {
    const onStart = vi.fn().mockResolvedValue();
    render(<DebitCard debit={debit} onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(screen.getByText(/RM1.00/)).toBeTruthy();
    expect(screen.getByTestId('debit-date-note').textContent).toMatch(/tidak boleh dipilih/);
    const submit = screen.getByRole('button', { name: /Daftar potongan/ });
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nombor kad pengenalan'), { target: { value: '900101145678' } });
    fireEvent.click(submit);
    await waitFor(() => expect(onStart).toHaveBeenCalledWith({ idType: 1, idNumber: '900101145678' }));
  });

  it('does not ask for an ID that is already on file, and shows the server message on failure', async () => {
    const onStart = vi.fn().mockRejectedValue(new Error('Tiada nombor telefon penaja yang sah.'));
    render(<DebitCard debit={{ ...debit, has_id: true }} onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(screen.queryByLabelText('Nombor kad pengenalan')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Daftar potongan/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/telefon/);
  });

  it('shows the state instead of the offer once a mandate is waiting or active', () => {
    render(<DebitCard debit={{ ...debit, mandate: { status: 'waiting', amount: 450 } }} onStart={vi.fn()} />);
    expect(screen.getByText('Menunggu kelulusan bank')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Daftar' })).toBeNull();
    cleanup();
    render(<DebitCard debit={{ ...debit, mandate: { status: 'active', amount: 450 } }} onStart={vi.fn()} />);
    expect(screen.getByText('Potongan bulanan aktif')).toBeTruthy();
  });

  it('explains when there is nothing to enrol, if asked to', () => {
    render(<DebitCard debit={{ ...debit, amount: 0, children: [] }} onStart={vi.fn()} showEmpty />);
    expect(screen.getByText('Tiada tajaan aktif untuk didaftarkan')).toBeTruthy();
  });
});
