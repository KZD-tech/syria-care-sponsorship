import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ActivityLog from './ActivityLog.jsx';

afterEach(cleanup);
const staff = [{ id: 'u1', name: 'Nur Aminah' }, { id: 'u2', name: 'Hafiz' }];
const rows = [
  { id: 2, at: '2026-11-25T07:40:00Z', actor: 'u1', action: 'payment.create', row_id: 'p1', details: { orphan: 'AY-1001', amount: 300 } },
  { id: 1, at: '2026-11-24T01:00:00Z', actor: 'u2', action: 'staff.update', row_id: 'u9', details: { role: 'viewer', active: true } },
];

describe('ActivityLog', () => {
  it('lists events in plain language and queries again when a filter changes', async () => {
    const load = vi.fn().mockResolvedValue({ rows, total: 2 });
    render(<ActivityLog staff={staff} load={load} loadAll={vi.fn()} />);
    expect(await screen.findByText('Merekod bayaran'.toLowerCase())).toBeTruthy();
    expect(screen.getByText('anak AY-1001, RM 300')).toBeTruthy();
    expect(screen.getAllByText('Hafiz').length).toBeGreaterThan(1);
    fireEvent.change(screen.getByLabelText('Tapis jenis'), { target: { value: 'payment' } });
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'payment', page: 1 })));
    fireEvent.change(screen.getByLabelText('Tapis pengguna'), { target: { value: 'u2' } });
    await waitFor(() => expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ actor: 'u2' })));
  });

  it('shows an empty state with a reset, and an error without crashing', async () => {
    const load = vi.fn().mockResolvedValueOnce({ rows: [], total: 0 }).mockRejectedValueOnce(new Error('Log aktiviti tidak dapat dimuatkan.'));
    const { unmount } = render(<ActivityLog staff={staff} load={load} loadAll={vi.fn()} />);
    expect(await screen.findByText('Tiada aktiviti ditemui')).toBeTruthy();
    unmount();
    render(<ActivityLog staff={staff} load={load} loadAll={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/tidak dapat dimuatkan/);
  });
});
